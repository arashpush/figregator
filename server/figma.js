import { getOAuthCredentials, saveStore } from './store.js';

const FIGMA_API_BASE = 'https://api.figma.com/v1';

export function parseFigmaInput(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;

  // Raw numeric ID -> treat as Team ID
  if (/^\d{6,25}$/.test(text)) {
    return { type: 'team', id: text };
  }

  // Team URL: figma.com/files/team/<id>/... or figma.com/files/<org>/team/<id>/...
  const teamMatch = text.match(/figma\.com\/files(?:\/[^/]+)?\/team\/(\d+)/i);
  if (teamMatch) {
    return { type: 'team', id: teamMatch[1] };
  }

  // Project URL: figma.com/files/project/<id>/... or figma.com/files/<org>/project/<id>/...
  const projectMatch = text.match(/figma\.com\/files(?:\/[^/]+)?\/project\/(\d+)/i);
  if (projectMatch) {
    return { type: 'project', id: projectMatch[1] };
  }

  // File URL: figma.com/(file|design|board|slides|proto|deck)/<key>/...
  const fileMatch = text.match(/figma\.com\/(?:file|design|board|slides|proto|deck)\/([a-zA-Z0-9]{10,64})/i);
  if (fileMatch) {
    return { type: 'file', key: fileMatch[1] };
  }

  // Raw file key (alphanumeric, typically 22 chars)
  if (/^[a-zA-Z0-9]{15,64}$/.test(text)) {
    return { type: 'file', key: text };
  }

  return null;
}

export function parseMultipleFigmaInputs(raw) {
  const text = String(raw || '');
  const results = [];
  const seen = new Set();

  const pushItem = (item) => {
    if (!item) return;
    const id = `${item.type}:${item.id || item.key}`;
    if (seen.has(id)) return;
    seen.add(id);
    results.push(item);
  };

  for (const m of text.matchAll(/figma\.com\/files(?:\/[^/\s"']+)?\/team\/(\d+)/gi)) {
    pushItem({ type: 'team', id: m[1] });
  }
  for (const m of text.matchAll(/figma\.com\/files(?:\/[^/\s"']+)?\/project\/(\d+)/gi)) {
    pushItem({ type: 'project', id: m[1] });
  }
  for (const m of text.matchAll(/figma\.com\/(?:file|design|board|slides|proto|deck)\/([a-zA-Z0-9]{10,64})/gi)) {
    pushItem({ type: 'file', key: m[1] });
  }

  // Fallback for single raw ID/key line
  if (results.length === 0) {
    for (const line of text.split(/[\s,]+/)) {
      pushItem(parseFigmaInput(line));
    }
  }

  return results;
}

async function refreshOAuthTokenIfNeeded(account, store) {
  if (account.authType !== 'oauth' || !account.refreshToken) return;
  if (account.expiresAt && Date.now() < account.expiresAt - 60_000) return;

  const { clientId, clientSecret, configured } = getOAuthCredentials(store);
  if (!configured) {
    throw new Error('OAuth client credentials are missing; cannot refresh expired token.');
  }

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const body = new URLSearchParams({
    refresh_token: account.refreshToken,
  });

  const res = await fetch(`${FIGMA_API_BASE}/oauth/refresh`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to refresh Figma OAuth token (${res.status}): ${errText}`);
  }

  const data = await res.json();
  account.accessToken = data.access_token;
  if (data.expires_in) {
    account.expiresAt = Date.now() + data.expires_in * 1000;
  }
  saveStore(store);
}

export async function figmaFetch(endpoint, account, store, retries = 1, timeoutMs = 15_000) {
  await refreshOAuthTokenIfNeeded(account, store);

  const headers =
    account.authType === 'oauth'
      ? { Authorization: `Bearer ${account.accessToken}` }
      : { 'X-Figma-Token': account.accessToken };

  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${FIGMA_API_BASE}${endpoint}`, {
        headers,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        let detail = '';
        try {
          const json = await res.json();
          detail = json.err || json.message || JSON.stringify(json);
        } catch {
          detail = await res.text();
        }
        const retryAfter = Number(res.headers.get('retry-after') || 0);
        const err = new Error(
          res.status === 429 && retryAfter
            ? `Figma rate limit (retry in ${retryAfter}s)`
            : `Figma API ${res.status}: ${detail}`
        );
        err.status = res.status;
        err.retryAfter = retryAfter;
        throw err;
      }
      return await res.json();
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      // Handle 429 Rate Limit if Retry-After is short (<= 10s)
      if (err.status === 429 && err.retryAfter > 0 && err.retryAfter <= 10 && attempt < retries) {
        await new Promise((r) => setTimeout(r, err.retryAfter * 1000));
        continue;
      }
      // Don't retry 4xx auth/permission/long-rate-limit errors
      if (err.status && err.status >= 400 && err.status < 500) {
        throw err;
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }
  const causeMsg = lastErr?.cause?.message ? ` (${lastErr.cause.message})` : '';
  throw new Error(`${lastErr?.message || 'Network error'}${causeMsg}`);
}

export async function fetchCurrentUser(authType, accessToken) {
  const headers =
    authType === 'oauth'
      ? { Authorization: `Bearer ${accessToken}` }
      : { 'X-Figma-Token': accessToken };

  const res = await fetch(`${FIGMA_API_BASE}/me`, { headers });
  if (!res.ok) {
    let detail = '';
    try {
      const json = await res.json();
      detail = json.err || json.message || '';
    } catch {
      detail = await res.text();
    }
    throw new Error(`Authentication failed (${res.status}): ${detail || 'Invalid token'}`);
  }
  return res.json();
}

export async function syncAccountFiles(account, store) {
  const collectedFiles = [];
  const seenKeys = new Set();

  // Refresh user profile (non-fatal on transient network error)
  try {
    const me = await figmaFetch('/me', account, store);
    account.handle = me.handle || account.handle;
    account.email = me.email || account.email;
    account.imgUrl = me.img_url || account.imgUrl;
  } catch (err) {
    if (err.status === 401 || err.status === 403) throw err;
    console.warn(`Profile refresh skipped for ${account.handle}:`, err.message);
  }

  const addFile = (fileObj) => {
    const dedupKey = `${account.id}:${fileObj.key}`;
    if (seenKeys.has(dedupKey)) return;
    seenKeys.add(dedupKey);
    collectedFiles.push(fileObj);
  };

  // 1. Sync all teams -> projects -> files
  for (const team of account.teams || []) {
    const teamData = await figmaFetch(`/teams/${team.id}/projects`, account, store);
    team.name = teamData.name || team.name || `Team ${team.id}`;

    const projects = Array.isArray(teamData.projects) ? teamData.projects : [];
    const CONCURRENCY = 4;
    for (let i = 0; i < projects.length; i += CONCURRENCY) {
      const batch = projects.slice(i, i + CONCURRENCY);
      await Promise.all(
        batch.map(async (project) => {
          try {
            const projData = await figmaFetch(`/projects/${project.id}/files`, account, store);
            const projectName = projData.name || project.name || 'Untitled Project';
            const files = Array.isArray(projData.files) ? projData.files : [];
            for (const f of files) {
              addFile({
                key: f.key,
                name: f.name,
                thumbnailUrl: f.thumbnail_url || '',
                lastModified: f.last_modified || '',
                accountId: account.id,
                accountHandle: account.handle,
                accountEmail: account.email,
                accountImg: account.imgUrl,
                teamId: team.id,
                teamName: team.name,
                projectId: String(project.id),
                projectName,
                source: 'team',
              });
            }
          } catch (err) {
            console.warn(`Skipping project ${project.id} (${project.name}):`, err.message);
          }
        })
      );
    }
  }

  // 2. Sync any standalone pinned projects
  for (const proj of account.pinnedProjects || []) {
    try {
      const projData = await figmaFetch(`/projects/${proj.id}/files`, account, store);
      proj.name = projData.name || proj.name || `Project ${proj.id}`;
      const files = Array.isArray(projData.files) ? projData.files : [];
      for (const f of files) {
        addFile({
          key: f.key,
          name: f.name,
          thumbnailUrl: f.thumbnail_url || '',
          lastModified: f.last_modified || '',
          accountId: account.id,
          accountHandle: account.handle,
          accountEmail: account.email,
          accountImg: account.imgUrl,
          teamId: '',
          teamName: 'Pinned Project',
          projectId: String(proj.id),
          projectName: proj.name,
          source: 'project',
        });
      }
    } catch (err) {
      console.warn(`Skipping pinned project ${proj.id}:`, err.message);
    }
  }

  // 3. Sync any standalone pinned files (e.g. Drafts) — with concurrency & cache fallback
  const pinnedList = account.pinnedFiles || [];
  const FILE_CONCURRENCY = 4;
  for (let i = 0; i < pinnedList.length; i += FILE_CONCURRENCY) {
    const batch = pinnedList.slice(i, i + FILE_CONCURRENCY);
    await Promise.all(
      batch.map(async (pf) => {
        try {
          const fileData = await figmaFetch(`/files/${pf.key}?depth=1`, account, store);
          pf.name = fileData.name || pf.name || pf.key;
          pf.thumbnailUrl = fileData.thumbnailUrl || pf.thumbnailUrl || '';
          pf.lastModified = fileData.lastModified || pf.lastModified || '';
        } catch (err) {
          console.warn(`Using cached metadata for pinned file ${pf.key}:`, err.message);
        }
        addFile({
          key: pf.key,
          name: pf.name || pf.key,
          thumbnailUrl: pf.thumbnailUrl || '',
          lastModified: pf.lastModified || '',
          accountId: account.id,
          accountHandle: account.handle,
          accountEmail: account.email,
          accountImg: account.imgUrl,
          teamId: '',
          teamName: 'Direct Link',
          projectId: '',
          projectName: 'Pinned Files',
          source: 'pinned',
        });
      })
    );
  }

  // Replace this account's files in store (preserving lastOpenedAt, insights, localCopy & detecting changes)
  const prevMeta = new Map(
    store.files
      .filter((f) => f.accountId === account.id)
      .map((f) => [
        f.key,
        {
          lastOpenedAt: f.lastOpenedAt,
          insights: f.insights,
          localCopy: f.localCopy,
          lastModified: f.lastModified,
          changedSinceLastSync: f.changedSinceLastSync,
        },
      ])
  );
  for (const cf of collectedFiles) {
    const prev = prevMeta.get(cf.key);
    if (prev?.lastOpenedAt) cf.lastOpenedAt = prev.lastOpenedAt;
    if (prev?.insights) cf.insights = prev.insights;
    if (prev?.localCopy) cf.localCopy = prev.localCopy;
    if (
      prev?.lastModified &&
      cf.lastModified &&
      new Date(cf.lastModified).getTime() > new Date(prev.lastModified).getTime()
    ) {
      cf.changedSinceLastSync = true;
      cf.previousLastModified = prev.lastModified;
      store.notifications = Array.isArray(store.notifications) ? store.notifications : [];
      const notifId = `notif_upd_${cf.key}_${cf.lastModified}`;
      if (!store.notifications.some((n) => n.id === notifId)) {
        store.notifications.unshift({
          id: notifId,
          type: 'file_updated',
          title: 'Source Updated',
          message: `${cf.name} was updated on Figma`,
          actorName: account.handle || 'Figma',
          actorImg: account.imgUrl || '',
          fileName: cf.name,
          accountHandle: account.handle || '',
          accountEmail: account.email || '',
          fileKey: cf.key,
          accountId: account.id,
          createdAt: new Date().toISOString(),
          read: false,
        });
        store.notifications = store.notifications.slice(0, 50);
      }
    } else if (prev?.changedSinceLastSync) {
      cf.changedSinceLastSync = true;
    }
  }

  store.files = [
    ...store.files.filter((f) => f.accountId !== account.id),
    ...collectedFiles,
  ];
  account.lastSyncedAt = new Date().toISOString();
  account.syncError = null;
  saveStore(store);

  return collectedFiles;
}

function estimateHoursFromTimestamps(timestamps) {
  if (!Array.isArray(timestamps) || timestamps.length === 0) return 0;
  const times = timestamps
    .map((t) => new Date(t).getTime())
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  if (times.length === 0) return 0;

  const SESSION_GAP_MS = 30 * 60 * 1000;
  const MIN_SESSION_MS = 15 * 60 * 1000;
  let totalMs = 0;
  let sessionStart = times[0];
  let sessionEnd = times[0];

  for (let i = 1; i < times.length; i++) {
    if (times[i] - sessionEnd <= SESSION_GAP_MS) {
      sessionEnd = times[i];
    } else {
      totalMs += Math.max(MIN_SESSION_MS, sessionEnd - sessionStart);
      sessionStart = times[i];
      sessionEnd = times[i];
    }
  }
  totalMs += Math.max(MIN_SESSION_MS, sessionEnd - sessionStart);
  return Math.round((totalMs / (1000 * 60 * 60)) * 10) / 10;
}

export async function inspectFileDetails(fileKey, account, store) {
  const fileEntry = store.files.find((f) => f.key === fileKey && f.accountId === account.id);

  // 1. Fetch version history (Tier 2)
  const verData = await figmaFetch(`/files/${fileKey}/versions`, account, store, 1, 20_000);
  const versions = Array.isArray(verData.versions) ? verData.versions : [];

  // 2. Fetch comments (Tier 2, best-effort) to discover additional people
  let comments = [];
  try {
    const comData = await figmaFetch(`/files/${fileKey}/comments`, account, store, 0, 15_000);
    comments = Array.isArray(comData.comments) ? comData.comments : [];
  } catch {
    // Ignore comment fetch errors
  }

  // 3. Fetch lightweight depth=1 metadata for file.version & lastModified
  let fileVersion = fileEntry?.insights?.fileVersion || '';
  let lastModified = fileEntry?.lastModified || '';
  let editorType = fileEntry?.insights?.editorType || '';
  try {
    const meta = await figmaFetch(`/files/${fileKey}?depth=1`, account, store, 0, 15_000);
    fileVersion = meta.version || fileVersion;
    lastModified = meta.lastModified || lastModified;
    editorType = meta.editorType || editorType;
  } catch {
    // Non-fatal if Tier 1 is rate-limited
  }

  const peopleMap = new Map();
  const addPerson = (u, role) => {
    if (!u || !u.id) return;
    const existing = peopleMap.get(u.id);
    if (existing) {
      if (!existing.roles.includes(role)) existing.roles.push(role);
      return;
    }
    peopleMap.set(u.id, {
      id: u.id,
      handle: u.handle || 'Figma User',
      imgUrl: u.img_url || '',
      email: u.id === account.id ? (account.email || '') : '',
      roles: [role],
    });
  };

  // Always include the connected account owner
  addPerson({ id: account.id, handle: account.handle, img_url: account.imgUrl }, 'Account');

  const timestamps = [];
  for (const v of versions) {
    if (v.created_at) timestamps.push(v.created_at);
    addPerson(v.user, 'Editor');
  }
  for (const c of comments) {
    addPerson(c.user, 'Commenter');
  }

  const latest = versions[0] || null;
  const oldest = versions.length > 0 ? versions[versions.length - 1] : null;
  const insights = {
    inspectedAt: new Date().toISOString(),
    createdAt: oldest?.created_at || '',
    lastModified,
    fileVersion,
    editorType,
    versionCount: versions.length,
    latestVersionId: latest?.id || '',
    latestVersionLabel: latest?.label || '',
    estimatedHours: estimateHoursFromTimestamps(timestamps),
    people: Array.from(peopleMap.values()),
  };

  if (fileEntry) {
    fileEntry.lastModified = lastModified || fileEntry.lastModified;
    fileEntry.insights = insights;
    saveStore(store);
  }

  return insights;
}
