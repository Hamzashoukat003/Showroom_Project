// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
import { BadRequestException, NotFoundException } from './http';
import { randomUUID } from 'node:crypto';
import { type DocumentKind, type ImageKind } from './shared';
import sharp from 'sharp';
import { Db } from './db';
import { mapPgError } from './pg-errors';
import { DOCS_BUCKET, MEDIA_BUCKET, type StorageDriver } from './storage';
import type { TenantContext } from './context';
import { audit, vehicleOr404 } from './vehicles';

type Upload = { buffer: Buffer; size: number; originalname: string; mimetype: string };

/** Detects the real file type from its first bytes (the browser's claim is not trusted). */
export function sniff(
  b: Buffer,
): 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf' | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP')
    return 'image/webp';
  if (b.toString('latin1', 0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

const EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
} as const;

export class ImageMetaDto {
  kind?: ImageKind;
  panel?: string;
}

export class DocumentMetaDto {
  kind!: DocumentKind;
}

export class OrderDto {
  ids!: string[];
}

export class MediaService {
  constructor(
    private readonly db: Db,
    private readonly storage: StorageDriver,
  ) {}

  /** Validates, re-encodes to WebP (display + thumbnail, metadata stripped), stores, records. */
  async addImage(
    ctx: TenantContext,
    vehicleId: string,
    file: Upload | undefined,
    meta: ImageMetaDto,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a photo to upload');
    const type = sniff(file.buffer);
    if (!type || type === 'application/pdf') {
      throw new BadRequestException('Photos must be JPEG, PNG or WebP');
    }
    const kind = meta.kind ?? 'exterior';
    if (meta.panel && kind !== 'inspection') {
      throw new BadRequestException('Only inspection photos can be linked to a panel');
    }

    let display: { data: Buffer; info: import('sharp').OutputInfo };
    let thumb: Buffer;
    try {
      const img = () =>
        sharp(file.buffer, { limitInputPixels: 50_000_000, failOn: 'error' }).rotate();
      display = await img()
        .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 90 })
        .toBuffer({ resolveWithObject: true });
      thumb = await img()
        .resize({ width: 480, height: 360, fit: 'cover' })
        .webp({ quality: 72 })
        .toBuffer();
    } catch {
      throw new BadRequestException('This photo could not be read. Try another file.');
    }

    const id = randomUUID();
    const dir = `${ctx.tenant.id}/vehicles/${vehicleId}/images`;
    const path = `${dir}/${id}.webp`;
    const thumbPath = `${dir}/${id}_thumb.webp`;
    let stored = false;
    try {
      return await this.db.asUser(ctx.userId, async (c) => {
        // FOR UPDATE needs update rights, which inspection officers don't have.
        await vehicleOr404(c, ctx, vehicleId, ctx.role !== 'inspection_officer');
        const { rows } = await c.query(
          `insert into public.vehicle_images
             (id, tenant_id, vehicle_id, storage_path, thumb_path, kind, panel, size_bytes, width, height,
              position, is_cover)
           select $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
                  coalesce(max(position) + 1, 0),
                  $6 <> 'inspection' and not exists (select 1 from public.vehicle_images
                                                     where vehicle_id = $3 and is_cover)
             from public.vehicle_images where vehicle_id = $3
           returning id, storage_path as "path", thumb_path as "thumbPath", kind, panel, position,
                     is_cover as "isCover", size_bytes::int as "sizeBytes", width, height`,
          [
            id,
            ctx.tenant.id,
            vehicleId,
            path,
            thumbPath,
            kind,
            meta.panel ?? null,
            display.data.length + thumb.length,
            display.info.width,
            display.info.height,
          ],
        );
        await this.storage.put(MEDIA_BUCKET, path, display.data, 'image/webp');
        await this.storage.put(MEDIA_BUCKET, thumbPath, thumb, 'image/webp');
        stored = true;
        await c.query('update public.vehicles set updated_at = now() where id = $1', [vehicleId]);
        await audit(c, ctx, 'add_image', 'vehicle', vehicleId, null, { imageId: id, kind });
        return rows[0];
      });
    } catch (e) {
      if (stored) await this.storage.remove(MEDIA_BUCKET, [path, thumbPath]).catch(() => {});
      mapPgError(e);
    }
  }

  async order(ctx: TenantContext, vehicleId: string, ids: string[]) {
    return this.db.asUser(ctx.userId, async (c) => {
      await vehicleOr404(c, ctx, vehicleId, true);
      const { rows } = await c.query('select id from public.vehicle_images where vehicle_id = $1', [
        vehicleId,
      ]);
      const have = new Set(rows.map((r) => r.id));
      if (
        ids.length !== have.size ||
        new Set(ids).size !== ids.length ||
        !ids.every((i) => have.has(i))
      ) {
        throw new BadRequestException('Send every photo id of this vehicle exactly once');
      }
      await c.query(
        `update public.vehicle_images i set position = o.pos
           from unnest($2::uuid[]) with ordinality as o(id, pos)
          where i.id = o.id and i.vehicle_id = $1`,
        [vehicleId, ids],
      );
      return { ok: true };
    });
  }

  async setCover(ctx: TenantContext, vehicleId: string, imageId: string) {
    return this.db.asUser(ctx.userId, async (c) => {
      await vehicleOr404(c, ctx, vehicleId, true);
      const { rows } = await c.query(
        'select kind from public.vehicle_images where vehicle_id = $1 and id = $2',
        [vehicleId, imageId],
      );
      if (!rows[0]) throw new NotFoundException('Photo not found');
      if (rows[0].kind === 'inspection') {
        throw new BadRequestException('Inspection photos cannot be the cover');
      }
      await c.query(
        'update public.vehicle_images set is_cover = false where vehicle_id = $1 and is_cover',
        [vehicleId],
      );
      await c.query('update public.vehicle_images set is_cover = true where id = $1', [imageId]);
      return { ok: true };
    });
  }

  async removeImage(ctx: TenantContext, vehicleId: string, imageId: string) {
    const paths = await this.db.asUser(ctx.userId, async (c) => {
      await vehicleOr404(c, ctx, vehicleId, true);
      const { rows } = await c.query(
        `delete from public.vehicle_images where vehicle_id = $1 and id = $2
         returning storage_path, thumb_path, is_cover`,
        [vehicleId, imageId],
      );
      if (!rows[0]) throw new NotFoundException('Photo not found');
      if (rows[0].is_cover) {
        // Promote the next listing photo so the car keeps a cover.
        await c.query(
          `update public.vehicle_images set is_cover = true where id = (
             select id from public.vehicle_images where vehicle_id = $1 and kind <> 'inspection'
              order by position, created_at limit 1)`,
          [vehicleId],
        );
      }
      await audit(c, ctx, 'delete_image', 'vehicle', vehicleId, { imageId }, null);
      return [rows[0].storage_path, rows[0].thumb_path].filter(Boolean) as string[];
    });
    await this.storage.remove(MEDIA_BUCKET, paths).catch(() => {});
  }

  async addDocument(
    ctx: TenantContext,
    vehicleId: string,
    file: Upload | undefined,
    kind: DocumentKind,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a file to upload');
    const type = sniff(file.buffer);
    if (!type) throw new BadRequestException('Documents must be PDF, JPEG, PNG or WebP');
    const id = randomUUID();
    const path = `${ctx.tenant.id}/vehicles/${vehicleId}/documents/${id}.${EXT[type]}`;
    const fileName =
      file.originalname.replace(/[^\p{L}\p{N} ._()-]/gu, '_').slice(0, 200) ||
      `document.${EXT[type]}`;
    let stored = false;
    try {
      return await this.db.asUser(ctx.userId, async (c) => {
        await vehicleOr404(c, ctx, vehicleId, true);
        const { rows } = await c.query(
          `insert into public.vehicle_documents
             (id, tenant_id, vehicle_id, kind, file_name, storage_path, mime, size_bytes, uploaded_by)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           returning id, kind, file_name as "fileName", mime, size_bytes::int as "sizeBytes",
                     created_at as "createdAt"`,
          [
            id,
            ctx.tenant.id,
            vehicleId,
            kind,
            fileName,
            path,
            type,
            file.buffer.length,
            ctx.userId,
          ],
        );
        await this.storage.put(DOCS_BUCKET, path, file.buffer, type);
        stored = true;
        await audit(c, ctx, 'add_document', 'vehicle', vehicleId, null, { documentId: id, kind });
        return rows[0];
      });
    } catch (e) {
      if (stored) await this.storage.remove(DOCS_BUCKET, [path]).catch(() => {});
      mapPgError(e);
    }
  }

  /** 5-minute signed link; every view is written to the audit log. */
  async documentUrl(ctx: TenantContext, vehicleId: string, docId: string) {
    const path = await this.db.asUser(ctx.userId, async (c) => {
      const { rows } = await c.query(
        `select storage_path from public.vehicle_documents
          where tenant_id = $1 and vehicle_id = $2 and id = $3`,
        [ctx.tenant.id, vehicleId, docId],
      );
      if (!rows[0]) throw new NotFoundException('Document not found');
      await audit(c, ctx, 'view_document', 'vehicle', vehicleId, null, { documentId: docId });
      return rows[0].storage_path as string;
    });
    return { url: await this.storage.signedUrl(DOCS_BUCKET, path, 300), expiresIn: 300 };
  }

  async removeDocument(ctx: TenantContext, vehicleId: string, docId: string) {
    const path = await this.db.asUser(ctx.userId, async (c) => {
      const { rows } = await c.query(
        `delete from public.vehicle_documents where tenant_id = $1 and vehicle_id = $2 and id = $3
         returning storage_path, kind, file_name`,
        [ctx.tenant.id, vehicleId, docId],
      );
      if (!rows[0]) throw new NotFoundException('Document not found');
      await audit(c, ctx, 'delete_document', 'vehicle', vehicleId, {
        documentId: docId,
        kind: rows[0].kind,
        fileName: rows[0].file_name,
      });
      return rows[0].storage_path as string;
    });
    await this.storage.remove(DOCS_BUCKET, [path]).catch(() => {});
  }
}


