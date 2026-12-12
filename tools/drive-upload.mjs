#!/usr/bin/env node
// Upload a finished episode to Google Drive: CrunchDerby/Onay.
// Usage: node tools/drive-upload.mjs <video.mp4> <meta.json>
// Env:   GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN
// meta.json: {"title": "...", "description": "... #hashtags", "platforms": ["yt"|"tiktok"]}
// Use a unique file name per episode: a name already in Onay, Yayinlandi or Iptal is skipped (exit 0).
// After an upload, older versions of the same episode (x.mp4 when x-v2.mp4 arrives) move from Onay to Iptal.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDrive } from '../src/drive.js';
import { tagsOf, normPlatforms, supersededNames } from '../src/lib.js';

export async function main(argv, env, fetchFn = fetch, out = console) {
  const [video, metaPath] = argv;
  if (!video || !metaPath) { out.error('Kullanım: node tools/drive-upload.mjs <video.mp4> <meta.json>'); return 2; }
  const missing = ['GDRIVE_CLIENT_ID', 'GDRIVE_CLIENT_SECRET', 'GDRIVE_REFRESH_TOKEN'].filter(k => !env[k]);
  if (missing.length) { out.error('Eksik ortam değişkeni: ' + missing.join(', ')); return 2; }
  try {
    const raw = JSON.parse(readFileSync(metaPath, 'utf8'));
    const description = String(raw.description || raw.caption || '');
    const meta = {
      title: String(raw.title || basename(video).replace(/\.[^.]+$/, '')),
      description,
      tags: Array.isArray(raw.tags) ? raw.tags.map(String) : tagsOf(description),
      created: new Date().toISOString(),
      platforms: normPlatforms(raw.platforms),
    };
    const tr = await fetchFn('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: env.GDRIVE_CLIENT_ID, client_secret: env.GDRIVE_CLIENT_SECRET, refresh_token: env.GDRIVE_REFRESH_TOKEN, grant_type: 'refresh_token' }),
    });
    const tj = await tr.json().catch(() => ({}));
    if (!tr.ok || !tj.access_token) throw new Error('Google token alınamadı: ' + JSON.stringify(tj.error || tr.status));
    const drive = createDrive({ fetch: fetchFn, token: async () => tj.access_token });
    const root = await drive.folder('CrunchDerby');
    const onay = await drive.folder('Onay', root);
    const yayin = await drive.folder('Yayinlandi', root);
    const iptal = await drive.folder('Iptal', root);
    const name = basename(video);
    if (await drive.exists(name, [onay, yayin, iptal])) { out.log('Zaten var, yüklenmedi: ' + name); return 0; }
    const id = await drive.upload(new Uint8Array(readFileSync(video)), name, meta, onay);
    out.log('Yüklendi: ' + name + ' (' + id + ')');
    const files = await drive.list(onay), old = new Set(supersededNames(files.map(f => f.name)));
    for (const f of files) if (old.has(f.name)) { await drive.move(f.id, onay, iptal); out.log('İptal klasörüne taşındı: ' + f.name); }
    return 0;
  } catch (e) {
    out.error('Hata: ' + (e && e.message || e));
    return 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main(process.argv.slice(2), process.env).then(code => process.exit(code));
}
