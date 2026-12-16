// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
import { BadRequestException, NotFoundException } from './http';
import { randomUUID } from 'node:crypto';
import { FINANCE_ROLES, type Role } from './shared';
import type { PoolClient } from 'pg';
import { Db } from './db';
import { mapPgError } from './pg-errors';
import type { TenantContext } from './context';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- SQL rows are shaped by the queries
type Row = Record<string, any>;

const isFinance = (ctx: TenantContext) => FINANCE_ROLES.includes(ctx.role as Role);
const VEHICLE_NAME = `v.model_year || ' ' || v.make || ' ' || v.model || coalesce(' ' || v.variant, '')`;
/** Recorded (non-voided) expenses on vehicle v. */
const EXPENSES = `coalesce((select sum(e.amount_pkr) from public.vehicle_expenses e
                            where e.vehicle_id = v.id and e.voided_at is null), 0)`;

// ── DTOs ───────────────────────────────────────────────────────────────────

export class BuyerDto {
  name!: string;
  phone!: string;
}

export class CreateSaleDto {
  vehicleId!: string;
  leadId?: string;
  customerId?: string;
  buyer?: BuyerDto;
  salespersonId?: string;
  salePricePkr!: string;
  saleDate?: string;
  notes?: string;
}

export class UpdateSaleDto {
  salePricePkr?: string;
  saleDate?: string;
  notes?:
    | string
    | null;
  salespersonId?: string;
}

export class ReasonDto {
  reason!: string;
}

export class PaymentDto {
  kind!: string;
  method!: string;
  amountPkr!: string;
  receivedOn?: string;
  reference?: string;
  note?: string;
}

export class ExpenseDto {
  category!: string;
  amountPkr!: string;
  incurredOn?: string;
  vendor?: string;
  note?: string;
}

export class SaleQuery {
  status?: string;
  q?: string;
  page?: number;
}

export class PeriodQuery {
  from?: string;
  to?: string;
}

// ── Service ────────────────────────────────────────────────────────────────

export class FinanceService {
  constructor(private readonly db: Db) {}

  private async run<T>(ctx: TenantContext, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    try {
      return await this.db.asUser(ctx.userId, fn);
    } catch (e) {
      mapPgError(e);
    }
  }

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

  /** Cars that can be sold now, and who can be credited with the sale. */
  async saleOptions(ctx: TenantContext) {
    const vehicles = await this.run(ctx, async (c) => {
      const { rows } = await c.query(
        `select v.id, v.status, ${VEHICLE_NAME} as name, v.asking_price_pkr::text as "askingPricePkr",
                v.registration_number as "registrationNumber"
           from public.vehicles v
          where v.tenant_id = $1 and v.status in ('draft', 'available', 'reserved')
            and not exists (select 1 from public.sales s where s.vehicle_id = v.id and s.status <> 'cancelled')
          order by v.make, v.model, v.model_year desc`,
        [ctx.tenant.id],
      );
      return rows;
    });
    const { rows: staff } = await this.db.system(
      `select u.id, u.email, m.role from public.memberships m join auth.users u on u.id = m.user_id
        where m.tenant_id = $1 and m.role in ('showroom_owner', 'manager', 'sales_rep') order by u.email`,
      [ctx.tenant.id],
    );
    return { vehicles, staff: isFinance(ctx) ? staff : staff.filter((s) => s.id === ctx.userId) };
  }

  // ── Sales ──

  async listSales(ctx: TenantContext, q: SaleQuery) {
    const where = ['s.tenant_id = $1'];
    const params: unknown[] = [ctx.tenant.id];
    if (q.status === 'open') where.push(`s.status <> 'cancelled'`);
    else if (q.status) {
      params.push(q.status);
      where.push(`s.status = $${params.length}`);
    }
    if (q.q) {
      params.push(`%${q.q.replace(/[\\%_]/g, '\\$&')}%`);
      const p = `$${params.length}`;
      where.push(`(c.name ilike ${p} or v.make ilike ${p} or v.model ilike ${p}
                   or v.registration_number ilike ${p} or i.number ilike ${p})`);
    }
    const page = q.page ?? 1;
    const result = await this.run(ctx, async (c) => {
      const { rows } = await c.query(
        `select s.id, s.status, s.sale_date as "saleDate", s.sale_price_pkr::text as "salePricePkr",
                s.salesperson_id as "salespersonId", ${VEHICLE_NAME} as "vehicleName",
                v.registration_number as "registrationNumber", c.name as "customerName",
                i.number as "invoiceNumber",
                private.sale_received(s.id)::text as "receivedPkr",
                (s.sale_price_pkr - private.sale_received(s.id))::text as "balancePkr",
                (s.sale_price_pkr - coalesce(v.purchase_price_pkr, 0) - ${EXPENSES})::text as "profitPkr",
                v.purchase_price_pkr is null as "missingPurchasePrice",
                count(*) over()::int as total
           from public.sales s
           join public.vehicles v on v.id = s.vehicle_id
           join public.customers c on c.id = s.customer_id
           left join public.invoices i on i.sale_id = s.id
          where ${where.join(' and ')}
          order by s.sale_date desc, s.created_at desc
          limit 30 offset ${(page - 1) * 30}`,
        params,
      );
      return rows;
    });
    const names = await this.emails(
      ctx,
      result.map((r) => r.salespersonId),
    );
    const finance = isFinance(ctx);
    return {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drops the window count
      items: result.map(({ total: _t, profitPkr, missingPurchasePrice, ...r }) => ({
        ...r,
        salespersonEmail: names.get(r.salespersonId) ?? null,
        ...(finance ? { profitPkr, missingPurchasePrice } : {}),
      })),
      total: result[0]?.total ?? 0,
      page,
      pageSize: 30,
    };
  }

  async createSale(ctx: TenantContext, dto: CreateSaleDto) {
    const salesperson = isFinance(ctx) ? (dto.salespersonId ?? ctx.userId) : ctx.userId;
    if (ctx.role === 'accountant' && !dto.salespersonId) {
      throw new BadRequestException('Choose the salesperson for this sale');
    }
    const id = randomUUID();
    await this.run(ctx, async (c) => {
      let customerId = dto.customerId;
      if (dto.leadId) {
        const lead = await c.query(
          'select customer_id from public.leads where tenant_id = $1 and id = $2',
          [ctx.tenant.id, dto.leadId],
        );
        if (!lead.rows[0]) throw new NotFoundException('Lead not found');
        customerId = lead.rows[0].customer_id;
      } else if (dto.buyer) {
        const r = await c.query('select private.customer_for_sale($1, $2, $3) as id', [
          ctx.tenant.id,
          dto.buyer.name,
          dto.buyer.phone,
        ]);
        customerId = r.rows[0].id;
      }
      if (!customerId) throw new BadRequestException('Choose a lead or enter the buyer');
      await c.query(
        `insert into public.sales (id, tenant_id, vehicle_id, customer_id, lead_id, salesperson_id,
                                   sale_price_pkr, sale_date, notes, created_by)
         values ($1, $2, $3, $4, $5, $6, $7, coalesce($8::date, (now() at time zone 'Asia/Karachi')::date), $9, $10)`,
        [
          id,
          ctx.tenant.id,
          dto.vehicleId,
          customerId,
          dto.leadId ?? null,
          salesperson,
          dto.salePricePkr,
          dto.saleDate ?? null,
          dto.notes ?? null,
          ctx.userId,
        ],
      );
    });
    return { id };
  }

  async getSale(ctx: TenantContext, id: string) {
    const finance = isFinance(ctx);
    const data = await this.run(ctx, async (c) => {
      const { rows } = await c.query(
        `select s.id, s.status, s.sale_date as "saleDate", s.sale_price_pkr::text as "salePricePkr",
                s.notes, s.lead_id as "leadId", s.salesperson_id as "salespersonId",
                s.created_at as "createdAt", s.finalized_at as "finalizedAt", s.finalized_by as "finalizedBy",
                s.cancelled_at as "cancelledAt", s.cancelled_by as "cancelledBy", s.cancel_reason as "cancelReason",
                json_build_object('id', v.id, 'name', ${VEHICLE_NAME}, 'status', v.status,
                  'registrationNumber', v.registration_number,
                  'askingPricePkr', v.asking_price_pkr::text,
                  'purchasePricePkr', v.purchase_price_pkr::text) as vehicle,
                json_build_object('id', c.id, 'name', c.name, 'phone', c.phone, 'city', c.city) as customer,
                private.sale_received(s.id)::text as "receivedPkr",
                (s.sale_price_pkr - private.sale_received(s.id))::text as "balancePkr",
                ${EXPENSES}::text as "expensesPkr",
                (s.sale_price_pkr - coalesce(v.purchase_price_pkr, 0) - ${EXPENSES})::text as "profitPkr",
                (select json_build_object('number', i.number, 'issuedAt', i.issued_at)
                   from public.invoices i where i.sale_id = s.id) as invoice
           from public.sales s
           join public.vehicles v on v.id = s.vehicle_id
           join public.customers c on c.id = s.customer_id
          where s.tenant_id = $1 and s.id = $2`,
        [ctx.tenant.id, id],
      );
      if (!rows[0]) throw new NotFoundException('Sale not found');
      const payments = await c.query(
        `select id, kind, method, amount_pkr::text as "amountPkr", received_on as "receivedOn",
                reference, note, receipt_number as "receiptNumber", received_by as "receivedBy",
                created_at as "createdAt", voided_at as "voidedAt", void_reason as "voidReason"
           from public.payments where sale_id = $1 order by created_at`,
        [id],
      );
      return { ...rows[0], payments: payments.rows as Row[] };
    });
    const names = await this.emails(ctx, [
      data.salespersonId,
      data.finalizedBy,
      data.cancelledBy,
      ...data.payments.map((p: Row) => p.receivedBy),
    ]);
    const who = (u: string | null) => (u ? (names.get(u) ?? 'Former staff member') : null);
    const { expensesPkr, profitPkr, ...rest } = data;
    return {
      ...rest,
      vehicle: finance ? data.vehicle : { ...data.vehicle, purchasePricePkr: undefined },
      salespersonEmail: who(data.salespersonId),
      finalizedByEmail: who(data.finalizedBy),
      cancelledByEmail: who(data.cancelledBy),
      payments: data.payments.map((p: Row) => ({ ...p, receivedByEmail: who(p.receivedBy) })),
      ...(finance ? { expensesPkr, profitPkr } : {}),
    };
  }

  async updateSale(ctx: TenantContext, id: string, dto: UpdateSaleDto) {
    const sets: string[] = [];
    const params: unknown[] = [ctx.tenant.id, id];
    const set = (col: string, v: unknown) => {
      params.push(v);
      sets.push(`${col} = $${params.length}`);
    };
    if (dto.salePricePkr !== undefined) set('sale_price_pkr', dto.salePricePkr);
    if (dto.saleDate !== undefined) set('sale_date', dto.saleDate);
    if (dto.notes !== undefined) set('notes', dto.notes || null);
    if (dto.salespersonId !== undefined) {
      if (!isFinance(ctx))
        throw new BadRequestException('Only finance staff can change the salesperson');
      set('salesperson_id', dto.salespersonId);
    }
    if (!sets.length) throw new BadRequestException('Nothing to update');
    await this.run(ctx, async (c) => {
      const s = await this.saleOr404(c, ctx, id);
      if (s.status !== 'draft') throw new BadRequestException('Only a draft sale can be edited');
      if (dto.salePricePkr !== undefined) {
        const { rows } = await c.query('select private.sale_received($1) > $2::numeric as over', [
          id,
          dto.salePricePkr,
        ]);
        if (rows[0].over) {
          throw new BadRequestException(
            'The price cannot be less than what has already been received',
          );
        }
      }
      await c.query(
        `update public.sales set ${sets.join(', ')} where tenant_id = $1 and id = $2`,
        params,
      );
    });
    return this.getSale(ctx, id);
  }

  private async saleOr404(c: PoolClient, ctx: TenantContext, id: string) {
    const { rows } = await c.query(
      `select s.id, s.status, s.vehicle_id as "vehicleId", v.purchase_price_pkr as "purchasePrice"
         from public.sales s join public.vehicles v on v.id = s.vehicle_id
        where s.tenant_id = $1 and s.id = $2`,
      [ctx.tenant.id, id],
    );
    if (!rows[0]) throw new NotFoundException('Sale not found');
    return rows[0];
  }

  async finalize(ctx: TenantContext, id: string) {
    await this.run(ctx, async (c) => {
      const s = await this.saleOr404(c, ctx, id);
      if (s.status !== 'draft') throw new BadRequestException(`This sale is already ${s.status}`);
      if (s.purchasePrice === null) {
        throw new BadRequestException(
          'Enter the car’s purchase price (Stock → Basics) before finalizing, so profit is correct',
        );
      }
      await c.query(`update public.sales set status = 'finalized' where id = $1`, [id]);
    });
    return this.getSale(ctx, id);
  }

  async cancel(ctx: TenantContext, id: string, reason: string) {
    await this.run(ctx, async (c) => {
      const s = await this.saleOr404(c, ctx, id);
      if (s.status === 'cancelled') throw new BadRequestException('This sale is already cancelled');
      if (s.status === 'finalized' && ctx.role !== 'showroom_owner') {
        throw new BadRequestException('Only the owner can cancel a finalized sale');
      }
      await c.query(
        `update public.sales set status = 'cancelled', cancel_reason = $2 where id = $1`,
        [id, reason],
      );
    });
    return this.getSale(ctx, id);
  }

  // ── Payments ──

  async addPayment(ctx: TenantContext, saleId: string, dto: PaymentDto) {
    const id = randomUUID();
    await this.run(ctx, async (c) => {
      await this.saleOr404(c, ctx, saleId);
      await c.query(
        `insert into public.payments (id, tenant_id, sale_id, kind, method, amount_pkr, received_on,
                                      reference, note, receipt_number, received_by)
         values ($1, $2, $3, $4, $5, $6, coalesce($7::date, (now() at time zone 'Asia/Karachi')::date),
                 $8, $9, 'pending', $10)`,
        [
          id,
          ctx.tenant.id,
          saleId,
          dto.kind,
          dto.method,
          dto.amountPkr,
          dto.receivedOn ?? null,
          dto.reference ?? null,
          dto.note ?? null,
          ctx.userId,
        ],
      );
    });
    return { id };
  }

  async voidPayment(ctx: TenantContext, id: string, reason: string) {
    await this.run(ctx, async (c) => {
      const { rowCount } = await c.query(
        `update public.payments set void_reason = $3, voided_at = now()
          where tenant_id = $1 and id = $2 and voided_at is null`,
        [ctx.tenant.id, id, reason],
      );
      if (!rowCount) throw new NotFoundException('Payment not found or already void');
    });
    return { ok: true };
  }

  /** Printable receipt for one payment. */
  async receipt(ctx: TenantContext, id: string) {
    const r = await this.run(ctx, async (c) => {
      const { rows } = await c.query(
        `select p.receipt_number as "receiptNumber", p.kind, p.method, p.amount_pkr::text as "amountPkr",
                p.received_on as "receivedOn", p.reference, p.voided_at as "voidedAt", p.void_reason as "voidReason",
                p.received_by as "receivedBy", s.id as "saleId", s.sale_price_pkr::text as "salePricePkr",
                (s.sale_price_pkr - private.sale_received(s.id))::text as "balancePkr",
                c.name as "customerName", c.phone as "customerPhone",
                ${VEHICLE_NAME} as "vehicleName", v.registration_number as "registrationNumber"
           from public.payments p
           join public.sales s on s.id = p.sale_id
           join public.customers c on c.id = s.customer_id
           join public.vehicles v on v.id = s.vehicle_id
          where p.tenant_id = $1 and p.id = $2`,
        [ctx.tenant.id, id],
      );
      if (!rows[0]) throw new NotFoundException('Payment not found');
      return rows[0];
    });
    const names = await this.emails(ctx, [r.receivedBy]);
    return {
      ...r,
      receivedByEmail: names.get(r.receivedBy) ?? null,
      showroom: await this.showroom(ctx),
    };
  }

  private async showroom(ctx: TenantContext) {
    const { rows } = await this.db.system(
      `select t.name, b.phone, b.email, b.address, b.city
         from public.tenants t left join public.tenant_branding b on b.tenant_id = t.id where t.id = $1`,
      [ctx.tenant.id],
    );
    return rows[0];
  }

  /** The issued invoice (frozen copy taken at finalization). */
  async invoice(ctx: TenantContext, saleId: string) {
    const inv = await this.run(ctx, async (c) => {
      const { rows } = await c.query(
        `select i.number, i.issued_at as "issuedAt", i.total_pkr::text as "totalPkr", i.snapshot,
                s.status as "saleStatus", s.cancel_reason as "cancelReason",
                private.sale_received(s.id)::text as "receivedPkr",
                (s.sale_price_pkr - private.sale_received(s.id))::text as "balancePkr"
           from public.invoices i join public.sales s on s.id = i.sale_id
          where i.tenant_id = $1 and i.sale_id = $2`,
        [ctx.tenant.id, saleId],
      );
      if (!rows[0])
        throw new NotFoundException('No invoice yet; it is issued when the sale is finalized');
      return rows[0];
    });
    // Chassis and engine numbers stay hidden from sales reps, as on the stock pages.
    if (ctx.role === 'sales_rep') {
      inv.snapshot.vehicle.chassisNumber = undefined;
      inv.snapshot.vehicle.engineNumber = undefined;
    }
    return inv;
  }

  // ── Vehicle costs ──

  async vehicleCosts(ctx: TenantContext, vehicleId: string) {
    const data = await this.run(ctx, async (c) => {
      const v = await c.query(
        `select v.id, ${VEHICLE_NAME} as name, v.status, v.purchase_price_pkr::text as "purchasePricePkr",
                v.acquisition_date as "acquisitionDate", v.asking_price_pkr::text as "askingPricePkr",
                ${EXPENSES}::text as "expensesPkr",
                (coalesce(v.purchase_price_pkr, 0) + ${EXPENSES})::text as "totalCostPkr",
                (v.asking_price_pkr - coalesce(v.purchase_price_pkr, 0) - ${EXPENSES})::text as "expectedMarginPkr",
                private.vehicle_closed(v.id) as closed
           from public.vehicles v where v.tenant_id = $1 and v.id = $2`,
        [ctx.tenant.id, vehicleId],
      );
      if (!v.rows[0]) throw new NotFoundException('Vehicle not found');
      const expenses = await c.query(
        `select id, category, amount_pkr::text as "amountPkr", incurred_on as "incurredOn", vendor, note,
                created_by as "createdBy", created_at as "createdAt", voided_at as "voidedAt", void_reason as "voidReason"
           from public.vehicle_expenses where vehicle_id = $1 order by incurred_on desc, created_at desc`,
        [vehicleId],
      );
      const sale = await c.query(
        `select id, status, sale_price_pkr::text as "salePricePkr" from public.sales
          where vehicle_id = $1 and status <> 'cancelled'`,
        [vehicleId],
      );
      return { ...v.rows[0], expenses: expenses.rows as Row[], sale: sale.rows[0] ?? null };
    });
    const names = await this.emails(
      ctx,
      data.expenses.map((e: Row) => e.createdBy),
    );
    return {
      ...data,
      expenses: data.expenses.map((e: Row) => ({
        ...e,
        createdByEmail: names.get(e.createdBy) ?? null,
      })),
    };
  }

  async addExpense(ctx: TenantContext, vehicleId: string, dto: ExpenseDto) {
    const id = randomUUID();
    await this.run(ctx, async (c) => {
      const v = await c.query('select 1 from public.vehicles where tenant_id = $1 and id = $2', [
        ctx.tenant.id,
        vehicleId,
      ]);
      if (!v.rowCount) throw new NotFoundException('Vehicle not found');
      await c.query(
        `insert into public.vehicle_expenses (id, tenant_id, vehicle_id, category, amount_pkr, incurred_on,
                                              vendor, note, created_by)
         values ($1, $2, $3, $4, $5, coalesce($6::date, (now() at time zone 'Asia/Karachi')::date), $7, $8, $9)`,
        [
          id,
          ctx.tenant.id,
          vehicleId,
          dto.category,
          dto.amountPkr,
          dto.incurredOn ?? null,
          dto.vendor ?? null,
          dto.note ?? null,
          ctx.userId,
        ],
      );
    });
    return { id };
  }

  async voidExpense(ctx: TenantContext, id: string, reason: string) {
    await this.run(ctx, async (c) => {
      const { rowCount } = await c.query(
        `update public.vehicle_expenses set void_reason = $3, voided_at = now()
          where tenant_id = $1 and id = $2 and voided_at is null`,
        [ctx.tenant.id, id, reason],
      );
      if (!rowCount) throw new NotFoundException('Expense not found or already void');
    });
    return { ok: true };
  }

  // ── Report ──

  async report(ctx: TenantContext, q: PeriodQuery) {
    const to = q.to ?? new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
    const from = q.from ?? `${to.slice(0, 8)}01`;
    if (from > to) throw new BadRequestException('"from" must be before "to"');
    const days = (Date.parse(to) - Date.parse(from)) / 86400_000;
    if (days > 731) throw new BadRequestException('Choose a period of two years or less');
    const bucket = days <= 62 ? 'day' : 'month';
    const p = [ctx.tenant.id, from, to];
    const SOLD = `from public.sales s join public.vehicles v on v.id = s.vehicle_id
                  where s.tenant_id = $1 and s.status = 'finalized' and s.sale_date between $2 and $3`;
    const PROFIT = `s.sale_price_pkr - coalesce(v.purchase_price_pkr, 0) - ${EXPENSES}`;
    const data = await this.run(ctx, async (c) => {
      const totals = await c.query(
        `select count(*)::int as "carsSold",
                coalesce(sum(s.sale_price_pkr), 0)::text as "revenuePkr",
                coalesce(sum(coalesce(v.purchase_price_pkr, 0) + ${EXPENSES}), 0)::text as "costOfSalesPkr",
                coalesce(sum(${PROFIT}), 0)::text as "netProfitPkr"
           ${SOLD}`,
        p,
      );
      const series = await c.query(
        `select to_char(date_trunc('${bucket}', s.sale_date), 'YYYY-MM-DD') as period,
                count(*)::int as "carsSold", sum(s.sale_price_pkr)::text as "revenuePkr",
                sum(${PROFIT})::text as "netProfitPkr"
           ${SOLD} group by 1 order by 1`,
        p,
      );
      const bySalesperson = await c.query(
        `select s.salesperson_id as "userId", count(*)::int as "carsSold",
                sum(s.sale_price_pkr)::text as "revenuePkr", sum(${PROFIT})::text as "netProfitPkr"
           ${SOLD} group by 1 order by sum(s.sale_price_pkr) desc`,
        p,
      );
      const expenses = await c.query(
        `select category, count(*)::int as n, sum(amount_pkr)::text as "amountPkr"
           from public.vehicle_expenses
          where tenant_id = $1 and voided_at is null and incurred_on between $2 and $3
          group by category order by sum(amount_pkr) desc`,
        p,
      );
      const collected = await c.query(
        `select coalesce(sum(case when kind = 'refund' then -amount_pkr else amount_pkr end), 0)::text as "netPkr",
                count(*)::int as n
           from public.payments where tenant_id = $1 and voided_at is null and received_on between $2 and $3`,
        p,
      );
      const stock = await c.query(
        `select count(*)::int as cars,
                coalesce(sum(coalesce(v.purchase_price_pkr, 0) + ${EXPENSES}), 0)::text as "costPkr",
                coalesce(sum(v.asking_price_pkr), 0)::text as "askingPkr",
                count(*) filter (where v.purchase_price_pkr is null)::int as "missingPurchasePrice"
           from public.vehicles v where v.tenant_id = $1 and v.status in ('draft', 'available', 'reserved')`,
        [ctx.tenant.id],
      );
      const receivables = await c.query(
        `select count(*)::int as sales,
                coalesce(sum(s.sale_price_pkr - private.sale_received(s.id)), 0)::text as "balancePkr"
           from public.sales s
          where s.tenant_id = $1 and s.status = 'finalized' and s.sale_price_pkr > private.sale_received(s.id)`,
        [ctx.tenant.id],
      );
      return { totals, series, bySalesperson, expenses, collected, stock, receivables };
    });
    const names = await this.emails(
      ctx,
      data.bySalesperson.rows.map((r) => r.userId),
    );
    return {
      from,
      to,
      bucket,
      totals: data.totals.rows[0],
      series: data.series.rows,
      bySalesperson: data.bySalesperson.rows.map((r) => ({
        ...r,
        email: names.get(r.userId) ?? 'Former staff member',
      })),
      expensesByCategory: data.expenses.rows,
      collected: data.collected.rows[0],
      stock: data.stock.rows[0],
      receivables: data.receivables.rows[0],
    };
  }
}

// ── Controller ─────────────────────────────────────────────────────────────

