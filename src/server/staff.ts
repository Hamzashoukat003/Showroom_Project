// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
import { BadRequestException, NotFoundException, ServiceUnavailableException } from './http';
// Staff management: owners add, re-role and remove their showroom's staff.
import { randomBytes } from 'node:crypto';
import { ROLES, type Role } from './shared';
import { hashPassword, localAuthEnabled } from './local-auth';
import { Db } from './db';
import { mapPgError } from './pg-errors';
import type { TenantContext } from './context';

/** Roles an owner can give inside a showroom (never the platform's super_admin). */
export const STAFF_ROLES = ROLES.filter((r) => r !== 'super_admin') as Exclude<
  Role,
  'super_admin'
>[];

export class AddStaffDto {
  email!: string;
  role!: Role;
}

export class ChangeRoleDto {
  role!: Role;
}

/** How a new person's login is created. */
export interface AccountProvider {
  /** Creates the login; returns the user id and, for local logins only, a one-time password. */
  create(
    email: string,
    tenantId: string,
  ): Promise<{ userId: string; tempPassword?: string; invited: boolean }>;
}

/**
 * Supabase Auth admin invite: Supabase emails the person a link to set their password.
 * `redirectTo` is the showroom's own /auth/confirm address (must be in Supabase's allow-list).
 */
export function supabaseInviteRequest(email: string, env = process.env, redirectTo?: string) {
  const base = (env.SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!base.startsWith('https://') || key.length < 20) return null;
  const qs = redirectTo ? `?${new URLSearchParams({ redirect_to: redirectTo })}` : '';
  return {
    url: `${base}/auth/v1/invite${qs}`,
    init: {
      method: 'POST',
      headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    } satisfies RequestInit,
  };
}

export class StaffService {
  constructor(private readonly db: Db) {}

  private async provider(): Promise<AccountProvider> {
    if (localAuthEnabled()) {
      return {
        create: async (email) => {
          // Readable, 12 chars: enough for a one-time password the person changes.
          const tempPassword = randomBytes(9).toString('base64url');
          const { rows } = await this.db.system<{ id: string }>(
            `insert into auth.users (email, encrypted_password) values (lower($1), $2) returning id`,
            [email, await hashPassword(tempPassword)],
          );
          return { userId: rows[0]?.id as string, tempPassword, invited: false };
        },
      };
    }
    return {
      create: async (email) => {
        const req = supabaseInviteRequest(email, process.env, await this.confirmUrl());
        if (!req) {
          throw new ServiceUnavailableException(
            'Adding new people needs Supabase Auth to be configured. Ask whoever set up the website.',
          );
        }
        const res = await fetch(req.url, { ...req.init, signal: AbortSignal.timeout(15_000) });
        const body = (await res.json().catch(() => null)) as { id?: string } | null;
        if (!res.ok || !body?.id) {
          throw new ServiceUnavailableException(
            'The invitation could not be sent. Try again later.',
          );
        }
        return { userId: body.id, invited: true };
      },
    };
  }

  /** Where the invite link lands: this website's /auth/confirm (must be in Supabase's redirect allow-list). */
  private async confirmUrl(): Promise<string | undefined> {
    return `${(process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')).replace(/\/$/, '')}/auth/confirm`;
  }

  async list(ctx: TenantContext) {
    const { rows } = await this.db.system(
      `select m.user_id as "userId", u.email, m.role, m.created_at as "addedAt"
         from public.memberships m join auth.users u on u.id = m.user_id
        where m.tenant_id = $1
        order by (m.role = 'showroom_owner') desc, m.role, u.email`,
      [ctx.tenant.id],
    );
    const limit = await this.db.system<{ max: number | null }>(
      `select p.max_staff as max from public.subscriptions s join public.plans p on p.id = s.plan_id
        where s.tenant_id = $1 and s.status <> 'cancelled'`,
      [ctx.tenant.id],
    );
    return { staff: rows, limit: limit.rows[0]?.max ?? null, you: ctx.userId };
  }

  async add(ctx: TenantContext, dto: AddStaffDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.db.system<{ id: string }>(
      'select id from auth.users where lower(email) = $1',
      [email],
    );
    let userId = existing.rows[0]?.id;
    if (userId) {
      const member = await this.db.system(
        'select 1 from public.memberships where tenant_id = $1 and user_id = $2',
        [ctx.tenant.id, userId],
      );
      if (member.rowCount) throw new BadRequestException(`${email} is already on your staff`);
    }
    // Check the plan limit before creating a login nobody can use.
    await this.assertRoom(ctx);

    let created: Awaited<ReturnType<AccountProvider['create']>> | null = null;
    if (!userId) {
      created = await (await this.provider()).create(email, ctx.tenant.id);
      userId = created.userId;
    }
    try {
      await this.db.asUser(ctx.userId, async (c) => {
        await c.query(
          'insert into public.memberships (tenant_id, user_id, role) values ($1, $2, $3)',
          [ctx.tenant.id, userId, dto.role],
        );
        await this.audit(c, ctx, 'staff_added', userId as string, { email, role: dto.role });
      });
    } catch (e) {
      mapPgError(e);
    }
    return {
      userId,
      email,
      role: dto.role,
      newAccount: !!created,
      invited: created?.invited ?? false,
      tempPassword: created?.tempPassword,
    };
  }

  async changeRole(ctx: TenantContext, userId: string, dto: ChangeRoleDto) {
    try {
      return await this.db.asUser(ctx.userId, async (c) => {
        const before = await c.query(
          'select role from public.memberships where tenant_id = $1 and user_id = $2 for update',
          [ctx.tenant.id, userId],
        );
        if (!before.rows[0]) throw new NotFoundException('Not on your staff');
        await c.query(
          'update public.memberships set role = $3 where tenant_id = $1 and user_id = $2',
          [ctx.tenant.id, userId, dto.role],
        );
        await this.audit(c, ctx, 'staff_role_changed', userId, {
          from: before.rows[0].role,
          to: dto.role,
        });
        return { userId, role: dto.role };
      });
    } catch (e) {
      mapPgError(e);
    }
  }

  async remove(ctx: TenantContext, userId: string) {
    try {
      await this.db.asUser(ctx.userId, async (c) => {
        const { rows } = await c.query(
          'delete from public.memberships where tenant_id = $1 and user_id = $2 returning role',
          [ctx.tenant.id, userId],
        );
        if (!rows[0]) throw new NotFoundException('Not on your staff');
        await this.audit(c, ctx, 'staff_removed', userId, { role: rows[0].role });
      });
    } catch (e) {
      mapPgError(e);
    }
  }

  private async assertRoom(ctx: TenantContext) {
    const { rows } = await this.db.system<{ max: number | null; used: number }>(
      `select p.max_staff as max,
              (select count(*)::int from public.memberships m where m.tenant_id = s.tenant_id) as used
         from public.subscriptions s join public.plans p on p.id = s.plan_id
        where s.tenant_id = $1 and s.status <> 'cancelled'`,
      [ctx.tenant.id],
    );
    const r = rows[0];
    if (r && r.max != null && r.used >= r.max) {
      throw new BadRequestException(
        `Your plan allows ${r.max} staff accounts. Remove someone or upgrade the plan first.`,
      );
    }
  }

  private audit(
    c: { query: (q: string, p: unknown[]) => Promise<unknown> },
    ctx: TenantContext,
    action: string,
    userId: string,
    after: Record<string, unknown>,
  ) {
    return c.query(
      `insert into public.audit_logs (tenant_id, actor_id, action, entity, entity_id, after)
       values ($1, $2, $3, 'membership', $4, $5)`,
      [ctx.tenant.id, ctx.userId, action, userId, JSON.stringify(after)],
    );
  }
}

