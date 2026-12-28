// 在线更新：读取更新清单、下载并校验更新包、原子替换程序文件（server/dist/package.json）并重启
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { ROOT } from './db.js';
import { getAppVersion, compareVersion } from './version.js';
import { extractZipBuffer } from './zip.js';

const DATA_DIR = path.join(ROOT, 'data');
const UPDATE_DIR = path.join(DATA_DIR, 'updates');
const CONFIG_FILE = path.join(DATA_DIR, 'update-config.json');
const STATE_FILE = path.join(DATA_DIR, 'update-state.json');
const DEFAULT_MANIFEST = '/updates/manifest.json';
const MAX_PACKAGE_BYTES = 120 * 1024 * 1024;

function httpError(message, status = 400) {
  const e = new Error(message);
  e.status = status;
  return e;
}

export function getUpdateConfig() {
  let cfg = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) || {};
  } catch { /* 配置损坏时回退默认内置更新源 */ }
  const manifestUrl = String(process.env.GK_UPDATE_MANIFEST_URL || cfg.manifestUrl || DEFAULT_MANIFEST).trim();
  return {
    manifestUrl,
    configFile: 'data/update-config.json',
    builtin: manifestUrl.startsWith('/'),
  };
}

function localUpdatePath(urlPath) {
  let rel = String(urlPath || '').replace(/^\/+/, '');
  if (rel.startsWith('updates/')) rel = rel.slice('updates/'.length);
  if (!rel || rel.split('/').includes('..')) throw new Error('更新源路径无效');
  const base = path.resolve(UPDATE_DIR);
  const full = path.resolve(base, rel);
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error('更新源路径越界');
  return full;
}

async function loadManifest(manifestUrl) {
  let raw = '';
  let local = false;
  if (manifestUrl.startsWith('/')) {
    local = true;
    const file = localUpdatePath(manifestUrl);
    if (!fs.existsSync(file)) throw new Error(`内置更新清单不存在：${path.relative(ROOT, file)}`);
    raw = fs.readFileSync(file, 'utf8');
  } else if (/^https?:\/\//i.test(manifestUrl)) {
    let r;
    try {
      r = await fetch(manifestUrl, { signal: AbortSignal.timeout(15000), headers: { accept: 'application/json' } });
    } catch (e) {
      throw new Error(`无法连接更新服务器（${e.message}）`);
    }
    if (!r.ok) throw new Error(`更新服务器返回 HTTP ${r.status}`);
    raw = await r.text();
  } else {
    throw new Error('更新源地址必须以 http(s):// 或 / 开头（检查 data/update-config.json）');
  }
  let m;
  try { m = JSON.parse(raw); } catch { throw new Error('更新清单不是合法 JSON'); }
  if (!m || typeof m !== 'object' || Array.isArray(m)) throw new Error('更新清单格式无效');
  if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(String(m.version || ''))) throw new Error('更新清单 version 版本号无效');
  return { manifest: m, local };
}

function validateRelease(m) {
  if (!m.url || typeof m.url !== 'string') throw new Error('更新清单缺少更新包地址 url');
  if (!/^[a-f0-9]{64}$/i.test(String(m.sha256 || ''))) throw new Error('更新清单缺少合法的 sha256');
}

function resolvePackage(manifestUrl, manifest, local) {
  const url = String(manifest.url || '');
  if (/^https?:\/\//i.test(url)) return { remote: url };
  if (local) {
    const p = url.startsWith('/') ? url : `/updates/${url.replace(/^\.?\//, '')}`;
    return { localPath: localUpdatePath(p) };
  }
  if (/^https?:\/\//i.test(manifestUrl)) return { remote: new URL(url, manifestUrl).toString() };
  throw new Error('无法解析更新包地址');
}

async function readPackage(manifestUrl, manifest, local) {
  const ref = resolvePackage(manifestUrl, manifest, local);
  if (ref.localPath) {
    if (!fs.existsSync(ref.localPath)) throw new Error('更新包文件不存在');
    const st = fs.statSync(ref.localPath);
    if (!st.isFile()) throw new Error('更新包路径不是文件');
    if (st.size > MAX_PACKAGE_BYTES) throw new Error('更新包体积超过限制');
    return fs.readFileSync(ref.localPath);
  }
  let r;
  try {
    r = await fetch(ref.remote, { redirect: 'follow', signal: AbortSignal.timeout(180000) });
  } catch (e) {
    throw new Error(`下载更新包失败（${e.message}）`);
  }
  if (!r.ok) throw new Error(`下载更新包失败（HTTP ${r.status}）`);
  const len = Number(r.headers.get('content-length') || 0);
  if (len > MAX_PACKAGE_BYTES) throw new Error('更新包体积超过限制');
  const ab = await r.arrayBuffer();
  if (ab.byteLength > MAX_PACKAGE_BYTES) throw new Error('更新包体积超过限制');
  return Buffer.from(ab);
}

export async function checkUpdate() {
  const cur = getAppVersion();
  const cfg = getUpdateConfig();
  let loaded;
  try { loaded = await loadManifest(cfg.manifestUrl); }
  catch (e) { throw httpError(`检查更新失败：${e.message}`, 502); }
  const m = loaded.manifest;
  const latest = String(m.version);
  const hasUpdate = compareVersion(latest, cur) > 0;
  if (hasUpdate) {
    try { validateRelease(m); } catch (e) { throw httpError(`更新清单无效：${e.message}`, 502); }
    if (m.minVersion && compareVersion(cur, String(m.minVersion)) < 0) {
      throw httpError(`当前版本 v${cur} 低于最低可更新版本 v${m.minVersion}，请下载完整安装包覆盖安装`, 400);
    }
  }
  return {
    ok: true,
    currentVersion: cur,
    latestVersion: latest,
    hasUpdate,
    notes: String(m.notes || ''),
    publishedAt: String(m.publishedAt || ''),
    minVersion: String(m.minVersion || ''),
    size: Number(m.size) || 0,
    sha256: String(m.sha256 || ''),
    source: cfg.manifestUrl,
    builtin: cfg.builtin,
    configFile: cfg.configFile,
    checkedAt: new Date().toISOString(),
  };
}

export function getUpdateState() {
  try {
    if (!fs.existsSync(STATE_FILE)) return null;
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch { return null; }
}

function cleanupBackups() {
  try {
    const base = path.join(DATA_DIR, 'update-backups');
    if (!fs.existsSync(base)) return;
    const dirs = fs.readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
    for (const name of dirs.slice(0, Math.max(0, dirs.length - 3))) {
      try { fs.rmSync(path.join(base, name), { recursive: true, force: true }); } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
}

/** 下载并应用更新；成功后需由调用方确响应已发出后调用 restartServer() */
export async function applyUpdate() {
  const cur = getAppVersion();
  const cfg = getUpdateConfig();
  let loaded;
  try { loaded = await loadManifest(cfg.manifestUrl); }
  catch (e) { throw httpError(`读取更新清单失败：${e.message}`, 502); }
  const m = loaded.manifest;
  const latest = String(m.version);
  if (compareVersion(latest, cur) <= 0) throw httpError(`当前已是最新版本 v${cur}，无需更新`, 400);
  try { validateRelease(m); } catch (e) { throw httpError(`更新清单无效：${e.message}`, 400); }
  if (m.minVersion && compareVersion(cur, String(m.minVersion)) < 0) {
    throw httpError(`当前版本 v${cur} 低于最低可更新版本 v${m.minVersion}，请下载完整安装包覆盖安装`, 400);
  }

  let buf;
  try { buf = await readPackage(cfg.manifestUrl, m, loaded.local); }
  catch (e) { throw httpError(`获取更新包失败：${e.message}`, 502); }
  const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
  if (actualSha !== String(m.sha256).toLowerCase()) {
    throw httpError('更新包 SHA-256 校验失败，已中止更新（文件可能损坏或被篡改）', 400);
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gk-update-'));
  const stage = path.join(tmp, 'stage');
  try {
    try { extractZipBuffer(buf, stage); }
    catch (e) { throw httpError(`更新包解压失败：${e.message}`, 400); }
    const pkgFile = path.join(stage, 'package.json');
    if (!fs.existsSync(pkgFile)) throw httpError('更新包缺少 package.json', 400);
    let pkg;
    try { pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8')); } catch { throw httpError('更新包 package.json 无效', 400); }
    if (String(pkg.version) !== latest) throw httpError(`更新包版本（${pkg.version}）与更新清单（${latest}）不一致`, 400);
    if (!fs.existsSync(path.join(stage, 'server', 'index.js')) || !fs.existsSync(path.join(stage, 'dist', 'index.html'))) {
      throw httpError('更新包缺少 server/index.js 或 dist/index.html', 400);
    }

    // 备份当前程序文件（不含 data / node_modules / runtime）
    const backupRoot = path.join(DATA_DIR, 'update-backups', `${cur}_${Date.now()}`);
    fs.mkdirSync(backupRoot, { recursive: true });
    for (const top of ['server', 'dist', 'package.json']) {
      const src = path.join(ROOT, top);
      if (fs.existsSync(src)) fs.cpSync(src, path.join(backupRoot, top), { recursive: true });
    }
    try {
      for (const dir of ['server', 'dist']) {
        const target = path.join(ROOT, dir);
        fs.rmSync(target, { recursive: true, force: true });
        fs.cpSync(path.join(stage, dir), target, { recursive: true });
      }
      fs.copyFileSync(pkgFile, path.join(ROOT, 'package.json'));
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const state = {
        updatedAt: new Date().toISOString(),
        fromVersion: cur,
        toVersion: latest,
        backupDir: backupRoot,
        notes: String(m.notes || '').slice(0, 4000),
      };
      fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
      cleanupBackups();
      return {
        ok: true,
        updated: true,
        fromVersion: cur,
        toVersion: latest,
        requiresRestart: true,
        backupDir: backupRoot,
        updatedAt: state.updatedAt,
        message: `已更新到 v${latest}，服务即将重启…`,
      };
    } catch (e) {
      // 回滚程序文件
      for (const top of ['server', 'dist', 'package.json']) {
        const bak = path.join(backupRoot, top);
        if (!fs.existsSync(bak)) continue;
        try {
          const target = path.join(ROOT, top);
          fs.rmSync(target, { recursive: true, force: true });
          fs.cpSync(bak, target, { recursive: true });
        } catch { /* ignore rollback error */ }
      }
      throw httpError(`应用更新失败，已尝试回滚：${e.message}`, 500);
    }
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

/** 拉起重启助手并退出当前进程（助手等待端口释放后以同一 Node 运行时启动新版本） */
export function restartServer() {
  try {
    const helper = path.join(ROOT, 'server', 'restart-helper.mjs');
    const entry = path.join(ROOT, 'server', 'index.js');
    if (fs.existsSync(helper)) {
      const child = spawn(process.execPath, [helper, process.execPath, entry, ROOT], {
        cwd: ROOT,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
    }
  } catch { /* ignore */ }
  setTimeout(() => process.exit(0), 350);
}
