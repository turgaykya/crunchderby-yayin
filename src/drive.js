// Minimal Google Drive v3 client over fetch. Works in the browser and Node 18+.
import { parseMeta, metaToDescription } from './lib.js';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FOLDER = 'application/vnd.google-apps.folder';
const FIELDS = 'nextPageToken,files(id,name,description,appProperties,createdTime)';

export class DriveError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";

export const supportsManagedFiles = true;
export function createDrive({ fetch, token, managedOnly = () => false }) {
  async function call(url, init = {}, raw = false) {
    const t = await token();
    const res = await fetch(url, { ...init, headers: { Authorization: 'Bearer ' + t, ...(init.headers || {}) } });
    if (!res.ok) {
      let msg = res.status + '';
      try { const j = await res.json(); msg = (j.error && (j.error.message || j.error)) || msg; } catch { /* keep status */ }
      throw new DriveError(res.status, String(msg));
    }
    return raw ? res : res.json();
  }
  async function search(query, extra = '') {
    const managed = managedOnly();
    const fields = managed ? FIELDS.replace('files(id,','files(isAppAuthorized,id,') : FIELDS;
    const params = new URLSearchParams(extra);
    let result;
    do {
      const suffix = params.toString();
      result = await call(API + '?q=' + encodeURIComponent(managed ? "'me' in owners and " + query : query) +
        '&fields=' + encodeURIComponent(fields) + '&spaces=drive' + (suffix ? '&' + suffix : ''));
      if (!managed) break;
      result.files = (result.files || []).filter(f => f.isAppAuthorized === true);
      if (result.nextPageToken) params.set('pageToken',result.nextPageToken);
    } while (!result.files.length && result.nextPageToken);
    return result;
  }
  const patch = (id, body, params = '') =>
    call(API + '/' + id + '?fields=id' + params, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  return {
    async folder(name, parentId) {
      const query = `name = ${q(name)} and mimeType = '${FOLDER}' and trashed = false` + (parentId ? ` and ${q(parentId)} in parents` : '');
      const r = await search(query);
      if (r.files && r.files[0]) return r.files[0].id;
      const body = { name, mimeType: FOLDER, ...(parentId ? { parents: [parentId] } : {}) };
      const c = await call(API + '?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return c.id;
    },

    async list(folderId, { limit = Infinity } = {}) {
      const out = [];
      let page = '';
      do {
        const r = await search(`${q(folderId)} in parents and mimeType != '${FOLDER}' and trashed = false`,
          '&orderBy=createdTime%20desc&pageSize=' + Math.min(100, limit) + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
        for (const f of r.files || []) {
          out.push({ id: f.id, name: f.name, createdTime: f.createdTime || '', meta: parseMeta(f.description, f.name), props: f.appProperties || {} });
          if (out.length >= limit) return out;
        }
        page = r.nextPageToken || '';
      } while (page);
      return out;
    },

    async download(id) {
      const res = await call(API + '/' + id + '?alt=media', {}, true);
      return res.blob();
    },

    saveMeta: (id, meta) => patch(id, { description: metaToDescription(meta) }),
    setProp: (id, key, val) => patch(id, { appProperties: { [key]: val } }),
    trash: id => patch(id, { trashed: true }),
    move: (id, fromId, toId) => patch(id, {}, '&addParents=' + encodeURIComponent(toId) + '&removeParents=' + encodeURIComponent(fromId)),

    async exists(name, folderIds) {
      for (const fid of folderIds) {
        const r = await search(`name = ${q(name)} and ${q(fid)} in parents and trashed = false`);
        if (r.files && r.files.length) return true;
      }
      return false;
    },

    async upload(bytes, name, meta, parentId) {
      const t = await token();
      const init = await fetch(UPLOAD + '?uploadType=resumable&fields=id', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4' },
        body: JSON.stringify({ name, parents: [parentId], mimeType: 'video/mp4', description: metaToDescription(meta) }),
      });
      if (!init.ok) throw new DriveError(init.status, 'Yükleme oturumu açılamadı (' + init.status + ')');
      const loc = init.headers.get('Location');
      if (!loc) throw new DriveError(0, 'Yükleme adresi gelmedi');
      const put = await fetch(loc, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: bytes });
      if (!put.ok) throw new DriveError(put.status, 'Video yüklenemedi (' + put.status + ')');
      return (await put.json()).id;
    },
  };
}

