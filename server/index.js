import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadStore,
  saveStore,
  sanitizeAccount,
  getOAuthCredentials,
} from './store.js';
import {
  fetchCurrentUser,
  figmaFetch,
  inspectFileDetails,
  parseFigmaInput,
  parseMultipleFigmaInputs,
  syncAccountFiles,
} from './figma.js';
import { callAI, extractJSON, fetchProviderModels } from './ai.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const LANDING_DIR = path.join(__dirname, '..', 'landing');
const PKG_PATH = path.join(__dirname, '..', 'package.json');
const PORT = Number(process.env.PORT) || 3456;
const GITHUB_REPO = 'arashpush/figregator';
const REPO_URL = `https://github.com/${GITHUB_REPO}`;

function getCurrentVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(PKG_PATH, 'utf8'));
    return pkg.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

function compareSemver(a, b) {
  const pa = String(a || '0.0.0').replace(/^v/, '').split('.').map(Number);
  const pb = String(b || '0.0.0').replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

const app = express();
app.use(express.json());
app.use(express.static(PUBLIC_DIR));
app.use('/landing', express.static(LANDING_DIR));

// In-memory OAuth state tokens
const pendingOAuthStates = new Map();

function expandHome(p) {
  const s = String(p || '').trim();
  if (s === '~') return os.homedir();
  if (s.startsWith('~/')) return path.join(os.homedir(), s.slice(2));
  return s;
}

function scanLocalFigFiles(folders) {
  const results = [];
  const seenPaths = new Set();

  function walk(dir, rootName, depth) {
    if (depth > 3) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, rootName, depth + 1);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.fig')) {
        if (seenPaths.has(fullPath)) continue;
        seenPaths.add(fullPath);
        try {
          const stat = fs.statSync(fullPath);
          results.push({
            key: `local:${Buffer.from(fullPath).toString('base64url')}`,
            isLocal: true,
            localPath: fullPath,
            name: entry.name.replace(/\.fig$/i, ''),
            fileName: entry.name,
            sizeBytes: stat.size,
            lastModified: stat.mtime.toISOString(),
            accountId: 'local',
            accountHandle: 'Local .fig',
            accountEmail: '',
            accountImg: '',
            teamName: 'Local Mac',
            projectName: rootName,
            source: 'local',
          });
        } catch {
          // Skip unreadable file
        }
      }
    }
  }

  for (const folder of folders || []) {
    const resolved = expandHome(folder);
    if (!resolved || !fs.existsSync(resolved)) continue;
    walk(resolved, path.basename(resolved) || resolved, 0);
  }
  return results;
}

// Get full dashboard state (sanitized)
app.get('/api/state', (_req, res) => {
  const store = loadStore();
  const oauth = getOAuthCredentials(store);
  const linkedPaths = new Set(
    store.files.map((f) => f.localCopy?.path).filter(Boolean)
  );
  const fileNotes = store.fileNotes || {};
  const pinnedSet = new Set(store.pinnedItemKeys || []);
  const localMeta = store.localMeta || {};
  const localFiles = scanLocalFigFiles(store.localFolders)
    .filter((lf) => !linkedPaths.has(lf.localPath))
    .map((lf) => ({
      ...lf,
      lastOpenedAt: localMeta[lf.localPath]?.lastOpenedAt || null,
      note: fileNotes[lf.localPath] || '',
      isPinned: pinnedSet.has(lf.localPath),
    }));
  const accById = new Map(store.accounts.map((a) => [a.id, a]));
  const cloudFiles = store.files.map((f) => {
    const ownerAcc = accById.get(f.accountId);
    const enriched = ownerAcc
      ? {
          ...f,
          accountHandle: ownerAcc.handle || f.accountHandle || '',
          accountEmail: ownerAcc.email || f.accountEmail || '',
          accountImg: ownerAcc.imgUrl || f.accountImg || '',
          note: fileNotes[f.key] || '',
          isPinned: pinnedSet.has(f.key),
        }
      : { ...f, note: fileNotes[f.key] || '', isPinned: pinnedSet.has(f.key) };
    if (enriched.localCopy?.path) {
      return { ...enriched, localCopyExists: fs.existsSync(enriched.localCopy.path) };
    }
    return enriched;
  });
  const externalFiles = (store.externalFiles || []).map((ef) => {
    const fallbackSlug = /^External File \(/.test(ef.name || '') ? extractTitleFromFigmaUrl(ef.url) : '';
    return {
      ...ef,
      name: fallbackSlug || ef.name,
      isExternal: true,
      accountId: 'external',
      accountHandle: ef.ownerName || 'External Owner',
      accountEmail: ef.ownerEmail || '',
      accountImg: ef.ownerImg || '',
      note: fileNotes[ef.key] || '',
      isPinned: pinnedSet.has(ef.key),
      localCopyExists: ef.localCopy?.path ? fs.existsSync(ef.localCopy.path) : false,
    };
  });
  res.json({
    version: getCurrentVersion(),
    repoUrl: REPO_URL,
    oauthConfigured: oauth.configured,
    oauthClientId: oauth.clientId,
    aiConfig: {
      provider: store.aiConfig?.provider || 'apple',
      hasApiKey: Boolean(store.aiConfig?.apiKey || store.aiConfig?.apiKeys?.length),
      keyCount: (store.aiConfig?.apiKeys || []).length || (store.aiConfig?.apiKey ? 1 : 0),
      model: store.aiConfig?.model || '',
      customBaseUrl: store.aiConfig?.customBaseUrl || '',
    },
    localFolders: store.localFolders || [],
    folders: store.folders || [],
    commentsCache: store.commentsCache || [],
    notifications: store.notifications || [],
    accounts: store.accounts.map(sanitizeAccount),
    files: [...cloudFiles, ...localFiles, ...externalFiles],
  });
});

// Save AI provider & multi-API-key settings
app.post('/api/settings/ai', (req, res) => {
  const { provider, apiKey, apiKeys, model, customBaseUrl } = req.body || {};
  const store = loadStore();
  let nextKeys = Array.isArray(store.aiConfig?.apiKeys) ? [...store.aiConfig.apiKeys] : [];
  if (Array.isArray(apiKeys)) {
    nextKeys = apiKeys.map((k) => String(k || '').trim()).filter(Boolean);
  } else if (apiKey !== undefined && String(apiKey).trim()) {
    const parsed = String(apiKey)
      .split(/[\n,]+/)
      .map((k) => k.trim())
      .filter(Boolean);
    if (parsed.length > 0) nextKeys = parsed;
  }

  store.aiConfig = {
    provider: String(provider || 'apple').trim(),
    apiKey: nextKeys[0] || '',
    apiKeys: nextKeys,
    model: String(model || '').trim(),
    customBaseUrl: String(customBaseUrl || '').trim(),
  };
  saveStore(store);
  res.json({ ok: true, keyCount: nextKeys.length });
});

app.post('/api/settings/ai/models', async (req, res) => {
  const store = loadStore();
  const { provider, apiKey, customBaseUrl } = req.body || {};
  const tempKeys =
    apiKey && String(apiKey).trim()
      ? String(apiKey)
          .split(/[\n,]+/)
          .map((k) => k.trim())
          .filter(Boolean)
      : store.aiConfig?.apiKeys || [];

  const cfg = {
    provider: provider || store.aiConfig?.provider || 'apple',
    apiKeys: tempKeys,
    apiKey: tempKeys[0] || store.aiConfig?.apiKey || '',
    customBaseUrl: customBaseUrl !== undefined ? customBaseUrl : store.aiConfig?.customBaseUrl || '',
  };
  try {
    const models = await fetchProviderModels(cfg);
    res.json({ ok: true, models });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/settings/ai/test', async (_req, res) => {
  const store = loadStore();
  try {
    const reply = await callAI('Reply with only: Connected OK', store.aiConfig);
    res.json({ ok: true, reply });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// AI Comment Triage & Priority Grading
app.post('/api/ai/triage-comments', async (_req, res) => {
  const store = loadStore();
  const comments = store.commentsCache || [];
  if (comments.length === 0) {
    return res.status(400).json({ error: 'No comments in inbox. Refresh comments first.' });
  }

  const subset = comments.slice(0, 40).map((c) => ({
    id: c.id,
    file: c.fileName,
    author: c.user?.handle,
    message: c.message,
  }));

  const prompt = `You are a senior product design lead triaging Figma comments.
For each comment below, return a JSON object with:
1. "summary": a 1-sentence overall summary of all comments.
2. "items": array of { "id": string, "priority": "urgent" | "action" | "feedback" | "note", "category": "UI" | "Copy" | "Bug" | "Approval" | "Question", "shortNote": string (max 8 words) }.
Return ONLY valid JSON.

Comments:
${JSON.stringify(subset)}`;

  try {
    const raw = await callAI(prompt, store.aiConfig);
    const parsed = extractJSON(raw);
    const map = new Map((parsed.items || []).map((i) => [String(i.id), i]));
    for (const c of store.commentsCache) {
      const t = map.get(String(c.id));
      if (t) {
        c.triage = {
          priority: ['urgent', 'action', 'feedback', 'note'].includes(t.priority) ? t.priority : 'feedback',
          category: t.category || 'Feedback',
          shortNote: t.shortNote || '',
        };
      }
    }
    saveStore(store);
    res.json({ ok: true, summary: parsed.summary || '', comments: store.commentsCache });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// AI Smart Folder Suggestions across all accounts & local .fig
app.post('/api/ai/suggest-folders', async (_req, res) => {
  const store = loadStore();
  const localFiles = scanLocalFigFiles(store.localFolders);
  const allFiles = [...store.files, ...localFiles];
  if (allFiles.length === 0) {
    return res.status(400).json({ error: 'No files available to group.' });
  }

  const compact = allFiles.slice(0, 80).map((f) => ({
    key: f.key,
    name: f.name,
    account: f.accountHandle,
    project: f.projectName,
  }));

  const prompt = `Group these Figma files into 2 to 6 clean project folders/categories based on their names and projects.
Return ONLY valid JSON: { "folders": [ { "name": string, "color": "#0d99ff" | "#a855f7" | "#22c55e" | "#f24e1e" | "#f59e0b" | "#ec4899" | "#14b8a6", "fileKeys": string[] } ] }.
Files:
${JSON.stringify(compact)}`;

  try {
    const raw = await callAI(prompt, store.aiConfig);
    const parsed = extractJSON(raw);
    res.json({ ok: true, suggestions: Array.isArray(parsed.folders) ? parsed.folders : [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// AI Folder Handoff / Release Notes
app.post('/api/ai/folder-handoff/:folderId', async (req, res) => {
  const { folderId } = req.params;
  const store = loadStore();
  const folder = (store.folders || []).find((f) => f.id === folderId);
  if (!folder) return res.status(404).json({ error: 'Folder not found.' });

  const localFiles = scanLocalFigFiles(store.localFolders);
  const allFiles = [...store.files, ...localFiles];
  const keySet = new Set(folder.fileKeys || []);
  const matched = allFiles.filter((f) => keySet.has(f.key));
  const comments = (store.commentsCache || []).filter((c) => keySet.has(c.fileKey)).slice(0, 20);

  const prompt = `Write a concise, professional Markdown Design Handoff & Status Summary for the project folder "${folder.name}".
Include file links (https://www.figma.com/design/<key> for cloud files), current status, and key open feedback if any.
Files: ${JSON.stringify(matched.map((f) => ({ name: f.name, key: f.key, isLocal: f.isLocal, account: f.accountHandle, lastModified: f.lastModified })))}
Open comments: ${JSON.stringify(comments.map((c) => ({ file: c.fileName, message: c.message })))}`;

  try {
    const markdown = await callAI(prompt, store.aiConfig);
    res.json({ ok: true, markdown });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// AI Semantic Search across files, folders & comments
app.post('/api/ai/search', async (req, res) => {
  const { query } = req.body || {};
  const q = String(query || '').trim();
  if (!q) return res.status(400).json({ error: 'Query is required.' });

  const store = loadStore();
  const localFiles = scanLocalFigFiles(store.localFolders);
  const allFiles = [...store.files, ...localFiles];
  const compact = allFiles.slice(0, 100).map((f) => ({
    key: f.key,
    name: f.name,
    team: f.teamName,
    project: f.projectName,
    account: f.accountHandle,
  }));

  const prompt = `Match the user's search intent against these Figma files (query may be in Persian or English).
Query: "${q}"
Return ONLY valid JSON: { "keys": string[] } ordered from best match to least match.
Files:
${JSON.stringify(compact)}`;

  try {
    const raw = await callAI(prompt, store.aiConfig);
    const parsed = extractJSON(raw);
    res.json({ ok: true, keys: Array.isArray(parsed.keys) ? parsed.keys : [] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Clear "changedSinceLastSync" radar flags
app.post('/api/files/mark-seen', (_req, res) => {
  const store = loadStore();
  for (const f of store.files) {
    delete f.changedSinceLastSync;
  }
  saveStore(store);
  res.json({ ok: true });
});

async function refreshCommentsCache(store) {
  const targets = [];
  for (const f of store.files || []) {
    const acc = store.accounts.find((a) => a.id === f.accountId);
    if (acc) targets.push({ key: f.key, name: f.name, acc });
  }
  for (const ef of store.externalFiles || []) {
    const accId = ef.accessibleByAccountIds?.[0];
    const acc = store.accounts.find((a) => a.id === accId);
    if (acc) targets.push({ key: ef.key, name: ef.name, acc });
  }

  const prevById = new Map((store.commentsCache || []).map((c) => [c.id, c]));
  const inbox = [];
  const CONCURRENCY = 4;

  for (let i = 0; i < targets.length; i += CONCURRENCY) {
    const batch = targets.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async ({ key, name, acc }) => {
        try {
          const data = await figmaFetch(`/files/${key}/comments`, acc, store, 0, 15_000);
          const comments = Array.isArray(data.comments) ? data.comments : [];
          for (const c of comments) {
            if (c.resolved_at) continue;
            const prev = prevById.get(c.id);
            inbox.push({
              id: c.id,
              fileKey: key,
              fileName: name,
              accountId: acc.id,
              accountHandle: acc.handle,
              message: c.message || '',
              createdAt: c.created_at || '',
              nodeId: c.client_meta?.node_id || '',
              triage: prev?.triage || undefined,
              user: {
                id: c.user?.id || '',
                handle: c.user?.handle || 'User',
                imgUrl: c.user?.img_url || '',
              },
            });
          }
        } catch {
          // Skip files that fail or hit rate limit
        }
      })
    );
  }

  inbox.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  const nowMs = Date.now();
  const isInitialSync = prevById.size === 0;
  store.notifications = Array.isArray(store.notifications) ? store.notifications : [];
  const newlyAdded = inbox
    .filter((c) => {
      if (prevById.has(c.id)) return false;
      if (!isInitialSync) return true;
      // On first-ever comment sync, notify for recent comments (last 24h)
      const createdMs = new Date(c.createdAt || 0).getTime();
      return Number.isFinite(createdMs) && nowMs - createdMs <= 24 * 60 * 60 * 1000;
    })
    .slice(0, 5);

  for (const c of newlyAdded) {
    const isEditReq = /\b(edit|change|update|fix|access|request|permission|urgent|asap)\b/i.test(c.message || '');
    const notifId = `notif_c_${c.id}`;
    if (!store.notifications.some((n) => n.id === notifId)) {
      const ownerAcc = store.accounts.find((a) => a.id === c.accountId);
      store.notifications.unshift({
        id: notifId,
        type: isEditReq ? 'edit_request' : 'comment',
        title: isEditReq ? 'Edit Request' : 'New Comment',
        message: String(c.message || '').slice(0, 96),
        actorName: c.user?.handle || 'Someone',
        actorImg: c.user?.imgUrl || '',
        fileName: c.fileName || '',
        accountHandle: ownerAcc?.handle || c.accountHandle || '',
        accountEmail: ownerAcc?.email || '',
        fileKey: c.fileKey,
        accountId: c.accountId,
        nodeId: c.nodeId || '',
        createdAt: c.createdAt || new Date().toISOString(),
        read: false,
      });
    }
  }
  store.notifications = store.notifications.slice(0, 50);

  store.commentsCache = inbox;
  saveStore(store);
  return inbox;
}

// Refresh Comments Inbox across all cloud files (Tier 2 endpoint)
app.post('/api/comments/refresh', async (_req, res) => {
  const store = loadStore();
  const inbox = await refreshCommentsCache(store);
  res.json({ ok: true, comments: inbox, notifications: store.notifications || [] });
});

// Notification endpoints
app.post('/api/notifications/read', (req, res) => {
  const { id } = req.body || {};
  const store = loadStore();
  store.notifications = (store.notifications || []).map((n) =>
    !id || n.id === id ? { ...n, read: true } : n
  );
  saveStore(store);
  res.json({ ok: true, notifications: store.notifications });
});

app.post('/api/notifications/clear', (_req, res) => {
  const store = loadStore();
  store.notifications = [];
  saveStore(store);
  res.json({ ok: true, notifications: [] });
});

// Export Folder Handoff Summary (Markdown)
app.get('/api/folders/:folderId/handoff', (req, res) => {
  const { folderId } = req.params;
  const store = loadStore();
  const folder = (store.folders || []).find((f) => f.id === folderId);
  if (!folder) return res.status(404).json({ error: 'Folder not found.' });

  const localFiles = scanLocalFigFiles(store.localFolders);
  const allFiles = [...store.files, ...localFiles];
  const keySet = new Set(folder.fileKeys || []);
  const matched = allFiles.filter((f) => keySet.has(f.key));

  const lines = [
    `# ${folder.name} — Design Handoff`,
    `Generated by Figregator · ${new Date().toLocaleDateString()}`,
    '',
    ...matched.map((f, idx) => {
      if (f.isLocal) {
        return `${idx + 1}. **${f.name}** _(Local .fig)_ — \`${f.localPath}\``;
      }
      const url = `https://www.figma.com/design/${f.key}`;
      const mod = f.lastModified ? new Date(f.lastModified).toLocaleDateString() : '—';
      return `${idx + 1}. **[${f.name}](${url})** · ${f.accountHandle} · Updated ${mod}`;
    }),
  ];

  res.json({ ok: true, folderName: folder.name, markdown: lines.join('\n'), count: matched.length });
});

// Check GitHub for newer version / release
app.get('/api/check-update', async (_req, res) => {
  const currentVersion = getCurrentVersion();
  try {
    let latestVersion = currentVersion;
    let releaseUrl = `${REPO_URL}/releases`;
    let releaseNotes = '';

    const relRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Figregator' },
    });

    if (relRes.ok) {
      const rel = await relRes.json();
      latestVersion = String(rel.tag_name || currentVersion).replace(/^v/, '');
      releaseUrl = rel.html_url || releaseUrl;
      releaseNotes = rel.body || '';
    } else {
      const pkgRes = await fetch(
        `https://raw.githubusercontent.com/${GITHUB_REPO}/main/package.json`,
        { headers: { 'User-Agent': 'Figregator' } }
      );
      if (pkgRes.ok) {
        const remotePkg = await pkgRes.json();
        latestVersion = String(remotePkg.version || currentVersion).replace(/^v/, '');
      }
    }

    const updateAvailable = compareSemver(latestVersion, currentVersion) > 0;
    res.json({
      ok: true,
      currentVersion,
      latestVersion,
      updateAvailable,
      releaseUrl,
      releaseNotes,
      repoUrl: REPO_URL,
    });
  } catch (err) {
    res.status(500).json({
      error: `Could not check for updates: ${err.message}`,
      currentVersion,
      repoUrl: REPO_URL,
    });
  }
});

// Custom colored folders / categories across accounts
app.post('/api/folders', (req, res) => {
  const { name, color } = req.body || {};
  const cleanName = String(name || '').trim();
  if (!cleanName) {
    return res.status(400).json({ error: 'Folder name is required.' });
  }
  const store = loadStore();
  store.folders = store.folders || [];
  const folder = {
    id: `fld_${crypto.randomBytes(6).toString('hex')}`,
    name: cleanName,
    color: String(color || '#0d99ff').trim(),
    fileKeys: [],
  };
  store.folders.push(folder);
  saveStore(store);
  res.json({ ok: true, folder });
});

app.patch('/api/folders/:folderId', (req, res) => {
  const { folderId } = req.params;
  const { name, color } = req.body || {};
  const store = loadStore();
  const folder = (store.folders || []).find((f) => f.id === folderId);
  if (!folder) return res.status(404).json({ error: 'Folder not found.' });
  if (name !== undefined && String(name).trim()) folder.name = String(name).trim();
  if (color !== undefined && String(color).trim()) folder.color = String(color).trim();
  saveStore(store);
  res.json({ ok: true, folder });
});

app.delete('/api/folders/:folderId', (req, res) => {
  const { folderId } = req.params;
  const store = loadStore();
  store.folders = (store.folders || []).filter((f) => f.id !== folderId);
  saveStore(store);
  res.json({ ok: true });
});

app.post('/api/folders/:folderId/files', (req, res) => {
  const { folderId } = req.params;
  const { fileKey, action } = req.body || {};
  if (!fileKey) return res.status(400).json({ error: 'fileKey is required.' });
  const store = loadStore();
  const folder = (store.folders || []).find((f) => f.id === folderId);
  if (!folder) return res.status(404).json({ error: 'Folder not found.' });

  folder.fileKeys = folder.fileKeys || [];
  const exists = folder.fileKeys.includes(fileKey);
  if (action === 'add' || (action !== 'remove' && !exists)) {
    if (!exists) folder.fileKeys.push(fileKey);
  } else if (action === 'remove' || (action !== 'add' && exists)) {
    folder.fileKeys = folder.fileKeys.filter((k) => k !== fileKey);
  }
  saveStore(store);
  res.json({ ok: true, folder });
});

// Add one or multiple local folders to watch for .fig files
app.post('/api/local-folders', (req, res) => {
  const { folderPath, folderPaths, createIfMissing } = req.body || {};
  const rawList = Array.isArray(folderPaths)
    ? folderPaths
    : String(folderPath || '')
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean);

  if (rawList.length === 0) {
    return res.status(400).json({ error: 'At least one folder path is required.' });
  }

  const store = loadStore();
  store.localFolders = store.localFolders || [];
  const missing = [];

  for (const raw of rawList) {
    const resolved = expandHome(raw);
    if (!resolved) continue;
    if (!fs.existsSync(resolved)) {
      if (createIfMissing) {
        fs.mkdirSync(resolved, { recursive: true });
      } else {
        missing.push(resolved);
        continue;
      }
    }
    if (!store.localFolders.includes(resolved)) {
      store.localFolders.push(resolved);
    }
  }

  saveStore(store);
  if (missing.length > 0 && store.localFolders.length === 0) {
    return res.status(400).json({ error: `Folder not found: ${missing[0]}` });
  }
  res.json({ ok: true, localFolders: store.localFolders, missing });
});

// Remove a local folder
app.delete('/api/local-folders', (req, res) => {
  const { folderPath } = req.body || {};
  const store = loadStore();
  store.localFolders = (store.localFolders || []).filter((f) => f !== folderPath);
  saveStore(store);
  res.json({ ok: true, localFolders: store.localFolders });
});

// Open a local .fig file directly in Figma Mac app
app.post('/api/open-local-fig', (req, res) => {
  const { localPath } = req.body || {};
  if (!localPath || !String(localPath).toLowerCase().endsWith('.fig') || !fs.existsSync(localPath)) {
    return res.status(404).json({ error: 'Local .fig file not found.' });
  }
  const store = loadStore();
  store.localMeta = store.localMeta || {};
  store.localMeta[localPath] = { lastOpenedAt: new Date().toISOString() };
  saveStore(store);

  execFile('open', ['-a', 'Figma', localPath], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ ok: true });
  });
});

// Reveal a local .fig file in Finder
app.post('/api/reveal-local-fig', (req, res) => {
  const { localPath } = req.body || {};
  if (!localPath || !fs.existsSync(localPath)) {
    return res.status(404).json({ error: 'File not found.' });
  }
  execFile('open', ['-R', localPath], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ ok: true });
  });
});

// Save OAuth App credentials from UI
app.post('/api/settings/oauth', (req, res) => {
  const { clientId, clientSecret } = req.body || {};
  const store = loadStore();
  store.oauthConfig = {
    clientId: String(clientId || '').trim(),
    clientSecret: String(clientSecret || '').trim(),
  };
  saveStore(store);
  const oauth = getOAuthCredentials(store);
  res.json({ ok: true, oauthConfigured: oauth.configured });
});

// Add or update account via Personal Access Token (PAT)
app.post('/api/accounts/pat', async (req, res) => {
  try {
    const { token, teamInput } = req.body || {};
    const cleanToken = String(token || '').trim();
    if (!cleanToken) {
      return res.status(400).json({ error: 'Personal Access Token is required.' });
    }

    const me = await fetchCurrentUser('pat', cleanToken);
    const store = loadStore();
    let account = store.accounts.find((a) => a.id === me.id);

    if (!account) {
      account = {
        id: me.id,
        handle: me.handle || me.email || 'Figma User',
        email: me.email || '',
        imgUrl: me.img_url || '',
        authType: 'pat',
        accessToken: cleanToken,
        teams: [],
        pinnedProjects: [],
        pinnedFiles: [],
        lastSyncedAt: null,
      };
      store.accounts.push(account);
    } else {
      account.authType = 'pat';
      account.accessToken = cleanToken;
      account.handle = me.handle || account.handle;
      account.email = me.email || account.email;
      account.imgUrl = me.img_url || account.imgUrl;
    }

    if (teamInput && String(teamInput).trim()) {
      const parsed = parseFigmaInput(teamInput);
      if (parsed?.type === 'team') {
        if (!account.teams.some((t) => t.id === parsed.id)) {
          account.teams.push({ id: parsed.id, name: `Team ${parsed.id}` });
        }
      } else if (parsed?.type === 'project') {
        if (!account.pinnedProjects.some((p) => p.id === parsed.id)) {
          account.pinnedProjects.push({ id: parsed.id, name: `Project ${parsed.id}` });
        }
      } else if (parsed?.type === 'file') {
        if (!account.pinnedFiles.some((f) => f.key === parsed.key)) {
          account.pinnedFiles.push({ key: parsed.key, name: parsed.key });
        }
      }
    }

    saveStore(store);

    if (
      account.teams.length > 0 ||
      account.pinnedProjects.length > 0 ||
      account.pinnedFiles.length > 0
    ) {
      try {
        await syncAccountFiles(account, store);
      } catch (syncErr) {
        account.syncError = syncErr.message;
        saveStore(store);
      }
    }

    res.json({ ok: true, account: sanitizeAccount(account) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

async function scoreFileOwnership(fileKey, account, store) {
  let score = 0;
  let name = fileKey;
  let thumbnailUrl = '';
  let lastModified = '';

  let metaFile = null;
  try {
    const meta = await figmaFetch(`/files/${fileKey}/meta`, account, store, 0, 12_000);
    metaFile = meta?.file || null;
  } catch {
    // Fallback below
  }

  let depthData = null;
  if (!metaFile || !metaFile.role) {
    try {
      depthData = await figmaFetch(`/files/${fileKey}?depth=1`, account, store, 0, 12_000);
    } catch {
      // Ignore if meta already succeeded
    }
  }

  if (!metaFile && !depthData) return null;

  name = metaFile?.name || depthData?.name || fileKey;
  thumbnailUrl = metaFile?.thumbnail_url || depthData?.thumbnailUrl || '';
  lastModified = metaFile?.last_touched_at || depthData?.lastModified || '';

  const role = String(metaFile?.role || depthData?.role || '').toLowerCase();
  if (role === 'owner') score += 80;
  else if (role === 'editor') score += 40;
  else if (role === 'viewer') score += 10;
  else score += 20;

  if (metaFile?.creator?.id && String(metaFile.creator.id) === String(account.id)) {
    score += 100;
  }

  return { account, score, name, thumbnailUrl, lastModified };
}

// Auto-detect which account owns each pasted Team / Project / File URL
app.post('/api/sources/auto', async (req, res) => {
  const { text } = req.body || {};
  const items = parseMultipleFigmaInputs(text);
  if (items.length === 0) {
    return res.status(400).json({
      error: 'No valid Figma Team, Project, or File URLs found.',
    });
  }

  const store = loadStore();
  if (store.accounts.length === 0) {
    return res.status(400).json({
      error: 'No Figma accounts connected yet. Add at least one account first.',
    });
  }

  const touchedAccountIds = new Set();
  const results = [];

  for (const item of items) {
    const itemId = item.id || item.key;

    // Check if already tracked by an account
    const existingAcc = store.accounts.find((acc) => {
      if (item.type === 'team') return (acc.teams || []).some((t) => t.id === itemId);
      if (item.type === 'project') return (acc.pinnedProjects || []).some((p) => p.id === itemId);
      if (item.type === 'file') return (acc.pinnedFiles || []).some((f) => f.key === itemId);
      return false;
    });

    if (existingAcc) {
      touchedAccountIds.add(existingAcc.id);
      results.push({
        type: item.type,
        id: itemId,
        status: 'already_exists',
        accountHandle: existingAcc.handle,
        accountEmail: existingAcc.email || '',
      });
      continue;
    }

    // Probe all connected accounts and pick the true owner (creator/owner > editor > viewer)
    let matchedAcc = null;
    let resolvedName = itemId;

    if (item.type === 'file') {
      const candidates = (
        await Promise.all(store.accounts.map((acc) => scoreFileOwnership(itemId, acc, store)))
      ).filter(Boolean);
      candidates.sort((a, b) => b.score - a.score);
      const best = candidates[0];
      if (best) {
        matchedAcc = best.account;
        resolvedName = best.name;
        matchedAcc.pinnedFiles = matchedAcc.pinnedFiles || [];
        matchedAcc.pinnedFiles.push({
          key: itemId,
          name: resolvedName,
          thumbnailUrl: best.thumbnailUrl,
          lastModified: best.lastModified,
        });
      }
    } else if (item.type === 'project') {
      const candidates = (
        await Promise.all(
          store.accounts.map(async (acc) => {
            try {
              const data = await figmaFetch(`/projects/${itemId}/files`, acc, store);
              return { account: acc, data };
            } catch {
              return null;
            }
          })
        )
      ).filter(Boolean);

      if (candidates.length === 1) {
        matchedAcc = candidates[0].account;
        resolvedName = candidates[0].data.name || `Project ${itemId}`;
      } else if (candidates.length > 1) {
        const sampleFileKey = candidates.find((c) => c.data.files?.[0]?.key)?.data.files[0].key;
        if (sampleFileKey) {
          const scored = (
            await Promise.all(candidates.map((c) => scoreFileOwnership(sampleFileKey, c.account, store)))
          ).filter(Boolean);
          scored.sort((a, b) => b.score - a.score);
          const best = scored[0];
          const bestCand = candidates.find((c) => c.account.id === best?.account.id) || candidates[0];
          matchedAcc = bestCand.account;
          resolvedName = bestCand.data.name || `Project ${itemId}`;
        } else {
          matchedAcc = candidates[0].account;
          resolvedName = candidates[0].data.name || `Project ${itemId}`;
        }
      }

      if (matchedAcc) {
        matchedAcc.pinnedProjects = matchedAcc.pinnedProjects || [];
        matchedAcc.pinnedProjects.push({ id: itemId, name: resolvedName });
      }
    } else if (item.type === 'team') {
      const candidates = (
        await Promise.all(
          store.accounts.map(async (acc) => {
            try {
              const data = await figmaFetch(`/teams/${itemId}/projects`, acc, store);
              return { account: acc, data };
            } catch {
              return null;
            }
          })
        )
      ).filter(Boolean);

      if (candidates.length === 1) {
        matchedAcc = candidates[0].account;
        resolvedName = candidates[0].data.name || `Team ${itemId}`;
      } else if (candidates.length > 1) {
        let bestCand = candidates[0];
        const firstProjId = candidates.find((c) => c.data.projects?.[0]?.id)?.data.projects[0].id;
        if (firstProjId) {
          try {
            const projData = await figmaFetch(`/projects/${firstProjId}/files`, bestCand.account, store);
            const sampleKey = projData?.files?.[0]?.key;
            if (sampleKey) {
              const scored = (
                await Promise.all(candidates.map((c) => scoreFileOwnership(sampleKey, c.account, store)))
              ).filter(Boolean);
              scored.sort((a, b) => b.score - a.score);
              if (scored[0]) {
                bestCand = candidates.find((c) => c.account.id === scored[0].account.id) || bestCand;
              }
            }
          } catch {
            // Keep first candidate on fallback
          }
        }
        matchedAcc = bestCand.account;
        resolvedName = bestCand.data.name || `Team ${itemId}`;
      }

      if (matchedAcc) {
        matchedAcc.teams = matchedAcc.teams || [];
        matchedAcc.teams.push({ id: itemId, name: resolvedName });
      }
    }

    if (matchedAcc) {
      touchedAccountIds.add(matchedAcc.id);
      results.push({
        type: item.type,
        id: itemId,
        name: resolvedName,
        status: 'added',
        accountHandle: matchedAcc.handle,
        accountEmail: matchedAcc.email || '',
      });
    } else {
      results.push({
        type: item.type,
        id: itemId,
        status: 'not_found',
      });
    }
  }

  saveStore(store);

  for (const accId of touchedAccountIds) {
    const acc = store.accounts.find((a) => a.id === accId);
    if (acc) {
      try {
        await syncAccountFiles(acc, store);
      } catch (err) {
        acc.syncError = err.message;
        saveStore(store);
      }
    }
  }

  res.json({
    ok: true,
    results,
    totalFiles: store.files.length,
  });
});

// Start OAuth 2.0 login flow for adding an account
app.get('/api/auth/figma/start', (req, res) => {
  const store = loadStore();
  const { clientId, configured } = getOAuthCredentials(store);
  if (!configured) {
    return res
      .status(400)
      .send('Figma OAuth is not configured. Add Client ID and Client Secret in Settings first.');
  }

  const state = crypto.randomBytes(16).toString('hex');
  pendingOAuthStates.set(state, { createdAt: Date.now() });

  const callbackUrl = `${req.protocol}://${req.get('host')}/api/auth/figma/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUrl,
    scope: 'current_user:read,projects:read,file_content:read',
    state,
    response_type: 'code',
  });

  res.redirect(`https://www.figma.com/oauth?${params.toString()}`);
});

// OAuth 2.0 callback
app.get('/api/auth/figma/callback', async (req, res) => {
  const { code, state, error } = req.query;
  if (error) {
    return res.redirect(`/?authError=${encodeURIComponent(String(error))}`);
  }
  if (!state || !pendingOAuthStates.has(String(state))) {
    return res.redirect('/?authError=Invalid+OAuth+state');
  }
  pendingOAuthStates.delete(String(state));

  const store = loadStore();
  const { clientId, clientSecret, configured } = getOAuthCredentials(store);
  if (!configured) {
    return res.redirect('/?authError=OAuth+credentials+missing');
  }

  try {
    const callbackUrl = `${req.protocol}://${req.get('host')}/api/auth/figma/callback`;
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const body = new URLSearchParams({
      redirect_uri: callbackUrl,
      code: String(code),
      grant_type: 'authorization_code',
    });

    const tokenRes = await fetch('https://api.figma.com/v1/oauth/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicAuth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });

    if (!tokenRes.ok) {
      const errText = await tokenRes.text();
      return res.redirect(`/?authError=${encodeURIComponent(errText)}`);
    }

    const tokenData = await tokenRes.json();
    const me = await fetchCurrentUser('oauth', tokenData.access_token);

    let account = store.accounts.find((a) => a.id === me.id);
    if (!account) {
      account = {
        id: me.id,
        handle: me.handle || me.email || 'Figma User',
        email: me.email || '',
        imgUrl: me.img_url || '',
        authType: 'oauth',
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token || '',
        expiresAt: tokenData.expires_in ? Date.now() + tokenData.expires_in * 1000 : 0,
        teams: [],
        pinnedProjects: [],
        pinnedFiles: [],
        lastSyncedAt: null,
      };
      store.accounts.push(account);
    } else {
      account.authType = 'oauth';
      account.accessToken = tokenData.access_token;
      account.refreshToken = tokenData.refresh_token || account.refreshToken;
      account.expiresAt = tokenData.expires_in ? Date.now() + tokenData.expires_in * 1000 : 0;
      account.handle = me.handle || account.handle;
      account.email = me.email || account.email;
      account.imgUrl = me.img_url || account.imgUrl;
    }

    saveStore(store);
    res.redirect(`/?connected=${encodeURIComponent(account.handle)}`);
  } catch (err) {
    res.redirect(`/?authError=${encodeURIComponent(err.message)}`);
  }
});

// Add Team / Project / File URL or ID to an account
app.post('/api/accounts/:accountId/sources', async (req, res) => {
  const { accountId } = req.params;
  const { input } = req.body || {};

  const parsed = parseFigmaInput(input);
  if (!parsed) {
    return res.status(400).json({
      error:
        'Could not recognize a Figma Team URL/ID, Project URL, or File URL/Key. Example: https://www.figma.com/files/team/123456789/...',
    });
  }

  const store = loadStore();
  const account = store.accounts.find((a) => a.id === accountId);
  if (!account) {
    return res.status(404).json({ error: 'Account not found.' });
  }

  account.teams = account.teams || [];
  account.pinnedProjects = account.pinnedProjects || [];
  account.pinnedFiles = account.pinnedFiles || [];

  if (parsed.type === 'team') {
    if (!account.teams.some((t) => t.id === parsed.id)) {
      account.teams.push({ id: parsed.id, name: `Team ${parsed.id}` });
    }
  } else if (parsed.type === 'project') {
    if (!account.pinnedProjects.some((p) => p.id === parsed.id)) {
      account.pinnedProjects.push({ id: parsed.id, name: `Project ${parsed.id}` });
    }
  } else if (parsed.type === 'file') {
    if (!account.pinnedFiles.some((f) => f.key === parsed.key)) {
      account.pinnedFiles.push({ key: parsed.key, name: parsed.key });
    }
  }

  saveStore(store);

  try {
    const files = await syncAccountFiles(account, store);
    res.json({ ok: true, added: parsed, account: sanitizeAccount(account), fileCount: files.length });
  } catch (err) {
    account.syncError = err.message;
    saveStore(store);
    res.status(400).json({ error: err.message });
  }
});

// Bulk import Teams / Projects / Files from pasted text or auto-discover scan
app.post('/api/accounts/:accountId/sources/bulk', async (req, res) => {
  const { accountId } = req.params;
  const { text, urls } = req.body || {};
  const combined = Array.isArray(urls) ? urls.join('\n') : String(text || '');
  const items = parseMultipleFigmaInputs(combined);

  if (items.length === 0) {
    return res.status(400).json({ error: 'No Figma Team, Project, or File URLs found.' });
  }

  const store = loadStore();
  const account = store.accounts.find((a) => a.id === accountId);
  if (!account) {
    return res.status(404).json({ error: 'Account not found.' });
  }

  account.teams = account.teams || [];
  account.pinnedProjects = account.pinnedProjects || [];
  account.pinnedFiles = account.pinnedFiles || [];

  let addedCount = 0;
  for (const item of items) {
    if (item.type === 'team' && !account.teams.some((t) => t.id === item.id)) {
      account.teams.push({ id: item.id, name: `Team ${item.id}` });
      addedCount++;
    } else if (item.type === 'project' && !account.pinnedProjects.some((p) => p.id === item.id)) {
      account.pinnedProjects.push({ id: item.id, name: `Project ${item.id}` });
      addedCount++;
    } else if (item.type === 'file' && !account.pinnedFiles.some((f) => f.key === item.key)) {
      account.pinnedFiles.push({ key: item.key, name: item.key });
      addedCount++;
    }
  }

  saveStore(store);
  try {
    const files = await syncAccountFiles(account, store);
    res.json({
      ok: true,
      discovered: items.length,
      addedCount,
      account: sanitizeAccount(account),
      fileCount: files.length,
    });
  } catch (err) {
    account.syncError = err.message;
    saveStore(store);
    res.status(400).json({ error: err.message });
  }
});

// Remove a Team / Project / File source from an account
app.delete('/api/accounts/:accountId/sources', async (req, res) => {
  const { accountId } = req.params;
  const { type, id } = req.body || {};

  const store = loadStore();
  const account = store.accounts.find((a) => a.id === accountId);
  if (!account) return res.status(404).json({ error: 'Account not found.' });

  if (type === 'team') {
    account.teams = (account.teams || []).filter((t) => t.id !== id);
  } else if (type === 'project') {
    account.pinnedProjects = (account.pinnedProjects || []).filter((p) => p.id !== id);
  } else if (type === 'file') {
    account.pinnedFiles = (account.pinnedFiles || []).filter((f) => f.key !== id);
  }

  saveStore(store);
  try {
    await syncAccountFiles(account, store);
  } catch (err) {
    account.syncError = err.message;
    saveStore(store);
  }
  res.json({ ok: true });
});

// Sync one account or all accounts
app.post('/api/sync', async (req, res) => {
  const { accountId } = req.body || {};
  const store = loadStore();
  const targets = accountId
    ? store.accounts.filter((a) => a.id === accountId)
    : store.accounts;

  const results = [];
  for (const account of targets) {
    try {
      const files = await syncAccountFiles(account, store);
      results.push({ accountId: account.id, ok: true, count: files.length });
    } catch (err) {
      account.syncError = err.message;
      saveStore(store);
      results.push({ accountId: account.id, ok: false, error: err.message });
    }
  }

  // Check if any connected account newly gained access to External Files
  if ((store.externalFiles || []).length > 0 && store.accounts.length > 0) {
    for (const ef of store.externalFiles) {
      await syncExternalFileAccess(ef, store);
    }
    saveStore(store);
  }

  // Also refresh comments & notifications during Sync All
  if (store.files.length > 0 || (store.externalFiles || []).length > 0) {
    try {
      await refreshCommentsCache(store);
    } catch {
      // Non-fatal if comments rate-limited
    }
  }

  res.json({ ok: true, results, files: store.files, accounts: store.accounts.map(sanitizeAccount), notifications: store.notifications || [] });
});

// Remove an account
app.delete('/api/accounts/:accountId', (req, res) => {
  const { accountId } = req.params;
  const store = loadStore();
  store.accounts = store.accounts.filter((a) => a.id !== accountId);
  store.files = store.files.filter((f) => f.accountId !== accountId);
  saveStore(store);
  res.json({ ok: true });
});

// Register a downloaded local .fig copy for a cloud file
app.post('/api/files/:key/local-copy', (req, res) => {
  const { key } = req.params;
  const { accountId, localPath, sizeBytes } = req.body || {};
  if (!localPath || !fs.existsSync(localPath)) {
    return res.status(400).json({ error: 'Local .fig file path not found on disk.' });
  }
  const store = loadStore();
  const fileEntry = store.files.find(
    (f) => f.key === key && (!accountId || f.accountId === accountId)
  );
  if (!fileEntry) {
    return res.status(404).json({ error: 'File not found in store.' });
  }

  const stat = fs.statSync(localPath);
  fileEntry.localCopy = {
    path: localPath,
    savedAt: new Date().toISOString(),
    syncedRemoteModified: fileEntry.lastModified || new Date().toISOString(),
    sizeBytes: sizeBytes || stat.size,
  };

  saveStore(store);
  res.json({ ok: true, localCopy: fileEntry.localCopy });
});

// Inspect file version history, estimated hours, and other collaborators (Tier 2 API)
app.post('/api/files/:key/inspect', async (req, res) => {
  const { key } = req.params;
  const { accountId } = req.body || {};
  const store = loadStore();
  const fileEntry = store.files.find(
    (f) => f.key === key && (!accountId || f.accountId === accountId)
  );
  const extEntry = (store.externalFiles || []).find((ef) => ef.key === key);
  const acc =
    store.accounts.find((a) => a.id === (accountId && accountId !== 'external' ? accountId : fileEntry?.accountId || extEntry?.accessibleByAccountIds?.[0])) ||
    store.accounts[0];

  if (!acc) return res.status(404).json({ error: 'Account not found.' });

  try {
    const insights = await inspectFileDetails(key, acc, store);
    res.json({ ok: true, insights });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Toggle Pin / Unpin a project/file to sidebar Pinned Projects
app.post('/api/files/pin', (req, res) => {
  const { fileId } = req.body || {};
  const id = String(fileId || '').trim();
  if (!id) return res.status(400).json({ error: 'fileId is required.' });

  const store = loadStore();
  const list = Array.isArray(store.pinnedItemKeys) ? store.pinnedItemKeys : [];
  const exists = list.includes(id);
  store.pinnedItemKeys = exists ? list.filter((k) => k !== id) : [id, ...list];
  saveStore(store);
  res.json({ ok: true, fileId: id, pinned: !exists });
});

// Save or clear a note for any file (cloud, external, or local)
app.post('/api/files/note', (req, res) => {
  const { fileId, note } = req.body || {};
  const id = String(fileId || '').trim();
  if (!id) return res.status(400).json({ error: 'fileId is required.' });

  const store = loadStore();
  store.fileNotes = store.fileNotes || {};
  const cleanNote = String(note || '').trim();
  if (cleanNote) {
    store.fileNotes[id] = cleanNote;
  } else {
    delete store.fileNotes[id];
  }
  saveStore(store);
  res.json({ ok: true, fileId: id, note: cleanNote });
});

function extractTitleFromFigmaUrl(rawUrl) {
  const m = String(rawUrl || '').match(/figma\.com\/(?:file|design|board|slides|proto|deck)\/[a-zA-Z0-9]+\/([^?#/]+)/i);
  if (!m) return '';
  try {
    const decoded = decodeURIComponent(m[1]).replace(/[-_+]+/g, ' ').trim();
    if (!decoded || /^untitled$/i.test(decoded)) return '';
    return decoded;
  } catch {
    return '';
  }
}

async function syncExternalFileAccess(ef, store) {
  ef.accessibleByAccountIds = Array.isArray(ef.accessibleByAccountIds) ? ef.accessibleByAccountIds : [];
  const prevSet = new Set(ef.accessibleByAccountIds);
  const nextIds = new Set(prevSet);

  for (const acc of store.accounts) {
    let mf = null;
    let depth = null;
    try {
      const meta = await figmaFetch(`/files/${ef.key}/meta`, acc, store, 0, 10_000);
      mf = meta?.file || null;
    } catch {
      // Fallback to ?depth=1
    }
    if (!mf) {
      try {
        depth = await figmaFetch(`/files/${ef.key}?depth=1`, acc, store, 0, 10_000);
      } catch {
        // No access for this account
      }
    }

    if (!mf && !depth) continue;

    nextIds.add(acc.id);
    const apiName = mf?.name || depth?.name || '';
    if (apiName) ef.name = apiName;
    if (mf?.thumbnail_url || depth?.thumbnailUrl) {
      ef.thumbnailUrl = mf?.thumbnail_url || depth?.thumbnailUrl || ef.thumbnailUrl;
    }
    if (mf?.last_touched_at || depth?.lastModified) {
      ef.lastModified = mf?.last_touched_at || depth?.lastModified || ef.lastModified;
    }
    if ((!ef.ownerName || ef.ownerName === 'External Owner') && mf?.creator?.handle) {
      ef.ownerName = mf.creator.handle;
    }
    if (!ef.ownerImg && mf?.creator?.img_url) {
      ef.ownerImg = mf.creator.img_url;
    }

    if (!prevSet.has(acc.id)) {
      store.notifications = Array.isArray(store.notifications) ? store.notifications : [];
      const notifId = `notif_ext_${ef.key}_${acc.id}`;
      if (!store.notifications.some((n) => n.id === notifId)) {
        store.notifications.unshift({
          id: notifId,
          type: 'external_access',
          title: 'External Access Granted',
          message: `Account gained access to "${ef.name || ef.key}"`,
          actorName: acc.handle || 'Account',
          actorImg: acc.imgUrl || '',
          fileName: ef.name || ef.key,
          accountHandle: acc.handle || '',
          accountEmail: acc.email || '',
          fileKey: ef.key,
          accountId: acc.id,
          createdAt: new Date().toISOString(),
          read: false,
        });
        store.notifications = store.notifications.slice(0, 50);
      }
    }
  }

  ef.accessibleByAccountIds = Array.from(nextIds);
}

// Add an External File received from someone else
app.post('/api/external-files', async (req, res) => {
  const { url, ownerName, ownerEmail, fileName } = req.body || {};
  const parsed = parseFigmaInput(url);
  if (!parsed || parsed.type !== 'file') {
    return res.status(400).json({ error: 'Please paste a valid Figma file URL.' });
  }

  const key = parsed.key;
  const store = loadStore();
  store.externalFiles = store.externalFiles || [];

  const existing = store.externalFiles.find((ef) => ef.key === key);
  const entry = existing || {
    key,
    name: String(fileName || '').trim(),
    url: String(url || '').trim(),
    thumbnailUrl: '',
    lastModified: new Date().toISOString(),
    ownerName: String(ownerName || '').trim() || 'External Owner',
    ownerEmail: String(ownerEmail || '').trim(),
    ownerImg: '',
    accessibleByAccountIds: [],
    addedAt: new Date().toISOString(),
  };

  if (fileName) entry.name = String(fileName).trim();
  if (ownerName) entry.ownerName = String(ownerName).trim();
  if (ownerEmail) entry.ownerEmail = String(ownerEmail).trim();
  if (url) entry.url = String(url).trim();

  // 1. Probe connected accounts, enrich metadata & notify if an account has access
  await syncExternalFileAccess(entry, store);

  // 2. Fallback: public Figma page <title> if still unnamed
  if (!entry.name && /^https?:\/\//i.test(String(url || ''))) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const pageRes = await fetch(String(url).trim(), {
        signal: controller.signal,
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      clearTimeout(timer);
      if (pageRes.ok) {
        const html = await pageRes.text();
        const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
        if (titleMatch) {
          const clean = titleMatch[1].replace(/\s*[–—-]\s*Figma\s*$/i, '').trim();
          if (clean && !/^figma$/i.test(clean) && !/log in|sign in/i.test(clean)) {
            entry.name = clean;
          }
        }
      }
    } catch {
      // Ignore network/timeout error
    }
  }

  // 3. Fallback: URL slug (e.g. /design/key/My-File-Name)
  if (!entry.name) {
    entry.name = extractTitleFromFigmaUrl(url);
  }
  if (!entry.name) entry.name = `External File (${key.slice(0, 6)})`;

  if (!existing) store.externalFiles.push(entry);

  saveStore(store);
  res.json({ ok: true, externalFile: entry });
});

// Remove an External File
app.delete('/api/external-files/:key', (req, res) => {
  const { key } = req.params;
  const store = loadStore();
  store.externalFiles = (store.externalFiles || []).filter((ef) => ef.key !== key);
  saveStore(store);
  res.json({ ok: true });
});

// Open file directly in Figma macOS desktop app
app.post('/api/open-in-figma', (req, res) => {
  const { key, accountId, nodeId } = req.body || {};
  if (!key || !/^[a-zA-Z0-9_-]{5,100}$/.test(String(key))) {
    return res.status(400).json({ error: 'Invalid Figma file key.' });
  }

  const store = loadStore();
  const fileEntry = store.files.find(
    (f) => f.key === key && (!accountId || f.accountId === accountId)
  );
  if (fileEntry) {
    fileEntry.lastOpenedAt = new Date().toISOString();
    saveStore(store);
  }

  const deepLink = nodeId
    ? `figma://file/${key}?node-id=${encodeURIComponent(String(nodeId))}`
    : `figma://file/${key}`;
  execFile('open', [deepLink], (err) => {
    if (err) {
      // Fallback to opening web URL explicitly in Figma.app
      const webUrl = `https://www.figma.com/design/${key}`;
      execFile('open', ['-a', 'Figma', webUrl], (fallbackErr) => {
        if (fallbackErr) {
          return res.status(500).json({
            error: `Could not launch Figma Mac app: ${fallbackErr.message}`,
            deepLink,
          });
        }
        res.json({ ok: true, launched: webUrl });
      });
      return;
    }
    res.json({ ok: true, launched: deepLink });
  });
});

// Background polling every 2 minutes for new comments & external file access
let bgSyncRunning = false;
setInterval(async () => {
  if (bgSyncRunning) return;
  bgSyncRunning = true;
  try {
    const store = loadStore();
    if (store.accounts.length === 0) return;
    if ((store.externalFiles || []).length > 0) {
      for (const ef of store.externalFiles) {
        await syncExternalFileAccess(ef, store);
      }
    }
    if ((store.files || []).length > 0 || (store.externalFiles || []).length > 0) {
      await refreshCommentsCache(store);
    }
  } catch {
    // Ignore background poll errors
  } finally {
    bgSyncRunning = false;
  }
}, 120_000);

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Figregator running at http://localhost:${PORT}`);
});
