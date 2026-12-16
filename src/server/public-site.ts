// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
import { HttpException, HttpStatus, NotFoundException } from './http';
import { createHash } from 'node:crypto';
import { Db } from './db';
import { BRANDING_SELECT } from './branding';
import type { Tenant } from './context';

type Sort = 'newest' | 'price_asc' | 'price_desc' | 'mileage_asc' | 'year_desc';

export class VehicleQuery {
  make?: string;
  model?: string;
  yearMin?: number;
  yearMax?: number;
  priceMin?: string;
  priceMax?: string;
  mileageMax?: number;
  engineMin?: number;
  engineMax?: number;
  transmission?: string;
  fuel?: string;
  bodyType?: string;
  city?: string;
  sort?: Sort;
  page?: number;
}

export class SellDetails {
  make!: string;
  model!: string;
  year!: number;
  mileageKm?: number;
  expectedPricePkr?: string;
}

export class InquiryDto {
  kind!: 'vehicle' | 'contact' | 'sell_your_car';
  vehicleId?: string;
  name!: string;
  phone!: string;
  email?: string;
  message?: string;
  details?: SellDetails;
  /** Honeypot: real visitors never fill this hidden field. */
  website?: string;
}

// ── Service ────────────────────────────────────────────────────────────────

/** Approved public fields only (the view has no private columns anyway). */
const CARD = `v.id, v.status, v.make, v.model, v.variant, v.model_year as "modelYear",
  v.registration_city as "registrationCity", v.mileage_km as "mileageKm", v.engine_cc as "engineCc",
  v.fuel, v.transmission, v.body_type as "bodyType", v.asking_price_pkr::bigint::text as "pricePkr",
  v.title, v.summary, v.cover_path as "coverPath", v.cover_thumb_path as "coverThumbPath",
  v.exterior_color as "exteriorColor"`;
const DETAIL = `${CARD}, v.registration_year as "registrationYear",
  v.interior_color as "interiorColor", v.description, v.features`;
const ORDER: Record<Sort, string> = {
  newest: 'v.published_at desc, v.id',
  price_asc: 'v.asking_price_pkr asc, v.id',
  price_desc: 'v.asking_price_pkr desc, v.id',
  mileage_asc: 'v.mileage_km asc nulls last, v.id',
  year_desc: 'v.model_year desc, v.id',
};
export const PAGE_SIZE = 12;

export class PublicSiteService {
  constructor(private readonly db: Db) {}

  async site(t: Tenant) {
    const [b, branches, stock] = await Promise.all([
      this.db.system(`select ${BRANDING_SELECT} from public.tenant_branding where tenant_id = $1`, [
        t.id,
      ]),
      this.db.system('select name, city from public.branches where tenant_id = $1 order by name', [
        t.id,
      ]),
      this.db.system<{ n: string }>(
        "select count(*) n from public_site.vehicles where tenant_id = $1 and status = 'available'",
        [t.id],
      ),
    ]);
    return {
      name: t.name,
      slug: t.slug,
      branding: b.rows[0] ?? null,
      branches: branches.rows,
      availableCount: Number(stock.rows[0]?.n ?? 0),
    };
  }

  async list(t: Tenant, q: VehicleQuery) {
    const where = ['v.tenant_id = $1'];
    const params: unknown[] = [t.id];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (q.make) add('lower(v.make) = lower(?)', q.make);
    if (q.model) add('lower(v.model) = lower(?)', q.model);
    if (q.yearMin) add('v.model_year >= ?', q.yearMin);
    if (q.yearMax) add('v.model_year <= ?', q.yearMax);
    if (q.priceMin) add('v.asking_price_pkr >= ?::numeric', q.priceMin);
    if (q.priceMax) add('v.asking_price_pkr <= ?::numeric', q.priceMax);
    if (q.mileageMax != null) add('v.mileage_km <= ?', q.mileageMax);
    if (q.engineMin) add('v.engine_cc >= ?', q.engineMin);
    if (q.engineMax) add('v.engine_cc <= ?', q.engineMax);
    if (q.transmission) add('v.transmission = ?', q.transmission);
    if (q.fuel) add('v.fuel = ?', q.fuel);
    if (q.bodyType) add('v.body_type = ?', q.bodyType);
    if (q.city) add('lower(v.registration_city) = lower(?)', q.city);

    const page = q.page ?? 1;
    const whereSql = where.join(' and ');
    const [items, total] = await Promise.all([
      this.db.system(
        `select ${CARD} from public_site.vehicles v where ${whereSql}
          order by ${ORDER[q.sort ?? 'newest']} limit ${PAGE_SIZE} offset ${(page - 1) * PAGE_SIZE}`,
        params,
      ),
      this.db.system<{ n: string }>(
        `select count(*) n from public_site.vehicles v where ${whereSql}`,
        params,
      ),
    ]);
    return { items: items.rows, total: Number(total.rows[0]?.n ?? 0), page, pageSize: PAGE_SIZE };
  }

  /** Listed cars for /sitemap.xml: ids and dates only. */
  async sitemap(t: Tenant) {
    const { rows } = await this.db.system(
      `select id, published_at as "publishedAt" from public_site.vehicles
        where tenant_id = $1 order by published_at desc limit 5000`,
      [t.id],
    );
    return { cars: rows };
  }

  async facets(t: Tenant) {
    const { rows } = await this.db.system(
      `select
         coalesce((select json_agg(x order by x.make) from (select make, count(*)::int as count
           from public_site.vehicles where tenant_id = $1 group by make) x), '[]') as makes,
         coalesce((select json_agg(x order by x.make, x.model) from (select distinct make, model
           from public_site.vehicles where tenant_id = $1) x), '[]') as models,
         coalesce((select json_agg(distinct registration_city) from public_site.vehicles
           where tenant_id = $1 and registration_city is not null), '[]') as cities,
         coalesce((select json_agg(distinct body_type) from public_site.vehicles
           where tenant_id = $1 and body_type is not null), '[]') as "bodyTypes",
         (select json_build_object('min', min(model_year), 'max', max(model_year))
            from public_site.vehicles where tenant_id = $1) as years`,
      [t.id],
    );
    return rows[0];
  }

  async detail(t: Tenant, id: string) {
    const { rows } = await this.db.system(
      `select ${DETAIL} from public_site.vehicles v where v.tenant_id = $1 and v.id = $2`,
      [t.id, id],
    );
    const v = rows[0] as { make: string; bodyType: string | null; pricePkr: string } | undefined;
    if (!v) throw new NotFoundException('Vehicle not found');
    const [images, similar, inspection] = await Promise.all([
      this.db.system(
        `select storage_path as "path", thumb_path as "thumbPath", alt, kind
           from public_site.vehicle_images
          where vehicle_id = $1 order by is_cover desc, position`,
        [id],
      ),
      // Same make or body type, within ±30% of the price.
      this.db.system(
        `select ${CARD} from public_site.vehicles v
          where v.tenant_id = $1 and v.id <> $2
            and (v.make = $3 or v.body_type = $4)
            and v.asking_price_pkr between $5::numeric * 0.7 and $5::numeric * 1.3
          order by (v.make = $3) desc, abs(v.asking_price_pkr - $5::numeric) limit 4`,
        [t.id, id, v.make, v.bodyType, v.pricePkr],
      ),
      // Latest approved inspection: conditions/results only (the view has no notes).
      this.db.system(
        `select public_summary as "summary", approved_at as "approvedAt", panels, checks
           from public_site.vehicle_inspections where vehicle_id = $1`,
        [id],
      ),
    ]);
    return {
      ...v,
      images: images.rows,
      similar: similar.rows,
      inspection: inspection.rows[0] ?? null,
    };
  }

  async compare(t: Tenant, ids: string[]) {
    const { rows } = await this.db.system(
      `select ${DETAIL} from public_site.vehicles v where v.tenant_id = $1 and v.id = any($2::uuid[])`,
      [t.id, ids],
    );
    return ids.map((id) => rows.find((r) => r.id === id)).filter(Boolean);
  }

  async inquire(t: Tenant, dto: InquiryDto, clientIp: string) {
    if (dto.website) return { ok: true }; // honeypot: pretend success, store nothing
    if (dto.kind === 'vehicle') {
      if (!dto.vehicleId) throw new HttpException('vehicleId is required', HttpStatus.BAD_REQUEST);
      const { rowCount } = await this.db.system(
        'select 1 from public_site.vehicles where tenant_id = $1 and id = $2',
        [t.id, dto.vehicleId],
      );
      if (!rowCount) throw new NotFoundException('Vehicle not found');
    }
    if (dto.kind === 'sell_your_car' && !dto.details) {
      throw new HttpException('Car details are required', HttpStatus.BAD_REQUEST);
    }

    const salt = process.env.IP_HASH_SALT ?? process.env.SUPABASE_JWT_SECRET ?? 'local-dev-salt';
    const ipHash = createHash('sha256').update(`${salt}:${clientIp}`).digest('hex');
    const { rows } = await this.db.system<{ by_ip: string; by_tenant: string }>(
      `select (select count(*) from public.inquiries where ip_hash = $1
                and created_at > now() - interval '10 minutes') as by_ip,
              (select count(*) from public.inquiries where tenant_id = $2
                and created_at > now() - interval '1 hour') as by_tenant`,
      [ipHash, t.id],
    );
    if (Number(rows[0]?.by_ip) >= 5 || Number(rows[0]?.by_tenant) >= 300) {
      throw new HttpException(
        'Too many requests. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    await this.db.system(
      `insert into public.inquiries (tenant_id, vehicle_id, kind, name, phone, email, message, details, ip_hash)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        t.id,
        dto.kind === 'vehicle' ? dto.vehicleId : null,
        dto.kind,
        dto.name,
        dto.phone,
        dto.email ?? null,
        dto.message ?? null,
        JSON.stringify(dto.kind === 'sell_your_car' ? dto.details : {}),
        ipHash,
      ],
    );
    return { ok: true };
  }
}
