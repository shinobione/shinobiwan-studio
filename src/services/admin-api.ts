import { studioConfig } from './config';

const METADATA_VALIDATION_INTENT = 'metadata-validate-v1';
const METADATA_SAVE_INTENT = 'metadata-save-v1';
const ALLOWED_BRIDGE_WRITE_CAPABILITIES = new Set(['metadata', 'lyrics', 'lyrics-sync', 'sonictrace-analysis']);
const TRANSIENT_ADMIN_READ_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

export type AdminReadFailureKind = 'access-or-cors' | 'http' | 'timeout' | 'transport' | 'invalid-response';
export type AdminAssetKind = 'audio' | 'cover' | 'thumbnail' | 'video' | 'lyrics';

export class AdminReadError extends Error {
  readonly kind: AdminReadFailureKind;
  readonly status: number | null;

  constructor(kind: AdminReadFailureKind, message: string, status: number | null = null) {
    super(message);
    this.name = 'AdminReadError';
    this.kind = kind;
    this.status = status;
  }
}

export class AdminValidationError extends Error {
  readonly status: number | null;
  readonly code: string | null;
  readonly currentUpdatedAt: string | null;

  constructor(message: string, status: number | null = null, code: string | null = null, currentUpdatedAt: string | null = null) {
    super(message);
    this.name = 'AdminValidationError';
    this.status = status;
    this.code = code;
    this.currentUpdatedAt = currentUpdatedAt;
  }
}

export class AdminSaveError extends Error {
  readonly status: number | null;
  readonly code: string | null;
  readonly currentUpdatedAt: string | null;
  readonly rollback: AdminMetadataRollback | null;

  constructor(
    message: string,
    status: number | null = null,
    code: string | null = null,
    currentUpdatedAt: string | null = null,
    rollback: AdminMetadataRollback | null = null,
  ) {
    super(message);
    this.name = 'AdminSaveError';
    this.status = status;
    this.code = code;
    this.currentUpdatedAt = currentUpdatedAt;
    this.rollback = rollback;
  }
}

export interface AdminBridgeHealth {
  ok?: boolean;
  service?: string;
  version?: string;
  trackManagerVersion?: string;
  authenticatedEmail?: string | null;
  allowedOrigin?: string;
  capabilities?: {
    read?: string[];
    validate?: string[];
    write?: string[];
    manage?: string[];
  };
}

export interface AdminAssetState {
  present?: boolean;
  filename?: string | null;
  key?: string | null;
  size?: number | null;
  contentType?: string | null;
  etag?: string | null;
  uploaded?: string | null;
}

export interface AdminQuality {
  state?: string | null;
  publishable?: boolean | null;
  counts?: {
    error?: number;
    warning?: number;
    info?: number;
  } | null;
  timestampsAvailable?: boolean;
  lyricsStatus?: 'missing' | 'invalid' | 'unsynced' | 'synced' | null;
}

export interface AdminManifest {
  creationOperationId?: string;
  slug?: string;
  title?: string;
  status?: string;
  type?: string;
  year?: number | null;
  releaseDate?: string | null;
  album?: { id?: string; title?: string } | null;
  genres?: string[];
  tags?: string[];
  moods?: string[];
  themes?: string[];
  era?: string | null;
  energy?: string | null;
  languages?: string[];
  bpm?: number | null;
  key?: string | null;
  keyConfidence?: number | null;
  explicit?: boolean | null;
  duration?: number | null;
  accent?: string | null;
  accent2?: string | null;
  assets?: Partial<Record<AdminAssetKind, string | null>>;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type AdminMetadataPatch = Pick<AdminManifest,
  | 'title'
  | 'status'
  | 'type'
  | 'year'
  | 'releaseDate'
  | 'album'
  | 'genres'
  | 'tags'
  | 'moods'
  | 'themes'
  | 'era'
  | 'energy'
  | 'languages'
  | 'bpm'
  | 'key'
  | 'keyConfidence'
  | 'explicit'
  | 'accent'
  | 'accent2'
>;

export interface AdminMetadataValidationResponse {
  ok?: boolean;
  validationOnly?: boolean;
  valid?: boolean;
  trackId?: string;
  expectedUpdatedAt?: string;
  changedFields?: string[];
  proposed?: AdminManifest;
  quality?: AdminQuality | null;
  authenticatedEmail?: string | null;
  code?: string;
  currentUpdatedAt?: string | null;
  error?: string;
}

export interface AdminMetadataRollback {
  manifestRestored?: boolean;
  catalogRestored?: boolean;
}

export interface AdminMetadataSaveResponse {
  ok?: boolean;
  saved?: boolean;
  noChange?: boolean;
  trackId?: string;
  previousUpdatedAt?: string | null;
  updatedAt?: string | null;
  changedFields?: string[];
  track?: AdminManifest;
  quality?: AdminQuality | null;
  catalogRebuilt?: boolean;
  catalogGeneratedAt?: string | null;
  catalogCount?: number | null;
  authenticatedEmail?: string | null;
  code?: string;
  currentUpdatedAt?: string | null;
  error?: string;
  rollback?: AdminMetadataRollback | null;
  clientVerified?: boolean;
  verificationWarning?: string | null;
}

export interface AdminTrackSummary {
  slug?: string;
  title?: string;
  status?: string;
  type?: string;
  year?: number | null;
  releaseDate?: string | null;
  album?: { id?: string; title?: string } | null;
  genres?: string[];
  moods?: string[];
  themes?: string[];
  languages?: string[];
  explicit?: boolean | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  complete?: boolean;
  totalBytes?: number;
  sequence?: number | null;
  order?: number | null;
  position?: number | null;
  assets?: Partial<Record<AdminAssetKind, AdminAssetState | null>>;
  quality?: AdminQuality | null;
}

export interface AdminTracksResponse {
  ok?: boolean;
  tracks?: AdminTrackSummary[];
  legacyTracks?: unknown[];
  albums?: unknown[];
  albumTotals?: { total?: number; published?: number; draft?: number; archived?: number; trackRefs?: number };
  catalogProjection?: { present?: boolean; valid?: boolean; schemaVersion?: number | null; generatedAt?: string | null; generationId?: string | null; count?: number | null } | null;
  totals?: {
    total?: number;
    published?: number;
    draft?: number;
    archived?: number;
    incomplete?: number;
    bytes?: number;
  };
}

export interface AdminTrackResponse {
  ok?: boolean;
  track?: {
    manifest?: AdminManifest;
    assets?: Partial<Record<AdminAssetKind, AdminAssetState | null>>;
    quality?: AdminQuality | null;
  };
}

function baseUrl(): string {
  return studioConfig.trackManagerUrl.replace(/\/$/, '');
}

function isWorkerJsonResponse(response: Response): boolean {
  const contentType = response.headers.get('content-type') || '';
  return contentType.toLowerCase().includes('application/json');
}

function isTransientAdminReadError(reason: unknown): reason is AdminReadError {
  return reason instanceof AdminReadError && (
    reason.kind === 'timeout'
    || reason.kind === 'transport'
    || (reason.kind === 'http' && reason.status !== null && TRANSIENT_ADMIN_READ_STATUSES.has(reason.status))
  );
}

async function fetchAdminJsonOnce<T>(path: string, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetch(`${baseUrl()}${path}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'include',
        mode: 'cors',
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new AdminReadError('timeout', 'Track Manager private read timed out.');
      }
      throw new AdminReadError(
        'transport',
        'Track Manager private read transport was interrupted.',
      );
    }

    if (!isWorkerJsonResponse(response)) {
      if (TRANSIENT_ADMIN_READ_STATUSES.has(response.status)) {
        throw new AdminReadError('http', `Track Manager private read returned transient HTTP ${response.status} without JSON.`, response.status);
      }
      throw new AdminReadError(
        'access-or-cors',
        'Cloudflare Access session is not available to Studio. Public catalog fallback remains active.',
        response.status || null,
      );
    }

    if (!response.ok) {
      const kind: AdminReadFailureKind = response.status === 401 || response.status === 403
        ? 'access-or-cors'
        : 'http';
      throw new AdminReadError(kind, `Track Manager private read returned HTTP ${response.status}.`, response.status);
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new AdminReadError('invalid-response', 'Track Manager private read returned invalid JSON.', response.status);
    }
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

async function fetchAdminJson<T>(path: string, timeoutMs = 4500): Promise<T> {
  let firstTransientFailure: AdminReadError | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await fetchAdminJsonOnce<T>(path, timeoutMs);
    } catch (reason) {
      if (attempt === 0 && isTransientAdminReadError(reason)) {
        firstTransientFailure = reason;
        continue;
      }
      if (firstTransientFailure && reason instanceof AdminReadError) {
        throw new AdminReadError(
          reason.kind,
          `Track Manager private read failed after one bounded transient retry. ${reason.message}`,
          reason.status,
        );
      }
      throw reason;
    }
  }
  throw new AdminReadError('transport', 'Track Manager private read retry loop ended unexpectedly.');
}

async function postAdminValidation<T>(path: string, body: unknown, timeoutMs = 7000): Promise<T> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetch(`${baseUrl()}${path}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'text/plain;charset=UTF-8',
        },
        body: JSON.stringify(body),
        cache: 'no-store',
        credentials: 'include',
        mode: 'cors',
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new AdminValidationError('Track Manager metadata validation timed out.');
      }
      throw new AdminValidationError('Metadata validation is unavailable. Authenticate with Cloudflare Access and retry.');
    }

    if (!isWorkerJsonResponse(response)) {
      throw new AdminValidationError('Cloudflare Access session is not available to Studio metadata validation.', response.status || null);
    }

    let payload: AdminMetadataValidationResponse;
    try {
      payload = (await response.json()) as AdminMetadataValidationResponse;
    } catch {
      throw new AdminValidationError('Track Manager metadata validation returned invalid JSON.', response.status || null);
    }

    if (!response.ok) {
      throw new AdminValidationError(
        payload.error || `Track Manager metadata validation returned HTTP ${response.status}.`,
        response.status,
        payload.code || null,
        payload.currentUpdatedAt || null,
      );
    }

    return payload as T;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

async function postAdminSave(path: string, body: unknown, timeoutMs = 12000): Promise<AdminMetadataSaveResponse> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetch(`${baseUrl()}${path}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'text/plain;charset=UTF-8',
        },
        body: JSON.stringify(body),
        cache: 'no-store',
        credentials: 'include',
        mode: 'cors',
        signal: controller.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new AdminSaveError('Track Manager metadata save timed out. Do not retry blindly; reload the canonical workspace first.');
      }
      throw new AdminSaveError('Metadata save is unavailable. Authenticate with Cloudflare Access and reload the canonical workspace before retrying.');
    }

    if (!isWorkerJsonResponse(response)) {
      throw new AdminSaveError('Cloudflare Access session is not available to Studio metadata save.', response.status || null);
    }

    let payload: AdminMetadataSaveResponse;
    try {
      payload = (await response.json()) as AdminMetadataSaveResponse;
    } catch {
      throw new AdminSaveError('Track Manager metadata save returned invalid JSON. Do not retry until the canonical track has been reloaded.', response.status || null);
    }

    if (!response.ok) {
      throw new AdminSaveError(
        payload.error || `Track Manager metadata save returned HTTP ${response.status}.`,
        response.status,
        payload.code || null,
        payload.currentUpdatedAt || null,
        payload.rollback || null,
      );
    }

    return payload;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

export function adminMediaUrl(trackId: string, kind: AdminAssetKind): string {
  return `${baseUrl()}/api/media/${encodeURIComponent(trackId)}/${kind}`;
}

export async function getAdminBridgeHealth(): Promise<AdminBridgeHealth> {
  const payload = await fetchAdminJson<AdminBridgeHealth>('/api/studio/health');
  const writeCapabilities = payload.capabilities?.write ?? [];
  const unexpectedWrites = writeCapabilities.filter(capability => !ALLOWED_BRIDGE_WRITE_CAPABILITIES.has(capability));
  if (payload.ok === false || unexpectedWrites.length) {
    throw new AdminReadError('invalid-response', 'Track Manager Studio bridge exposed an unexpected production write capability.');
  }
  return payload;
}

const ADMIN_TRACKS_PATH = '/api/studio/tracks';
const ADMIN_TRACK_PAGE_SIZE = 4;
const ADMIN_TRACK_READ_TIMEOUT_MS = 7000;

interface AdminTracksInventory extends AdminTracksResponse {
  slugs?: unknown;
  revision?: unknown;
}

interface AdminTracksPage {
  ok?: boolean;
  requestedSlugs?: unknown;
  tracks?: AdminTrackSummary[];
  skippedSlugs?: unknown;
  sequenceFallbackSlugs?: unknown;
}

function invalidTrackInventory(detail: string): never {
  throw new AdminReadError('invalid-response', 'Track Manager returned an incomplete or invalid Studio catalog response: ' + detail + '. Retry private read.');
}

function validTrackSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 512 && /^[a-z0-9][a-z0-9-]{0,119}(?:\/[a-z0-9][a-z0-9-]{0,119})*$/.test(value);
}

function uniqueSlugs(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || !value.every(validTrackSlug) || new Set(value).size !== value.length) invalidTrackInventory(label);
  return value;
}

function sameSlugSet(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every(slug => right.includes(slug));
}

function inventoryIdentity(payload: AdminTracksInventory): { slugs: string[]; revision: string } {
  if (!payload || payload.ok !== true || typeof payload.revision !== 'string' || !/^[0-9a-f]{64}$/.test(payload.revision)
      || !Array.isArray(payload.legacyTracks) || !Array.isArray(payload.albums)
      || !payload.albumTotals || typeof payload.albumTotals !== 'object'
      || !payload.catalogProjection || typeof payload.catalogProjection !== 'object') invalidTrackInventory('inventory envelope');
  return { slugs: uniqueSlugs(payload.slugs, 'inventory slugs'), revision: payload.revision };
}

function trackSlugs(tracks: AdminTrackSummary[] | undefined): string[] {
  if (!Array.isArray(tracks) || tracks.some(track => !track || typeof track !== 'object' || typeof track.title !== 'string' || typeof track.status !== 'string')) invalidTrackInventory('track summaries');
  return uniqueSlugs(tracks.map(track => track.slug), 'track summary slugs');
}

function trackTimestamp(track: AdminTrackSummary): number | null {
  const date = (value: string | null | undefined) => {
    const parsed = Date.parse(value || '');
    return Number.isFinite(parsed) ? parsed : null;
  };
  return date(track.releaseDate) || date(track.createdAt) || date(track.updatedAt) || null;
}

function trackSequence(track: AdminTrackSummary, index: number): number {
  for (const candidate of [track.sequence, track.order, track.position]) {
    const value = Number(candidate);
    if (Number.isFinite(value)) return value;
  }
  const match = String(track.slug || '').match(/(?:^|[-_])(\d+)$/);
  return match ? Number(match[1]) : index;
}

function restoreTrackOrder(tracks: AdminTrackSummary[], fallbackSlugs: Set<string>): AdminTrackSummary[] {
  // Reconstruct Track Manager's original pre-Feature11 order before assigning global
  // fallback sequences; a page-local sequence is never treated as global evidence.
  const manifestPath = (track: AdminTrackSummary) => track.slug + '/manifest.json';
  const enriched = [...tracks]
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
      || String(a.title || '').localeCompare(String(b.title || ''))
      || (manifestPath(a) < manifestPath(b) ? -1 : manifestPath(a) > manifestPath(b) ? 1 : 0))
    .map((track, index) => fallbackSlugs.has(track.slug!) ? { ...track, sequence: index } : track);
  return enriched.map((track, index) => ({ track, index })).sort((left, right) => {
    const leftTime = trackTimestamp(left.track);
    const rightTime = trackTimestamp(right.track);
    if (leftTime !== null || rightTime !== null) {
      if (leftTime === null) return 1;
      if (rightTime === null) return -1;
      if (leftTime !== rightTime) return rightTime - leftTime;
    }
    return trackSequence(right.track, right.index) - trackSequence(left.track, left.index)
      || String(left.track.title || '').localeCompare(String(right.track.title || ''), 'fr', { numeric: true, sensitivity: 'base' });
  }).map(entry => entry.track);
}

function trackTotals(tracks: AdminTrackSummary[]): NonNullable<AdminTracksResponse['totals']> {
  const totals = { total: tracks.length, published: 0, draft: 0, archived: 0, incomplete: 0, bytes: 0 };
  for (const track of tracks) {
    if (track.status === 'published' || track.status === 'draft' || track.status === 'archived') totals[track.status]++;
    if (!track.complete) totals.incomplete++;
    totals.bytes += Number(track.totalBytes || 0);
  }
  return totals;
}

export async function getAdminTracks(): Promise<AdminTracksResponse> {
  const inventoryPath = ADMIN_TRACKS_PATH + '?view=inventory';
  const inventory = await fetchAdminJson<AdminTracksInventory>(inventoryPath, ADMIN_TRACK_READ_TIMEOUT_MS);
  // Older backends ignore view=inventory and return their original complete
  // unpaginated shape. Do not retry the expensive legacy route after any page error.
  if (inventory && !Object.prototype.hasOwnProperty.call(inventory, 'slugs')) {
    if (inventory.ok !== true) invalidTrackInventory('legacy response');
    const slugs = trackSlugs(inventory.tracks);
    if (inventory.totals?.total !== slugs.length) invalidTrackInventory('legacy total mismatch');
    return inventory;
  }
  const initial = inventoryIdentity(inventory);
  const tracks: AdminTrackSummary[] = [];
  const fallbackSlugs = new Set<string>();
  const seen = new Set<string>();
  for (let offset = 0; offset < initial.slugs.length; offset += ADMIN_TRACK_PAGE_SIZE) {
    const requested = initial.slugs.slice(offset, offset + ADMIN_TRACK_PAGE_SIZE);
    const query = requested.map(slug => '&slug=' + encodeURIComponent(slug)).join('');
    // Intentionally sequential: each Worker invocation performs full quality/lyrics inspection.
    const page = await fetchAdminJson<AdminTracksPage>(ADMIN_TRACKS_PATH + '?view=page' + query, ADMIN_TRACK_READ_TIMEOUT_MS);
    if (!page || page.ok !== true) invalidTrackInventory('page envelope');
    const echoed = uniqueSlugs(page.requestedSlugs, 'page requested slugs');
    const returned = trackSlugs(page.tracks);
    if (page.tracks!.some(track => typeof track.complete !== 'boolean' || typeof track.totalBytes !== 'number' || !Number.isFinite(track.totalBytes) || track.totalBytes < 0)) invalidTrackInventory('page totals evidence');
    const skipped = uniqueSlugs(page.skippedSlugs, 'page skipped slugs');
    const fallback = uniqueSlugs(page.sequenceFallbackSlugs, 'page sequence fallback slugs');
    if (echoed.length !== requested.length || echoed.some((slug, index) => requested[index] !== slug) || skipped.length || !sameSlugSet(returned, requested)
      || fallback.some(slug => !returned.includes(slug)) || returned.some(slug => seen.has(slug))) invalidTrackInventory('page membership or skipped canonical manifest');
    for (const slug of returned) seen.add(slug);
    for (const slug of fallback) fallbackSlugs.add(slug);
    tracks.push(...page.tracks!);
  }
  const finalInventory = inventoryIdentity(await fetchAdminJson<AdminTracksInventory>(inventoryPath, ADMIN_TRACK_READ_TIMEOUT_MS));
  if (finalInventory.revision !== initial.revision || finalInventory.slugs.length !== initial.slugs.length
      || finalInventory.slugs.some((slug, index) => initial.slugs[index] !== slug)) {
    throw new AdminReadError('invalid-response', 'Track Manager catalog changed during private read. Retry private read; no partial catalog was accepted.');
  }
  if (seen.size !== initial.slugs.length) invalidTrackInventory('merged inventory membership');
  return { ok: true, tracks: restoreTrackOrder(tracks, fallbackSlugs), totals: trackTotals(tracks),
    legacyTracks: inventory.legacyTracks, albums: inventory.albums, albumTotals: inventory.albumTotals,
    catalogProjection: inventory.catalogProjection };
}

export async function getAdminTrack(trackId: string): Promise<AdminTrackResponse> {
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(trackId)) throw new Error('Invalid trackId.');
  const payload = await fetchAdminJson<AdminTrackResponse>(`/api/studio/tracks/${encodeURIComponent(trackId)}`, 7000);
  if (payload.ok === false || !payload.track?.manifest) {
    throw new AdminReadError('invalid-response', 'Track Manager returned an invalid Studio track response.');
  }
  return payload;
}

export async function validateAdminTrackMetadata(
  trackId: string,
  expectedUpdatedAt: string,
  metadata: AdminMetadataPatch,
): Promise<AdminMetadataValidationResponse> {
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(trackId)) throw new Error('Invalid trackId.');
  if (!expectedUpdatedAt.trim()) throw new AdminValidationError('Canonical updatedAt revision is required for validation.');

  const payload = await postAdminValidation<AdminMetadataValidationResponse>(
    `/api/studio/tracks/${encodeURIComponent(trackId)}/metadata/validate`,
    { intent: METADATA_VALIDATION_INTENT, expectedUpdatedAt, metadata },
  );
  if (payload.ok === false || payload.validationOnly !== true || !payload.proposed) {
    throw new AdminValidationError('Track Manager returned an invalid metadata validation response.');
  }
  return payload;
}

export async function saveAdminTrackMetadata(
  trackId: string,
  expectedUpdatedAt: string,
  metadata: AdminMetadataPatch,
): Promise<AdminMetadataSaveResponse> {
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(trackId)) throw new Error('Invalid trackId.');
  if (!expectedUpdatedAt.trim()) throw new AdminSaveError('Canonical updatedAt revision is required for save.');

  const health = await getAdminBridgeHealth();
  const writeCapabilities = health.capabilities?.write ?? [];
  if (!writeCapabilities.includes('metadata')) {
    throw new AdminSaveError('Track Manager does not currently advertise the guarded metadata write capability. Save stays locked.');
  }

  const payload = await postAdminSave(
    `/api/studio/tracks/${encodeURIComponent(trackId)}/metadata/save`,
    { intent: METADATA_SAVE_INTENT, expectedUpdatedAt, metadata },
  );

  if (payload.ok === false || !payload.track || (payload.saved !== true && payload.noChange !== true)) {
    throw new AdminSaveError('Track Manager returned an invalid metadata save response. Reload the canonical workspace before retrying.');
  }

  const expectedRevision = payload.updatedAt || payload.track.updatedAt || expectedUpdatedAt;
  let clientVerified = false;
  let verificationWarning: string | null = null;
  try {
    const reread = await getAdminTrack(trackId);
    const rereadRevision = reread.track?.manifest?.updatedAt || null;
    if (rereadRevision === expectedRevision) {
      clientVerified = true;
    } else {
      verificationWarning = `Canonical reread returned revision ${rereadRevision || 'none'} instead of ${expectedRevision}. Reload before any further edit.`;
    }
  } catch (reason) {
    verificationWarning = `Server reported the save as successful, but Studio could not complete its second canonical reread (${reason instanceof Error ? reason.message : String(reason)}). Reload before any further edit.`;
  }

  return { ...payload, clientVerified, verificationWarning };
}

// Phase 4B.2A: Build 11 recognizes the future lyrics bridge capability so a
// v5.12/v1.4 backend can truthfully advertise write:["metadata","lyrics"]
// without knocking private reads into fallback. No lyrics validation/save client
// exists yet; metadata remains the only callable Studio production write.
export const adminService = Object.freeze({
  fallbackUrl: studioConfig.trackManagerUrl,
  bridgeHealthUrl: `${baseUrl()}/api/studio/health`,
  metadataValidationIntent: METADATA_VALIDATION_INTENT,
  metadataValidationTransport: 'text/plain-simple-request',
  metadataWriteIntent: METADATA_SAVE_INTENT,
  metadataWriteTransport: 'text/plain-simple-request',
  recognizedWriteCapabilities: ['metadata', 'lyrics', 'lyrics-sync', 'sonictrace-analysis'] as const,
  privateReadRetryPolicy: 'one-retry-timeout-transport-transient-http-no-access-retry',
  privateReadMaxAttempts: 2,
  validationEnabled: true,
  writesEnabled: true,
  writeCapabilities: ['metadata'] as const,
  lyricsWriteEnabled: false,
});
