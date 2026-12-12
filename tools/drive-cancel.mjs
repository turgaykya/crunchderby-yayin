#!/usr/bin/env node
// Move rejected or replaced episodes out of CrunchDerby/Onay into CrunchDerby/Iptal,
// so only videos that may still be shared stay in Onay. Nothing is deleted.
// Usage: node tools/drive-cancel.mjs <file name> [<file name> ...]
// Env:   GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN
// A name that is not in Onay is reported and skipped (exit 0).
import { pathToFileURL } from 'node:url';
import { createDrive } from '../src/drive.js';

export async function main(names, env, fetchFn = fetch, out = console) {
  if (!names.length) { out.error('Kullanım: node tools/drive-cancel.mjs <dosya adı> [<dosya adı> ...]'); return 2; }
  const missing = ['GDRIVE_CLIENT_ID', 'GDRIVE_CLIENT_SECRET', 'GDRIVE_REFRESH_TOKEN'].filter(k => !env[k]);
  if (missing.length) { out.error('Eksik ortam değişkeni: ' + missing.join(', ')); return 2; }
  try {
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
    const iptal = await drive.folder('Iptal', root);
    const files = await drive.list(onay);
    for (const name of names) {
      const f = files.find(x => x.name === name);
      if (!f) { out.log('Bulunamadı: ' + name); continue; }
      await drive.move(f.id, onay, iptal);
      out.log('İptal klasörüne taşındı: ' + name);
    }
    return 0;
  } catch (e) {
    out.error('Hata: ' + (e && e.message || e));
    return 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main(process.argv.slice(2), process.env).then(code => process.exit(code));
}
