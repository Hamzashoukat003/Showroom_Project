// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
import { BadRequestException, ForbiddenException, NotFoundException } from './http';
import { randomUUID } from 'node:crypto';
import { CRM_ROLES, type LeadStatus, OPEN_LEAD_STATUSES } from './shared';
import type { PoolClient } from 'pg';
import { sentKeys } from './columns';
import { Db } from './db';
import { mapPgError } from './pg-errors';
import type { TenantContext } from './context';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- SQL rows are shaped by the queries
type Row = Record<string, any>;

const isManager = (ctx: TenantContext) => ctx.role === 'showroom_owner' || ctx.role === 'manager';

// ── DTOs ───────────────────────────────────────────────────────────────────

export class CustomerDto {
  name!: string;
  phone!: string;
  email?: string | null;
  city?: string | null;
  budgetMinPkr?:
    | string
    | null;
  budgetMaxPkr?:
    | string
    | null;
  preferences?: string | null;
}

export class UpdateCustomerDto {
  name?: string;
  phone?: string;
  email?: string | null;
  city?: string | null;
  budgetMinPkr?: string | null;
  budgetMaxPkr?: string | null;
  preferences?: string | null;
}

const CUSTOMER_COLUMNS: Record<keyof UpdateCustomerDto, string> = {
  name: 'name',
  phone: 'phone',
  email: 'email',
  city: 'city',
  budgetMinPkr: 'budget_min_pkr',
  budgetMaxPkr: 'budget_max_pkr',
  preferences: 'preferences',
};

export class CreateLeadDto {
  customerId?: string;
  customer?: CustomerDto;
  source!: string;
  kind?: string;
  vehicleId?: string;
  assignedTo?: string;
  note?: string;
}

export class UpdateLeadDto {
  status?: LeadStatus;
  lostReason?: string;
  assignedTo?: string | null;
  vehicleId?: string | null;
  kind?: string;
  source?: string;
}

export class ActivityDto {
  kind!: string;
  body!: string;
}

export class FollowUpDto {
  kind!: string;
  dueAt!: string;
  note?: string;
  assignedTo?: string;
}

export class CompleteFollowUpDto {
  outcome?: string;
}

export class LeadQuery {
  status?: string;
  source?: string;
  assigned?: string;
  q?: string;
  page?: number;
}

export class ReportQuery {
  from?: string;
  to?: string;
}

// ── Service ────────────────────────────────────────────────────────────────

export class CrmService {
  constructor(private readonly db: Db) {}

  /** Emails of this showroom's members, for showing assignees and authors. */
  private async emails(ctx: TenantContext, ids: (string | null | undefined)[]) {
    const list = [...new Set(ids.filter(Boolean))] as string[];
    if (!list.length) return new Map<string, string>();
    const { rows } = await this.db.system<{ id: string; email: string }>(
      `select u.id, u.email from auth.users u
         join public.memberships m on m.user_id = u.id and m.tenant_id = $1
        where u.id = any($2::uuid[])`,
      [ctx.tenant.id, list],
    );
    return new Map(rows.map((r) => [r.id, r.email]));
  }

  /** Members who can be given leads. */
  async staff(ctx: TenantContext) {
    const { rows } = await this.db.system(
      `select u.id, u.email, m.role from public.memberships m join auth.users u on u.id = m.user_id
        where m.tenant_id = $1 and m.role = any($2) order by u.email`,
      [ctx.tenant.id, CRM_ROLES],
    );
    return rows;
  }

  vehicleOptions(ctx: TenantContext) {
    return this.db.asUser(ctx.userId, async (c) => {
      const { rows } = await c.query(
        `select id, status, model_year || ' ' || make || ' ' || model || coalesce(' ' || variant, '') as name,
                asking_price_pkr::text as "askingPricePkr"
           from public.vehicles where tenant_id = $1 and status in ('draft', 'available', 'reserved')
          order by make, model, model_year desc`,
        [ctx.tenant.id],
      );
      return rows;
    });
  }

  // ── Leads ──

  async listLeads(ctx: TenantContext, q: LeadQuery) {
    const where = ['l.tenant_id = $1'];
    const params: unknown[] = [ctx.tenant.id];
    const add = (sql: string, v: unknown) => {
      params.push(v);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (q.status === 'open') add('l.status = any(?)', OPEN_LEAD_STATUSES);
    else if (q.status === 'closed') where.push(`l.status in ('converted', 'lost')`);
    else if (q.status) add('l.status = ?', q.status);
    if (q.source) add('l.source = ?', q.source);
    if (q.assigned === 'me') add('l.assigned_to = ?', ctx.userId);
    else if (q.assigned === 'unassigned') where.push('l.assigned_to is null');
    else if (q.assigned) add('l.assigned_to = ?', q.assigned);
    if (q.q) {
      const digits = q.q.replace(/\D/g, '');
      params.push(`%${q.q.replace(/[\\%_]/g, '\\$&')}%`);
      const p = `$${params.length}`;
      let phone = '';
      if (digits.length >= 4) {
        params.push(`%${digits.replace(/^0/, '')}%`);
        phone = ` or c.phone_key like $${params.length}`;
      }
      where.push(`(c.name ilike ${p}${phone})`);
    }
    const page = q.page ?? 1;
    const size = 30;
    const result = await this.db.asUser(ctx.userId, async (c) => {
      const items = await c.query(
        `select l.id, l.status, l.source, l.kind, l.assigned_to as "assignedTo",
                l.created_at as "createdAt", l.last_activity_at as "lastActivityAt",
                c.id as "customerId", c.name as "customerName", c.phone as "customerPhone",
                case when v.id is null then null
                     else v.model_year || ' ' || v.make || ' ' || v.model end as "vehicleName",
                (select min(f.due_at) from public.follow_ups f
                  where f.lead_id = l.id and f.completed_at is null) as "nextFollowUp",
                count(*) over()::int as total
           from public.leads l
           join public.customers c on c.id = l.customer_id
           left join public.vehicles v on v.id = l.vehicle_id
          where ${where.join(' and ')}
          order by l.last_activity_at desc, l.id
          limit ${size} offset ${(page - 1) * size}`,
        params,
      );
      const counts = await c.query(
        'select status, count(*)::int as n from public.leads where tenant_id = $1 group by status',
        [ctx.tenant.id],
      );
      return { items: items.rows, counts: counts.rows };
    });
    const names = await this.emails(
      ctx,
      result.items.map((r) => r.assignedTo),
    );
    return {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drops the window count
      items: result.items.map(({ total: _t, ...r }) => ({
        ...r,
        assignedEmail: r.assignedTo ? (names.get(r.assignedTo) ?? 'Former staff member') : null,
      })),
      total: result.items[0]?.total ?? 0,
      page,
      pageSize: size,
      counts: Object.fromEntries(result.counts.map((r) => [r.status, r.n])),
    };
  }

  private async leadOr404(c: PoolClient, ctx: TenantContext, id: string, lock = false) {
    const { rows } = await c.query(
      `select id, status, assigned_to as "assignedTo", customer_id as "customerId"
         from public.leads where tenant_id = $1 and id = $2${lock ? ' for update' : ''}`,
      [ctx.tenant.id, id],
    );
    if (!rows[0]) throw new NotFoundException('Lead not found');
    return rows[0] as {
      id: string;
      status: LeadStatus;
      assignedTo: string | null;
      customerId: string;
    };
  }

  async createLead(ctx: TenantContext, dto: CreateLeadDto) {
    if (!dto.customerId && !dto.customer) {
      throw new BadRequestException('Choose a customer or enter the customer’s details');
    }
    // Sales reps keep the leads they add; only managers assign to others.
    let assignee = dto.assignedTo ?? null;
    if (!isManager(ctx)) {
      if (assignee && assignee !== ctx.userId) {
        throw new ForbiddenException('Only owners and managers can assign leads to others');
      }
      assignee = ctx.userId;
    }
    try {
      return await this.db.asUser(ctx.userId, async (c) => {
        let customerId = dto.customerId ?? null;
        let existingCustomer = false;
        if (customerId) {
          const { rowCount } = await c.query(
            'select 1 from public.customers where tenant_id = $1 and id = $2',
            [ctx.tenant.id, customerId],
          );
          if (!rowCount) throw new NotFoundException('Customer not found');
          existingCustomer = true;
        } else if (dto.customer) {
          const found = await c.query('select private.customer_id_by_phone($1, $2) as id', [
            ctx.tenant.id,
            dto.customer.phone,
          ]);
          customerId = found.rows[0]?.id ?? null;
          existingCustomer = Boolean(customerId);
          if (!customerId) {
            // Id made here: a rep cannot read the new customer back (RETURNING) until the
            // lead below links it to them.
            const k = dto.customer;
            customerId = randomUUID();
            await c.query(
              `insert into public.customers (id, tenant_id, name, phone, email, city, budget_min_pkr,
                                             budget_max_pkr, preferences, source, created_by)
               values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
              [
                customerId,
                ctx.tenant.id,
                k.name,
                k.phone,
                k.email ?? null,
                k.city ?? null,
                k.budgetMinPkr ?? null,
                k.budgetMaxPkr ?? null,
                k.preferences ?? null,
                dto.source,
                ctx.userId,
              ],
            );
          }
        }
        const { rows } = await c.query(
          `insert into public.leads (tenant_id, customer_id, vehicle_id, source, kind, assigned_to, created_by)
           values ($1, $2, $3, $4, $5, $6, $7) returning id`,
          [
            ctx.tenant.id,
            customerId,
            dto.vehicleId ?? null,
            dto.source,
            dto.kind ?? 'buy',
            assignee,
            ctx.userId,
          ],
        );
        if (dto.note) {
          await c.query(
            `insert into public.lead_activities (tenant_id, lead_id, kind, body, actor_id)
             values ($1, $2, 'note', $3, $4)`,
            [ctx.tenant.id, rows[0].id, dto.note, ctx.userId],
          );
        }
        return { id: rows[0].id as string, customerId, existingCustomer };
      });
    } catch (e) {
      mapPgError(e);
    }
  }

  async getLead(ctx: TenantContext, id: string) {
    const data = await this.db.asUser(ctx.userId, async (c) => {
      const lead = await c.query(
        `select l.id, l.status, l.source, l.kind, l.assigned_to as "assignedTo", l.lost_reason as "lostReason",
                l.created_at as "createdAt", l.closed_at as "closedAt", l.last_activity_at as "lastActivityAt",
                l.inquiry_id as "inquiryId",
                json_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'email', c.email,
                  'city', c.city, 'budgetMinPkr', c.budget_min_pkr::text, 'budgetMaxPkr', c.budget_max_pkr::text,
                  'preferences', c.preferences, 'source', c.source, 'createdAt', c.created_at) as customer,
                case when v.id is null then null else json_build_object('id', v.id, 'status', v.status,
                  'name', v.model_year || ' ' || v.make || ' ' || v.model || coalesce(' ' || v.variant, ''),
                  'askingPricePkr', v.asking_price_pkr::text) end as vehicle
           from public.leads l
           join public.customers c on c.id = l.customer_id
           left join public.vehicles v on v.id = l.vehicle_id
          where l.tenant_id = $1 and l.id = $2`,
        [ctx.tenant.id, id],
      );
      if (!lead.rows[0]) throw new NotFoundException('Lead not found');
      const [activities, followUps, others] = await Promise.all([
        c.query(
          `select id::text, kind, body, meta, actor_id as "actorId", created_at as "createdAt"
             from public.lead_activities where lead_id = $1 order by created_at desc, id desc`,
          [id],
        ),
        c.query(
          `select id, kind, due_at as "dueAt", note, assigned_to as "assignedTo",
                  completed_at as "completedAt", completed_by as "completedBy", outcome
             from public.follow_ups where lead_id = $1
            order by completed_at is not null, due_at`,
          [id],
        ),
        c.query(
          `select id, status, source, created_at as "createdAt" from public.leads
            where customer_id = $1 and id <> $2 order by created_at desc`,
          [lead.rows[0].customer.id, id],
        ),
      ]);
      return {
        ...lead.rows[0],
        activities: activities.rows as Row[],
        followUps: followUps.rows as Row[],
        otherLeads: others.rows,
      };
    });
    const names = await this.emails(ctx, [
      data.assignedTo,
      ...data.activities.flatMap((a: Row) =>
        a.kind === 'assignment' ? [a.actorId, a.meta?.from, a.meta?.to] : [a.actorId],
      ),
      ...data.followUps.flatMap((f: Row) => [f.assignedTo, f.completedBy]),
    ]);
    const who = (uid: string | null | undefined) =>
      uid ? (names.get(uid) ?? 'Former staff member') : null;
    return {
      ...data,
      assignedEmail: who(data.assignedTo),
      activities: data.activities.map((a: Row) => ({
        ...a,
        actor: who(a.actorId),
        ...(a.kind === 'assignment'
          ? { meta: { from: who(a.meta.from), to: who(a.meta.to) } }
          : {}),
      })),
      followUps: data.followUps.map((f: Row) => ({
        ...f,
        assignedEmail: who(f.assignedTo),
        completedByEmail: who(f.completedBy),
      })),
    };
  }

  async updateLead(ctx: TenantContext, id: string, dto: UpdateLeadDto) {
    if (dto.status === 'lost' && !dto.lostReason) {
      throw new BadRequestException('Give a reason when marking a lead as lost');
    }
    if (dto.assignedTo !== undefined && !isManager(ctx) && dto.assignedTo !== ctx.userId) {
      throw new ForbiddenException('Only owners and managers can assign leads to others');
    }
    const sets: string[] = [];
    const params: unknown[] = [ctx.tenant.id, id];
    const set = (col: string, v: unknown) => {
      params.push(v);
      sets.push(`${col} = $${params.length}`);
    };
    if (dto.status) set('status', dto.status);
    if (dto.status === 'lost') set('lost_reason', dto.lostReason);
    if (dto.assignedTo !== undefined) set('assigned_to', dto.assignedTo);
    if (dto.vehicleId !== undefined) set('vehicle_id', dto.vehicleId);
    if (dto.kind) set('kind', dto.kind);
    if (dto.source) set('source', dto.source);
    if (!sets.length) throw new BadRequestException('Nothing to update');
    try {
      await this.db.asUser(ctx.userId, async (c) => {
        const lead = await this.leadOr404(c, ctx, id, true);
        // A rep may claim an unassigned lead but not edit it otherwise until it is theirs.
        if (!isManager(ctx) && lead.assignedTo === null && dto.assignedTo !== ctx.userId) {
          throw new ForbiddenException('Claim this lead before changing it');
        }
        const { rowCount } = await c.query(
          `update public.leads set ${sets.join(', ')} where tenant_id = $1 and id = $2`,
          params,
        );
        if (!rowCount) throw new ForbiddenException();
      });
    } catch (e) {
      mapPgError(e);
    }
    return this.getLead(ctx, id);
  }

  async addActivity(ctx: TenantContext, id: string, dto: ActivityDto) {
    try {
      await this.db.asUser(ctx.userId, async (c) => {
        await this.leadOr404(c, ctx, id);
        await c.query(
          `insert into public.lead_activities (tenant_id, lead_id, kind, body, actor_id)
           values ($1, $2, $3, $4, $5)`,
          [ctx.tenant.id, id, dto.kind, dto.body, ctx.userId],
        );
      });
    } catch (e) {
      mapPgError(e);
    }
    return { ok: true };
  }

  async addFollowUp(ctx: TenantContext, id: string, dto: FollowUpDto) {
    if (dto.assignedTo && dto.assignedTo !== ctx.userId && !isManager(ctx)) {
      throw new ForbiddenException('Only owners and managers can schedule for others');
    }
    try {
      return await this.db.asUser(ctx.userId, async (c) => {
        const lead = await this.leadOr404(c, ctx, id, true);
        if (lead.status === 'converted' || lead.status === 'lost') {
          throw new BadRequestException('Reopen the lead before scheduling a follow-up');
        }
        const { rows } = await c.query(
          `insert into public.follow_ups (tenant_id, lead_id, kind, due_at, note, assigned_to, created_by)
           values ($1, $2, $3, $4, $5, $6, $7) returning id`,
          [
            ctx.tenant.id,
            id,
            dto.kind,
            dto.dueAt,
            dto.note ?? null,
            dto.assignedTo ?? lead.assignedTo ?? ctx.userId,
            ctx.userId,
          ],
        );
        // Booking a showroom visit moves an early-stage lead to "Visit scheduled".
        if (
          dto.kind === 'visit' &&
          ['new', 'contacted', 'interested', 'negotiation'].includes(lead.status)
        ) {
          await c.query(`update public.leads set status = 'visit_scheduled' where id = $1`, [id]);
        }
        return { id: rows[0].id as string };
      });
    } catch (e) {
      mapPgError(e);
    }
  }

  async completeFollowUp(ctx: TenantContext, followUpId: string, dto: CompleteFollowUpDto) {
    try {
      await this.db.asUser(ctx.userId, async (c) => {
        const { rows } = await c.query(
          `update public.follow_ups set completed_at = now(), completed_by = $3, outcome = $4
            where tenant_id = $1 and id = $2 and completed_at is null
            returning lead_id, kind, note`,
          [ctx.tenant.id, followUpId, ctx.userId, dto.outcome ?? null],
        );
        if (!rows[0]) throw new NotFoundException('Follow-up not found or already done');
        await c.query(
          `insert into public.lead_activities (tenant_id, lead_id, kind, body, meta, actor_id)
           values ($1, $2, 'follow_up', $3, $4, $5)`,
          [
            ctx.tenant.id,
            rows[0].lead_id,
            dto.outcome ?? null,
            JSON.stringify({ followUpKind: rows[0].kind, note: rows[0].note }),
            ctx.userId,
          ],
        );
      });
    } catch (e) {
      mapPgError(e);
    }
    return { ok: true };
  }

  /** Open follow-ups due within the next 7 days (and all overdue). */
  async agenda(ctx: TenantContext, scope: 'mine' | 'all') {
    const all = scope === 'all' && isManager(ctx);
    const rows = await this.db.asUser(ctx.userId, async (c) => {
      const r = await c.query(
        `select f.id, f.kind, f.due_at as "dueAt", f.note, f.assigned_to as "assignedTo",
                l.id as "leadId", l.status as "leadStatus", c.name as "customerName", c.phone as "customerPhone",
                case when v.id is null then null
                     else v.model_year || ' ' || v.make || ' ' || v.model end as "vehicleName"
           from public.follow_ups f
           join public.leads l on l.id = f.lead_id
           join public.customers c on c.id = l.customer_id
           left join public.vehicles v on v.id = l.vehicle_id
          where f.tenant_id = $1 and f.completed_at is null and f.due_at < now() + interval '7 days'
            ${all ? '' : 'and f.assigned_to = $2'}
          order by f.due_at`,
        all ? [ctx.tenant.id] : [ctx.tenant.id, ctx.userId],
      );
      return r.rows;
    });
    const names = await this.emails(
      ctx,
      rows.map((r) => r.assignedTo),
    );
    return rows.map((r) => ({
      ...r,
      assignedEmail: r.assignedTo ? names.get(r.assignedTo) : null,
    }));
  }

  // ── Customers ──

  listCustomers(ctx: TenantContext, q: string | undefined, page = 1) {
    const params: unknown[] = [ctx.tenant.id];
    let filter = '';
    if (q) {
      params.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
      const digits = q.replace(/\D/g, '').replace(/^0/, '');
      params.push(digits.length >= 4 ? `%${digits}%` : 'no-phone-match');
      filter = 'and (c.name ilike $2 or c.email ilike $2 or c.phone_key like $3)';
    }
    return this.db.asUser(ctx.userId, async (c) => {
      const { rows } = await c.query(
        `select c.id, c.name, c.phone, c.email, c.city, c.source, c.created_at as "createdAt",
                (select count(*)::int from public.leads l where l.customer_id = c.id) as leads,
                (select count(*)::int from public.leads l where l.customer_id = c.id
                  and l.status not in ('converted', 'lost')) as "openLeads",
                (select max(l.last_activity_at) from public.leads l where l.customer_id = c.id) as "lastActivityAt",
                count(*) over()::int as total
           from public.customers c
          where c.tenant_id = $1 ${filter}
          order by "lastActivityAt" desc nulls last, c.id
          limit 30 offset ${(page - 1) * 30}`,
        params,
      );
      return {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drops the window count
        items: rows.map(({ total: _t, ...r }) => r),
        total: rows[0]?.total ?? 0,
        page,
        pageSize: 30,
      };
    });
  }

  async getCustomer(ctx: TenantContext, id: string) {
    return this.db.asUser(ctx.userId, async (c) => {
      const { rows } = await c.query(
        `select id, name, phone, email, city, budget_min_pkr::text as "budgetMinPkr",
                budget_max_pkr::text as "budgetMaxPkr", preferences, source, created_at as "createdAt"
           from public.customers where tenant_id = $1 and id = $2`,
        [ctx.tenant.id, id],
      );
      if (!rows[0]) throw new NotFoundException('Customer not found');
      const leads = await c.query(
        `select l.id, l.status, l.source, l.kind, l.created_at as "createdAt",
                l.last_activity_at as "lastActivityAt",
                case when v.id is null then null
                     else v.model_year || ' ' || v.make || ' ' || v.model end as "vehicleName"
           from public.leads l left join public.vehicles v on v.id = l.vehicle_id
          where l.customer_id = $1 order by l.created_at desc`,
        [id],
      );
      return { ...rows[0], leads: leads.rows };
    });
  }

  async updateCustomer(ctx: TenantContext, id: string, dto: UpdateCustomerDto) {
    const keys = sentKeys(dto, CUSTOMER_COLUMNS);
    if (!keys.length) throw new BadRequestException('Nothing to update');
    try {
      await this.db.asUser(ctx.userId, async (c) => {
        const { rowCount } = await c.query(
          `update public.customers
              set ${keys.map((k, i) => `${CUSTOMER_COLUMNS[k]} = $${i + 3}`).join(', ')}, updated_at = now()
            where tenant_id = $1 and id = $2`,
          [ctx.tenant.id, id, ...keys.map((k) => dto[k])],
        );
        if (!rowCount) throw new NotFoundException('Customer not found');
      });
    } catch (e) {
      const err = e as { code?: string };
      if (err.code === '23505') {
        throw new BadRequestException('Another customer already has this phone number');
      }
      mapPgError(e);
    }
    return this.getCustomer(ctx, id);
  }

  // ── Report ──

  async report(ctx: TenantContext, q: ReportQuery) {
    const to = q.to ?? new Date().toISOString().slice(0, 10);
    const from = q.from ?? new Date(Date.now() - 29 * 86400_000).toISOString().slice(0, 10);
    if (from > to) throw new BadRequestException('"from" must be before "to"');
    // Period boundaries in Pakistan time.
    const range = [ctx.tenant.id, `${from}T00:00:00+05:00`, `${to}T23:59:59.999+05:00`];
    const data = await this.db.asUser(ctx.userId, async (c) => {
      const pipeline = await c.query(
        `select status, count(*)::int as n from public.leads
          where tenant_id = $1 and status = any($2) group by status`,
        [ctx.tenant.id, OPEN_LEAD_STATUSES],
      );
      const bySource = await c.query(
        `select source, count(*)::int as created,
                count(*) filter (where status = 'converted')::int as converted,
                count(*) filter (where status = 'lost')::int as lost
           from public.leads where tenant_id = $1 and created_at between $2 and $3
          group by source order by created desc`,
        range,
      );
      const byPerson = await c.query(
        `select assigned_to as "userId",
                count(*) filter (where status = any($4))::int as open,
                count(*) filter (where status = 'converted' and closed_at between $2 and $3)::int as converted,
                count(*) filter (where status = 'lost' and closed_at between $2 and $3)::int as lost
           from public.leads where tenant_id = $1
          group by assigned_to`,
        [...range, OPEN_LEAD_STATUSES],
      );
      const totals = await c.query(
        `select count(*) filter (where created_at between $2 and $3)::int as created,
                count(*) filter (where status = 'converted' and closed_at between $2 and $3)::int as converted,
                count(*) filter (where status = 'lost' and closed_at between $2 and $3)::int as lost,
                round(avg(extract(epoch from closed_at - created_at) / 86400)
                  filter (where status = 'converted' and closed_at between $2 and $3))::int as "avgDaysToConvert"
           from public.leads where tenant_id = $1`,
        range,
      );
      const lostReasons = await c.query(
        `select lost_reason as reason, count(*)::int as n from public.leads
          where tenant_id = $1 and status = 'lost' and closed_at between $2 and $3
          group by lost_reason order by n desc limit 5`,
        range,
      );
      return { pipeline, bySource, byPerson, totals, lostReasons };
    });
    const names = await this.emails(
      ctx,
      data.byPerson.rows.map((r) => r.userId),
    );
    const rate = (conv: number, lost: number) =>
      conv + lost === 0 ? null : Math.round((conv * 1000) / (conv + lost)) / 10;
    const t = data.totals.rows[0];
    return {
      from,
      to,
      totals: { ...t, conversionRate: rate(t.converted, t.lost) },
      pipeline: Object.fromEntries(data.pipeline.rows.map((r) => [r.status, r.n])),
      bySource: data.bySource.rows.map((r) => ({
        ...r,
        conversionRate: rate(r.converted, r.lost),
      })),
      byPerson: data.byPerson.rows.map((r) => ({
        ...r,
        email: r.userId ? (names.get(r.userId) ?? 'Former staff member') : null,
        conversionRate: rate(r.converted, r.lost),
      })),
      lostReasons: data.lostReasons.rows,
    };
  }
}

// ── Controller ─────────────────────────────────────────────────────────────

