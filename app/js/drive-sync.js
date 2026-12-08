/* ==========================================================================
   We Are All Traders — Google Drive BYOS (drive.file only, lazy GIS load),
   Both-Sides Conflict Detection, Local Folder Sync & SHA-256 Backup/Restore
   ========================================================================== */
(function (global) {
  'use strict';
  global.WATModules = global.WATModules || {};
  const W = global.WATModules;
  const $ = id => document.getElementById(id);

  const API = 'https://www.googleapis.com';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const GIS_URL = 'https://accounts.google.com/gsi/client';
  const DIR_MIME = 'application/vnd.google-apps.folder';
  const FOLDER_NAME = 'WeAreAllTraders';
  const APP_MARKER = 'watByos';
  const APP_VERSION = 'v1';
  const CLIENT_PATTERN = /^[a-z0-9][a-z0-9-]{8,175}\.apps\.googleusercontent\.com$/i;
  const DEFAULT_CLIENT_ID = '589343424561-ql5f9hos1k6g85budna2a1fbjitdq7pn.apps.googleusercontent.com';
  const CLIENT_KEY = 'wat-drive-client-v1';
  const ID_PATTERN = /^[a-zA-Z0-9_-]{1,180}$/;

  const validId = id => {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new Error('올바르지 않은 Drive 파일 ID입니다.');
    return id;
  };

  let gisPromise = null;
  function ensureGIS() {
    if (global.google && global.google.accounts && global.google.accounts.oauth2) {
      return Promise.resolve(global.google.accounts.oauth2);
    }
    if (!gisPromise) {
      gisPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const fail = () => {
          script.remove();
          gisPromise = null;
          reject(new Error('Google 연결 모듈을 불러올 수 없습니다.'));
        };
        const timer = setTimeout(fail, 12000);
        script.src = GIS_URL;
        script.async = true;
        script.addEventListener('load', () => {
          clearTimeout(timer);
          if (global.google && global.google.accounts && global.google.accounts.oauth2) {
            resolve(global.google.accounts.oauth2);
          } else fail();
        }, { once: true });
        script.addEventListener('error', () => { clearTimeout(timer); fail(); }, { once: true });
        document.head.appendChild(script);
      });
    }
    return gisPromise;
  }

  class DriveRemote {
    constructor(access) {
      this.access = access;
      this.folderId = null;
    }

    async response(path, options) {
      const opts = options || {};
      const url = new URL(path, API);
      if (url.origin !== API || !/^\/(?:upload\/)?drive\/v3\/files(?:\/|$)/.test(url.pathname)) {
        throw new Error('허용되지 않는 Google Drive 주소입니다.');
      }
      const headers = new Headers(opts.headers);
      headers.set('Authorization', 'Bearer ' + this.access);
      const res = await fetch(url.href, Object.assign({}, opts, {
        headers,
        redirect: 'error',
        credentials: 'omit',
        signal: AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined
      }));
      if (!res.ok) {
        const err = new Error('Google Drive 요청 실패 (' + res.status + ')');
        err.status = res.status;
        throw err;
      }
      return res;
    }

    async query(q, fields) {
      const rows = [];
      let token;
      do {
        const params = new URLSearchParams({
          q,
          spaces: 'drive',
          pageSize: '100',
          fields: 'nextPageToken,files(' + fields + ')'
        });
        if (token) params.set('pageToken', token);
        const list = await (await this.response('/drive/v3/files?' + params)).json();
        rows.push(...(list.files || []));
        token = list.nextPageToken;
        if (rows.length > 100) throw new Error('동기화 폴더의 중복 파일을 정리해 주세요.');
      } while (token);
      return rows;
    }

    owned(parent) {
      return "trashed = false and '" + validId(parent) + "' in parents and appProperties has { key='" + APP_MARKER + "' and value='" + APP_VERSION + "' }";
    }

    async findFolder() {
      const clause = this.owned('root') + " and name = '" + FOLDER_NAME + "' and mimeType = '" + DIR_MIME + "'";
      const folders = await this.query(clause, 'id');
      if (folders.length > 1) throw new Error('WeAreAllTraders 폴더가 중복되어 있습니다.');
      if (folders.length) {
        this.folderId = validId(folders[0].id);
        return this.folderId;
      }
      const created = await (await this.response('/drive/v3/files?fields=id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: FOLDER_NAME,
          mimeType: DIR_MIME,
          parents: ['root'],
          appProperties: { [APP_MARKER]: APP_VERSION }
        })
      })).json();
      this.folderId = validId(created.id);
      return this.folderId;
    }

    async list() {
      const names = W.storage.files.map(name => "name = '" + name + "'").join(' or ');
      const files = await this.query(this.owned(this.folderId) + ' and (' + names + ')', 'id,name,version,modifiedTime,md5Checksum,size');
      const map = Object.create(null);
      for (const item of files) {
        if (!W.storage.files.includes(item.name)) continue;
        if (map[item.name]) throw new Error('동일한 이름의 동기화 파일이 두 개 이상 있습니다.');
        map[item.name] = {
          id: validId(item.id),
          size: +item.size,
          version: [item.id, item.version, item.modifiedTime, item.md5Checksum].join(':')
        };
      }
      return map;
    }

    async read(entry) {
      if (entry.size > W.storage.maxBytes) throw new Error('Drive 파일이 100 MiB를 초과합니다.');
      const res = await this.response('/drive/v3/files/' + validId(entry.id) + '?alt=media');
      return W.files.read(await res.blob(), W.storage.maxBytes);
    }

    async write(name, text, existing) {
      if (!W.storage.files.includes(name)) throw new Error('지원하지 않는 동기화 파일입니다.');
      const resource = '/upload/drive/v3/files' + (existing ? '/' + validId(existing.id) : '');
      const method = existing ? 'PATCH' : 'POST';
      const metadata = existing ? { name } : {
        name,
        parents: [this.folderId],
        mimeType: 'application/json',
        appProperties: { [APP_MARKER]: APP_VERSION }
      };
      const boundary = 'wat_' + (global.crypto && global.crypto.randomUUID ? global.crypto.randomUUID() : Date.now());
      const multipart = [
        '--' + boundary,
        'Content-Type: application/json; charset=UTF-8',
        '',
        JSON.stringify(metadata),
        '--' + boundary,
        'Content-Type: application/json; charset=UTF-8',
        '',
        text,
        '--' + boundary + '--',
        ''
      ].join('\r\n');
      await this.response(resource + '?uploadType=multipart&fields=id', {
        method,
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body: multipart
      });
    }
  }

  class DirectoryRemote {
    constructor(folder) { this.folder = folder; }
    async list() {
      const map = Object.create(null);
      for (const name of W.storage.files) {
        try {
          const handle = await this.folder.getFileHandle(name);
          const file = await handle.getFile();
          map[name] = { file, version: [file.lastModified, file.size].join(':') };
        } catch (err) {
          if (err.name !== 'NotFoundError') throw err;
        }
      }
      return map;
    }
    read(entry) { return W.files.read(entry.file, W.storage.maxBytes); }
    async write(name, text) {
      const file = await this.folder.getFileHandle(name, { create: true });
      const stream = await file.createWritable();
      try {
        await stream.write(text);
        await stream.close();
      } catch (err) {
        await stream.abort().catch(() => {});
        throw err;
      }
    }
  }

  let adapter = null;
  let provider = null; // 'google' | 'folder' | null
  let token = null;
  let tab = 'google';
  let directoryName = null;
  let folderId = null;
  let syncedAt = null;
  let syncTimer = null;
  let expiresTimer = null;
  let busy = false;
  let auto = false;
  let overwrite = false;
  let dirty = false;

  function status() {
    return {
      connected: Boolean(adapter),
      provider: provider || null,
      auto,
      lastSync: syncedAt || null,
      folderId: folderId || null,
      localFolder: directoryName || null
    };
  }

  function notify(msg, isErr) {
    const el = $('syncStatusMsg');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'status-line' + (isErr ? ' err' : (adapter ? ' ok' : ''));
  }

  function render() {
    const available = Boolean(adapter) && tab === provider;
    const topBtn = $('btnDriveOpen');
    const topLbl = $('driveStatusLabel');
    if (topBtn) topBtn.dataset.linked = String(Boolean(adapter));
    const tt = (en, ko) => (global.WATI18n ? global.WATI18n.t(en, ko) : en);
    if (topLbl) {
      if (provider === 'google') {
        const tm = syncedAt ? ' · ' + new Date(syncedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
        topLbl.textContent = tt('Drive · Linked', 'Drive · 연결됨') + tm;
      } else if (provider === 'folder') {
        topLbl.textContent = tt('Folder · ', '폴더 · ') + (directoryName || tt('Local', '로컬'));
      } else {
        topLbl.textContent = 'Drive';
      }
    }
    const wire = $('driveWire');
    if (wire) {
      wire.classList.toggle('on', Boolean(adapter));
      wire.firstElementChild.textContent = adapter ? '3 files' + (syncedAt ? ' · ' + new Date(syncedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }) : '') : tt('Not linked', '연결 전');
    }
    const target = $('driveTarget');
    if (target) target.textContent = provider === 'folder' ? '당신의 폴더 · ' + (directoryName || '') : '당신의 Drive';

    const pushBtn = $('btnDrivePush');
    const pullBtn = $('btnDrivePull');
    const discBtn = $('btnDriveDisconnect');
    const connBtn = $('btnDriveConnect');
    const autoChk = $('chkDriveAuto');
    const link = $('driveFolderLink');

    if (pushBtn) {
      pushBtn.disabled = !available || busy;
      pushBtn.textContent = overwrite ? '⚠ 다시 눌러 덮어쓰기' : '⬆ 지금 저장 (Push)';
    }
    if (pullBtn) {
      pullBtn.disabled = !available || busy;
      pullBtn.textContent = tab === 'google' ? '⬇ 드라이브에서 불러오기 (Pull)' : '⬇ 폴더에서 불러오기 (Pull)';
    }
    if (discBtn) discBtn.disabled = !available || busy;
    if (connBtn) connBtn.disabled = busy || provider === 'google';
    if (autoChk) {
      autoChk.disabled = !available || !(adapter && adapter.baseline) || busy;
      autoChk.checked = available && auto;
    }
    if (link) {
      link.classList.toggle('hidden', !folderId);
      if (folderId) link.href = 'https://drive.google.com/drive/folders/' + folderId;
      else link.removeAttribute('href');
    }
  }

  function selectTab(next) {
    tab = next;
    overwrite = false;
    document.querySelectorAll('[data-drive-tab]').forEach(btn => {
      const on = btn.dataset.driveTab === tab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
    const panes = { google: 'syncPaneGoogle', folder: 'syncPaneFolder', backup: 'syncPaneBackup' };
    Object.entries(panes).forEach(([k, id]) => {
      const el = $(id);
      if (el) el.classList.toggle('hidden', k !== tab);
    });
    render();
  }

  function disconnect(revoke) {
    clearTimeout(syncTimer);
    clearTimeout(expiresTimer);
    const oldToken = token;
    adapter = provider = token = folderId = directoryName = syncedAt = null;
    auto = overwrite = dirty = false;
    if (revoke && oldToken && global.google && global.google.accounts && global.google.accounts.oauth2) {
      global.google.accounts.oauth2.revoke(oldToken, () => {});
    }
    render();
  }

  function getClientId() {
    const id = ($('driveClientId').value || DEFAULT_CLIENT_ID).trim();
    if (!CLIENT_PATTERN.test(id)) {
      throw new Error('…apps.googleusercontent.com으로 끝나는 Web Client ID를 입력하세요.');
    }
    try { localStorage.setItem(CLIENT_KEY, id); } catch (_) {}
    return id;
  }

  function authorize(oauth, id) {
    return new Promise((resolve, reject) => {
      const client = oauth.initTokenClient({
        client_id: id,
        scope: SCOPE,
        include_granted_scopes: false,
        callback: result => {
          if (result.error) reject(new Error('Google Drive 승인 실패: ' + result.error));
          else if (typeof result.access_token !== 'string' || (result.scope || '').trim() !== SCOPE) {
            if (result.access_token) oauth.revoke(result.access_token, () => {});
            reject(new Error('Google Drive 최소 권한(drive.file)만 승인해 주세요.'));
          } else resolve(result);
        },
        error_callback: result => reject(new Error(
          result.type === 'popup_closed' ? 'Google 연결 창을 닫았어요.' : 'Google 팝업을 열 수 없어요. 팝업 차단을 확인해 주세요.'
        ))
      });
      client.requestAccessToken({ prompt: 'consent' });
    });
  }

  async function perform(action) {
    if (busy) return;
    busy = true;
    render();
    try {
      await action();
    } catch (err) {
      if (err && err.status === 401) {
        disconnect(false);
        notify('Google 연결이 만료되었어요. 다시 연결해 주세요.', true);
      } else if (!err || err.name !== 'AbortError') {
        notify(err ? err.message : '동기화 오류', true);
      }
    } finally {
      busy = false;
      render();
      schedule();
    }
  }

  async function push(isAuto) {
    dirty = false;
    const current = adapter;
    if (!current) return;
    const ok = await current.push(!isAuto && overwrite);
    if (!ok) {
      if (isAuto) auto = false;
      overwrite = !isAuto;
      notify(isAuto
        ? '양쪽(로컬과 원격)이 모두 바뀌어 자동 동기화를 멈췄어요. [불러오기] 또는 [다시 눌러 덮어쓰기]를 선택해 주세요.'
        : '원격 저장소에 다른 변경이 있어요. [불러오기]하거나 [다시 눌러 덮어쓰기]를 선택하세요.', true);
      return;
    }
    if (current !== adapter) return;
    overwrite = false;
    syncedAt = new Date().toISOString();
    notify('항해일지에 적었어요 — JSON 파일 3개를 저장했습니다.', false);
  }

  async function pull(current, expectedRev) {
    await current.pull(expectedRev);
    if (current !== adapter) return;
    syncedAt = new Date().toISOString();
    overwrite = dirty = false;
    if (global.WATSandbox) global.WATSandbox.recomputeAll();
    notify('JSON 파일 3개를 불러와 복원했어요.', false);
  }

  async function cycle() {
    const current = adapter;
    if (!current || !current.baseline) return;
    const curRev = await W.storage.revision();
    if (dirty || curRev !== current.localRevision) {
      await push(true);
    } else if ((await current.inspect()).version !== current.baseline) {
      try { await pull(current, current.localRevision); }
      catch (err) { auto = false; throw err; }
    }
  }

  function schedule() {
    clearTimeout(syncTimer);
    if (auto && adapter && adapter.baseline && !busy) {
      syncTimer = setTimeout(() => perform(cycle), dirty ? 1500 : 15000);
    }
  }

  function init() {
    const origin = location.origin === 'null' ? 'http://localhost:8848' : location.origin;
    const originEl = $('driveOriginCode');
    if (originEl) originEl.textContent = origin;
    try {
      const saved = localStorage.getItem(CLIENT_KEY) || DEFAULT_CLIENT_ID;
      if (saved && $('driveClientId')) $('driveClientId').value = saved;
    } catch (_) {
      if ($('driveClientId')) $('driveClientId').value = DEFAULT_CLIENT_ID;
    }

    $('btnDriveOpen').addEventListener('click', () => {
      selectTab(provider || tab);
      if (!$('driveDialog').open) $('driveDialog').showModal();
    });

    document.querySelectorAll('[data-drive-tab]').forEach(btn => {
      btn.addEventListener('click', () => selectTab(btn.dataset.driveTab));
    });

    $('btnDriveCopyOrigin').addEventListener('click', () => perform(async () => {
      await navigator.clipboard.writeText(origin);
      notify('Origin 주소를 복사했어요: ' + origin, false);
    }));

    $('btnDriveSaveId').addEventListener('click', () => perform(() => {
      getClientId();
      notify('Client ID를 이 브라우저에 저장했어요.', false);
    }));

    $('btnDriveConnect').addEventListener('click', () => perform(async () => {
      const id = getClientId();
      if (location.protocol === 'file:') {
        throw new Error('Google OAuth는 localhost 또는 HTTPS가 필요해요. [로컬 폴더] 또는 [.wat.json 백업] 탭을 이용해 주세요.');
      }
      notify('Google 연결 모듈을 불러오고 있어요...', false);
      const oauth = (global.google && global.google.accounts && global.google.accounts.oauth2) || await ensureGIS();
      if (navigator.userActivation && !navigator.userActivation.isActive) {
        notify('Google 모듈이 준비됐어요. [내 Google Drive 연결] 버튼을 한 번 더 눌러 주세요.', false);
        return;
      }
      const res = await authorize(oauth, id);
      const remote = new DriveRemote(res.access_token);
      const fid = await remote.findFolder();
      disconnect(false);
      token = res.access_token;
      folderId = fid;
      provider = 'google';
      adapter = new W.storage.StorageAdapter(remote);
      expiresTimer = setTimeout(() => {
        disconnect(false);
        notify('Google 연결이 만료되었어요. 다시 연결해 주세요.', true);
      }, 1000 * (Number(res.expires_in) || 3600));
      notify('연결됨 · WeAreAllTraders/ · 첫 저장(Push) 또는 불러오기(Pull)를 선택해 주세요.', false);
    }));

    $('btnDrivePickFolder').addEventListener('click', () => perform(async () => {
      if (!global.showDirectoryPicker) {
        throw new Error('로컬 폴더 동기화는 Chromium 계열 브라우저(HTTPS/localhost)에서 지원해요.');
      }
      const folder = await global.showDirectoryPicker({ mode: 'readwrite', id: 'wat-byos' });
      disconnect(false);
      provider = 'folder';
      directoryName = folder.name;
      adapter = new W.storage.StorageAdapter(new DirectoryRemote(folder));
      notify('로컬 폴더 연결됨: ' + directoryName + ' · Push 또는 Pull을 선택해 주세요.', false);
    }));

    $('btnDrivePush').addEventListener('click', () => perform(() => push(false)));
    $('btnDrivePull').addEventListener('click', () => perform(() => pull(adapter)));
    $('btnDriveDisconnect').addEventListener('click', () => {
      disconnect(true);
      notify('연결을 해제했어요. (외부 요청 0건)', false);
    });

    $('chkDriveAuto').addEventListener('change', (e) => {
      auto = e.target.checked;
      notify(auto ? '자동 동기화를 켰어요. 양쪽 충돌 시 안전하게 멈춥니다.' : '자동 동기화를 껐어요.', false);
      schedule();
    });

    // Single .wat.json SHA-256 Backup & Restore
    $('btnExportBackup').addEventListener('click', async () => {
      try {
        const backup = await global.WATStore.exportBackup();
        W.files.download('workspace.wat.json', JSON.stringify(backup, null, 2) + '\n', 'application/json');
        notify('SHA-256 무결성 검증이 포함된 workspace.wat.json을 저장했어요.', false);
      } catch (err) {
        notify('백업 저장 실패: ' + err.message, true);
      }
    });

    $('fileRestoreBackup').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await W.files.read(file, W.storage.maxBytes);
        await global.WATStore.restoreBackupObject(JSON.parse(text), 'restore');
        if (global.WATSandbox) global.WATSandbox.recomputeAll();
        notify('백업 파일을 검증하고 깔끔하게 복원했어요.', false);
        if (global.WATApp) global.WATApp.toast('항해일지 백업을 복원했어요.');
      } catch (err) {
        notify('복원 실패: ' + err.message, true);
      }
      e.target.value = '';
    });

    W.storage.subscribe((originTag) => {
      if (originTag !== 'pull' && originTag !== 'hydrate') {
        dirty = true;
        schedule();
      }
    });

    selectTab('google');
  }

  W.drive = { init, status, DriveRemote, DirectoryRemote };
  global.WATDrive = W.drive;
})(window);
