#!/usr/bin/env node
// One-time: get a Drive refresh token for the cloud uploader.
// Usage: node tools/get-token.mjs <DESKTOP_CLIENT_ID> [DESKTOP_CLIENT_SECRET]
// Without the secret argument it asks for it, so it never lands in shell history.
// Opens a Google sign-in link; after you allow, prints GDRIVE_REFRESH_TOKEN.
import http from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { exec } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

const [clientId, secretArg] = process.argv.slice(2);
if (!clientId) {
  console.error('Kullanım: node tools/get-token.mjs <CLIENT_ID> <CLIENT_SECRET>');
  process.exit(2);
}
let clientSecret = secretArg;
if (!clientSecret) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  clientSecret = (await rl.question('Desktop istemcisinin Client secret değerini yapıştır ve Enter tuşuna bas: ')).trim();
  rl.close();
  if (!clientSecret) { console.error('Secret girilmedi.'); process.exit(2); }
}
const b64 = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const verifier = b64(randomBytes(32));
const challenge = b64(createHash('sha256').update(verifier).digest());
const state = b64(randomBytes(16));

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname !== '/') { res.writeHead(404).end(); return; }
  const code = u.searchParams.get('code');
  if (u.searchParams.get('state') !== state || !code) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('İzin alınamadı: ' + (u.searchParams.get('error') || 'geçersiz yanıt'));
    console.error('İzin alınamadı.'); server.close(); process.exitCode = 1; return;
  }
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirect, grant_type: 'authorization_code', code_verifier: verifier }),
    });
    const j = await r.json();
    if (!j.refresh_token) throw new Error(JSON.stringify(j));
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Tamam. Bu sekmeyi kapatıp terminale dön.');
    const lines = 'GDRIVE_CLIENT_ID=' + clientId + '\nGDRIVE_CLIENT_SECRET=' + clientSecret + '\nGDRIVE_REFRESH_TOKEN=' + j.refresh_token + '\n';
    let copied = false;
    if (process.platform === 'win32') {
      const { spawnSync } = await import('node:child_process');
      copied = spawnSync('clip', { input: lines }).status === 0;
    }
    console.log(copied
      ? '\nÜç satır panoya kopyalandı. Claude bulut ortamının "Environment variables" kutusuna Ctrl+V ile yapıştır ve kaydet. Sohbete yapıştırma.\n'
      : '\nAşağıdaki üç satırı Claude bulut ortamının ortam değişkenlerine yapıştır. Sohbete ya da başka bir yere yapıştırma:\n\n' + lines);
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Hata, terminale bak.');
    console.error('Token alınamadı: ' + e.message); process.exitCode = 1;
  }
  server.close();
});

let redirect = '';
server.listen(0, '127.0.0.1', () => {
  redirect = 'http://127.0.0.1:' + server.address().port;
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: clientId, redirect_uri: redirect, response_type: 'code',
    scope: 'https://www.googleapis.com/auth/drive.file', access_type: 'offline', prompt: 'consent',
    code_challenge: challenge, code_challenge_method: 'S256', state,
  });
  console.log('Tarayıcıda bu adresi aç ve izin ver:\n\n' + url + '\n');
  const opener = process.platform === 'win32' ? 'start ""' : process.platform === 'darwin' ? 'open' : 'xdg-open';
  exec(opener + ' "' + url.replace(/"/g, '') + '"');
});
