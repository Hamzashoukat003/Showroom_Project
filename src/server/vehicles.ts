// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
import { BadRequestException, ForbiddenException, NotFoundException } from './http';
import { type DocumentOnFile, type Role, type VehicleStatus } from './shared';
import type { PoolClient } from 'pg';
import { sentKeys } from './columns';
import { Db } from './db';
import { mapPgError } from './pg-errors';
import { DOCS_BUCKET, MEDIA_BUCKET, type StorageDriver } from './storage';
import type { TenantContext } from './context';

// ── Who may see / change what ──────────────────────────────────────────────

/** Add and edit vehicles, photos and documents. */
export const EDIT_ROLES: Role[] = ['showroom_owner', 'manager', 'inventory_manager'];
/** See purchase price and acquisition date. */
const COST_ROLES: Role[] = ['showroom_owner', 'manager', 'inventory_manager', 'accountant'];
/** See chassis/engine/VIN/registration numbers. */
const ID_ROLES: Role[] = [
  'showroom_owner',
  'manager',
  'inventory_manager',
  'inspection_officer',
  'accountant',
];
export const DOC_ROLES: Role[] = COST_ROLES;

const COST_FIELDS = ['purchasePricePkr', 'acquisitionDate'] as const;
const ID_FIELDS = ['registrationNumber', 'chassisNumber', 'engineNumber', 'vin'] as const;

/** Removes fields the caller's role may not see; lists what was hidden. */
export function maskVehicle<T extends Record<string, unknown>>(v: T, role: Role) {
  const out: Record<string, unknown> = { ...v };
  const hidden: string[] = [];
  const hide = (fields: readonly string[]) => {
    for (const f of fields) {
      delete out[f];
      hidden.push(f);
    }
  };
  if (!COST_ROLES.includes(role)) hide(COST_FIELDS);
  if (!ID_ROLES.includes(role)) hide(ID_FIELDS);
  return { ...out, hiddenFields: hidden };
}


export class UpdateVehicleDto {
  make?: string;
  model?: string;
  variant?: string | null;
  modelYear?: number;
  registrationYear?:
    | number
    | null;
  registrationCity?: string | null;
  registrationNumber?:
    | string
    | null;
  mileageKm?: number | null;
  engineCc?: number | null;
  fuel?: string | null;
  transmission?: string | null;
  bodyType?: string | null;
  exteriorColor?: string | null;
  interiorColor?: string | null;
  askingPricePkr?:
    | string
    | null;
  purchasePricePkr?:
    | string
    | null;
  acquisitionDate?: string | null;
  chassisNumber?: string | null;
  engineNumber?: string | null;
  vin?: string | null;
  previousOwners?: number | null;
  importStatus?: string | null;
  documentsOnFile?: DocumentOnFile[];
  title?: string | null;
  summary?: string | null;
  description?: string | null;
  features?: string[];
  internalNotes?: string | null;
  branchId?: string | null;
}

/** Step 1 of the wizard: enough to save a draft. */
export class CreateVehicleDto extends UpdateVehicleDto {
  declare make: string;
  declare model: string;
  declare modelYear: number;
}

export class StatusDto {
  status!: VehicleStatus;
}

export class ListQuery {
  status?: string;
  q?: string;
  sort?: string;
  page?: number;
}

const COLUMNS: Record<keyof UpdateVehicleDto, string> = {
  make: 'make',
  model: 'model',
  variant: 'variant',
  modelYear: 'model_year',
  registrationYear: 'registration_year',
  registrationCity: 'registration_city',
  registrationNumber: 'registration_number',
  mileageKm: 'mileage_km',
  engineCc: 'engine_cc',
  fuel: 'fuel',
  transmission: 'transmission',
  bodyType: 'body_type',
  exteriorColor: 'exterior_color',
  interiorColor: 'interior_color',
  askingPricePkr: 'asking_price_pkr',
  purchasePricePkr: 'purchase_price_pkr',
  acquisitionDate: 'acquisition_date',
  chassisNumber: 'chassis_number',
  engineNumber: 'engine_number',
  vin: 'vin',
  previousOwners: 'previous_owners',
  importStatus: 'import_status',
  documentsOnFile: 'documents_on_file',
  title: 'title',
  summary: 'summary',
  description: 'description',
  features: 'features',
  internalNotes: 'internal_notes',
  branchId: 'branch_id',
};

const DETAIL = `v.id, v.status, v.make, v.model, v.variant, v.model_year as "modelYear",
  v.registration_year as "registrationYear", v.registration_city as "registrationCity",
  v.registration_number as "registrationNumber", v.mileage_km as "mileageKm", v.engine_cc as "engineCc",
  v.fuel, v.transmission, v.body_type as "bodyType", v.exterior_color as "exteriorColor",
  v.interior_color as "interiorColor", v.asking_price_pkr::text as "askingPricePkr",
  v.purchase_price_pkr::text as "purchasePricePkr", to_char(v.acquisition_date, 'YYYY-MM-DD') as "acquisitionDate",
  v.chassis_number as "chassisNumber", v.engine_number as "engineNumber", v.vin,
  v.previous_owners as "previousOwners", v.import_status as "importStatus",
  v.documents_on_file as "documentsOnFile", v.title, v.summary, v.description, v.features,
  v.internal_notes as "internalNotes", v.branch_id as "branchId", v.published_at as "publishedAt",
  v.created_at as "createdAt", v.updated_at as "updatedAt"`;

/** Allowed status moves. Listing (available/reserved) publishes; back to draft unpublishes. */
const TRANSITIONS: Record<VehicleStatus, VehicleStatus[]> = {
  draft: ['available', 'reserved', 'archived'],
  available: ['reserved', 'sold', 'draft', 'archived'],
  reserved: ['available', 'sold', 'archived'],
  sold: ['archived'],
  archived: ['draft'],
};

export async function audit(
  c: PoolClient,
  ctx: TenantContext,
  action: string,
  entity: string,
  id: string,
  before: unknown = null,
  after: unknown = null,
) {
  await c.query(
    `insert into public.audit_logs (tenant_id, actor_id, action, entity, entity_id, before, after)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [
      ctx.tenant.id,
      ctx.userId,
      action,
      entity,
      id,
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

/** Loads the vehicle row (this tenant only) or 404. */
export async function vehicleOr404(c: PoolClient, ctx: TenantContext, id: string, lock = false) {
  const { rows } = await c.query(
    `select ${DETAIL} from public.vehicles v where v.tenant_id = $1 and v.id = $2${lock ? ' for update' : ''}`,
    [ctx.tenant.id, id],
  );
  if (!rows[0]) throw new NotFoundException('Vehicle not found');
  return rows[0];
}

export class VehiclesService {
  constructor(
    private readonly db: Db,
    private readonly storage: StorageDriver,
  ) {}

  list(ctx: TenantContext, q: ListQuery) {
    const where = ['v.tenant_id = $1'];
    const params: unknown[] = [ctx.tenant.id];
    if (q.status === 'active') where.push(`v.status in ('draft', 'available', 'reserved')`);
    else if (q.status) {
      params.push(q.status);
      where.push(`v.status = $${params.length}`);
    }
    if (q.q) {
      params.push(`%${q.q.replace(/[\\%_]/g, '\\$&')}%`);
      const p = `$${params.length}`;
      const ids = ID_ROLES.includes(ctx.role)
        ? ` or v.registration_number ilike ${p} or v.chassis_number ilike ${p}`
        : '';
      where.push(
        `(v.make || ' ' || v.model || ' ' || coalesce(v.variant, '') ilike ${p}${ids} or v.title ilike ${p})`,
      );
    }
    const order = {
      updated: 'v.updated_at desc',
      newest: 'v.created_at desc',
      oldest: 'v.created_at asc',
      price_asc: 'v.asking_price_pkr asc nulls last',
      price_desc: 'v.asking_price_pkr desc nulls last',
    }[q.sort ?? 'updated'];
    const page = q.page ?? 1;
    const size = 25;

    return this.db.asUser(ctx.userId, async (c) => {
      const items = await c.query(
        `select v.id, v.status, v.make, v.model, v.variant, v.model_year as "modelYear",
                v.mileage_km as "mileageKm", v.registration_city as "registrationCity",
                v.asking_price_pkr::text as "askingPricePkr", v.published_at as "publishedAt",
                v.updated_at as "updatedAt", v.created_at as "createdAt",
                (current_date - coalesce(v.acquisition_date, v.created_at::date)) as "daysInStock",
                (select count(*)::int from public.vehicle_images i
                  where i.vehicle_id = v.id and i.kind <> 'inspection') as "photoCount",
                (select coalesce(i.thumb_path, i.storage_path) from public.vehicle_images i
                  where i.vehicle_id = v.id and i.kind <> 'inspection'
                  order by i.is_cover desc, i.position limit 1) as "coverThumb",
                (select vi.status from public.vehicle_inspections vi where vi.vehicle_id = v.id
                  order by (vi.status = 'draft') desc, vi.approved_at desc limit 1) as "inspection",
                count(*) over()::int as total
           from public.vehicles v
          where ${where.join(' and ')}
          order by ${order}, v.id
          limit ${size} offset ${(page - 1) * size}`,
        params,
      );
      const counts = await c.query(
        `select status, count(*)::int as n from public.vehicles where tenant_id = $1 group by status`,
        [ctx.tenant.id],
      );
      return {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars -- drops the window count
        items: items.rows.map(({ total: _t, ...r }) => r),
        total: items.rows[0]?.total ?? 0,
        page,
        pageSize: size,
        counts: Object.fromEntries(counts.rows.map((r) => [r.status, r.n])),
      };
    });
  }

  async create(ctx: TenantContext, dto: CreateVehicleDto) {
    const keys = sentKeys(dto, COLUMNS);
    try {
      return await this.db.asUser(ctx.userId, async (c) => {
        const { rows } = await c.query(
          `insert into public.vehicles (tenant_id, created_by, ${keys.map((k) => COLUMNS[k]).join(', ')})
           values ($1, $2, ${keys.map((_, i) => `$${i + 3}`).join(', ')}) returning id`,
          [ctx.tenant.id, ctx.userId, ...keys.map((k) => dto[k])],
        );
        const v = await vehicleOr404(c, ctx, rows[0].id);
        await audit(c, ctx, 'create', 'vehicle', v.id, null, v);
        return maskVehicle(v, ctx.role);
      });
    } catch (e) {
      mapPgError(e);
    }
  }

  async get(ctx: TenantContext, id: string) {
    return this.db.asUser(ctx.userId, async (c) => {
      const v = await vehicleOr404(c, ctx, id);
      const [images, docs, insp] = await Promise.all([
        c.query(
          `select id, storage_path as "path", thumb_path as "thumbPath", kind, panel, position,
                  is_cover as "isCover", alt, size_bytes::int as "sizeBytes", width, height
             from public.vehicle_images where vehicle_id = $1 order by position, created_at`,
          [id],
        ),
        DOC_ROLES.includes(ctx.role)
          ? c.query(
              `select id, kind, file_name as "fileName", mime, size_bytes::int as "sizeBytes",
                      created_at as "createdAt"
                 from public.vehicle_documents where vehicle_id = $1 order by created_at`,
              [id],
            )
          : Promise.resolve(null),
        c.query(
          `select id, status, approved_at as "approvedAt" from public.vehicle_inspections
            where vehicle_id = $1 order by (status = 'draft') desc, approved_at desc limit 1`,
          [id],
        ),
      ]);
      return {
        ...maskVehicle(v, ctx.role),
        images: images.rows,
        documents: docs ? docs.rows : null,
        inspection: insp.rows[0] ?? null,
      };
    });
  }

  async update(ctx: TenantContext, id: string, dto: UpdateVehicleDto) {
    const keys = sentKeys(dto, COLUMNS);
    if (!keys.length) throw new BadRequestException('Nothing to update');
    try {
      return await this.db.asUser(ctx.userId, async (c) => {
        const before = await vehicleOr404(c, ctx, id, true);
        await c.query(
          `update public.vehicles
              set ${keys.map((k, i) => `${COLUMNS[k]} = $${i + 3}`).join(', ')}, updated_at = now()
            where tenant_id = $1 and id = $2`,
          [ctx.tenant.id, id, ...keys.map((k) => dto[k])],
        );
        const after = await vehicleOr404(c, ctx, id);
        const changed = Object.fromEntries(keys.map((k) => [k, after[k]]));
        const was = Object.fromEntries(keys.map((k) => [k, before[k]]));
        await audit(c, ctx, 'update', 'vehicle', id, was, changed);
        return maskVehicle(after, ctx.role);
      });
    } catch (e) {
      mapPgError(e);
    }
  }

  async setStatus(ctx: TenantContext, id: string, status: VehicleStatus) {
    try {
      return await this.db.asUser(ctx.userId, async (c) => {
        const v = await vehicleOr404(c, ctx, id, true);
        if (v.status === status) return maskVehicle(v, ctx.role);
        if (!TRANSITIONS[v.status as VehicleStatus].includes(status)) {
          throw new BadRequestException(`A ${v.status} vehicle cannot be moved to ${status}`);
        }
        const listing = status === 'available' || status === 'reserved';
        // An inventory manager prepares a car; only the owner or a general manager puts it on the website.
        if (listing && v.status === 'draft' && ctx.role !== 'showroom_owner' && ctx.role !== 'manager') {
          throw new ForbiddenException('Only the owner or the general manager can publish a car');
        }
        if (listing && !v.askingPricePkr) {
          throw new BadRequestException('Set an asking price before listing the vehicle');
        }
        await c.query(
          `update public.vehicles
              set status = $3, updated_at = now(),
                  published_at = case when $4 then coalesce(published_at, now())
                                      when $3 = 'draft' then null else published_at end
            where tenant_id = $1 and id = $2`,
          [ctx.tenant.id, id, status, listing],
        );
        await audit(c, ctx, 'status', 'vehicle', id, { status: v.status }, { status });
        return maskVehicle(await vehicleOr404(c, ctx, id), ctx.role);
      });
    } catch (e) {
      mapPgError(e);
    }
  }

  /** Drafts only — anything that was listed is archived instead, to keep its history. */
  async remove(ctx: TenantContext, id: string) {
    const paths = await this.db.asUser(ctx.userId, async (c) => {
      const v = await vehicleOr404(c, ctx, id, true);
      if (v.status !== 'draft') {
        throw new BadRequestException('Only drafts can be deleted. Archive this vehicle instead.');
      }
      const imgs = await c.query(
        'select storage_path, thumb_path from public.vehicle_images where vehicle_id = $1',
        [id],
      );
      const docs = await c.query(
        'select storage_path from public.vehicle_documents where vehicle_id = $1',
        [id],
      );
      const { rowCount } = await c.query(
        'delete from public.vehicles where tenant_id = $1 and id = $2',
        [ctx.tenant.id, id],
      );
      if (!rowCount) throw new NotFoundException('Vehicle not found');
      await audit(c, ctx, 'delete', 'vehicle', id, v, null);
      return {
        media: imgs.rows.flatMap((r) => [r.storage_path, r.thumb_path].filter(Boolean)),
        docs: docs.rows.map((r) => r.storage_path),
      };
    });
    // Rows are gone; file clean-up failures only leave unreferenced objects.
    await Promise.allSettled([
      this.storage.remove(MEDIA_BUCKET, paths.media),
      this.storage.remove(DOCS_BUCKET, paths.docs),
    ]);
  }
}

