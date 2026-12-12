#!/usr/bin/env node
// List CrunchDerby/{Onay,Yayinlandi,Iptal} as JSON, so tasks can see what was delivered and what the user shared.
// Read-only: nothing is moved or deleted.
// Usage: node tools/drive-ls.mjs            -> {"Onay": [...], "Yayinlandi": [...], "Iptal": [...]}
//        node tools/drive-ls.mjs Yayinlandi -> only that folder
// Each entry: {"name", "id", "created"}. Env: GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN
import { pathToFileURL } from 'node:url';
import { createDrive } from '../src/drive.js';

const FOLDERS = ['Onay', 'Yayinlandi', 'Iptal'];

export async function main(args, env, fetchFn = fetch, out = console) {
  const wanted = args.length ? args : FOLDERS;
  const bad = wanted.filter(n => !FOLDERS.includes(n));
  if (bad.length) { out.error('Bilinmeyen klasör: ' + bad.join(', ') + ' (geçerli: ' + FOLDERS.join(', ') + ')'); return 2; }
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
    const res = {};
    for (const n of wanted) {
      const files = await drive.list(await drive.folder(n, root));
      res[n] = files.map(f => ({ name: f.name, id: f.id, created: f.createdTime })).sort((a, b) => a.name.localeCompare(b.name));
    }
    out.log(JSON.stringify(res, null, 1));
    return 0;
  } catch (e) {
    out.error('Hata: ' + (e && e.message || e));
    return 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main(process.argv.slice(2), process.env).then(code => process.exit(code));
}
