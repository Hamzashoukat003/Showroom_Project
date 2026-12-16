// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
import { BadRequestException, ConflictException, NotFoundException } from './http';
import {
  BODY_PANEL_CODES,
  CHECK_RESULTS,
  MECHANICAL_CODES,
  PANEL_CONDITIONS,
} from './shared';
import type { PoolClient } from 'pg';
import { Db } from './db';
import { mapPgError } from './pg-errors';
import type { TenantContext } from './context';
import { audit, vehicleOr404 } from './vehicles';


type Entry = { value?: string; notes?: string | null };

export class SaveInspectionDto {
  panels?: Record<string, Entry>;
  checks?: Record<string, Entry>;
  notes?: string | null;
  publicSummary?: string | null;
}

function validEntries(
  map: Record<string, Entry> | undefined,
  codes: readonly string[],
  values: readonly string[],
  what: string,
) {
  for (const [k, e] of Object.entries(map ?? {})) {
    if (!codes.includes(k)) throw new BadRequestException(`Unknown ${what}: ${k}`);
    if (typeof e !== 'object' || e === null) throw new BadRequestException(`${what} ${k}: invalid`);
    if (e.value !== undefined && !values.includes(e.value)) {
      throw new BadRequestException(`${what} ${k}: invalid value`);
    }
    if (e.notes != null && (typeof e.notes !== 'string' || e.notes.length > 300)) {
      throw new BadRequestException(`${what} ${k}: notes must be text up to 300 characters`);
    }
  }
}

async function load(c: PoolClient, inspectionId: string) {
  const [i, p, m] = await Promise.all([
    c.query(
      `select vi.id, vi.status, vi.notes, vi.public_summary as "publicSummary",
              vi.created_at as "createdAt", vi.updated_at as "updatedAt", vi.approved_at as "approvedAt",
              vi.inspected_by as "inspectedBy", vi.approved_by as "approvedBy"
         from public.vehicle_inspections vi
        where vi.id = $1`,
      [inspectionId],
    ),
    c.query(
      'select panel, condition as value, notes from public.vehicle_body_panels where inspection_id = $1',
      [inspectionId],
    ),
    c.query(
      'select item, result as value, notes from public.vehicle_mechanical_checks where inspection_id = $1',
      [inspectionId],
    ),
  ]);
  return {
    ...i.rows[0],
    panels: Object.fromEntries(p.rows.map((r) => [r.panel, { value: r.value, notes: r.notes }])),
    checks: Object.fromEntries(m.rows.map((r) => [r.item, { value: r.value, notes: r.notes }])),
  };
}

export class InspectionService {
  constructor(private readonly db: Db) {}

  /** Replaces inspector/approver ids with emails (members of this showroom only). */
  private async named<T extends { inspectedBy?: string | null; approvedBy?: string | null }>(
    ctx: TenantContext,
    r: T,
  ): Promise<T> {
    const ids = [r.inspectedBy, r.approvedBy].filter(Boolean);
    if (!ids.length) return r;
    // auth.users is not readable by signed-in users; trusted lookup limited to this tenant's members.
    const { rows } = await this.db.system<{ id: string; email: string }>(
      `select u.id, u.email from auth.users u
         join public.memberships m on m.user_id = u.id and m.tenant_id = $1
        where u.id = any($2::uuid[])`,
      [ctx.tenant.id, ids],
    );
    const email = new Map(rows.map((x) => [x.id, x.email]));
    return {
      ...r,
      inspectedBy: r.inspectedBy ? (email.get(r.inspectedBy) ?? 'Former staff member') : null,
      approvedBy: r.approvedBy ? (email.get(r.approvedBy) ?? 'Former staff member') : null,
    };
  }

  /** Open draft (if any) or the latest approved round, plus the round history. */
  async get(ctx: TenantContext, vehicleId: string) {
    const r = await this.db.asUser(ctx.userId, async (c) => {
      await vehicleOr404(c, ctx, vehicleId);
      const rounds = await c.query(
        `select id, status, approved_at as "approvedAt", created_at as "createdAt"
           from public.vehicle_inspections where tenant_id = $1 and vehicle_id = $2
          order by (status = 'draft') desc, approved_at desc nulls last`,
        [ctx.tenant.id, vehicleId],
      );
      const photos = await c.query(
        `select id, storage_path as "path", thumb_path as "thumbPath", panel
           from public.vehicle_images where vehicle_id = $1 and kind = 'inspection'
          order by position, created_at`,
        [vehicleId],
      );
      return {
        current: rounds.rows[0] ? await load(c, rounds.rows[0].id) : null,
        history: rounds.rows,
        photos: photos.rows,
      };
    });
    return { ...r, current: r.current ? await this.named(ctx, r.current) : null };
  }

  /** New draft round, pre-filled from the last approved round so re-inspections are quick. */
  async start(ctx: TenantContext, vehicleId: string) {
    try {
      return await this.db
        .asUser(ctx.userId, async (c) => {
          await vehicleOr404(c, ctx, vehicleId);
          const { rows } = await c.query(
            `insert into public.vehicle_inspections (tenant_id, vehicle_id, inspected_by)
           values ($1, $2, $3) returning id`,
            [ctx.tenant.id, vehicleId, ctx.userId],
          );
          const id = rows[0].id;
          const prev = await c.query(
            `select id from public.vehicle_inspections where vehicle_id = $1 and status = 'approved'
            order by approved_at desc limit 1`,
            [vehicleId],
          );
          const from = prev.rows[0]?.id ?? null;
          await c.query(
            `insert into public.vehicle_body_panels (tenant_id, inspection_id, panel, condition)
           select $1, $2, p, coalesce((select condition from public.vehicle_body_panels
                                        where inspection_id = $3 and panel = p), 'not_inspected')
             from unnest($4::text[]) p`,
            [ctx.tenant.id, id, from, BODY_PANEL_CODES],
          );
          await c.query(
            `insert into public.vehicle_mechanical_checks (tenant_id, inspection_id, item, result)
           select $1, $2, m, coalesce((select result from public.vehicle_mechanical_checks
                                        where inspection_id = $3 and item = m), 'not_inspected')
             from unnest($4::text[]) m`,
            [ctx.tenant.id, id, from, MECHANICAL_CODES],
          );
          await audit(c, ctx, 'start_inspection', 'vehicle', vehicleId, null, { inspectionId: id });
          return load(c, id);
        })
        .then((r) => this.named(ctx, r));
    } catch (e) {
      const err = e as { code?: string; constraint?: string };
      if (err.code === '23505') throw new ConflictException('An inspection draft is already open');
      mapPgError(e);
    }
  }

  private async draftId(c: PoolClient, ctx: TenantContext, vehicleId: string) {
    const { rows } = await c.query(
      `select id from public.vehicle_inspections
        where tenant_id = $1 and vehicle_id = $2 and status = 'draft' for update`,
      [ctx.tenant.id, vehicleId],
    );
    if (!rows[0]) throw new NotFoundException('No open inspection draft. Start a new inspection.');
    return rows[0].id as string;
  }

  async save(ctx: TenantContext, vehicleId: string, dto: SaveInspectionDto) {
    validEntries(dto.panels, BODY_PANEL_CODES, Object.keys(PANEL_CONDITIONS), 'panel');
    validEntries(dto.checks, MECHANICAL_CODES, Object.keys(CHECK_RESULTS), 'check');
    try {
      return await this.db
        .asUser(ctx.userId, async (c) => {
          await vehicleOr404(c, ctx, vehicleId);
          const id = await this.draftId(c, ctx, vehicleId);
          for (const [panel, e] of Object.entries(dto.panels ?? {})) {
            await c.query(
              `update public.vehicle_body_panels
                set condition = coalesce($3, condition),
                    notes = case when $4 then $5 else notes end
              where inspection_id = $1 and panel = $2`,
              [id, panel, e.value ?? null, e.notes !== undefined, e.notes || null],
            );
          }
          for (const [item, e] of Object.entries(dto.checks ?? {})) {
            await c.query(
              `update public.vehicle_mechanical_checks
                set result = coalesce($3, result),
                    notes = case when $4 then $5 else notes end
              where inspection_id = $1 and item = $2`,
              [id, item, e.value ?? null, e.notes !== undefined, e.notes || null],
            );
          }
          await c.query(
            `update public.vehicle_inspections
              set notes = case when $2 then $3 else notes end,
                  public_summary = case when $4 then $5 else public_summary end,
                  updated_at = now()
            where id = $1`,
            [
              id,
              dto.notes !== undefined,
              dto.notes || null,
              dto.publicSummary !== undefined,
              dto.publicSummary || null,
            ],
          );
          return load(c, id);
        })
        .then((r) => this.named(ctx, r));
    } catch (e) {
      mapPgError(e);
    }
  }

  /** Freezes the round; the website then shows it. */
  async approve(ctx: TenantContext, vehicleId: string) {
    try {
      return await this.db
        .asUser(ctx.userId, async (c) => {
          await vehicleOr404(c, ctx, vehicleId);
          const id = await this.draftId(c, ctx, vehicleId);
          const { rows } = await c.query(
            `select (select count(*) from public.vehicle_body_panels
                    where inspection_id = $1 and condition <> 'not_inspected')::int as panels,
                  (select count(*) from public.vehicle_mechanical_checks
                    where inspection_id = $1 and result <> 'not_inspected')::int as checks`,
            [id],
          );
          if (rows[0].panels + rows[0].checks === 0) {
            throw new BadRequestException('Record at least one panel or check before approving');
          }
          await c.query(
            `update public.vehicle_inspections
              set status = 'approved', approved_by = $2, approved_at = now(), updated_at = now()
            where id = $1`,
            [id, ctx.userId],
          );
          const result = await load(c, id);
          await audit(c, ctx, 'approve_inspection', 'vehicle', vehicleId, null, {
            inspectionId: id,
            panels: result.panels,
            checks: result.checks,
          });
          return result;
        })
        .then((r) => this.named(ctx, r));
    } catch (e) {
      mapPgError(e);
    }
  }

  async discard(ctx: TenantContext, vehicleId: string) {
    await this.db.asUser(ctx.userId, async (c) => {
      await vehicleOr404(c, ctx, vehicleId);
      const id = await this.draftId(c, ctx, vehicleId);
      await c.query('delete from public.vehicle_inspections where id = $1', [id]);
      await audit(c, ctx, 'discard_inspection', 'vehicle', vehicleId, { inspectionId: id }, null);
    });
  }
}

