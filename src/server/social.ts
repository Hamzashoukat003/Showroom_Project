// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
import { BadRequestException, NotFoundException } from './http';
import { randomUUID } from 'node:crypto';
import { formatPKR } from './shared';
import type { PoolClient } from 'pg';
import { Db } from './db';
import { mapPgError } from './pg-errors';
import type { TenantContext } from './context';
import {
  type CaptionVehicle,
  decryptToken,
  defaultCaption,
  encryptToken,
  PROVIDER_IDS,
  PROVIDERS,
  type ProviderId,
  RetryableError,
  safeError,
} from './providers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- SQL rows are shaped by the queries
type Row = Record<string, any>;

const STALE_MINUTES = 10;
const PUBLISH_TIMEOUT_MS = 30_000;

// ── DTOs ───────────────────────────────────────────────────────────────────

export class TargetDto {
  provider!: ProviderId;
  caption!: string;
}

export class CreatePostDto {
  vehicleId!: string;
  imageIds!: string[];
  targets!: TargetDto[];
  scheduledAt?: string;
}

export class ManualDto {
  url!: string;
}

// ── Service ────────────────────────────────────────────────────────────────

export class SocialService {
  constructor(private readonly db: Db) {}

  private async run<T>(ctx: TenantContext, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    try {
      return await this.db.asUser(ctx.userId, fn);
    } catch (e) {
      mapPgError(e);
    }
  }

  private log(
    c: PoolClient | null,
    tenantId: string,
    jobId: string,
    event: string,
    detail: Row = {},
    actor: string | null = null,
  ) {
    const sql = `insert into public.publishing_logs (tenant_id, job_id, event, detail, actor_id)
                 values ($1, $2, $3, $4, $5)`;
    const params = [tenantId, jobId, event, JSON.stringify(detail), actor];
    return c ? c.query(sql, params) : this.db.system(sql, params);
  }

  /** Public car page on this website. */
  private async carLink(_tenantId: string, vehicleId: string) {
    return `${(process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')).replace(/\/$/, '')}/cars/${vehicleId}`;
  }

  // ── Connections ──

  async overview(ctx: TenantContext) {
    const accounts = await this.run(ctx, async (c) => {
      const { rows } = await c.query(
        `select id, provider, external_account_id as "externalAccountId", display_name as "displayName",
                status, token_expires_at as "tokenExpiresAt", last_error as "lastError", connected_at as "connectedAt"
           from public.social_accounts where tenant_id = $1 order by provider, connected_at`,
        [ctx.tenant.id],
      );
      return rows;
    });
    return {
      providers: PROVIDER_IDS.filter((p) => p !== 'sandbox' || PROVIDERS.sandbox.available()).map(
        (p) => ({
          id: p,
          label: PROVIDERS[p].label,
          mode: PROVIDERS[p].mode,
          available: PROVIDERS[p].available(),
          status: PROVIDERS[p].status(),
          limits: PROVIDERS[p].limits,
        }),
      ),
      accounts,
    };
  }

  /** Local test channel only; real platforms connect through their OAuth once approved. */
  async connectSandbox(ctx: TenantContext) {
    if (!PROVIDERS.sandbox.available()) throw new BadRequestException('The test channel is off');
    const { rows } = await this.db.system(
      `insert into public.social_accounts (tenant_id, provider, external_account_id, display_name,
                                           access_token_enc, connected_by)
       values ($1, 'sandbox', 'sandbox-page', $2, $3, $4)
       on conflict (tenant_id, provider, external_account_id)
       do update set status = 'connected', access_token_enc = excluded.access_token_enc,
                     last_error = null, updated_at = now()
       returning id`,
      [
        ctx.tenant.id,
        `${ctx.tenant.name} (test page)`,
        encryptToken(`sandbox-${randomUUID()}`),
        ctx.userId,
      ],
    );
    await this.db.system(
      `insert into public.audit_logs (tenant_id, actor_id, action, entity, entity_id)
       values ($1, $2, 'social_account.connect', 'social_accounts', $3)`,
      [ctx.tenant.id, ctx.userId, rows[0]?.id],
    );
    return { id: rows[0]?.id as string };
  }

  async disconnect(ctx: TenantContext, id: string) {
    await this.run(ctx, async (c) => {
      const { rowCount } = await c.query(
        'delete from public.social_accounts where tenant_id = $1 and id = $2',
        [ctx.tenant.id, id],
      );
      if (!rowCount) throw new NotFoundException('Account not found');
      await c.query(
        `insert into public.audit_logs (tenant_id, actor_id, action, entity, entity_id)
         values ($1, $2, 'social_account.disconnect', 'social_accounts', $3)`,
        [ctx.tenant.id, ctx.userId, id],
      );
    });
    return { ok: true };
  }

  // ── Compose ──

  private async publicVehicle(c: PoolClient, ctx: TenantContext, vehicleId: string) {
    const { rows } = await c.query(
      `select v.id, v.status, v.model_year as "modelYear", v.make, v.model, v.variant,
              v.asking_price_pkr::text as "askingPricePkr", v.mileage_km as "mileageKm", v.fuel,
              v.transmission, v.registration_city as "registrationCity", v.summary, v.title
         from public.vehicles v where v.tenant_id = $1 and v.id = $2`,
      [ctx.tenant.id, vehicleId],
    );
    if (!rows[0]) throw new NotFoundException('Vehicle not found');
    return rows[0] as CaptionVehicle & { id: string; status: string };
  }

  private async publicImages(c: PoolClient, vehicleId: string) {
    const { rows } = await c.query(
      `select id, storage_path as path, thumb_path as "thumbPath", is_cover as "isCover" from public.vehicle_images
        where vehicle_id = $1 and kind <> 'inspection' order by is_cover desc, position`,
      [vehicleId],
    );
    return rows;
  }

  async compose(ctx: TenantContext, vehicleId: string) {
    const data = await this.run(ctx, async (c) => ({
      vehicle: await this.publicVehicle(c, ctx, vehicleId),
      images: await this.publicImages(c, vehicleId),
    }));
    const link = await this.carLink(ctx.tenant.id, vehicleId);
    const overview = await this.overview(ctx);
    return {
      vehicle: {
        id: data.vehicle.id,
        status: data.vehicle.status,
        name: `${data.vehicle.modelYear} ${data.vehicle.make} ${data.vehicle.model}`,
        askingPricePkr: data.vehicle.askingPricePkr,
      },
      link,
      images: data.images,
      targets: overview.providers.map((p) => ({
        ...p,
        connected:
          p.mode === 'manual' ||
          overview.accounts.some((a) => a.provider === p.id && a.status === 'connected'),
        caption: defaultCaption(p.id, data.vehicle, ctx.tenant.name, link),
      })),
    };
  }

  async createPost(ctx: TenantContext, dto: CreatePostDto) {
    const providers = [...new Set(dto.targets.map((t) => t.provider))];
    if (providers.length !== dto.targets.length)
      throw new BadRequestException('Each platform once per post');
    const when = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (when && when.getTime() < Date.now() - 60_000)
      throw new BadRequestException('The scheduled time is in the past');
    for (const t of dto.targets) {
      const p = PROVIDERS[t.provider];
      if (!p.available()) throw new BadRequestException(`${p.label}: ${p.status()}`);
      if (t.caption.length > p.limits.caption) {
        throw new BadRequestException(
          `${p.label} captions can be at most ${p.limits.caption} characters`,
        );
      }
    }
    const postId = randomUUID();
    const jobIds: string[] = [];
    await this.run(ctx, async (c) => {
      const v = await this.publicVehicle(c, ctx, dto.vehicleId);
      if (v.status !== 'available' && v.status !== 'reserved') {
        throw new BadRequestException('Only cars listed on the website can be shared');
      }
      const imgs = await this.publicImages(c, dto.vehicleId);
      if (!dto.imageIds.every((id) => imgs.some((i) => i.id === id))) {
        throw new BadRequestException('Choose photos of this car');
      }
      const accounts = await c.query(
        `select id, provider from public.social_accounts where tenant_id = $1 and status = 'connected'`,
        [ctx.tenant.id],
      );
      await c.query(
        'insert into public.social_posts (id, tenant_id, vehicle_id, image_ids, created_by) values ($1, $2, $3, $4, $5)',
        [postId, ctx.tenant.id, dto.vehicleId, dto.imageIds, ctx.userId],
      );
      for (const t of dto.targets) {
        const p = PROVIDERS[t.provider];
        const account = accounts.rows.find((a) => a.provider === t.provider);
        if (p.mode === 'api' && !account) throw new BadRequestException(`Connect ${p.label} first`);
        if (p.limits.images < dto.imageIds.length && p.mode === 'api') {
          throw new BadRequestException(`${p.label} takes at most ${p.limits.images} photos`);
        }
        const id = randomUUID();
        jobIds.push(id);
        await c.query(
          `insert into public.publishing_jobs (id, tenant_id, post_id, provider, account_id, caption, status,
                                               scheduled_at, next_attempt_at, created_by)
           values ($1, $2, $3, $4, $5, $6, $7, coalesce($8::timestamptz, now()), coalesce($8::timestamptz, now()), $9)`,
          [
            id,
            ctx.tenant.id,
            postId,
            t.provider,
            account?.id ?? null,
            t.caption,
            p.mode === 'manual' ? 'manual_action_required' : 'pending',
            when?.toISOString() ?? null,
            ctx.userId,
          ],
        );
        await this.log(
          c,
          ctx.tenant.id,
          id,
          when ? 'scheduled' : 'created',
          when ? { at: when.toISOString() } : {},
          ctx.userId,
        );
      }
    });
    if (!when) await this.runDue(jobIds);
    return { id: postId };
  }

  // ── Posts and jobs ──

  async listPosts(ctx: TenantContext) {
    return this.run(ctx, async (c) => {
      const { rows } = await c.query(
        `select p.id, p.created_at as "createdAt", p.vehicle_id as "vehicleId",
                concat_ws(' ', v.model_year, v.make, v.model, v.variant) as "vehicleName",
                (select i.thumb_path from public.vehicle_images i where i.id = p.image_ids[1]) as "thumbPath",
                (select json_agg(json_build_object('id', j.id, 'provider', j.provider, 'status', j.status,
                   'scheduledAt', j.scheduled_at, 'externalUrl', j.external_url) order by j.provider)
                   from public.publishing_jobs j where j.post_id = p.id) as jobs
           from public.social_posts p join public.vehicles v on v.id = p.vehicle_id
          where p.tenant_id = $1 order by p.created_at desc limit 50`,
        [ctx.tenant.id],
      );
      return rows;
    });
  }

  async getPost(ctx: TenantContext, id: string) {
    const data = await this.run(ctx, async (c) => {
      const post = await c.query(
        `select p.id, p.vehicle_id as "vehicleId", p.image_ids as "imageIds", p.created_at as "createdAt"
           from public.social_posts p where p.tenant_id = $1 and p.id = $2`,
        [ctx.tenant.id, id],
      );
      if (!post.rows[0]) throw new NotFoundException('Post not found');
      const v = await this.publicVehicle(c, ctx, post.rows[0].vehicleId);
      const images = (await this.publicImages(c, v.id)).filter((i) =>
        post.rows[0].imageIds.includes(i.id),
      );
      const jobs = await c.query(
        `select j.id, j.provider, j.status, j.caption, j.scheduled_at as "scheduledAt", j.attempts,
                j.max_attempts as "maxAttempts", j.next_attempt_at as "nextAttemptAt", j.external_id as "externalId",
                j.external_url as "externalUrl", j.published_manually as "publishedManually",
                j.last_error as "lastError", j.published_at as "publishedAt", a.display_name as "accountName",
                coalesce((select json_agg(json_build_object('event', l.event, 'detail', l.detail, 'at', l.created_at)
                            order by l.id) from public.publishing_logs l where l.job_id = j.id), '[]') as logs
           from public.publishing_jobs j left join public.social_accounts a on a.id = j.account_id
          where j.post_id = $1 order by j.provider`,
        [id],
      );
      return { ...post.rows[0], vehicle: v, images, jobs: jobs.rows };
    });
    const v = data.vehicle;
    return {
      id: data.id,
      createdAt: data.createdAt,
      vehicle: {
        id: v.id,
        status: v.status,
        name: `${v.modelYear} ${v.make} ${v.model}${v.variant ? ` ${v.variant}` : ''}`,
        price: v.askingPricePkr ? formatPKR(v.askingPricePkr) : null,
      },
      link: await this.carLink(ctx.tenant.id, v.id),
      images: data.images,
      jobs: data.jobs.map((j: Row) => ({ ...j, label: PROVIDERS[j.provider as ProviderId].label })),
    };
  }

  private async jobOr404(c: PoolClient, ctx: TenantContext, id: string) {
    const { rows } = await c.query(
      'select id, provider, status from public.publishing_jobs where tenant_id = $1 and id = $2 for update',
      [ctx.tenant.id, id],
    );
    if (!rows[0]) throw new NotFoundException('Job not found');
    return rows[0];
  }

  async retry(ctx: TenantContext, id: string) {
    await this.run(ctx, async (c) => {
      const j = await this.jobOr404(c, ctx, id);
      if (j.status !== 'failed') throw new BadRequestException('Only failed jobs can be retried');
      if (!PROVIDERS[j.provider as ProviderId].available()) {
        throw new BadRequestException(PROVIDERS[j.provider as ProviderId].status());
      }
      await c.query(
        `update public.publishing_jobs set status = 'pending', attempts = 0, next_attempt_at = now(), locked_at = null
          where id = $1`,
        [id],
      );
      await this.log(c, ctx.tenant.id, id, 'retry_requested', {}, ctx.userId);
    });
    await this.runDue([id]);
    return { ok: true };
  }

  async cancel(ctx: TenantContext, id: string) {
    await this.run(ctx, async (c) => {
      const j = await this.jobOr404(c, ctx, id);
      if (!['draft', 'pending', 'failed', 'manual_action_required'].includes(j.status)) {
        throw new BadRequestException(`A ${j.status.replace(/_/g, ' ')} job cannot be cancelled`);
      }
      await c.query(`update public.publishing_jobs set status = 'cancelled' where id = $1`, [id]);
      await this.log(c, ctx.tenant.id, id, 'cancelled', {}, ctx.userId);
    });
    return { ok: true };
  }

  /** Staff posted the OLX listing themselves and paste its URL. */
  async markPostedManually(ctx: TenantContext, id: string, url: string) {
    await this.run(ctx, async (c) => {
      const j = await this.jobOr404(c, ctx, id);
      if (j.status !== 'manual_action_required')
        throw new BadRequestException('This job is not waiting for manual posting');
      await c.query(
        `update public.publishing_jobs set status = 'published', published_manually = true, external_url = $2
          where id = $1`,
        [id, url],
      );
      await this.log(c, ctx.tenant.id, id, 'posted_manually', { url }, ctx.userId);
    });
    return { ok: true };
  }

  // ── Runner ──

  /**
   * Publishes due jobs (or the given ones). Claims with SKIP LOCKED so concurrent runners never
   * take the same job; each job runs on its own so one platform's failure cannot block another.
   */
  async runDue(onlyIds?: string[], limit = 10) {
    const stale = await this.db.system(
      `update public.publishing_jobs
          set status = 'failed', locked_at = null,
              last_error = 'Outcome unknown: the platform did not answer in time. Check the platform before retrying, to avoid a duplicate post.'
        where status = 'processing' and locked_at < now() - interval '${STALE_MINUTES} minutes'
        returning id, tenant_id`,
    );
    for (const r of stale.rows) await this.log(null, r.tenant_id, r.id, 'failed_unknown_outcome');

    const claimed = await this.db.system(
      `update public.publishing_jobs j
          set status = 'processing', locked_at = now(), attempts = j.attempts + 1
        where j.id in (
          select id from public.publishing_jobs
           where status = 'pending' and next_attempt_at <= now() and scheduled_at <= now()
             ${onlyIds ? 'and id = any($2::uuid[])' : ''}
           order by next_attempt_at limit $1
           for update skip locked)
        returning j.id, j.tenant_id as "tenantId", j.post_id as "postId", j.provider, j.account_id as "accountId",
                  j.caption, j.attempts, j.max_attempts as "maxAttempts"`,
      onlyIds ? [limit, onlyIds] : [limit],
    );
    const results = await Promise.allSettled(claimed.rows.map((j) => this.publishOne(j)));
    return {
      claimed: claimed.rows.length,
      staleFailed: stale.rows.length,
      errors: results.filter((r) => r.status === 'rejected').length,
    };
  }

  private async publishOne(j: Row) {
    const provider = PROVIDERS[j.provider as ProviderId];
    const finish = async (sql: string, params: unknown[], event: string, detail: Row) => {
      await this.db.system(sql, [j.id, ...params]);
      await this.log(null, j.tenantId, j.id, event, detail);
    };
    try {
      if (!provider.available() || !provider.publish) throw new Error(provider.status());
      const acc = await this.db.system(
        `select external_account_id as "externalId", access_token_enc as enc, status
           from public.social_accounts where id = $1`,
        [j.accountId],
      );
      if (acc.rows[0]?.status !== 'connected')
        throw new Error('The account is no longer connected');
      const post = await this.db.system(
        `select p.vehicle_id as "vehicleId", array(select i.storage_path from public.vehicle_images i
                  where i.id = any(p.image_ids) order by array_position(p.image_ids, i.id)) as paths
           from public.social_posts p where p.id = $1`,
        [j.postId],
      );
      const base = (process.env.SHOWROOM_MEDIA_URL ?? '').replace(/\/$/, '');
      const p = post.rows[0];
      if (!p) throw new Error('The post no longer exists');
      const result = await Promise.race([
        provider.publish({
          caption: j.caption,
          imageUrls: p.paths.map((path: string) => `${base}/${path}`),
          link: await this.carLink(j.tenantId, p.vehicleId),
          idempotencyKey: j.id,
          attempt: j.attempts,
          account: {
            externalId: acc.rows[0].externalId,
            accessToken: acc.rows[0].enc ? decryptToken(acc.rows[0].enc) : null,
          },
        }),
        new Promise<never>((_, rej) =>
          setTimeout(
            () => rej(new RetryableError('Timed out waiting for the platform')),
            PUBLISH_TIMEOUT_MS,
          ),
        ),
      ]);
      if (!result?.externalId) throw new Error('The platform did not return a post id');
      await finish(
        `update public.publishing_jobs set status = 'published', external_id = $2, external_url = $3,
                last_error = null, locked_at = null where id = $1`,
        [result.externalId, result.url],
        'published',
        { externalId: result.externalId, url: result.url, attempt: j.attempts },
      );
    } catch (e) {
      const error = safeError(e);
      if (e instanceof RetryableError && j.attempts < j.maxAttempts) {
        const minutes = j.attempts ** 2;
        await finish(
          `update public.publishing_jobs set status = 'pending', last_error = $2, locked_at = null,
                  next_attempt_at = now() + make_interval(mins => $3) where id = $1`,
          [error, minutes],
          'retry_scheduled',
          { error, attempt: j.attempts, inMinutes: minutes },
        );
      } else {
        await finish(
          `update public.publishing_jobs set status = 'failed', last_error = $2, locked_at = null where id = $1`,
          [error],
          'failed',
          { error, attempt: j.attempts },
        );
      }
    }
  }
}
