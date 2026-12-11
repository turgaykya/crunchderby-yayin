import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrive, DriveError } from '../src/drive.js';

// Tiny fake fetch: routes are [predicate, responder]; records calls.
function fake(routes) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || 'GET', body: init.body, headers: init.headers || {} });
    for (const [match, respond] of routes) if (match(String(url), init)) return respond(String(url), init);
    return new Response('not found', { status: 404 });
  };
  f.calls = calls;
  return f;
}
const json = (o, status = 200, headers = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...headers } });
const tok = async () => 'T';

test('folder returns existing id', async () => {
  const f = fake([[u => u.includes('/files?'), () => json({ files: [{ id: 'F1' }] })]]);
  const d = createDrive({ fetch: f, token: tok });
  assert.equal(await d.folder('Onay', 'P'), 'F1');
  assert.ok(decodeURIComponent(f.calls[0].url).includes("'P' in parents"));
  assert.equal(f.calls[0].headers.Authorization, 'Bearer T');
});

test('folder creates when missing', async () => {
  const f = fake([
    [(u, i) => u.includes('/files?') && !i.method, () => json({ files: [] })],
    [(u, i) => i.method === 'POST', () => json({ id: 'NEW' })],
  ]);
  const d = createDrive({ fetch: f, token: tok });
  assert.equal(await d.folder('CrunchDerby'), 'NEW');
  const body = JSON.parse(f.calls[1].body);
  assert.equal(body.mimeType, 'application/vnd.google-apps.folder');
  assert.equal(body.name, 'CrunchDerby');
});

test('list merges pages and survives bad meta', async () => {
  let n = 0;
  const f = fake([[u => u.includes('/files?'), () => (n++ === 0
    ? json({ files: [{ id: 'a', name: 'a.mp4', description: 'bozuk', createdTime: '1' }], nextPageToken: 'X' })
    : json({ files: [{ id: 'b', name: 'b.mp4', description: '{"title":"B"}', appProperties: { yt: '1' }, createdTime: '2' }] }))]]);
  const d = createDrive({ fetch: f, token: tok });
  const eps = await d.list('F');
  assert.deepEqual(eps.map(e => e.id), ['a', 'b']);
  assert.equal(eps[0].meta.title, 'a');
  assert.equal(eps[1].meta.title, 'B');
  assert.deepEqual(eps[1].props, { yt: '1' });
  assert.ok(f.calls[1].url.includes('pageToken=X'));
});

test('list respects limit', async () => {
  const f = fake([[u => u.includes('/files?'), () => json({ files: [{ id: 'a', name: 'a.mp4' }], nextPageToken: 'X' })]]);
  const d = createDrive({ fetch: f, token: tok });
  const eps = await d.list('F', { limit: 1 });
  assert.equal(eps.length, 1);
  assert.equal(f.calls.length, 1);
});

test('upload uses resumable session then PUT', async () => {
  const f = fake([
    [(u, i) => i.method === 'POST' && u.includes('uploadType=resumable'), () => new Response('', { status: 200, headers: { Location: 'https://up/session' } })],
    [(u, i) => i.method === 'PUT' && u === 'https://up/session', () => json({ id: 'V1' })],
  ]);
  const d = createDrive({ fetch: f, token: tok });
  const id = await d.upload(new Uint8Array([1, 2, 3]), 'k.mp4', { title: 'K', description: 'D', tags: [], created: 'c' }, 'ONAY');
  assert.equal(id, 'V1');
  const meta = JSON.parse(f.calls[0].body);
  assert.deepEqual(meta.parents, ['ONAY']);
  assert.equal(meta.name, 'k.mp4');
  assert.equal(JSON.parse(meta.description).title, 'K');
  assert.equal(f.calls[1].body.length, 3);
});

test('exists checks every folder', async () => {
  const f = fake([[u => u.includes('/files?'), u => json({ files: decodeURIComponent(u).includes("'Y' in parents") ? [{ id: 'z' }] : [] })]]);
  const d = createDrive({ fetch: f, token: tok });
  assert.equal(await d.exists("k'1.mp4", ['O', 'Y']), true);
  assert.ok(decodeURIComponent(f.calls[0].url).includes("name = 'k\\'1.mp4'"));
});

test('setProp, saveMeta and move send PATCH', async () => {
  const f = fake([[(u, i) => i.method === 'PATCH', () => json({ id: 'x' })]]);
  const d = createDrive({ fetch: f, token: tok });
  await d.setProp('x', 'yt', '1');
  assert.deepEqual(JSON.parse(f.calls[0].body), { appProperties: { yt: '1' } });
  await d.setProp('x', 'yt', null);
  assert.deepEqual(JSON.parse(f.calls[1].body), { appProperties: { yt: null } });
  await d.saveMeta('x', { title: 'T', description: '', tags: [], created: '' });
  assert.equal(JSON.parse(JSON.parse(f.calls[2].body).description).title, 'T');
  await d.move('x', 'A', 'B');
  assert.ok(f.calls[3].url.includes('addParents=B') && f.calls[3].url.includes('removeParents=A'));
  await d.trash('x');
  assert.deepEqual(JSON.parse(f.calls[4].body), { trashed: true });
});

test('401 becomes DriveError with status', async () => {
  const f = fake([[() => true, () => json({ error: { message: 'expired' } }, 401)]]);
  const d = createDrive({ fetch: f, token: tok });
  await assert.rejects(d.folder('x'), e => e instanceof DriveError && e.status === 401 && e.message === 'expired');
});
