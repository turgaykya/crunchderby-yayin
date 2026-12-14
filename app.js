import { CLIENT_ID, SCOPE } from './config.js';
import * as driveModule from './src/drive.js';
import { createDrive, DriveError } from './src/drive.js';
import { parseMeta, youtubeText, tiktokText, isDone, isStale, tagsOf, supersededNames } from './src/lib.js';

const $ = id => document.getElementById(id);
const st = $('st'), listEl = $('list'), detailEl = $('detail'), loginEl = $('login'), tabsEl = $('tabs');
const T = window.__cdyTest || null; // test hook: { fetch, token }

const PLAT = {
  yt: { name: 'YouTube', loc: "YouTube'da", dat: "YouTube'a", text: youtubeText, hint: 'YouTube uygulamasında "Short oluştur" ekranında başlığa yapıştır.' },
  tiktok: { name: 'TikTok', loc: "TikTok'ta", dat: "TikTok'a", text: tiktokText, hint: 'TikTok\'ta açıklama alanına yapıştır.' },
};

const readScope = 'https://www.googleapis.com/auth/drive.readonly';
let autoSync = false, syncing = false;
const pref = el('input',{type:'checkbox',checked:true,style:'width:20px;height:20px;accent-color:var(--red)'});
loginEl.querySelector('p').textContent='Videolarını incele, açıklamalarını düzenle ve telefonundan paylaş.';
$('signin').before(el('label',{class:'row',style:'justify-content:center;font-size:16px;color:var(--ink)'},pref,'Onay listesini girişte eşitle'),
  el('p',{style:'font-size:14px',textContent:'Google bunun için Drive’ın tamamını okuma izni ister. Uygulama yalnızca sana ait CrunchDerby/Onay klasörlerindeki yeni MP4’leri kopyalar. Kaynaklar korunur.'}));
loginEl.append(el('p',{},el('a',{href:'privacy.html',style:'color:inherit',textContent:'Gizlilik ve izinler'})));
try {pref.checked=localStorage.getItem('cdy-auto')!=='0';} catch {}
let accessToken = null, expiresAt = 0, tokenClient = null;
let folders = null, tab = 'onay', episodes = [], blobs = new Map(), current = null;

// ---------- auth ----------
async function token() {
  if (T) return T.token();
  if (accessToken && Date.now() < expiresAt - 60000) return accessToken;
  throw new DriveError(401, 'Oturum süresi doldu');
}
// Small PATCH writes use keepalive so a save survives the app going to the background.
const drive = createDrive({ fetch: (u, i = {}) => { if (i.method === 'PATCH') i = { ...i, keepalive: true }; return T ? T.fetch(u, i) : fetch(u, i); }, token, managedOnly:()=>autoSync });

function initGis() {
  if (T) return;
  if (!CLIENT_ID) { st.textContent = 'Kurulum eksik: config.js içinde Google istemci kimliği yok.'; return; }
  if (!window.google || !google.accounts || !google.accounts.oauth2) { setTimeout(initGis, 200); return; }
  tokenClient = () => {
    if (pref.checked && !driveModule.supportsManagedFiles) {
      st.textContent='Yeni sürüm için sayfayı yenile.'; return;
    }
    $('signin').disabled=true;
    const fail=()=>{ $('signin').disabled=false; st.textContent='Google girişi tamamlanamadı. Tekrar dene veya eşitlemeyi kapatıp giriş yap.'; };
    try {
      google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID, scope: pref.checked ? SCOPE+' '+readScope : SCOPE,
        include_granted_scopes:false, error_callback:fail,
        callback: async r=>{
          $('signin').disabled=false;
          const scopes=(r.scope||'').split(' ');
          if(r.error || !r.access_token || !scopes.includes(SCOPE)) return fail();
          if(scopes.includes(readScope) && !pref.checked) return fail();
          autoSync=pref.checked && scopes.includes(readScope);
          folders=null;
          accessToken=r.access_token; expiresAt=Date.now()+(Number(r.expires_in)||3600)*1000;
          try { localStorage.setItem('cdy-signed','1'); localStorage.setItem('cdy-auto',autoSync?'1':'0'); } catch {}
          loginEl.hidden=true;
          if(current) { st.textContent='Giriş yenilendi.'; renderDetail(); fetchVideo(current.ep); saveIfDirty(); }
          else if(autoSync) await refreshOnay();
          else { await load(); if(pref.checked) st.textContent='Okuma izni verilmedi. Sadece uygulama videoları gösteriliyor.'; }
        }
      }).requestAccessToken({prompt:''});
    } catch {fail();}
  };
  $('signin').disabled = false;
  showLogin();
}
function showLogin(reason) {
  let returning = false;
  try { returning = localStorage.getItem('cdy-signed') === '1'; } catch { /* optional */ }
  $('signin').textContent = returning ? 'Devam et (Google)' : 'Google ile giriş';
  loginEl.hidden = false;
  if (!current) { listEl.hidden = true; tabsEl.hidden = true; }
  st.textContent = reason || (returning ? 'Oturumu yenilemek için dokun.' : 'Giriş yap.');
}
$('signin').disabled = true;
$('signin').addEventListener('click', () => tokenClient && tokenClient());

async function guard(fn, where) {
  try { return await fn(); }
  catch (e) {
    if (e instanceof DriveError && e.status === 401) { accessToken = null; showLogin('Oturum süresi doldu; yazdıkların duruyor, giriş yapıp devam et.'); return undefined; }
    const m = 'Hata' + (where ? ' (' + where + ')' : '') + ': ' + (e && e.message || e);
    if (current && detailEl._msg) { detailEl._msg.textContent = m; detailEl._msg.className = 'msg err'; } else st.textContent = m;
    return undefined;
  }
}

// ---------- data ----------
async function ensureFolders() {
  if (folders) return folders;
  const root = await drive.folder('CrunchDerby');
  folders = { root, onay: await drive.folder('Onay', root), yayin: await drive.folder('Yayinlandi', root), iptal: await drive.folder('Iptal', root) };
  return folders;
}

async function load() {
  st.textContent = 'Yükleniyor…';
  await guard(async () => {
    const f = await ensureFolders();
    if (!cleaned) { cleaned = true; await cleanup(f); }
    episodes = tab === 'onay' ? await drive.list(f.onay) : await drive.list(f.yayin, { limit: 20 });
    tabsEl.hidden = false; listEl.hidden = false; detailEl.hidden = true; current = null;
    renderList();
  }, 'liste');
}

// Older versions (x.mp4 when x-v2.mp4 exists) leave Onay for Iptal, so only shareable videos stay;
// published episodes are not needed for long: stale ones go to Drive trash (recoverable for 30 days).
let cleaned = false;
async function cleanup(f) {
  try {
    const onay = await drive.list(f.onay), old = new Set(supersededNames(onay.map(ep => ep.name)));
    for (const ep of onay) if (old.has(ep.name)) await drive.move(ep.id, f.onay, f.iptal);
  } catch { /* cleanup is best effort; never block the list */ }
  try {
    const old = (await drive.list(f.yayin, { limit: 50 })).filter(ep => isStale(ep.props, ep.createdTime));
    for (const ep of old) await drive.trash(ep.id);
  } catch { /* cleanup is best effort; never block the list */ }
}

// ---------- ui helpers ----------
function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.filter(k => k != null));
  return e;
}
const fmt = iso => { try { return iso ? new Date(iso).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }) : ''; } catch { return iso; } };
const badge = (on, label) => el('span', { class: 'bd' + (on ? ' ok' : '') , textContent: label + (on ? ' ✓' : '') });

function renderList() {
  const n = episodes.length;
  st.textContent = tab === 'onay' ? (n ? n + ' bölüm onay bekliyor' : 'Onay bekleyen bölüm yok.') : 'Son yayınlananlar';
  listEl.replaceChildren(...(n ? episodes.map(ep => el('button', { type: 'button', class: 'item', onclick: () => openEp(ep) },
    el('span', {}, el('b', { textContent: ep.meta.title }), el('small', { textContent: fmt(ep.createdTime) })),
    el('span', { class: 'badges' }, ...ep.meta.platforms.map(k => badge(ep.props[k] === '1', k === 'yt' ? 'YT' : 'TT')))))
    : [el('p', { class: 'empty', textContent: tab === 'onay' ? 'Yeni bölüm üretilince burada görünür.' : 'Henüz yok.' })]));
  if (tab === 'onay') importPanel();
}

// Local import keeps the existing per-file Google permission.
let importing = false;
async function readLocalVideos(files) {
  const items = [];
  for (const file of files) {
    if (/\.mp4$/i.test(file.name)) {
      const platform = /^TIKTOK[-_ ]/i.test(file.name) ? 'tiktok' : /^YOUTUBE[-_ ]/i.test(file.name) ? 'yt' : '';
      items.push({file, name:file.name, title:file.name.slice(0,-4), description:'', platform});
    } else if (/\.cdy$/i.test(file.name)) {
      const header = await file.slice(0,8).arrayBuffer();
      const length = new DataView(header).getUint32(4);
      if (new DataView(header).getUint32(0) !== 0x43445931 || length > 65536) throw Error('Geçersiz paket.');
      const entries = JSON.parse(await file.slice(8,8+length).text());
      if (!Array.isArray(entries) || !entries.length || entries.length > 10) throw Error('Geçersiz liste.');
      let offset = 8+length;
      for (const {name,title,description,platform,size,sha256} of entries) {
        if (!Number.isSafeInteger(size) || size < 12 || offset+size > file.size || !['yt','tiktok'].includes(platform)
            || typeof title !== 'string' || typeof description !== 'string') throw Error('Geçersiz video bilgileri.');
        const part = file.slice(offset,offset+size,'video/mp4');
        const digest = await crypto.subtle.digest('SHA-256', await part.arrayBuffer());
        if (Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('') !== sha256) throw Error('Paket hasarlı. Tekrar indir.');
        items.push({file:part,name,title,description,platform});
        offset += size;
      }
      if (offset !== file.size) throw Error('Paket boyutu hatalı.');
    } else throw Error('MP4 veya CDY dosyası seç.');
  }
  for (const item of items) {
    if (typeof item.name !== 'string' || !/^[^/\\\x00-\x1f]+\.mp4$/i.test(item.name) ||
        await item.file.slice(4,8).text() !== 'ftyp') throw Error('Geçersiz MP4 dosyası.');
  }
  return items;
}
function importPanel() {
  const input = el('input',{type:'file',multiple:true,hidden:true});
  const pick = el('button',{type:'button',textContent:'Video ekle',onclick:()=>input.click()});
  const info = el('p',{textContent:'Telefondan MP4 veya .cdy paketi ekleyebilirsin.'});
  const form = el('div',{});
  const controls = el('section',{},pick,input,info,form);
  listEl.prepend(controls);
  controls.prepend(syncPanel());
  input.onchange = async () => {
    form.replaceChildren();
    const files = Array.from(input.files);
    input.value = '';
    if (!files.length) return;
    pick.disabled = true;
    info.textContent = 'Dosyalar kontrol ediliyor…';
    try {
      const items = await readLocalVideos(files);
      for (const item of items) {
        const platform = el('select',{},el('option',{value:'',textContent:'Platform seç'}),el('option',{value:'tiktok',textContent:'TikTok'}),el('option',{value:'yt',textContent:'YouTube'}));
        platform.value = item.platform;
        platform.style.cssText = 'font:inherit;min-height:44px;margin:8px 0';
        item.select = platform;
        form.append(el('div',{},el('strong',{textContent:item.title}),el('br',{}),platform,el('p',{textContent:item.description})));
      }
      info.textContent = 'Onay klasörüne kopyalanacak. Sosyal medyada paylaşılmaz.';
      const send = el('button',{type:'button',textContent:'Onay’a aktar'});
      form.append(send);
      send.onclick = async () => {
        if (importing) return;
        if (items.some(i=>!i.select.value)) { info.textContent='Her video için platform seç.'; return; }
        importing = true;
        const buttons = [pick,send,$('t-onay'),$('t-yayin'),...items.map(i=>i.select),...listEl.querySelectorAll('button.item')];
        buttons.forEach(b=>b.disabled=true);
        let added=0, skipped=0;
        try {
          const f=await ensureFolders();
          for (const item of items) {
            info.textContent = 'Kontrol ediliyor • '+item.name;
            if (await drive.exists(item.name,[f.onay,f.yayin,f.iptal])) { skipped++; continue; }
            info.textContent = 'Yükleniyor • '+item.name;
            const meta={title:item.title,description:item.description,tags:tagsOf(item.description),created:new Date().toISOString(),platforms:[item.select.value]};
            await drive.upload(item.file,item.name,meta,f.onay);
            added++;
          }
          await load();
          if (!controls.isConnected) st.textContent = added+' video aktarıldı. '+skipped+' mevcut dosya atlandı.';
        } catch (err) {
          info.textContent = added+' video aktarıldı. '+err.message+' Yeniden deneyebilirsin.';
          if (err.status===401) showLogin('Oturumu yenile.');
        } finally {
          importing=false;
          buttons.forEach(b=>b.disabled=false);
        }
      };
    } catch (err) { info.textContent = err.message; }
    finally { pick.disabled=false; }
  };
}

function setTab(t) {
  tab = t;
  $('t-onay').setAttribute('aria-selected', t === 'onay');
  $('t-yayin').setAttribute('aria-selected', t === 'yayin');
  load();
}
$('t-onay').addEventListener('click', () => setTab('onay'));
$('t-yayin').addEventListener('click', () => setTab('yayin'));

// ---------- detail ----------
function openEp(ep) {
  // ver counts edits, saved is the last ver written to Drive; saves run one after another.
  current = { ep, title: ep.meta.title, description: ep.meta.description, ver: 0, saved: 0, saving: Promise.resolve(true) };
  listEl.hidden = true; tabsEl.hidden = true; detailEl.hidden = false;
  st.textContent = '';
  renderDetail();
  window.scrollTo(0, 0);
  fetchVideo(ep);
}

const loading = new Set();
function fetchVideo(ep) {
  if (blobs.has(ep.id) || loading.has(ep.id)) return;
  loading.add(ep.id);
  guard(async () => {
    const b = await drive.download(ep.id);
    blobs.set(ep.id, b);
    if (current && current.ep.id === ep.id) {
      const a = document.activeElement, id = a && a.id, s = a && a.selectionStart, e = a && a.selectionEnd;
      renderDetail();
      const n = id && document.getElementById(id);
      if (n) { n.focus(); try { n.setSelectionRange(s, e); } catch { /* not a text field */ } }
    }
  }, 'video').finally(() => {
    loading.delete(ep.id);
    if (current && current.ep.id === ep.id && !blobs.has(ep.id)) {
      const v = detailEl.querySelector('.vload');
      if (v) v.replaceChildren('Video indirilemedi. ', el('button', { type: 'button', class: 'ghost', textContent: 'Tekrar dene', onclick: () => fetchVideo(ep) }));
    }
  });
}

const isDirty = c => !!c && c.ver !== c.saved;
function saveIfDirty() {
  const c = current; if (!c) return Promise.resolve(true);
  c.saving = c.saving.then(async () => {
    // Keep saving until nothing typed during a save is left unsaved.
    while (isDirty(c)) {
      const v = c.ver;
      const meta = { ...c.ep.meta, title: c.title, description: c.description, tags: tagsOf(c.description) };
      const ok = await guard(() => drive.saveMeta(c.ep.id, meta), 'kaydet');
      if (ok === undefined) return false;
      c.ep.meta = meta; c.saved = v;
    }
    return true;
  }, () => false);
  return c.saving;
}

function renderDetail() {
  const c = current; if (!c) return;
  const blob = blobs.get(c.ep.id);
  const msg = el('p', { class: 'msg' });
  detailEl._msg = msg;
  const back = el('button', { type: 'button', class: 'ghost back', textContent: '← Liste', onclick: async () => { if (await saveIfDirty()) load(); } });
  let video;
  if (blob) { video = el('video', { controls: true, playsInline: true, loop: true }); video.src = URL.createObjectURL(blob); }
  else video = el('div', { class: 'vload', textContent: 'Video indiriliyor…' });
  const title = el('input', { id: 'f-title', maxLength: 100, value: c.title, oninput: e => { c.title = e.target.value; c.ver++; }, onblur: () => saveIfDirty() });
  const desc = el('textarea', { id: 'f-desc', value: c.description, oninput: e => { c.description = e.target.value; c.ver++; }, onblur: () => saveIfDirty() });
  const inYayin = tab === 'yayin';

  detailEl.replaceChildren(back, video,
    el('label', { htmlFor: 'f-title', textContent: 'Başlık' }), title,
    el('label', { htmlFor: 'f-desc', textContent: 'Açıklama ve hashtagler' }), desc,
    ...c.ep.meta.platforms.map(k => platBox(k, blob, msg)),
    inYayin ? el('p', { class: 'row' }, el('button', { type: 'button', class: 'ghost', textContent: 'Onay bekleyenlere geri al', onclick: () => undoPublish() }))
      : rejectBox(),
    msg);
}

function platBox(key, blob, msg) {
  const p = PLAT[key], c = current, done = c.ep.props[key] === '1';
  const box = el('div', { class: 'plat' });
  const ask = el('div', { class: 'ask', hidden: true });
  const after = el('div', { hidden: true });
  const send = el('button', { type: 'button', textContent: p.dat + ' gönder', disabled: !blob });
  send.addEventListener('click', () => {
    if (done) {
      ask.replaceChildren(el('p', { textContent: 'Bu bölüm ' + p.loc + " paylaşıldı olarak işaretli. Yine de gönderilsin mi?" }),
        el('div', { class: 'row' },
          el('button', { type: 'button', textContent: 'Evet, gönder', onclick: () => { ask.hidden = true; shareTo(key, blob, after, msg); } }),
          el('button', { type: 'button', class: 'ghost', textContent: 'Vazgeç', onclick: () => { ask.hidden = true; } })));
      ask.hidden = false; return;
    }
    shareTo(key, blob, after, msg);
  });
  const mark = el('button', { type: 'button', class: 'ghost', textContent: done ? 'İşareti kaldır' : '✓ ' + p.loc + ' paylaşıldı', onclick: () => setDone(key, !done) });
  box.append(el('h2', {}, el('span', { textContent: p.name }), badge(done, done ? 'Paylaşıldı' : 'Bekliyor')),
    el('div', { class: 'row' }, send, mark), ask, after);
  return box;
}

async function shareTo(key, blob, after, msg) {
  const c = current, p = PLAT[key];
  const text = p.text({ title: c.title, description: c.description });
  const file = new File([blob], c.ep.name || 'bolum.mp4', { type: 'video/mp4' });
  let copied = false;
  const copy = navigator.clipboard ? navigator.clipboard.writeText(text).then(() => { copied = true; }, () => {}) : Promise.resolve();
  let shared = false;
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); shared = true; }
    catch (e) { if (e && e.name === 'AbortError') { msg.textContent = 'Paylaşım iptal edildi.'; msg.className = 'msg'; await copy; return; } }
  }
  await copy;
  if (shared) {
    msg.textContent = (copied ? 'Metin panoda. ' : '') + p.hint + ' Paylaştıktan sonra "' + p.loc + ' paylaşıldı" butonuna bas.';
    msg.className = 'msg ok';
    after.replaceChildren(el('div', { class: 'row' }, copyBtn(text, copied)));
    after.hidden = false;
  } else {
    const url = URL.createObjectURL(file);
    after.replaceChildren(
      el('p', { class: 'msg', textContent: 'Bu tarayıcı doğrudan paylaşamıyor. Videoyu indir, ' + p.name + ' uygulamasında galeriden seç.' }),
      el('div', { class: 'row' },
        el('a', { class: 'btn ghost', href: url, download: file.name, textContent: 'Videoyu indir' }),
        copyBtn(text, copied)));
    after.hidden = false;
  }
  saveIfDirty();
}

const copyBtn = (text, copied) => el('button', { type: 'button', class: 'ghost', textContent: copied ? 'Metin kopyalandı ✓ (tekrar)' : 'Metni kopyala',
  onclick: async e => { try { await navigator.clipboard.writeText(text); e.target.textContent = 'Metin kopyalandı ✓'; } catch { e.target.textContent = 'Kopyalanamadı'; } } });

async function setDone(key, on) {
  const c = current; if (!c) return;
  if (!(await saveIfDirty())) return;
  const ok = await guard(() => drive.setProp(c.ep.id, key, on ? '1' : null), 'işaret');
  if (ok === undefined) return;
  if (on) c.ep.props[key] = '1'; else delete c.ep.props[key];
  if (on && tab === 'onay' && isDone(c.ep.props, c.ep.meta.platforms)) {
    const moved = await guard(async () => { const f = await ensureFolders(); await drive.setProp(c.ep.id, 'done', new Date().toISOString()); await drive.move(c.ep.id, f.onay, f.yayin); return true; }, 'taşı');
    if (moved) { st.textContent = 'Paylaşıldı; "Yayınlananlar"a taşındı. 3 gün sonra Drive çöp kutusuna gider.'; blobs.delete(c.ep.id); current = null; load(); return; }
  }
  renderDetail();
}

// A rejected video goes to CrunchDerby/Iptal (nothing is deleted), so it cannot be shared by mistake.
function rejectBox() {
  const ask = el('div', { class: 'ask', hidden: true },
    el('p', { textContent: 'Bu video paylaşılmayacak ve İptal klasörüne taşınacak.' }),
    el('div', { class: 'row' },
      el('button', { type: 'button', textContent: 'İptal klasörüne taşı', onclick: () => reject() }),
      el('button', { type: 'button', class: 'ghost', textContent: 'Vazgeç', onclick: () => { ask.hidden = true; } })));
  return el('div', {}, el('p', { class: 'row' }, el('button', { type: 'button', class: 'ghost', textContent: 'Reddet', onclick: () => { ask.hidden = false; } })), ask);
}

async function reject() {
  const c = current; if (!c) return;
  const ok = await guard(async () => { const f = await ensureFolders(); await drive.move(c.ep.id, f.onay, f.iptal); return true; }, 'reddet');
  if (ok) { blobs.delete(c.ep.id); current = null; await load(); st.textContent = '"' + c.ep.name + '" İptal klasörüne taşındı.'; }
}

async function undoPublish() {
  const c = current; if (!c) return;
  const ok = await guard(async () => { const f = await ensureFolders(); await drive.setProp(c.ep.id, 'done', null); await drive.move(c.ep.id, f.yayin, f.onay); return true; }, 'geri al');
  if (ok) { setTab('onay'); }
}

const flush = () => { if (isDirty(current)) saveIfDirty(); };
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

if (T) load(); else initGis();


// Private Drive references are supplied by the user in a URL fragment.
// No API calls, authorization changes or automatic writes to Drive.
let linkedItems = [];
function showLinkedStock() {
  const key = 'cdy-linked-v1';
  const panel = el('details', {class:'plat', id:'linkedStock'});
  const summary = el('summary', {style:'cursor:pointer;font-weight:600;padding:6px 0'});
  const note = el('p', {class:'msg', role:'status'});
  function parse(raw) {
    if (!raw || raw.length > 32000) throw Error();
    const links = new URLSearchParams(raw).getAll('v');
    if (!links.length || links.length > 20) throw Error();
    return links.map(line => {
      const [platform,id,title,description,...extra] = line.split('|');
      if (!['yt','tiktok'].includes(platform) || !/^[A-Za-z0-9_-]{15,100}$/.test(id)
        || !title?.trim() || !description?.trim() || extra.length) throw Error();
      return {platform,id,title,description};
    });
  }
  function copyButton(label, value) {
    const button = el('button', {class:'ghost', textContent:label, onclick:async () => {
      try {
        await navigator.clipboard.writeText(value);
        button.textContent = 'Kopyalandı';
        setTimeout(() => { button.textContent = label; }, 1800);
      } catch {
        const field = el('textarea', {readOnly:true,value,'aria-label':label});
        button.replaceWith(field);
        field.select();
      }
    }});
    return button;
  }
  function render() {
    linkedItems = [];
    const incoming = location.hash.startsWith('#stok=');
    let raw;
    if (incoming) raw = location.hash.slice(6);
    else {
      try { raw = localStorage.getItem(key); } catch {}
      if (!raw) { panel.remove(); return; }
    }
    $('login').before(panel);
    panel.open = incoming;
    panel.replaceChildren(summary,note);
    summary.textContent = 'Drive stoğu';
    let items;
    try { items = parse(raw); } catch {
      note.textContent = 'Stok bağlantısı eksik veya hatalı. Tam bağlantıyı yeniden aç.';
      return;
    }
    linkedItems = items;
    summary.textContent += ' · ' + items.length + ' video';
    note.textContent = 'Videoları Drive erişimi olan Google hesabınla aç. Bu liste Onay’dan ayrıdır.';
    const actions = el('div',{class:'row'});
    function forget() {
      try { localStorage.removeItem(key); linkedItems = []; panel.remove(); }
      catch { note.textContent = 'Tarayıcı kayıt silmeye izin vermedi.'; }
    }
    const remove = el('button',{class:'ghost', textContent:'Listeyi bu tarayıcıdan kaldır',onclick:forget});
    const save = el('button',{class:'ghost',textContent:'Bu tarayıcıda hatırla',onclick:() => {
      try {
        localStorage.setItem(key,raw);
        history.replaceState(null,'',location.pathname+location.search);
        actions.replaceChildren(remove);
      } catch { note.textContent = 'Kaydedilemedi. Liste için aynı bağlantıyı tekrar aç.'; }
    }});
    actions.append(incoming ? save : remove);
    panel.append(actions);
    for (const item of items) {
      const card = el('article',{style:'border-top:1px solid var(--line);padding:12px 0;margin-top:12px'},
        badge(false,PLAT[item.platform].name),
        el('h3',{textContent:item.title,style:'margin:8px 0;overflow-wrap:anywhere'}),
        el('p',{class:'msg',textContent:item.description,style:'white-space:pre-wrap;overflow-wrap:anywhere;margin-bottom:12px'}),
        el('div',{class:'row'},
          el('a',{class:'btn',href:'https://drive.google.com/file/d/'+item.id+'/view',target:'_blank',rel:'noopener noreferrer',textContent:'Drive’da aç'}),
          copyButton('Başlığı kopyala',item.title),copyButton('Açıklamayı kopyala',item.description)));
      panel.append(card);
    }
  }
  render();
  window.addEventListener('hashchange',render);
}
showLinkedStock();

async function syncOnay(readKey, progress) {
  const appKey = await token();
  const api = 'https://www.googleapis.com/drive/v3/';
  async function get(key, path, media=false) {
    const res = await fetch(api + path, {headers:{Authorization:'Bearer '+key}});
    if (!res.ok) throw Error('Drive okuma hatası ('+res.status+'). İzinleri kontrol edip yeniden dene.');
    return media ? res.blob() : res.json();
  }
  const account = async key => (await get(key,'about?fields=user(permissionId)')).user?.permissionId;
  const a=await account(appKey);
  if (!a || appKey!==readKey) throw Error('Google oturumunu yenile.');
  const f = await ensureFolders();
  const folder = 'application/vnd.google-apps.folder';
  async function search(query,fields) {
    const results=[];
    let page='';
    do {
      const params=new URLSearchParams({q:"trashed = false and 'me' in owners and "+query,
        fields:'nextPageToken,files('+fields+')',spaces:'drive',pageSize:'100'});
      if(page) params.set('pageToken',page);
      const data=await get(readKey,'files?'+params);
      results.push(...(data.files||[]));
      page=data.nextPageToken;
    } while(page);
    return results;
  }
  const roots=await search("name = 'CrunchDerby' and mimeType = '"+folder+"'",'id');
  const sources=[];
  for(const root of roots) {
    const dirs=await search("'"+root.id+"' in parents and name = 'Onay' and mimeType = '"+folder+"'",'id');
    for(const dir of dirs) {
      const videos=await search("'"+dir.id+"' in parents and mimeType = 'video/mp4'",'id,name,size,description,isAppAuthorized');
      sources.push(...videos.filter(v=>v.isAppAuthorized===false && /\.mp4$/i.test(v.name)));
    }
  }
  let added=0, skipped=0;
  for(const video of sources) {
    if (appKey!==await token()) throw Error('Oturum değişti. Yeniden eşitle.');
    const {id,name}=video;
    const marker='cdy-import-'+a+'-'+id;
    let seen=false;
    try { seen=localStorage.getItem(marker)==='1'; } catch {}
    if (seen || await drive.exists(name,[f.onay,f.yayin,f.iptal])) { skipped++; continue; }
    progress('Onay’a aktarılıyor • '+name);
    const meta=parseMeta(video.description,name);
    const linked=linkedItems.find(x=>x.id===id);
    if (linked) {
      meta.title=linked.title; meta.description=linked.description; meta.platforms=[linked.platform];
    } else if (/^(TIKTOK|YOUTUBE)[-_ ]/i.test(name)) {
      meta.platforms=[/^TIKTOK/i.test(name)?'tiktok':'yt'];
    }
    if (!meta.tags.length) meta.tags=tagsOf(meta.description);
    meta.created ||= new Date().toISOString();
    const blob=await get(readKey,'files/'+encodeURIComponent(id)+'?alt=media',true);
    if (blob.size!==Number(video.size) || await blob.slice(4,8).text()!=='ftyp') throw Error('Eksik veya geçersiz video • '+name);
    if (appKey!==await token()) throw Error('Oturum değişti. Yeniden eşitle.');
    await drive.upload(blob,name,meta,f.onay);
    try { localStorage.setItem(marker,'1'); } catch {}
    added++;
  }
  return added+' video aktarıldı. '+skipped+' mevcut video atlandı.';
}


async function refreshOnay() {
  if(syncing || importing || current) return;
  syncing=true;
  listEl.inert=true; tabsEl.inert=true;
  let message='';
  st.textContent='Drive kontrol ediliyor…';
  try {
    message=await syncOnay(await token(),text=>{st.textContent=text;});
  } catch(err) {
    message='Eşitleme tamamlanamadı. '+err.message;
  } finally {
    try {
      await load();
      const status=$('syncStatus');
      if(status) status.textContent=message;
    } finally { syncing=false; listEl.inert=false; tabsEl.inert=false; }
  }
}
function syncPanel() {
  const count=k=>episodes.filter(ep=>ep.meta.platforms.includes(k)).length;
  const refresh=el('button',{class:'ghost',type:'button',textContent:autoSync?'Yenile':'Eşitlemeyi aç',onclick:()=>{
    if(autoSync) refreshOnay();
    else {pref.checked=true;showLogin('Otomatik eşitleme için Google izni gerekiyor.');}
  }});
  return el('section',{class:'plat',style:'margin:0 0 16px;padding:16px'},
    el('div',{class:'row',style:'justify-content:space-between'},
      el('strong',{textContent:autoSync?'Drive bağlı':'Uygulama videoları'}),refresh),
    el('div',{class:'row'},badge(false,'YouTube · '+count('yt')),badge(false,'TikTok · '+count('tiktok'))),
    el('p',{id:'syncStatus',role:'status',class:'msg',textContent:autoSync?'Girişte otomatik eşitleme açık.':'Otomatik eşitleme kapalı.'}));
}
