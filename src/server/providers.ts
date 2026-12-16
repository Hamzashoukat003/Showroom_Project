// Ported from the AUTONEX API into GULF MOTORS' own server code. It no longer depends on AUTONEX.
import 'server-only';
// Social publishing: token encryption, the shared provider contract, and caption templates.
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { formatPKR } from './shared';

// ── Token encryption (AES-256-GCM, key from TOKEN_ENCRYPTION_KEY) ─────────

function key(): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY ?? '';
  const k = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, 'hex') : Buffer.from(raw, 'base64');
  if (k.length !== 32) {
    throw new Error('TOKEN_ENCRYPTION_KEY must be 32 bytes (64 hex chars or base64)');
  }
  return k;
}

/** "v1.<iv>.<tag>.<ciphertext>" (base64url parts). */
export function encryptToken(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv, c.getAuthTag(), data]
    .map((p) => (typeof p === 'string' ? p : p.toString('base64url')))
    .join('.');
}

export function decryptToken(enc: string): string {
  const [v, iv, tag, data] = enc.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Unknown token format');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
}

// ── Provider contract ──────────────────────────────────────────────────────

export interface PublishInput {
  caption: string;
  imageUrls: string[];
  link: string;
  /** The job id; providers that support idempotency keys pass it on. */
  idempotencyKey: string;
  attempt: number;
  account: { externalId: string; accessToken: string | null };
}

export interface PublishResult {
  /** The platform's post or listing id — required to count as published. */
  externalId: string;
  url: string | null;
}

/** A failure worth retrying (rate limit, timeout, 5xx). Anything else is permanent. */
export class RetryableError extends Error {}

export interface Provider {
  id: ProviderId;
  label: string;
  /** api: published through the official API. manual: staff post it themselves. */
  mode: 'api' | 'manual';
  limits: { caption: number; images: number; clickableLinks: boolean };
  /** Can jobs run now? */
  available(): boolean;
  /** Plain-language reason when not available. */
  status(): string;
  publish?(input: PublishInput): Promise<PublishResult>;
}

export const PROVIDER_IDS = ['facebook', 'instagram', 'tiktok', 'x', 'olx', 'sandbox'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

/** The test channel: only with a database on this computer, never on Vercel. */
const sandboxOn = () =>
  process.env.SOCIAL_SANDBOX === 'true' &&
  /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? '') &&
  !process.env.VERCEL;

/**
 * Official-API platforms. Each needs a developer app registered by the Founder, app review where
 * the platform requires it, and explicit approval before anything is published. Until then the
 * adapter reports "not configured" and no request is ever sent.
 */
function officialApi(
  id: ProviderId,
  label: string,
  limits: Provider['limits'],
  needs: string,
): Provider {
  return {
    id,
    label,
    mode: 'api',
    limits,
    available: () => false,
    status: () =>
      `Not configured. Needs ${needs} registered and approved by the showroom platform owner.`,
  };
}

export const PROVIDERS: Record<ProviderId, Provider> = {
  facebook: officialApi(
    'facebook',
    'Facebook Page',
    { caption: 5000, images: 10, clickableLinks: true },
    'a Meta developer app (Pages publishing permissions, app review)',
  ),
  instagram: officialApi(
    'instagram',
    'Instagram (Professional)',
    { caption: 2200, images: 10, clickableLinks: false },
    'a Meta developer app with Instagram content publishing (app review)',
  ),
  tiktok: officialApi(
    'tiktok',
    'TikTok',
    { caption: 2200, images: 10, clickableLinks: false },
    'a TikTok for Developers app with Content Posting API access (audit)',
  ),
  x: officialApi(
    'x',
    'X (Twitter)',
    { caption: 280, images: 4, clickableLinks: true },
    'an X developer account on a paid API tier',
  ),
  olx: {
    id: 'olx',
    label: 'OLX Pakistan',
    mode: 'manual',
    limits: { caption: 4000, images: 20, clickableLinks: false },
    available: () => true,
    status: () =>
      'Manual. No authorised OLX Pakistan API is available to us, so this system prepares the listing and staff post it on OLX themselves.',
  },
  sandbox: {
    id: 'sandbox',
    label: 'Test channel (local only)',
    mode: 'api',
    limits: { caption: 5000, images: 10, clickableLinks: true },
    available: sandboxOn,
    status: () =>
      sandboxOn()
        ? 'Local test channel: simulates a platform without contacting anyone. Add #fail-once or #fail to a caption to test retries and failures.'
        : 'Off (only for local development).',
    async publish(input) {
      if (input.caption.includes('#fail-once') && input.attempt === 1) {
        throw new RetryableError('Test channel: simulated rate limit (429)');
      }
      if (/#fail(?![\w-])/.test(input.caption))
        throw new Error('Test channel: simulated rejection (400)');
      return { externalId: `sandbox-${randomUUID()}`, url: null };
    },
  },
};

// ── Captions ───────────────────────────────────────────────────────────────

export interface CaptionVehicle {
  modelYear: number;
  make: string;
  model: string;
  variant: string | null;
  askingPricePkr: string | null;
  mileageKm: number | null;
  fuel: string | null;
  transmission: string | null;
  registrationCity: string | null;
  summary: string | null;
  title: string | null;
}

const cap = (s: string | null) =>
  s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : null;
const tag = (s: string) => `#${s.replace(/[^a-z0-9]/gi, '')}`;

/** Ready-to-edit caption per platform, from public listing fields only. */
export function defaultCaption(
  provider: ProviderId,
  v: CaptionVehicle,
  showroom: string,
  link: string,
) {
  const name = v.title || `${v.modelYear} ${v.make} ${v.model}${v.variant ? ` ${v.variant}` : ''}`;
  const price = v.askingPricePkr ? formatPKR(v.askingPricePkr) : 'Call for price';
  const specs = [
    v.mileageKm != null ? `${v.mileageKm.toLocaleString('en-US')} km` : null,
    cap(v.fuel),
    cap(v.transmission),
    v.registrationCity ? `${v.registrationCity} registered` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const tags = [tag(v.make), tag(v.model), '#cars', '#Pakistan', '#forsale'].join(' ');
  switch (provider) {
    case 'x': {
      const base = `${name} — ${price}\n${specs}\n${link}`;
      return base.length <= 280 ? base : `${name} — ${price}\n${link}`.slice(0, 280);
    }
    case 'instagram':
    case 'tiktok':
      return [`${name}`, price, specs, v.summary, `Available at ${showroom}. Link in bio.`, tags]
        .filter(Boolean)
        .join('\n\n');
    case 'olx':
      return [
        name.slice(0, 70),
        '',
        `Price: ${price}`,
        specs,
        v.summary ?? '',
        '',
        `Available at ${showroom}. Inspection report and more photos: ${link}`,
      ].join('\n');
    default:
      return [`${name} — ${price}`, specs, v.summary, `Details and photos: ${link}`, tags]
        .filter(Boolean)
        .join('\n\n');
  }
}

/** Errors stored in logs: no tokens, bounded length. */
export function safeError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg
    .replace(/(access_token|token|secret|key)=([^&\s]+)/gi, '$1=[hidden]')
    .replace(/Bearer\s+\S+/gi, 'Bearer [hidden]')
    .slice(0, 500);
}
