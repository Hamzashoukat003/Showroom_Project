// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
import { ForbiddenException } from './http';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';

/** Public-read bucket (WebP photos) and private bucket (documents, signed URLs only). */
export const MEDIA_BUCKET = 'vehicle-media';
export const DOCS_BUCKET = 'vehicle-documents';
type Bucket = typeof MEDIA_BUCKET | typeof DOCS_BUCKET;

export interface StorageDriver {
  put(bucket: Bucket, path: string, body: Buffer, contentType: string): Promise<void>;
  remove(bucket: Bucket, paths: string[]): Promise<void>;
  /** Short-lived URL for a private object. */
  signedUrl(bucket: Bucket, path: string, expiresIn: number): Promise<string>;
}

export const STORAGE = Symbol('STORAGE');

const SAFE_PATH =
  /^[0-9a-f-]{36}\/vehicles\/[0-9a-f-]{36}\/(images|documents)\/[A-Za-z0-9_.-]{1,80}$/;
function checkPath(path: string) {
  if (!SAFE_PATH.test(path)) throw new Error(`Refusing unsafe storage path: ${path}`);
}

export function createStorage(): StorageDriver {
  const driver = process.env.STORAGE_DRIVER ?? 'supabase';
  if (driver === 'local') {
    if (process.env.VERCEL) {
      throw new Error('STORAGE_DRIVER=local is for this computer only, never on Vercel');
    }
    return new LocalStorage();
  }
  return new SupabaseStorage();
}

// ── Supabase Storage (REST, service role — server only) ────────────────────

class SupabaseStorage implements StorageDriver {
  private readonly url = (
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ''
  ).replace(/\/$/, '');
  private readonly key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

  private async req(method: string, path: string, body?: BodyInit, type?: string) {
    if (!this.url || !this.key) throw new Error('Supabase Storage is not configured');
    const res = await fetch(`${this.url}/storage/v1${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.key}`,
        apikey: this.key,
        ...(type ? { 'content-type': type } : {}),
        ...(method === 'POST' && type !== 'application/json' ? { 'x-upsert': 'true' } : {}),
      },
      body,
    });
    if (!res.ok) throw new Error(`Storage ${method} failed: ${res.status}`);
    return res;
  }

  async put(bucket: Bucket, path: string, body: Buffer, contentType: string) {
    checkPath(path);
    await this.req('POST', `/object/${bucket}/${path}`, new Uint8Array(body), contentType);
  }

  async remove(bucket: Bucket, paths: string[]) {
    if (!paths.length) return;
    paths.forEach(checkPath);
    await this.req(
      'DELETE',
      `/object/${bucket}`,
      JSON.stringify({ prefixes: paths }),
      'application/json',
    );
  }

  async signedUrl(bucket: Bucket, path: string, expiresIn: number) {
    checkPath(path);
    const res = await this.req(
      'POST',
      `/object/sign/${bucket}/${path}`,
      JSON.stringify({ expiresIn }),
      'application/json',
    );
    const { signedURL } = (await res.json()) as { signedURL: string };
    return `${this.url}/storage/v1${signedURL}`;
  }
}

// ── Local folder (development only) ────────────────────────────────────────

function localRoot() {
  return resolve(process.env.LOCAL_STORAGE_DIR ?? join(process.cwd(), '.storage'));
}
function localSecret() {
  return process.env.TOKEN_ENCRYPTION_KEY || process.env.SUPABASE_JWT_SECRET || 'local-dev-only';
}
function sign(bucket: string, path: string, exp: number) {
  return createHmac('sha256', localSecret()).update(`${bucket}/${path}:${exp}`).digest('hex');
}
function fileFor(bucket: string, path: string) {
  const root = localRoot();
  const file = resolve(root, bucket, path);
  if (!file.startsWith(root + sep)) throw new ForbiddenException();
  return file;
}

class LocalStorage implements StorageDriver {
  private readonly base = (
    (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')).replace(/\/$/, '')
  ).replace(/\/$/, '');

  async put(bucket: Bucket, path: string, body: Buffer) {
    checkPath(path);
    const file = fileFor(bucket, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, body);
  }

  async remove(bucket: Bucket, paths: string[]) {
    paths.forEach(checkPath);
    await Promise.all(paths.map((p) => rm(fileFor(bucket, p), { force: true })));
  }

  async signedUrl(bucket: Bucket, path: string, expiresIn: number) {
    checkPath(path);
    const exp = Math.floor(Date.now() / 1000) + expiresIn;
    return `${this.base}/local-storage/sign/${bucket}/${path}?exp=${exp}&sig=${sign(bucket, path, exp)}`;
  }
}

const TYPES: Record<string, string> = {
  webp: 'image/webp',
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  png: 'image/png',
};

/**
 * Development only: serves the local folder the way Supabase does. Photos are public; documents need a valid,
 * unexpired signature. Returns null when not allowed or not found.
 */
export async function readLocal(kind: 'public' | 'sign', bucket: string, path: string, exp?: string | null, sig?: string | null) {
  if ((process.env.STORAGE_DRIVER ?? 'supabase') !== 'local' || process.env.VERCEL) return null;
  try {
    checkPath(path);
    if (kind === 'public' && bucket !== MEDIA_BUCKET) return null;
    if (kind === 'sign') {
      if (bucket !== DOCS_BUCKET) return null;
      const expN = Number(exp);
      const expected = Buffer.from(sign(DOCS_BUCKET, path, expN));
      const given = Buffer.from(String(sig ?? ''));
      if (!Number.isInteger(expN) || expN < Date.now() / 1000 || given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    }
    const body = await readFile(fileFor(bucket, path));
    return { body, type: TYPES[path.split('.').pop() ?? ''] ?? 'application/octet-stream', cache: bucket === MEDIA_BUCKET ? 'public, max-age=31536000, immutable' : 'private, no-store' };
  } catch {
    return null;
  }
}
