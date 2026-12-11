import test from 'node:test';
import assert from 'node:assert/strict';
import { shortsTitle, tagsOf, parseMeta, youtubeText, tiktokText, isDone, metaToDescription, PLATFORMS, normPlatforms, isStale } from '../src/lib.js';

test('shortsTitle adds suffix', () => assert.equal(shortsTitle('A'), 'A #Shorts'));
test('shortsTitle no duplicate', () => assert.equal(shortsTitle('Kivi #shorts'), 'Kivi #Shorts'));
test('shortsTitle caps at 100 code points, no split emoji', () => {
  const t = shortsTitle('🍉'.repeat(150));
  assert.ok(Array.from(t).length <= 100);
  assert.ok(t.endsWith(' #Shorts'));
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(t));
});
test('tagsOf dedupes', () => assert.deepEqual(tagsOf('a #asmr #Kivi #asmr'), ['asmr', 'Kivi']));
test('parseMeta falls back to filename', () => {
  const m = parseMeta('bozuk', 'karpuz_01.mp4');
  assert.equal(m.title, 'karpuz_01'); assert.equal(m.description, ''); assert.deepEqual(m.tags, []);
});
test('parseMeta reads json', () => {
  const m = parseMeta(JSON.stringify({ title: 'T', description: 'D #x' }), 'f.mp4');
  assert.equal(m.title, 'T'); assert.equal(m.description, 'D #x');
});
test('meta roundtrip', () => {
  const m = { title: 'T', description: 'D', tags: ['x'], created: '2026-12-11', platforms: ['yt'] };
  assert.deepEqual(parseMeta(metaToDescription(m), 'f.mp4'), m);
});
test('youtubeText', () => assert.equal(youtubeText({ title: 'K', description: 'D' }), 'K #Shorts\n\nD'));
test('tiktokText', () => assert.equal(tiktokText({ title: 'K', description: 'D' }), 'D'));
test('tiktokText falls back to title', () => assert.equal(tiktokText({ title: 'K', description: '' }), 'K'));
test('isDone', () => { assert.equal(isDone({ yt: '1', tiktok: '1' }), true); assert.equal(isDone({ yt: '1' }), false); assert.equal(isDone(undefined), false); });

test('parseMeta defaults platforms to both', () => assert.deepEqual(parseMeta('{}', 'f.mp4').platforms, PLATFORMS));
test('normPlatforms keeps only known, falls back to both', () => {
  assert.deepEqual(normPlatforms(['tiktok', 'x']), ['tiktok']);
  assert.deepEqual(normPlatforms(['x']), PLATFORMS);
  assert.deepEqual(normPlatforms('yt'), PLATFORMS);
});
test('isDone honors platforms', () => {
  assert.equal(isDone({ yt: '1' }, ['yt']), true);
  assert.equal(isDone({ tiktok: '1' }, ['yt']), false);
  assert.equal(isDone({ tiktok: '1' }, ['tiktok']), true);
});
test('isStale after 3 days from done date', () => {
  const now = Date.parse('2026-12-20T00:00:00Z');
  assert.equal(isStale({ done: '2026-12-16T00:00:00Z' }, '2026-12-01T00:00:00Z', now), true);
  assert.equal(isStale({ done: '2026-12-18T00:00:00Z' }, '2026-12-01T00:00:00Z', now), false);
  assert.equal(isStale({}, '2026-12-12T00:00:00Z', now), true);
  assert.equal(isStale({}, '2026-12-15T00:00:00Z', now), false);
});
