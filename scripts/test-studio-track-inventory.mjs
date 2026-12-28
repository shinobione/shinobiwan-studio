import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = ts.transpileModule(fs.readFileSync('src/services/admin-api.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const clone = value => JSON.parse(JSON.stringify(value));
const records = Array.from({ length: 67 }, (_, i) => ({
  slug: 'fixture-track-' + String(i).padStart(3, '0'),
  title: 'Track ' + (67 - i),
  status: ['published', 'draft', 'archived'][i % 3],
  type: 'single',
  updatedAt: i % 4 === 0 ? null : '2026-04-0' + (i % 5 + 1),
  createdAt: i % 7 === 0 ? '2026-01-03' : null,
  releaseDate: i % 11 === 0 ? '2026-06-10' : null,
  sequence: i % 3 === 0 ? i * 2 : 0,
  complete: i % 5 !== 0,
  totalBytes: i * 100,
  assets: { audio: { present: i % 5 !== 0, sha256: 'a'.repeat(64) } },
  quality: { state: ['pass', 'warning', 'blocked'][i % 3], lyricsStatus: ['synced', 'unsynced', 'invalid', 'missing'][i % 4] },
}));
records[65].slug = 'fixture-track-065/nested-065';
records[65].title = records[2].title;
records[65].updatedAt = records[2].updatedAt;
const inventory = {
  ok: true, slugs: records.map(t => t.slug).sort(), revision: 'a'.repeat(64),
  legacyTracks: [{ slug: 'legacy-fixture' }],
  albums: [{ id: 'album-fixture' }],
  albumTotals: { total: 1, published: 1, draft: 0, archived: 0, trackRefs: 2 },
  catalogProjection: { present: true, valid: true, generatedAt: '2026-01-01', generationId: 'generation-1', count: 23 },
};
function expectedOrder() {
  const ordinary = clone(records).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) || a.title.localeCompare(b.title) || (a.slug + '/manifest.json' < b.slug + '/manifest.json' ? -1 : 1));
  for (const [index, track] of ordinary.entries()) if (Number(track.slug.split('-').at(-1)) % 3 !== 0) track.sequence = index;
  const stamp = t => Date.parse(t.releaseDate || '') || Date.parse(t.createdAt || '') || Date.parse(t.updatedAt || '') || null;
  return ordinary.sort((a, b) => (stamp(b) || -Infinity) - (stamp(a) || -Infinity) || b.sequence - a.sequence || a.title.localeCompare(b.title, 'fr', { numeric: true, sensitivity: 'base' }));
}
function harness(behavior = {}) {
  const requests = [];
  let concurrent = 0, maxConcurrent = 0, inventoryReads = 0, pageReads = 0;
  const exports = {};
  vm.runInNewContext(source, {
    exports, Error, TypeError, DOMException, AbortController, setTimeout, clearTimeout,
    require: name => {
      assert.equal(name, './config');
      return { studioConfig: { trackManagerUrl: 'https://private.invalid' } };
    },
    fetch: async (url, opts) => {
      const parsed = new URL(url);
      assert.equal(parsed.pathname, '/api/studio/tracks');
      assert.equal(opts.credentials, 'include');
      assert.equal(opts.mode, 'cors');
      assert.equal(opts.cache, 'no-store');
      assert.equal(opts.method || 'GET', 'GET');
      requests.push(parsed);
      concurrent++;
      maxConcurrent = Math.max(maxConcurrent, concurrent);
      await new Promise(resolve => setImmediate(resolve));
      concurrent--;
      if (parsed.searchParams.get('view') === 'inventory') {
        inventoryReads++;
        return behavior.inventory?.(inventoryReads) || json(inventory);
      }
      assert.equal(parsed.searchParams.get('view'), 'page');
      const requestedSlugs = parsed.searchParams.getAll('slug');
      assert.ok(requestedSlugs.length > 0 && requestedSlugs.length <= 4);
      pageReads++;
      const tracks = records.filter(record => requestedSlugs.includes(record.slug)).reverse();
      const page = { ok: true, requestedSlugs, tracks, skippedSlugs: [], sequenceFallbackSlugs: tracks.filter(t => Number(t.slug.split('-').at(-1)) % 3 !== 0).map(t => t.slug) };
      return behavior.page?.(clone(page), pageReads) || json(page);
    },
  });
  return { read: exports.getAdminTracks, requests, maxConcurrent: () => maxConcurrent };
}
const normal = harness();
const result = clone(await normal.read());
assert.equal(normal.maxConcurrent(), 1);
assert.equal(normal.requests.filter(p => p.searchParams.get('view') === 'page').length, 17);
assert.equal(normal.requests.filter(p => p.searchParams.get('view') === 'inventory').length, 2);
assert.deepEqual(result.tracks, expectedOrder());
assert.deepEqual(result.legacyTracks, inventory.legacyTracks);
assert.deepEqual(result.albums, inventory.albums);
assert.deepEqual(result.albumTotals, inventory.albumTotals);
assert.deepEqual(result.catalogProjection, inventory.catalogProjection);
assert.deepEqual(result.totals, {
  total: 67, published: 23, draft: 22, archived: 22,
  incomplete: 14, bytes: records.reduce((sum, t) => sum + t.totalBytes, 0),
});
for (const mutate of [
  p => { p.tracks.pop(); },
  p => { p.tracks.push(p.tracks[0]); },
  p => { p.requestedSlugs.pop(); },
  p => { p.requestedSlugs.reverse(); },
  p => { p.tracks[0].slug = 'foreign-track'; },
  p => { p.skippedSlugs.push(p.requestedSlugs[0]); },
  p => { p.sequenceFallbackSlugs.push('foreign-track'); },
  p => { p.ok = false; },
  p => { delete p.tracks[0].totalBytes; },
]) {
  const bad = harness({ page: (p, n) => { if (n === 2) mutate(p); return json(p); } });
  await assert.rejects(bad.read(), error => error.kind === 'invalid-response');
  assert.equal(bad.requests.length, 3, 'Stop on invalid page without fallback or final acceptance');
}
for (const change of [
  { revision: 'b'.repeat(64) },
  { slugs: [...inventory.slugs].reverse() },
  { slugs: inventory.slugs.slice(1) },
]) {
  const changed = harness({ inventory: n => json(n === 1 ? inventory : { ...inventory, ...change }) });
  await assert.rejects(changed.read(), error => error.kind === 'invalid-response' && /changed during private read/.test(error.message));
}
const badInventory = harness({ inventory: () => json({ ...inventory, slugs: [...inventory.slugs, inventory.slugs[0]] }) });
await assert.rejects(badInventory.read(), error => error.kind === 'invalid-response');
assert.equal(badInventory.requests.length, 1);
const pageFailure = harness({ page: (p, n) => n >= 2 ? json({}, 503) : json(p) });
await assert.rejects(pageFailure.read(), error => error.kind === 'http' && error.status === 503);
assert.equal(pageFailure.requests.length, 4, 'One bounded retry of failing page, no legacy fetch');
const accessFailure = harness({ page: () => json({}, 403) });
await assert.rejects(accessFailure.read(), error => error.kind === 'access-or-cors');
assert.equal(accessFailure.requests.length, 2, 'No retry of Access denial');
const legacyPayload = { ok: true, tracks: records, totals: { total: 67 }, catalogProjection: inventory.catalogProjection };
const legacy = harness({ inventory: () => json(legacyPayload) });
assert.deepEqual(clone(await legacy.read()), legacyPayload);
assert.equal(legacy.requests.length, 1, 'Legacy fallback is the old backend response itself');
for (const malformed of [
  { ...legacyPayload, totals: { total: 66 } },
  { ...legacyPayload, totals: undefined },
  { ...legacyPayload, tracks: [records[0], records[0]], totals: { total: 2 } },
  { ok: false, tracks: [] },
  { ok: true, requestedSlugs: [], tracks: [], skippedSlugs: [] },
]) {
  const old = harness({ inventory: () => json(malformed) });
  await assert.rejects(old.read(), error => error.kind === 'invalid-response');
}
const empty = harness({ inventory: () => json({ ...inventory, slugs: [] }) });
assert.equal((await empty.read()).tracks.length, 0);
assert.equal(empty.requests.length, 2);
console.log('Track inventory PASS: 67 tracks, sequential four-slug pages, complete order/totals/projection parity, strict page and snapshot fences, legacy and access/503 behavior.');
