const state = {
  version: '1.0.0',
  repoUrl: 'https://github.com/arashpush/figregator',
  accounts: [],
  files: [],
  localFolders: [],
  folders: [],
  commentsCache: [],
  oauthConfigured: false,
  oauthClientId: '',
  aiConfig: { provider: 'apple', hasApiKey: false, model: '', customBaseUrl: '' },
  activeTab: 'files', // 'files' | 'comments'
  selectedAccountId: 'all',
  selectedFolderId: 'all',
  selectedProject: 'all',
  searchQuery: '',
  sortBy: 'used',
  viewMode: 'grid',
  activeSourceAccountId: null,
  editingFolderId: null,
  selectedFolderColor: '#0d99ff',
  assigningFileKey: null,
  detailsTarget: null,
  clipboardUrl: '',
  onlyRadarChanged: false,
  commentPriorityFilter: 'all',
  commentTriageSummary: '',
  commentsLoading: false,
  notifications: [],
  notifPermission: 'not_determined',
  seenMacNotifIds: new Set(),
  aiSearchKeys: null,
  activeHandoffFolderId: null,
  suggestedFolders: [],
  theme: localStorage.getItem('figregator_theme') || 'dark',
  hideThumbnails: localStorage.getItem('figregator_hide_thumbs') === '1',
  ctxFolderId: null,
};

const els = {
  totalFilesBadge: document.getElementById('totalFilesBadge'),
  allCount: document.getElementById('allCount'),
  commentsCount: document.getElementById('commentsCount'),
  localCount: document.getElementById('localCount'),
  externalCount: document.getElementById('externalCount'),
  navFilesBtn: document.getElementById('navFilesBtn'),
  navCommentsBtn: document.getElementById('navCommentsBtn'),
  navLocalBtn: document.getElementById('navLocalBtn'),
  navExternalBtn: document.getElementById('navExternalBtn'),
  foldersList: document.getElementById('foldersList'),
  accountsDock: document.getElementById('accountsDock'),
  accountsPopover: document.getElementById('accountsPopover'),
  accountsTriggerBtn: document.getElementById('accountsTriggerBtn'),
  accountsAvatarStack: document.getElementById('accountsAvatarStack'),
  accountsFilterSub: document.getElementById('accountsFilterSub'),
  accountsList: document.getElementById('accountsList'),
  searchInput: document.getElementById('searchInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  settingsSortSelect: document.getElementById('settingsSortSelect'),
  toggleImagesBtn: document.getElementById('toggleImagesBtn'),
  toggleThemeBtn: document.getElementById('toggleThemeBtn'),
  folderContextMenu: document.getElementById('folderContextMenu'),
  rowActionMenu: document.getElementById('rowActionMenu'),
  viewToggleGroup: document.getElementById('viewToggleGroup'),
  gridViewBtn: document.getElementById('gridViewBtn'),
  listViewBtn: document.getElementById('listViewBtn'),
  syncAllBtn: document.getElementById('syncAllBtn'),
  syncIcon: document.getElementById('syncIcon'),
  statusBanner: document.getElementById('statusBanner'),
  clipboardBanner: document.getElementById('clipboardBanner'),
  radarBanner: document.getElementById('radarBanner'),
  downloadProgressBanner: document.getElementById('downloadProgressBanner'),
  activeFilterBar: document.getElementById('activeFilterBar'),
  emptyState: document.getElementById('emptyState'),
  filesContainer: document.getElementById('filesContainer'),
  commentsContainer: document.getElementById('commentsContainer'),
  addAccountModal: document.getElementById('addAccountModal'),
  addSourceModal: document.getElementById('addSourceModal'),
  quickAddModal: document.getElementById('quickAddModal'),
  quickAddForm: document.getElementById('quickAddForm'),
  quickAddInput: document.getElementById('quickAddInput'),
  quickAddResults: document.getElementById('quickAddResults'),
  localFolderForm: document.getElementById('localFolderForm'),
  localFolderInput: document.getElementById('localFolderInput'),
  localFoldersList: document.getElementById('localFoldersList'),
  folderModal: document.getElementById('folderModal'),
  folderModalTitle: document.getElementById('folderModalTitle'),
  folderForm: document.getElementById('folderForm'),
  folderNameInput: document.getElementById('folderNameInput'),
  folderCustomColor: document.getElementById('folderCustomColor'),
  assignFolderModal: document.getElementById('assignFolderModal'),
  assignFileLabel: document.getElementById('assignFileLabel'),
  assignFoldersList: document.getElementById('assignFoldersList'),
  handoffModal: document.getElementById('handoffModal'),
  handoffTitle: document.getElementById('handoffTitle'),
  handoffMarkdown: document.getElementById('handoffMarkdown'),
  fileDetailsModal: document.getElementById('fileDetailsModal'),
  detailsFileName: document.getElementById('detailsFileName'),
  fileDetailsBody: document.getElementById('fileDetailsBody'),
  refreshFileDetailsBtn: document.getElementById('refreshFileDetailsBtn'),
  settingsModal: document.getElementById('settingsModal'),
  patForm: document.getElementById('patForm'),
  patInput: document.getElementById('patInput'),
  patTeamInput: document.getElementById('patTeamInput'),
  oauthNotConfiguredNotice: document.getElementById('oauthNotConfiguredNotice'),
  oauthLoginLink: document.getElementById('oauthLoginLink'),
  sourceModalAccountName: document.getElementById('sourceModalAccountName'),
  addSourceForm: document.getElementById('addSourceForm'),
  sourceInput: document.getElementById('sourceInput'),
  autoDiscoverWrap: document.getElementById('autoDiscoverWrap'),
  autoDiscoverBtn: document.getElementById('autoDiscoverBtn'),
  accountSourcesList: document.getElementById('accountSourcesList'),
  oauthSettingsForm: document.getElementById('oauthSettingsForm'),
  oauthClientIdInput: document.getElementById('oauthClientIdInput'),
  oauthClientSecretInput: document.getElementById('oauthClientSecretInput'),
  callbackUrlPreview: document.getElementById('callbackUrlPreview'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;
const activeTasks = new Map();
let activitySeq = 0;

function beginActivity(label) {
  const token = ++activitySeq;
  activeTasks.set(token, label || 'Working...');
  updateActivityBar();
  return token;
}

function endActivity(token) {
  if (token) activeTasks.delete(token);
  updateActivityBar();
}

function updateActivityBar() {
  const bar = document.getElementById('globalActivityBar');
  const txt = document.getElementById('globalActivityText');
  if (!bar || !txt) return;
  if (activeTasks.size === 0) {
    bar.classList.remove('active');
    return;
  }
  const labels = Array.from(activeTasks.values());
  txt.textContent = labels[labels.length - 1];
  bar.classList.add('active');
}

function showToast(msg, isError = false) {
  els.toast.textContent = msg;
  els.toast.classList.toggle('error', isError);
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), isError ? 5000 : 3000);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatRelativeTime(iso) {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function hexToRgba(hex, alpha) {
  const clean = String(hex || '#0d99ff').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(13, 153, 255, ${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let val = bytes;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

async function fetchState() {
  const res = await fetch('/api/state');
  const data = await res.json();
  state.version = data.version || '1.0.0';
  state.repoUrl = data.repoUrl || 'https://github.com/arashpush/figregator';
  state.accounts = data.accounts || [];
  state.files = data.files || [];
  state.localFolders = data.localFolders || [];
  state.folders = data.folders || [];
  state.commentsCache = data.commentsCache || [];
  state.notifications = data.notifications || [];
  state.oauthConfigured = Boolean(data.oauthConfigured);
  state.oauthClientId = data.oauthClientId || '';
  state.aiConfig = data.aiConfig || { provider: 'apple', hasApiKey: false, model: '', customBaseUrl: '' };
  dispatchMacNotifications(state.notifications);
  render();
}

function dispatchMacNotifications(list) {
  const unread = (list || []).filter((n) => !n.read && !state.seenMacNotifIds.has(n.id));
  for (const n of unread) {
    state.seenMacNotifIds.add(n.id);
    if (window.webkit?.messageHandlers?.figregator) {
      window.webkit.messageHandlers.figregator.postMessage({
        action: 'sendMacNotification',
        id: n.id,
        title: n.title || 'Figregator',
        body: n.message || '',
      });
    } else if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(n.title || 'Figregator', { body: n.message || '' });
      } catch {
        // Ignore browser notification errors
      }
    }
  }
}

async function openInFigmaMac(fileKey, fileName, accountId, nodeId = '') {
  showToast(`Opening "${fileName}" in Figma...`);
  try {
    const res = await fetch('/api/open-in-figma', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: fileKey, accountId, nodeId }),
    });
    const data = await res.json();
    if (!res.ok) showToast(data.error || 'Failed to launch Figma app', true);
    else await fetchState();
  } catch {
    window.location.href = nodeId ? `figma://file/${fileKey}?node-id=${encodeURIComponent(nodeId)}` : `figma://file/${fileKey}`;
  }
}

async function openLocalFig(localPath, fileName) {
  showToast(`Opening "${fileName}.fig" in Figma...`);
  const res = await fetch('/api/open-local-fig', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ localPath }),
  });
  if (!res.ok) {
    const data = await res.json();
    showToast(data.error || 'Failed to open .fig file', true);
  }
}

function getFilteredFiles() {
  const q = state.searchQuery.trim().toLowerCase();
  const activeFolder =
    state.selectedFolderId !== 'all'
      ? state.folders.find((fld) => fld.id === state.selectedFolderId)
      : null;

  const now = Date.now();
  let list = state.files.filter((f) => {
    if (state.onlyRadarChanged && !f.changedSinceLastSync) return false;
    if (activeFolder) {
      if (!(activeFolder.fileKeys || []).includes(f.key)) return false;
    } else if (state.selectedAccountId === 'local') {
      if (!f.isLocal) return false;
    } else if (state.selectedAccountId === 'external') {
      if (!f.isExternal) return false;
    } else {
      // Do not mix standalone local .fig or external files into All Files / Account views
      if (f.isLocal || f.isExternal) return false;
      if (state.selectedAccountId !== 'all' && f.accountId !== state.selectedAccountId) {
        return false;
      }
    }
    if (state.selectedProject !== 'all' && f.projectName !== state.selectedProject) return false;

    if (state.sortBy === 'today') {
      const mod = new Date(f.lastModified || 0).getTime();
      if (now - mod > 24 * 60 * 60 * 1000) return false;
    } else if (state.sortBy === 'week') {
      const mod = new Date(f.lastModified || 0).getTime();
      if (now - mod > 7 * 24 * 60 * 60 * 1000) return false;
    }

    if (state.aiSearchKeys) {
      if (!state.aiSearchKeys.includes(f.key)) return false;
    } else if (q) {
      const matched =
        (f.name || '').toLowerCase().includes(q) ||
        (f.projectName || '').toLowerCase().includes(q) ||
        (f.teamName || '').toLowerCase().includes(q) ||
        (f.accountHandle || '').toLowerCase().includes(q) ||
        (f.accountEmail || '').toLowerCase().includes(q) ||
        (f.note || '').toLowerCase().includes(q);
      if (!matched) return false;
    }
    return true;
  });

  if (state.aiSearchKeys) {
    const order = new Map(state.aiSearchKeys.map((k, i) => [k, i]));
    list.sort((a, b) => (order.get(a.key) ?? 999) - (order.get(b.key) ?? 999));
  } else if (state.sortBy === 'name') {
    list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  } else if (state.sortBy === 'modified' || state.sortBy === 'today' || state.sortBy === 'week') {
    list.sort((a, b) => new Date(b.lastModified || 0) - new Date(a.lastModified || 0));
  } else {
    const usedScore = (x) =>
      Math.max(new Date(x.lastOpenedAt || 0).getTime(), new Date(x.lastModified || 0).getTime());
    list.sort((a, b) => usedScore(b) - usedScore(a));
  }
  return list;
}

function renderFoldersSidebar() {
  if (!state.folders || state.folders.length === 0) {
    els.foldersList.innerHTML = `<div class="hint" style="padding: 4px 8px; font-size: 12px; margin: 0;">No folders yet.</div>`;
    return;
  }

  const existingKeys = new Set(state.files.map((f) => f.key));
  els.foldersList.innerHTML = state.folders
    .map((fld) => {
      const count = (fld.fileKeys || []).filter((k) => existingKeys.has(k)).length;
      const isActive = state.selectedFolderId === fld.id;
      const col = fld.color || '#0d99ff';
      const hoverBg = hexToRgba(col, 0.11);
      const activeBg = hexToRgba(col, 0.18);
      const activeBorder = hexToRgba(col, 0.34);
      return `
        <div
          class="folder-nav-item ${isActive ? 'active' : ''}"
          data-select-folder="${escapeHtml(fld.id)}"
          data-context-folder="${escapeHtml(fld.id)}"
          style="--folder-hover-bg:${hoverBg};--folder-active-bg:${activeBg};--folder-active-border:${activeBorder};"
        >
          <span class="folder-icon-svg" style="color:${escapeHtml(col)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" opacity="0.92">
              <path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/>
            </svg>
          </span>
          <span class="folder-nav-name">${escapeHtml(fld.name)}</span>
          <span class="nav-count">${count}</span>
        </div>
      `;
    })
    .join('');
}

function renderPinnedSidebar() {
  const section = document.getElementById('pinnedSection');
  const listEl = document.getElementById('pinnedList');
  if (!section || !listEl) return;

  const pinned = state.files.filter((f) => f.isPinned);
  if (pinned.length === 0) {
    section.classList.add('hidden');
    listEl.innerHTML = '';
    return;
  }

  const drawSvg = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>`;

  section.classList.remove('hidden');
  listEl.innerHTML = pinned
    .map((f) => {
      const idForPin = f.isLocal ? f.localPath : f.key;
      const attrs = f.isLocal
        ? `data-open-local="${escapeHtml(f.localPath)}" data-open-name="${escapeHtml(f.name)}"`
        : `data-open-key="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-open-name="${escapeHtml(f.name)}"`;
      return `
        <div class="pinned-nav-item" ${attrs} title="${escapeHtml(f.name)}">
          <span class="pinned-draw-icon">${drawSvg}</span>
          <span class="pinned-nav-name">${escapeHtml(f.name)}</span>
          <button type="button" class="pinned-unpin-btn" data-unpin-sidebar="${escapeHtml(idForPin)}" title="Unpin">✕</button>
        </div>
      `;
    })
    .join('');
}

function renderAccounts() {
  renderPinnedSidebar();
  renderFoldersSidebar();
  const cloudFilesCount = state.files.filter((f) => !f.isLocal && !f.isExternal).length;
  const localFilesCount = state.files.filter((f) => f.isLocal).length;
  const externalFilesCount = state.files.filter((f) => f.isExternal).length;
  els.allCount.textContent = String(cloudFilesCount);
  els.commentsCount.textContent = String(state.commentsCache.length);
  els.localCount.textContent = String(localFilesCount);
  if (els.externalCount) els.externalCount.textContent = String(externalFilesCount);
  els.totalFilesBadge.textContent = `${cloudFilesCount} files · ${state.accounts.length} accounts`;

  els.navFilesBtn.classList.toggle('active', state.activeTab === 'files' && state.selectedAccountId === 'all' && state.selectedFolderId === 'all');
  els.navCommentsBtn.classList.toggle('active', state.activeTab === 'comments');
  els.navLocalBtn.classList.toggle('active', state.activeTab === 'files' && state.selectedAccountId === 'local' && state.selectedFolderId === 'all');
  els.navExternalBtn?.classList.toggle('active', state.activeTab === 'files' && state.selectedAccountId === 'external' && state.selectedFolderId === 'all');

  // Render overlapping avatar stack on bottom-left Accounts trigger (max 3 avatars + "+N")
  if (els.accountsAvatarStack) {
    if (state.accounts.length === 0) {
      els.accountsAvatarStack.innerHTML = `<div class="avatar-stack-item avatar-stack-more">+</div>`;
    } else {
      const visible = state.accounts.slice(0, 3);
      const overflow = state.accounts.length - 3;
      const stackHtml = visible
        .map((acc) => {
          const initial = (acc.handle || acc.email || 'F')[0].toUpperCase();
          return acc.imgUrl
            ? `<img class="avatar-stack-item" src="${escapeHtml(acc.imgUrl)}" alt="${escapeHtml(acc.handle || '')}" />`
            : `<div class="avatar-stack-item">${escapeHtml(initial)}</div>`;
        })
        .join('');
      const moreHtml =
        overflow > 0
          ? `<div class="avatar-stack-item avatar-stack-more">+${overflow}</div>`
          : '';
      els.accountsAvatarStack.innerHTML = stackHtml + moreHtml;
    }
  }

  if (els.accountsFilterSub) {
    const activeAcc = state.accounts.find((a) => a.id === state.selectedAccountId);
    if (activeAcc) {
      els.accountsFilterSub.textContent = activeAcc.handle || activeAcc.email || 'Filtered';
      els.accountsFilterSub.classList.remove('hidden');
    } else {
      els.accountsFilterSub.textContent = '';
      els.accountsFilterSub.classList.add('hidden');
    }
  }

  if (state.accounts.length === 0) {
    els.accountsList.innerHTML = `<div class="hint" style="padding: 10px 8px; font-size: 12px;">No accounts connected yet.</div>`;
    return;
  }

  const allAccountsRow = `
    <div class="account-card ${state.selectedAccountId === 'all' ? 'active' : ''}" data-select-account="all">
      <div class="avatar" style="background:var(--accent-soft);color:var(--accent);font-size:11px;">All</div>
      <div class="account-meta">
        <div class="account-name">All Accounts</div>
        <div class="account-sub">${state.accounts.length} connected</div>
      </div>
      <span class="nav-count">${cloudFilesCount}</span>
    </div>
  `;

  els.accountsList.innerHTML =
    allAccountsRow +
    state.accounts
      .map((acc) => {
        const count = state.files.filter((f) => f.accountId === acc.id).length;
        const isActive = state.selectedAccountId === acc.id;
        const initial = (acc.handle || acc.email || 'F')[0].toUpperCase();
        const avatarHtml = acc.imgUrl
          ? `<img class="avatar" src="${escapeHtml(acc.imgUrl)}" alt="" />`
          : `<div class="avatar">${escapeHtml(initial)}</div>`;

        return `
          <div class="account-card ${isActive ? 'active' : ''}" data-select-account="${escapeHtml(acc.id)}">
            ${avatarHtml}
            <div class="account-meta">
              <div class="account-name">${escapeHtml(acc.handle)}</div>
              <div class="account-sub">${escapeHtml(acc.email || acc.authType.toUpperCase())}</div>
            </div>
            <span class="nav-count account-count-pill">${count}</span>
            <div class="account-hover-btns">
              <button class="mini-btn" data-manage-sources="${escapeHtml(acc.id)}" title="Manage sources">+</button>
              <button class="mini-btn danger" data-remove-account="${escapeHtml(acc.id)}" title="Remove">✕</button>
            </div>
          </div>
        `;
      })
      .join('');
}

const SORT_LABELS = {
  used: 'Last Used',
  modified: 'Last Modified',
  today: 'Updated Today',
  week: 'Updated This Week',
  name: 'Name (A–Z)',
};

function renderProjectFilter() {
  const relevantFiles =
    state.selectedAccountId === 'all'
      ? state.files
      : state.files.filter((f) => f.accountId === state.selectedAccountId);

  const projects = [
    ...new Set(
      relevantFiles
        .filter((f) => f.source !== 'pinned')
        .map((f) => f.projectName)
        .filter(Boolean)
    ),
  ].sort();
  if (state.selectedProject !== 'all' && !projects.includes(state.selectedProject)) {
    state.selectedProject = 'all';
  }

  if (els.settingsSortSelect) {
    els.settingsSortSelect.value = state.sortBy || 'used';
  }
  els.gridViewBtn?.classList.toggle('active', state.viewMode === 'grid');
  els.listViewBtn?.classList.toggle('active', state.viewMode === 'list');
}

function renderSmartBanners() {
  // Clipboard Auto-Catch banner
  if (state.clipboardUrl) {
    els.clipboardBanner.classList.remove('hidden');
    els.clipboardBanner.innerHTML = `
      <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
        Figma link in clipboard: <strong>${escapeHtml(state.clipboardUrl)}</strong>
      </span>
      <div style="display:flex;gap:6px;flex-shrink:0;">
        <button class="btn btn-primary" style="padding:5px 11px;font-size:11.5px;" id="acceptClipboardBtn">Add to Figregator</button>
        <button class="mini-btn" id="dismissClipboardBtn">✕</button>
      </div>
    `;
    document.getElementById('acceptClipboardBtn')?.addEventListener('click', async () => {
      const url = state.clipboardUrl;
      state.clipboardUrl = '';
      renderSmartBanners();
      try {
        const res = await fetch('/api/sources/auto', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: url }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to add link');
        const added = (data.results || []).find((r) => r.status === 'added');
        showToast(added ? `Added "${added.name || added.id}" → ${added.accountHandle}` : 'Link already tracked');
        await fetchState();
      } catch (err) {
        showToast(err.message, true);
      }
    });
    document.getElementById('dismissClipboardBtn')?.addEventListener('click', () => {
      state.clipboardUrl = '';
      renderSmartBanners();
    });
  } else {
    els.clipboardBanner.classList.add('hidden');
  }

  // Activity Radar banner
  const changedCount = state.files.filter((f) => f.changedSinceLastSync).length;
  if (changedCount > 0 && state.activeTab === 'files') {
    els.radarBanner.classList.remove('hidden');
    els.radarBanner.innerHTML = `
      <span>⚡ <strong>${changedCount}</strong> file${changedCount === 1 ? '' : 's'} updated since your last sync</span>
      <div style="display:flex;gap:6px;">
        <button class="mini-btn" id="toggleRadarFilterBtn">${state.onlyRadarChanged ? 'Show All' : 'Filter Updated'}</button>
        <button class="mini-btn" id="markRadarSeenBtn">Mark Seen</button>
      </div>
    `;
    document.getElementById('toggleRadarFilterBtn')?.addEventListener('click', () => {
      state.onlyRadarChanged = !state.onlyRadarChanged;
      render();
    });
    document.getElementById('markRadarSeenBtn')?.addEventListener('click', async () => {
      state.onlyRadarChanged = false;
      await fetch('/api/files/mark-seen', { method: 'POST' });
      await fetchState();
    });
  } else {
    els.radarBanner.classList.add('hidden');
  }
}

function renderActiveFilterBar() {
  if (state.activeTab === 'comments') {
    els.activeFilterBar.classList.add('hidden');
    return;
  }
  if (state.selectedFolderId !== 'all') {
    const fld = state.folders.find((x) => x.id === state.selectedFolderId);
    if (fld) {
      els.activeFilterBar.classList.remove('hidden');
      els.activeFilterBar.innerHTML = `
        <span style="display:flex;align-items:center;gap:8px;">
          <span class="folder-dot" style="background:${escapeHtml(fld.color)}"></span>
          <span>Folder: <strong style="color:var(--text)">${escapeHtml(fld.name)}</strong></span>
        </span>
        <div style="display:flex;gap:6px;">
          <button class="mini-btn" onclick="openHandoffModal('${escapeHtml(fld.id)}')">Handoff ↗</button>
          <button class="mini-btn" id="editActiveFolderBtn">Edit</button>
          <button class="mini-btn danger" id="deleteActiveFolderBtn">Delete</button>
          <button class="mini-btn" id="clearAccountFilterBtn">Clear</button>
        </div>
      `;
      document.getElementById('editActiveFolderBtn')?.addEventListener('click', () => openFolderModal(fld));
      document.getElementById('deleteActiveFolderBtn')?.addEventListener('click', async () => {
        await fetch(`/api/folders/${encodeURIComponent(fld.id)}`, { method: 'DELETE' });
        state.selectedFolderId = 'all';
        showToast('Folder deleted');
        await fetchState();
      });
      document.getElementById('clearAccountFilterBtn')?.addEventListener('click', () => {
        state.selectedFolderId = 'all';
        state.selectedAccountId = 'all';
        render();
      });
      return;
    }
  }
  if (state.selectedAccountId === 'all') {
    els.activeFilterBar.classList.add('hidden');
    return;
  }
  if (state.selectedAccountId === 'local') {
    els.activeFilterBar.classList.remove('hidden');
    els.activeFilterBar.innerHTML = `
      <span>Showing <strong style="color:var(--text)">Local .fig Files</strong></span>
      <div style="display:flex;gap:6px;">
        <button class="mini-btn" onclick="openLocalFoldersModal()">Manage Folders</button>
        <button class="mini-btn" id="clearAccountFilterBtn">Show All</button>
      </div>
    `;
    document.getElementById('clearAccountFilterBtn')?.addEventListener('click', () => {
      state.selectedAccountId = 'all';
      render();
    });
    return;
  }
  const acc = state.accounts.find((a) => a.id === state.selectedAccountId);
  if (!acc) {
    els.activeFilterBar.classList.add('hidden');
    return;
  }
  els.activeFilterBar.classList.remove('hidden');
  els.activeFilterBar.innerHTML = `
    <span>Account: <strong style="color:var(--text)">${escapeHtml(acc.handle)}</strong></span>
    <button class="mini-btn" id="clearAccountFilterBtn">Show All</button>
  `;
  document.getElementById('clearAccountFilterBtn')?.addEventListener('click', () => {
    state.selectedAccountId = 'all';
    render();
  });
}

function renderUnifiedSearchResults() {
  document.getElementById('externalFilesHeader')?.classList.add('hidden');
  const q = state.searchQuery.trim().toLowerCase();
  els.commentsContainer.classList.add('hidden');
  els.filesContainer.classList.remove('hidden');
  els.filesContainer.className = 'search-results-wrap animate-enter';
  els.clearSearchBtn.classList.toggle('hidden', !q);

  const matchedFiles = state.files.filter(
    (f) =>
      (f.name || '').toLowerCase().includes(q) ||
      (f.projectName || '').toLowerCase().includes(q) ||
      (f.teamName || '').toLowerCase().includes(q) ||
      (f.accountHandle || '').toLowerCase().includes(q) ||
      (f.accountEmail || '').toLowerCase().includes(q) ||
      (f.note || '').toLowerCase().includes(q)
  );
  const matchedFolders = (state.folders || []).filter((fld) =>
    (fld.name || '').toLowerCase().includes(q)
  );
  const matchedUsers = (state.accounts || []).filter(
    (acc) =>
      (acc.handle || '').toLowerCase().includes(q) ||
      (acc.email || '').toLowerCase().includes(q)
  );
  const matchedComments = (state.commentsCache || []).filter(
    (c) =>
      (c.message || '').toLowerCase().includes(q) ||
      (c.fileName || '').toLowerCase().includes(q) ||
      (c.user?.handle || '').toLowerCase().includes(q) ||
      (c.triage?.shortNote || '').toLowerCase().includes(q)
  );

function emptyStateHtml(iconSvg, title, desc, actionHtml = '') {
  return `
    <div class="empty-anim-icon">${iconSvg}</div>
    <h3>${title}</h3>
    <p>${desc}</p>
    ${actionHtml}
  `;
}

const EMPTY_ICONS = {
  search: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  accounts: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>`,
  files: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>`,
  comments: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
};

  const total = matchedFiles.length + matchedFolders.length + matchedUsers.length + matchedComments.length;
  if (total === 0) {
    els.filesContainer.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    els.emptyState.innerHTML = emptyStateHtml(
      EMPTY_ICONS.search,
      `No results for "${escapeHtml(state.searchQuery)}"`,
      'Try searching by project name, folder, email, or comment text.'
    );
    return;
  }

  els.emptyState.classList.add('hidden');
  const sections = [];

  if (matchedFiles.length > 0) {
    sections.push(`
      <div>
        <div class="search-section-title">Files &amp; Projects (${matchedFiles.length})</div>
        <div class="search-list">
          ${matchedFiles
            .map((f) => {
              const ownerAcc = !f.isLocal
                ? (state.accounts || []).find((a) => a.id === f.accountId)
                : null;
              const ownerName = f.accountHandle || ownerAcc?.handle || '';
              const ownerEmail = f.accountEmail || ownerAcc?.email || '';
              const ownerImg = f.accountImg || ownerAcc?.imgUrl || '';
              const ownerInitial = (ownerName || ownerEmail || 'F')[0].toUpperCase();
              const ownerAvatar = ownerImg
                ? `<img class="search-owner-avatar" src="${escapeHtml(ownerImg)}" alt="" />`
                : `<span class="search-owner-avatar search-owner-initial">${escapeHtml(ownerInitial)}</span>`;
              const ownerChip = !f.isLocal && (ownerName || ownerEmail)
                ? `<div class="search-owner-chip" title="${escapeHtml([ownerName, ownerEmail].filter(Boolean).join(' · '))}">
                    ${ownerAvatar}
                    <span class="search-owner-name">${escapeHtml(ownerName)}</span>
                    ${ownerEmail ? `<span class="search-owner-email">${escapeHtml(ownerEmail)}</span>` : ''}
                  </div>`
                : '';

              const sub = f.isLocal
                ? `Local .fig · ${f.projectName}`
                : (f.projectName && f.source !== 'pinned' ? f.projectName : f.teamName || 'Figma File');
              const attrs = f.isLocal
                ? `data-open-local="${escapeHtml(f.localPath)}" data-open-name="${escapeHtml(f.name)}"`
                : `data-open-key="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-open-name="${escapeHtml(f.name)}"`;
              return `
                <div class="search-row" ${attrs}>
                  <div class="search-row-left">
                    <span class="search-type-badge">${f.isLocal ? '.FIG' : 'FILE'}</span>
                    <div style="min-width:0;">
                      <div class="search-row-title-line">
                        <div class="search-row-title">${escapeHtml(f.name)}</div>
                        ${ownerChip}
                      </div>
                      <div class="search-row-sub">${escapeHtml(sub)}</div>
                    </div>
                  </div>
                  <span class="time-upper" style="color:var(--text-muted);">${formatRelativeTime(f.lastOpenedAt || f.lastModified)}</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `);
  }

  if (matchedFolders.length > 0) {
    sections.push(`
      <div>
        <div class="search-section-title">Folders (${matchedFolders.length})</div>
        <div class="search-list">
          ${matchedFolders
            .map(
              (fld) => `
              <div class="search-row" data-jump-folder="${escapeHtml(fld.id)}">
                <div class="search-row-left">
                  <span class="folder-icon-svg" style="color:${escapeHtml(fld.color)}">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/></svg>
                  </span>
                  <div style="min-width:0;">
                    <div class="search-row-title">${escapeHtml(fld.name)}</div>
                    <div class="search-row-sub">${(fld.fileKeys || []).length} file(s)</div>
                  </div>
                </div>
                <span class="search-type-badge">FOLDER</span>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `);
  }

  if (matchedUsers.length > 0) {
    sections.push(`
      <div>
        <div class="search-section-title">Users / Accounts (${matchedUsers.length})</div>
        <div class="search-list">
          ${matchedUsers
            .map((acc) => {
              const av = acc.imgUrl
                ? `<img class="avatar" src="${escapeHtml(acc.imgUrl)}" alt="" />`
                : `<div class="avatar">${escapeHtml((acc.handle || 'F')[0].toUpperCase())}</div>`;
              return `
                <div class="search-row" data-jump-account="${escapeHtml(acc.id)}">
                  <div class="search-row-left">
                    ${av}
                    <div style="min-width:0;">
                      <div class="search-row-title">${escapeHtml(acc.handle)}</div>
                      <div class="search-row-sub">${escapeHtml(acc.email || acc.authType.toUpperCase())}</div>
                    </div>
                  </div>
                  <span class="search-type-badge">USER</span>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `);
  }

  if (matchedComments.length > 0) {
    sections.push(`
      <div>
        <div class="search-section-title">Comments (${matchedComments.length})</div>
        <div class="search-list">
          ${matchedComments
            .map(
              (c) => `
              <div class="search-row" data-open-key="${escapeHtml(c.fileKey)}" data-account-id="${escapeHtml(c.accountId)}" data-open-name="${escapeHtml(c.fileName)}" data-open-node="${escapeHtml(c.nodeId)}">
                <div class="search-row-left">
                  <span class="search-type-badge">COMMENT</span>
                  <div style="min-width:0;">
                    <div class="search-row-title">${escapeHtml(c.message)}</div>
                    <div class="search-row-sub">${escapeHtml(c.user?.handle || 'User')} · ${escapeHtml(c.fileName)}</div>
                  </div>
                </div>
                <span class="time-upper" style="color:var(--text-muted);">${formatRelativeTime(c.createdAt)}</span>
              </div>
            `
            )
            .join('')}
        </div>
      </div>
    `);
  }

  els.filesContainer.innerHTML = sections.join('');
}

function renderFiles() {
  if (state.searchQuery.trim() && !state.aiSearchKeys) {
    renderUnifiedSearchResults();
    return;
  }
  els.commentsContainer.classList.add('hidden');

  const isExternalTab = state.selectedAccountId === 'external' && state.selectedFolderId === 'all';
  document.getElementById('externalFilesHeader')?.classList.toggle('hidden', !isExternalTab);

  const filtered = getFilteredFiles();
  els.clearSearchBtn.classList.toggle('hidden', !state.searchQuery);

  if (state.selectedAccountId === 'external' && filtered.length === 0) {
    els.filesContainer.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    els.emptyState.innerHTML = emptyStateHtml(
      EMPTY_ICONS.files,
      'No external files yet',
      'Save Figma links shared with you by clients or teammates, along with their owner name and email.',
      `<button class="btn btn-primary" onclick="openModal('addExternalModal')">+ Add External File</button>`
    );
    return;
  }

  if (state.accounts.length === 0 && filtered.length === 0) {
    els.filesContainer.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    els.emptyState.innerHTML = emptyStateHtml(
      EMPTY_ICONS.accounts,
      'Connect your Figma accounts',
      'Add your personal and work Figma accounts, then paste any Project, Team, or Draft link.',
      `<button class="btn btn-primary" onclick="openModal('addAccountModal')">+ Add Account</button>`
    );
    return;
  }

  if (filtered.length === 0) {
    els.filesContainer.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    els.emptyState.innerHTML = emptyStateHtml(
      EMPTY_ICONS.files,
      'No files found',
      'Try clearing filters or add a Figma link with the + button above.'
    );
    return;
  }

  els.emptyState.classList.add('hidden');
  els.filesContainer.classList.remove('hidden');
  const listClasses = state.hideThumbnails ? 'files-list no-thumbs' : 'files-list';
  els.filesContainer.className = `${state.viewMode === 'grid' ? 'files-grid' : listClasses} animate-enter`;

  const extSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
  const copySvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
  const trashSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`;
  const folderSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
  const folderPlusSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>`;
  const infoSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
  const dlSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`;
  const noteSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
  const pinSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  const localSyncedIconSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;

  const commentCountsByKey = new Map();
  for (const c of state.commentsCache || []) {
    if (c.fileKey) commentCountsByKey.set(c.fileKey, (commentCountsByKey.get(c.fileKey) || 0) + 1);
  }

  const getCommentBubbleHtml = (f) => {
    const cnt = commentCountsByKey.get(f.key) || 0;
    if (!cnt) return '';
    return `<div class="file-comment-bubble" data-open-file-comments="${escapeHtml(f.key)}" title="View comments in Comments Inbox">
      ${noteSvg}
      <span>${cnt} new comment${cnt > 1 ? 's' : ''}</span>
    </div>`;
  };

  const getNoteBubbleHtml = (f) => {
    if (!f.note) return '';
    const fileId = f.isLocal ? f.localPath : f.key;
    return `<div class="file-note-bubble" data-edit-note="${escapeHtml(fileId)}" data-file-name="${escapeHtml(f.name)}" data-note="${escapeHtml(f.note)}" title="${escapeHtml(f.note)}">
      ${noteSvg}
      <span>${escapeHtml(f.note)}</span>
    </div>`;
  };

  const getFileLocationLabel = (f) => {
    if (f.isLocal) return `${f.teamName} › ${f.projectName}`;
    if (
      f.source === 'pinned' ||
      !f.teamName ||
      f.teamName === 'Direct Link' ||
      f.teamName === 'Pinned / Drafts'
    ) {
      return '';
    }
    return f.projectName ? `${f.teamName} › ${f.projectName}` : f.teamName;
  };

  const getFileFolderPills = (fileKey) => {
    const matching = state.folders.filter((fld) => (fld.fileKeys || []).includes(fileKey));
    if (matching.length === 0) return '';
    return `<div class="card-folder-pills">${matching
      .map((fld) => {
        const col = fld.color || '#0d99ff';
        const bg = hexToRgba(col, 0.16);
        return `<button class="card-folder-pill" data-jump-folder="${escapeHtml(fld.id)}" style="background:${bg};color:${escapeHtml(col)};border:none;">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/></svg>
          <span>${escapeHtml(fld.name)}</span>
        </button>`;
      })
      .join('')}</div>`;
  };

  if (state.viewMode === 'grid') {
    const cards = filtered.map((f) => {
        const folderPills = getFileFolderPills(f.key);
        const collapsedCls = state.hideThumbnails ? 'thumb-collapsed' : '';
        if (f.isLocal) {
          return `
            <div class="file-card" data-open-local="${escapeHtml(f.localPath)}" data-open-name="${escapeHtml(f.name)}">
              <div class="file-thumb ${collapsedCls}">
                <div class="thumb-placeholder" style="display:flex;flex-direction:column;align-items:center;gap:6px;">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#a855f7" stroke-width="1.6">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                  </svg>
                  <span style="font-size:11px;color:#d8b4fe">${formatBytes(f.sizeBytes)}</span>
                </div>
                <span class="open-badge">Open .fig ↗</span>
              </div>
              <div class="file-body">
                <div class="file-name">${escapeHtml(f.name)}</div>
                <div class="file-path">${escapeHtml(f.teamName)} › ${escapeHtml(f.projectName)}</div>
                ${folderPills}
                ${getNoteBubbleHtml(f)}
                <div class="file-footer">
                  <span class="local-badge">LOCAL .FIG</span>
                  <span class="time-upper">${formatRelativeTime(f.lastOpenedAt || f.lastModified)}</span>
                </div>
                <div class="file-actions-bar">
                  <button class="card-action-btn ${f.isPinned ? 'pinned' : ''}" data-pin-file="${escapeHtml(f.localPath)}" data-tip="${f.isPinned ? 'Unpin' : 'Pin project'}">${pinSvg}</button>
                  <button class="card-action-btn" data-edit-note="${escapeHtml(f.localPath)}" data-file-name="${escapeHtml(f.name)}" data-note="${escapeHtml(f.note || '')}" data-tip="Add / edit note">${noteSvg}</button>
                  <button class="card-action-btn" data-assign-folder="${escapeHtml(f.key)}" data-file-name="${escapeHtml(f.name)}" data-tip="Add to folder">${folderPlusSvg}</button>
                  <button class="card-action-btn" data-reveal-local="${escapeHtml(f.localPath)}" data-tip="Show in Finder">${folderSvg}</button>
                </div>
              </div>
            </div>
          `;
        }

        const thumb =
          !state.hideThumbnails && f.thumbnailUrl
            ? `<img src="${escapeHtml(f.thumbnailUrl)}" alt="${escapeHtml(f.name)}" loading="lazy" />`
            : `<div class="thumb-placeholder">No Preview</div>`;
        const acctImg = f.accountImg
          ? `<img src="${escapeHtml(f.accountImg)}" alt="" />`
          : `<span class="pill-dot" style="background:var(--accent)"></span>`;
        const removeBtn = f.isExternal
          ? `<button class="card-action-btn danger" data-remove-external="${escapeHtml(f.key)}" data-tip="Remove external file">${trashSvg}</button>`
          : f.source === 'pinned'
            ? `<button class="card-action-btn danger" data-remove-file="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-tip="Remove">${trashSvg}</button>`
            : '';
        const changedBadge = f.changedSinceLastSync ? `<span class="changed-dot">Updated</span>` : '';

        const hasLocalCopy = Boolean(f.localCopy && f.localCopyExists !== false);
        const localThumbBadge = hasLocalCopy
          ? `<span class="thumb-local-badge" title="Local .fig synced (${formatBytes(f.localCopy.sizeBytes)})">${localSyncedIconSvg}</span>`
          : '';
        const dlBtnClass = hasLocalCopy ? 'card-action-btn downloaded' : 'card-action-btn';
        const dlTip = hasLocalCopy
          ? `Local .fig saved (${formatBytes(f.localCopy.sizeBytes)})`
          : 'Download .fig';
        const extBadge = f.isExternal ? `<span class="external-badge">EXTERNAL</span>` : '';

        return `
          <div class="file-card" data-open-key="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-open-name="${escapeHtml(f.name)}">
            <div class="file-thumb ${collapsedCls}">
              ${thumb}
              ${changedBadge}
              ${localThumbBadge}
              <span class="open-badge">Open in Figma ↗</span>
            </div>
            <div class="file-body">
              <div class="file-title-row">
                <div class="file-name">${escapeHtml(f.name)}</div>
                ${extBadge}
              </div>
              ${getFileLocationLabel(f) ? `<div class="file-path">${escapeHtml(getFileLocationLabel(f))}</div>` : ''}
              ${folderPills}
              ${getCommentBubbleHtml(f)}
              ${getNoteBubbleHtml(f)}
              <div class="file-footer">
                <div class="account-pill" title="${escapeHtml([f.accountHandle, f.accountEmail].filter(Boolean).join(' · '))}">
                  ${acctImg}
                  <div class="account-pill-meta">
                    <span class="account-pill-name">${escapeHtml(f.accountHandle)}</span>
                    ${f.accountEmail ? `<span class="account-pill-email">${escapeHtml(f.accountEmail)}</span>` : ''}
                  </div>
                </div>
                <span class="time-upper">${formatRelativeTime(f.lastOpenedAt || f.lastModified)}</span>
              </div>
              <div class="file-actions-bar">
                <button class="card-action-btn ${f.isPinned ? 'pinned' : ''}" data-pin-file="${escapeHtml(f.key)}" data-tip="${f.isPinned ? 'Unpin' : 'Pin project'}">${pinSvg}</button>
                <button class="card-action-btn" data-edit-note="${escapeHtml(f.key)}" data-file-name="${escapeHtml(f.name)}" data-note="${escapeHtml(f.note || '')}" data-tip="Add / edit note">${noteSvg}</button>
                <button class="card-action-btn" data-inspect-file="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-file-name="${escapeHtml(f.name)}" data-tip="Details">${infoSvg}</button>
                <button class="${dlBtnClass}" data-download-fig="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-file-name="${escapeHtml(f.name)}" data-tip="${escapeHtml(dlTip)}">${dlSvg}</button>
                <button class="card-action-btn" data-assign-folder="${escapeHtml(f.key)}" data-file-name="${escapeHtml(f.name)}" data-tip="Add to folder">${folderPlusSvg}</button>
                <button class="card-action-btn" data-copy-link="https://www.figma.com/design/${escapeHtml(f.key)}" data-tip="Copy link">${copySvg}</button>
                <a class="card-action-btn" href="https://www.figma.com/design/${escapeHtml(f.key)}" target="_blank" rel="noreferrer" data-tip="Open in browser" onclick="event.stopPropagation()">${extSvg}</a>
                ${removeBtn}
              </div>
            </div>
          </div>
        `;
      });
    const colCount = Math.max(1, Math.min(4, Math.floor((els.filesContainer.clientWidth || 900) / 268)));
    const cols = Array.from({ length: colCount }, () => []);
    cards.forEach((html, idx) => cols[idx % colCount].push(html));
    els.filesContainer.innerHTML = cols
      .map((colCards) => `<div class="masonry-col">${colCards.join('')}</div>`)
      .join('');
  } else {
    const dotsSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>`;
    els.filesContainer.innerHTML = filtered
      .map((f) => {
        if (f.isLocal) {
          return `
            <div class="file-row" data-open-local="${escapeHtml(f.localPath)}" data-open-name="${escapeHtml(f.name)}">
              <div class="row-thumb"><span class="local-badge">.FIG</span></div>
              <div class="file-name">${escapeHtml(f.name)}</div>
              <div class="file-path">${escapeHtml(f.teamName)} › ${escapeHtml(f.projectName)}</div>
              <div class="account-pill"><span class="local-badge">LOCAL .FIG</span></div>
              <div class="time-upper" style="color:var(--text-muted)">${formatRelativeTime(f.lastOpenedAt || f.lastModified)}</div>
              <div style="display:flex;justify-content:flex-end;">
                <button class="row-more-btn" data-row-menu="${escapeHtml(f.key)}" data-is-local="1" title="Actions">${dotsSvg}</button>
              </div>
            </div>
          `;
        }
        const thumb = state.hideThumbnails
          ? ''
          : f.thumbnailUrl
            ? `<img src="${escapeHtml(f.thumbnailUrl)}" alt="" loading="lazy" />`
            : `<span style="font-size:10px;color:#777">FIG</span>`;
        return `
          <div class="file-row" data-open-key="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-open-name="${escapeHtml(f.name)}">
            <div class="row-thumb">${thumb}</div>
            <div class="file-name">${escapeHtml(f.name)}</div>
            <div class="file-path">${escapeHtml(getFileLocationLabel(f) || '—')}</div>
            <div class="account-pill" title="${escapeHtml([f.accountHandle, f.accountEmail].filter(Boolean).join(' · '))}">
              ${f.accountImg ? `<img src="${escapeHtml(f.accountImg)}" alt="" />` : `<span class="pill-dot" style="background:var(--accent)"></span>`}
              <div class="account-pill-meta">
                <span class="account-pill-name">${escapeHtml(f.accountHandle)}</span>
                ${f.accountEmail ? `<span class="account-pill-email">${escapeHtml(f.accountEmail)}</span>` : ''}
              </div>
            </div>
            <div class="time-upper" style="color:var(--text-muted)">${formatRelativeTime(f.lastOpenedAt || f.lastModified)}</div>
            <div style="display:flex;justify-content:flex-end;">
              <button class="row-more-btn" data-row-menu="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" title="Actions">${dotsSvg}</button>
            </div>
          </div>
        `;
      })
      .join('');
  }
}

function renderCommentsInbox() {
  document.getElementById('externalFilesHeader')?.classList.add('hidden');
  els.filesContainer.classList.add('hidden');
  els.emptyState.classList.add('hidden');
  els.commentsContainer.classList.remove('hidden');
  els.commentsContainer.className = 'comments-list animate-enter';

  const q = state.searchQuery.trim().toLowerCase();
  const filtered = state.commentsCache.filter((c) => {
    if (state.selectedAccountId !== 'all' && state.selectedAccountId !== 'local' && c.accountId !== state.selectedAccountId) {
      return false;
    }
    if (state.commentPriorityFilter !== 'all') {
      if ((c.triage?.priority || '') !== state.commentPriorityFilter) return false;
    }
    if (!q) return true;
    return (
      (c.message || '').toLowerCase().includes(q) ||
      (c.fileName || '').toLowerCase().includes(q) ||
      (c.user?.handle || '').toLowerCase().includes(q) ||
      (c.triage?.shortNote || '').toLowerCase().includes(q)
    );
  });

  const rowsHtml =
    filtered.length === 0
      ? `<div class="empty-state">${emptyStateHtml(EMPTY_ICONS.comments, 'No open comments', 'Click Refresh Comments to fetch unresolved comments across all your Figma files.')}</div>`
      : filtered
          .map((c) => {
            const avatar = c.user?.imgUrl
              ? `<img class="avatar" src="${escapeHtml(c.user.imgUrl)}" alt="" />`
              : `<div class="avatar">${escapeHtml((c.user?.handle || 'U')[0].toUpperCase())}</div>`;
            const triageHtml = c.triage
              ? `<span class="triage-pill ${escapeHtml(c.triage.priority)}">${escapeHtml(c.triage.priority)}</span>
                 <span class="insight-pill" style="font-size:10.5px;">${escapeHtml(c.triage.category)}</span>`
              : '';
            const shortNoteHtml = c.triage?.shortNote
              ? `<div style="font-size:11.5px;color:#c4b5fd;margin-bottom:4px;">AI: ${escapeHtml(c.triage.shortNote)}</div>`
              : '';
            const prioCls = c.triage?.priority ? `priority-${escapeHtml(c.triage.priority)}` : '';
            return `
              <div class="comment-thread-item ${prioCls}" data-comment-key="${escapeHtml(c.fileKey)}" data-comment-acc="${escapeHtml(c.accountId)}" data-comment-node="${escapeHtml(c.nodeId)}" data-comment-file="${escapeHtml(c.fileName)}">
                <div class="comment-chat-bubble">
                  <div>
                    ${triageHtml ? `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">${triageHtml}</div>` : ''}
                    ${shortNoteHtml}
                    <div class="comment-msg">${escapeHtml(c.message)}</div>
                  </div>
                </div>
                <div class="comment-footer-meta">
                  ${avatar}
                  <strong style="color:var(--text);font-weight:500;">${escapeHtml(c.user?.handle || 'User')}</strong>
                  <span>on</span>
                  <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(c.fileName)}</span>
                  <span>·</span>
                  <span class="time-upper" style="flex-shrink:0;">${formatRelativeTime(c.createdAt)}</span>
                </div>
                <div class="comment-open-wrap">
                  <button type="button" class="comment-open-figma-btn">Open in Figma ↗</button>
                </div>
              </div>
            `;
          })
          .join('');

  const gridOrEmptyHtml = filtered.length === 0 ? rowsHtml : `<div class="comments-grid">${rowsHtml}</div>`;

  const priorities = ['all', 'urgent', 'action', 'feedback', 'note'];
  const filterPillsHtml = priorities
    .map((p) => {
      const label = p === 'all' ? 'All' : p.charAt(0).toUpperCase() + p.slice(1);
      const active = state.commentPriorityFilter === p ? 'active' : '';
      return `<button class="comment-tab-btn ${active}" data-comment-priority="${p}">${label}</button>`;
    })
    .join('');

  const summaryHtml = state.commentTriageSummary
    ? `<div class="triage-summary-box">✨ <strong>AI Summary:</strong> ${escapeHtml(state.commentTriageSummary)}</div>`
    : '';

  const checkingBadgeHtml = state.commentsLoading
    ? `<span class="comments-checking-pill">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4">
          <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
        </svg>
        <span>Checking Figma for new comments...</span>
      </span>`
    : '';

  els.commentsContainer.innerHTML = `
    <div class="comments-header">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <div>
          <div style="font-size:16px;font-weight:600;">Comments Inbox (${filtered.length})</div>
          <div style="font-size:11.5px;color:var(--text-muted);">Hover a comment to open it directly in Figma.</div>
        </div>
        ${checkingBadgeHtml}
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-secondary" id="aiTriageCommentsBtn">✨ AI Triage</button>
        <button class="btn btn-secondary" id="refreshCommentsBtn" ${state.commentsLoading ? 'disabled' : ''}>${state.commentsLoading ? 'Checking...' : 'Refresh'}</button>
      </div>
    </div>
    ${summaryHtml}
    <div class="triage-filter-row">${filterPillsHtml}</div>
    ${gridOrEmptyHtml}
  `;

  document.querySelectorAll('[data-comment-priority]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.commentPriorityFilter = btn.getAttribute('data-comment-priority');
      renderCommentsInbox();
    });
  });

  document.getElementById('aiTriageCommentsBtn')?.addEventListener('click', async () => {
    const btn = document.getElementById('aiTriageCommentsBtn');
    btn.disabled = true;
    btn.textContent = 'Analyzing...';
    const act = beginActivity('Grading comments with AI...');
    try {
      const res = await fetch('/api/ai/triage-comments', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI Triage failed');
      state.commentTriageSummary = data.summary || '';
      showToast('Comments graded with AI');
      await fetchState();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      endActivity(act);
      btn.disabled = false;
      btn.textContent = '✨ AI Triage';
    }
  });

  document.getElementById('refreshCommentsBtn')?.addEventListener('click', async () => {
    const btn = document.getElementById('refreshCommentsBtn');
    btn.disabled = true;
    btn.textContent = 'Refreshing...';
    try {
      const res = await fetch('/api/comments/refresh', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to refresh comments');
      showToast(`Loaded ${data.comments.length} unresolved comment(s)`);
      await fetchState();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Refresh Comments';
    }
  });
}

function renderNotifications() {
  const badge = document.getElementById('notificationsBadge');
  const listEl = document.getElementById('notificationsList');
  if (!badge || !listEl) return;

  const list = state.notifications || [];
  const unreadCount = list.filter((n) => !n.read).length;
  if (unreadCount > 0) {
    badge.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  if (list.length === 0) {
    listEl.innerHTML = `<div class="hint" style="padding: 18px 8px; text-align:center; font-size: 12px; margin: 0;">No notifications yet.</div>`;
    return;
  }

  const NOTIF_ICONS = {
    file_updated: `<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/></svg>`,
    edit_request: `<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
    external_access: `<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><polyline points="20 6 9 17 4 12"/></svg>`,
    comment: `<svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  };

  listEl.innerHTML = list
    .map((n) => {
      const type = n.type || 'comment';
      const iconSvg = NOTIF_ICONS[type] || NOTIF_ICONS.comment;
      const linkedFile = n.fileKey ? state.files.find((f) => f.key === n.fileKey) : null;
      const linkedAcc = n.accountId ? state.accounts.find((a) => a.id === n.accountId) : null;
      const actorName = n.actorName || linkedAcc?.handle || 'Figma';
      const actorImg = n.actorImg || linkedAcc?.imgUrl || '';
      const fileName = n.fileName || linkedFile?.name || '';
      const email = n.accountEmail || linkedAcc?.email || linkedFile?.accountEmail || '';

      const avHtml = actorImg
        ? `<img class="notif-avatar" src="${escapeHtml(actorImg)}" alt="" />`
        : `<div class="notif-avatar">${escapeHtml((actorName || 'F')[0].toUpperCase())}</div>`;

      return `
        <div class="notif-item ${n.read ? '' : 'unread'}" data-notif-id="${escapeHtml(n.id)}" data-notif-key="${escapeHtml(n.fileKey || '')}" data-notif-acc="${escapeHtml(n.accountId || '')}" data-notif-node="${escapeHtml(n.nodeId || '')}">
          <div class="notif-avatar-wrap">
            ${avHtml}
            <span class="notif-type-badge ${escapeHtml(type)}">${iconSvg}</span>
          </div>
          <div class="notif-content">
            <div class="notif-item-top">
              <span>${escapeHtml(n.title || 'Update')} · ${escapeHtml(actorName)}</span>
              <span class="time-upper" style="font-size:9.5px;color:var(--text-muted);flex-shrink:0;">${formatRelativeTime(n.createdAt)}</span>
            </div>
            <div class="notif-item-msg">${escapeHtml(n.message || '')}</div>
            <div class="notif-meta-row">
              ${fileName ? `<span class="notif-pill" title="${escapeHtml(fileName)}">${escapeHtml(fileName)}</span>` : ''}
              ${email ? `<span class="notif-pill" title="${escapeHtml(email)}">${escapeHtml(email)}</span>` : ''}
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function updateNotifPermissionUI() {
  const lbl = document.getElementById('notifPermissionLabel');
  const btn = document.getElementById('requestNotifPermBtn');
  if (!lbl || !btn) return;
  const st = state.notifPermission || 'not_determined';
  if (st === 'granted') {
    lbl.textContent = 'Permission: Allowed ✓';
    btn.textContent = 'Test Notification';
  } else if (st === 'denied') {
    lbl.textContent = 'Permission: Denied (check macOS System Settings)';
    btn.textContent = 'Request Again';
  } else {
    lbl.textContent = 'Permission: Not Requested';
    btn.textContent = 'Enable';
  }
}

window.onFigregatorNotifPermission = (payload) => {
  state.notifPermission = payload?.status || 'not_determined';
  updateNotifPermissionUI();
};

function checkNotifPermission() {
  if (window.webkit?.messageHandlers?.figregator) {
    window.webkit.messageHandlers.figregator.postMessage({ action: 'getNotificationPermission' });
  } else if ('Notification' in window) {
    state.notifPermission = Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'denied' : 'not_determined';
    updateNotifPermissionUI();
  }
}

function render() {
  renderAccounts();
  renderNotifications();
  renderProjectFilter();
  renderSmartBanners();
  renderActiveFilterBar();

  if (state.activeTab === 'comments') {
    renderCommentsInbox();
  } else {
    renderFiles();
  }

  const errAcc = state.accounts.find((a) => a.syncError);
  if (errAcc) {
    els.statusBanner.textContent = `Sync notice (${errAcc.handle}): ${errAcc.syncError}`;
    els.statusBanner.classList.remove('hidden');
  } else {
    els.statusBanner.classList.add('hidden');
  }
}

// Modal helpers
window.openModal = function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
  if (id === 'addAccountModal') {
    els.oauthNotConfiguredNotice.classList.toggle('hidden', state.oauthConfigured);
    els.oauthLoginLink.classList.toggle('hidden', !state.oauthConfigured);
  }
  if (id === 'settingsModal') {
    checkNotifPermission();
    renderLocalFoldersList();
    syncAiSettingsUI();
    els.oauthClientIdInput.value = state.oauthClientId || '';
    els.callbackUrlPreview.textContent = `${window.location.origin}/api/auth/figma/callback`;
    document.getElementById('aboutVersionLabel').textContent = `Version ${state.version} · macOS`;
    document.getElementById('aboutRepoLink').href = state.repoUrl;
  }
};

function syncAiSettingsUI() {
  const sel = document.getElementById('aiProviderSelect');
  const keyWrap = document.getElementById('aiApiKeyWrap');
  const urlWrap = document.getElementById('aiCustomUrlWrap');
  const modelWrap = document.getElementById('aiModelWrap');
  const keysInput = document.getElementById('aiApiKeysInput');
  const modelInput = document.getElementById('aiModelInput');
  const modelSelect = document.getElementById('aiModelSelect');
  const urlInput = document.getElementById('aiCustomUrlInput');

  sel.value = state.aiConfig?.provider || 'apple';
  modelInput.value = state.aiConfig?.model || '';
  urlInput.value = state.aiConfig?.customBaseUrl || '';
  const kc = state.aiConfig?.keyCount || 0;
  keysInput.placeholder =
    kc > 0
      ? `${kc} API key(s) saved — paste new keys (one per line) to replace`
      : 'Paste 1 or more API keys, one per line...';

  const populateDefaultPresets = () => {
    const p = sel.value;
    const presets = {
      gemini: ['gemini-3.8-pro', 'gemini-3.8-flash', 'gemini-2.5-flash', 'gemini-2.5-pro'],
      groq: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
      openrouter: ['meta-llama/llama-3.3-70b-instruct:free', 'google/gemini-2.5-flash'],
      openai: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
      anthropic: ['claude-3-5-haiku-latest', 'claude-sonnet-4-20250514'],
      custom: ['llama3.2', 'qwen2.5'],
    }[p] || [];
    modelSelect.innerHTML =
      `<option value="">Smart Default</option>` +
      presets.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
    if (state.aiConfig?.model && presets.includes(state.aiConfig.model)) {
      modelSelect.value = state.aiConfig.model;
    }
  };

  const updateVisibility = () => {
    const p = sel.value;
    keyWrap.classList.toggle('hidden', p === 'apple');
    urlWrap.classList.toggle('hidden', p !== 'custom');
    modelWrap.classList.toggle('hidden', p === 'apple');
    populateDefaultPresets();
  };
  updateVisibility();
  sel.onchange = updateVisibility;
  modelSelect.onchange = () => {
    if (modelSelect.value) modelInput.value = modelSelect.value;
  };
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

function switchSettingsTab(tabId) {
  document.querySelectorAll('[data-settings-tab]').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-settings-tab') === tabId);
  });
  document.querySelectorAll('.settings-pane').forEach((p) => {
    p.classList.toggle('hidden', p.id !== tabId);
  });
}

window.openLocalFoldersModal = function openLocalFoldersModal() {
  switchSettingsTab('settingsLocalTab');
  openModal('settingsModal');
};

window.openHandoffModal = async function openHandoffModal(folderId) {
  state.activeHandoffFolderId = folderId;
  const res = await fetch(`/api/folders/${encodeURIComponent(folderId)}/handoff`);
  const data = await res.json();
  if (!res.ok) return showToast(data.error || 'Failed to generate handoff', true);
  els.handoffTitle.textContent = `Handoff · ${data.folderName}`;
  els.handoffMarkdown.value = data.markdown;
  openModal('handoffModal');
};

function openSourcesModal(accountId) {
  const acc = state.accounts.find((a) => a.id === accountId);
  if (!acc) return;
  state.activeSourceAccountId = accountId;
  els.sourceModalAccountName.textContent = acc.handle;
  const hasNativeBridge = Boolean(window.webkit?.messageHandlers?.figregator);
  els.autoDiscoverWrap.classList.toggle('hidden', !hasNativeBridge);
  renderAccountSources(acc);
  openModal('addSourceModal');
}

function renderAccountSources(acc) {
  const items = [
    ...(acc.teams || []).map((t) => ({ type: 'team', id: t.id, label: t.name || `Team ${t.id}` })),
    ...(acc.pinnedProjects || []).map((p) => ({ type: 'project', id: p.id, label: p.name || `Project ${p.id}` })),
    ...(acc.pinnedFiles || []).map((f) => ({ type: 'file', id: f.key, label: f.name || f.key })),
  ];
  if (items.length === 0) {
    els.accountSourcesList.innerHTML = `<div class="hint" style="font-size:12px;">No teams or files added yet.</div>`;
    return;
  }
  els.accountSourcesList.innerHTML = items
    .map(
      (item) => `
      <div class="source-item">
        <div>
          <span class="source-badge">${escapeHtml(item.type)}</span>
          <span>${escapeHtml(item.label)}</span>
        </div>
        <button class="mini-btn danger" data-delete-source-type="${escapeHtml(item.type)}" data-delete-source-id="${escapeHtml(item.id)}">Remove</button>
      </div>
    `
    )
    .join('');
}

// Event Listeners
document.getElementById('openAddAccountBtn').addEventListener('click', () => {
  closeAccountsPopover();
  openModal('addAccountModal');
});
document.getElementById('openSettingsBtn').addEventListener('click', () => {
  switchSettingsTab('settingsGeneralTab');
  openModal('settingsModal');
});

// AI Settings Form, Fetch Models & Test
document.getElementById('aiSettingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    provider: document.getElementById('aiProviderSelect').value,
    apiKey: document.getElementById('aiApiKeysInput').value,
    model: document.getElementById('aiModelInput').value.trim() || document.getElementById('aiModelSelect').value,
    customBaseUrl: document.getElementById('aiCustomUrlInput').value,
  };
  const res = await fetch('/api/settings/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (res.ok) {
    document.getElementById('aiApiKeysInput').value = '';
    showToast(`AI settings saved (${data.keyCount || 0} key(s))`);
    await fetchState();
  }
});

document.getElementById('fetchAiModelsBtn').addEventListener('click', async () => {
  const btn = document.getElementById('fetchAiModelsBtn');
  const sel = document.getElementById('aiModelSelect');
  btn.disabled = true;
  btn.textContent = 'Fetching...';
  try {
    const res = await fetch('/api/settings/ai/models', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: document.getElementById('aiProviderSelect').value,
        apiKey: document.getElementById('aiApiKeysInput').value,
        customBaseUrl: document.getElementById('aiCustomUrlInput').value,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to fetch models');
    sel.innerHTML =
      `<option value="">Smart Default</option>` +
      (data.models || []).map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
    showToast(`Fetched ${(data.models || []).length} model(s)`);
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Fetch Models';
  }
});

document.getElementById('testAiBtn').addEventListener('click', async () => {
  const btn = document.getElementById('testAiBtn');
  btn.disabled = true;
  btn.textContent = 'Testing...';
  try {
    await fetch('/api/settings/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: document.getElementById('aiProviderSelect').value,
        apiKey: document.getElementById('aiApiKeysInput').value,
        model: document.getElementById('aiModelInput').value.trim() || document.getElementById('aiModelSelect').value,
        customBaseUrl: document.getElementById('aiCustomUrlInput').value,
      }),
    });
    const res = await fetch('/api/settings/ai/test', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'AI test failed');
    showToast(`AI Connected: ${data.reply}`);
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Test AI';
  }
});

// Support / Test Crypto Donate QR
const TEST_DONATE_ADDRS = {
  usdt: { title: 'USDT (TRC20 · Test)', addr: 'TTestFigregatorDemoAddress1111111111111' },
  ton: { title: 'TON (Testnet / Demo)', addr: 'UQTestFigregatorDemoTONAddress000000000000000' },
  eth: { title: 'Ethereum (ERC20 · Test)', addr: '0x000000000000000000000000000000000000dEaD' },
  btc: { title: 'Bitcoin (Test)', addr: 'bc1qtestfigregatordemo00000000000000000000' },
};

function renderTestQrSvg(seedStr) {
  const n = 21;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const rects = [];
  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  const drawFinder = (ox, oy) => {
    rects.push(`<rect x="${ox}" y="${oy}" width="7" height="7" fill="#111"/>`);
    rects.push(`<rect x="${ox + 1}" y="${oy + 1}" width="5" height="5" fill="#fff"/>`);
    rects.push(`<rect x="${ox + 2}" y="${oy + 2}" width="3" height="3" fill="#111"/>`);
  };
  drawFinder(0, 0);
  drawFinder(n - 7, 0);
  drawFinder(0, n - 7);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (isFinder(r, c)) continue;
      hash = Math.imul(hash ^ (r * 31 + c), 16777619);
      if ((hash >>> 0) % 2 === 0) {
        rects.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="#111"/>`);
      }
    }
  }
  return `<svg viewBox="0 0 ${n} ${n}" width="100%" height="100%" shape-rendering="crispEdges">${rects.join('')}</svg>`;
}

function updateDonateCard() {
  const net = document.getElementById('donateNetworkSelect')?.value || 'usdt';
  const info = TEST_DONATE_ADDRS[net] || TEST_DONATE_ADDRS.usdt;
  document.getElementById('donateNetTitle').textContent = info.title;
  document.getElementById('donateAddressText').textContent = info.addr;
  document.getElementById('donateQrBox').innerHTML = renderTestQrSvg(info.addr);
}

document.getElementById('donateNetworkSelect')?.addEventListener('change', updateDonateCard);
document.getElementById('copyDonateAddressBtn')?.addEventListener('click', async () => {
  const addr = document.getElementById('donateAddressText').textContent;
  await navigator.clipboard.writeText(addr);
  showToast('Test address copied');
});
updateDonateCard();

// AI Folder Handoff
document.getElementById('aiHandoffBtn').addEventListener('click', async () => {
  if (!state.activeHandoffFolderId) return;
  const btn = document.getElementById('aiHandoffBtn');
  btn.disabled = true;
  btn.textContent = 'Generating...';
  try {
    const res = await fetch(`/api/ai/folder-handoff/${encodeURIComponent(state.activeHandoffFolderId)}`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'AI Handoff failed');
    els.handoffMarkdown.value = data.markdown;
    showToast('AI Release Notes generated');
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = '✨ AI Release Notes';
  }
});

// AI Smart Auto-Group Folders (only if button exists)
document.getElementById('aiSuggestFoldersBtn')?.addEventListener('click', async () => {
  showToast('Analyzing files with AI...');
  try {
    const res = await fetch('/api/ai/suggest-folders', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'AI folder suggestion failed');
    state.suggestedFolders = data.suggestions || [];
    const listEl = document.getElementById('aiFoldersList');
    if (state.suggestedFolders.length === 0) {
      listEl.innerHTML = `<div class="hint">No folder suggestions generated.</div>`;
    } else {
      listEl.innerHTML = state.suggestedFolders
        .map(
          (sf) => `
          <div class="source-item">
            <div style="display:flex;align-items:center;gap:8px;">
              <span class="folder-dot" style="background:${escapeHtml(sf.color || '#0d99ff')}"></span>
              <strong>${escapeHtml(sf.name)}</strong>
            </div>
            <span style="font-size:11.5px;color:var(--text-muted);">${(sf.fileKeys || []).length} files</span>
          </div>
        `
        )
        .join('');
    }
    openModal('aiFoldersModal');
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('applyAiFoldersBtn').addEventListener('click', async () => {
  for (const sf of state.suggestedFolders || []) {
    const res = await fetch('/api/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: sf.name, color: sf.color || '#0d99ff' }),
    });
    const data = await res.json();
    if (res.ok && data.folder) {
      for (const k of sf.fileKeys || []) {
        await fetch(`/api/folders/${encodeURIComponent(data.folder.id)}/files`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileKey: k, action: 'add' }),
        });
      }
    }
  }
  closeModal('aiFoldersModal');
  showToast('AI folders created');
  await fetchState();
});

// AI Semantic Search
document.getElementById('aiSearchBtn').addEventListener('click', async () => {
  const q = els.searchInput.value.trim();
  if (!q) return showToast('Type a search query first');
  const btn = document.getElementById('aiSearchBtn');
  btn.classList.add('active');
  showToast('Running AI Semantic Search...');
  const act = beginActivity('Running AI Semantic Search...');
  try {
    const res = await fetch('/api/ai/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: q }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'AI search failed');
    state.aiSearchKeys = data.keys || [];
    state.activeTab = 'files';
    render();
  } catch (err) {
    state.aiSearchKeys = null;
    btn.classList.remove('active');
    showToast(err.message, true);
  } finally {
    endActivity(act);
  }
});
document.getElementById('openCreateFolderBtn').addEventListener('click', () => openFolderModal(null));
document.getElementById('openQuickAddBtn').addEventListener('click', () => {
  if (state.selectedAccountId === 'external') {
    openModal('addExternalModal');
    setTimeout(() => document.getElementById('externalUrlInput')?.focus(), 50);
    return;
  }
  els.quickAddResults.classList.add('hidden');
  els.quickAddResults.innerHTML = '';
  openModal('quickAddModal');
  setTimeout(() => els.quickAddInput.focus(), 50);
});

document.getElementById('copyHandoffBtn').addEventListener('click', async () => {
  await navigator.clipboard.writeText(els.handoffMarkdown.value);
  showToast('Handoff Markdown copied');
});

document.querySelectorAll('[data-settings-tab]').forEach((btn) => {
  btn.addEventListener('click', () => switchSettingsTab(btn.getAttribute('data-settings-tab')));
});

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close')));
});

document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.add('hidden'));
    btn.classList.add('active');
    document.getElementById(btn.getAttribute('data-tab')).classList.remove('hidden');
  });
});

document.getElementById('checkUpdateBtn').addEventListener('click', async () => {
  const btn = document.getElementById('checkUpdateBtn');
  const statusEl = document.getElementById('updateStatusText');
  btn.disabled = true;
  btn.textContent = 'Checking...';
  try {
    const res = await fetch('/api/check-update');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Update check failed');
    if (data.updateAvailable) {
      statusEl.innerHTML = `<a href="${escapeHtml(data.releaseUrl)}" target="_blank" rel="noreferrer" style="color:var(--success);font-weight:600;">Update available: v${escapeHtml(data.latestVersion)} ↗</a>`;
      showToast(`New version v${data.latestVersion} is available!`);
    } else {
      statusEl.textContent = `Up to date (v${data.currentVersion})`;
      statusEl.style.color = 'var(--success)';
      showToast(`Figregator v${data.currentVersion} is up to date`);
    }
  } catch (err) {
    statusEl.textContent = err.message;
    statusEl.style.color = 'var(--danger)';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Check for Updates';
  }
});

// Folder CRUD & Assignment
function setFolderColor(color) {
  state.selectedFolderColor = color;
  els.folderCustomColor.value = color;
  document.querySelectorAll('#folderColorSwatches .swatch').forEach((s) => {
    s.classList.toggle('active', s.getAttribute('data-color')?.toLowerCase() === color.toLowerCase());
  });
}

function openFolderModal(folder = null) {
  state.editingFolderId = folder ? folder.id : null;
  els.folderModalTitle.textContent = folder ? 'Edit Folder' : 'New Folder';
  els.folderNameInput.value = folder ? folder.name : '';
  setFolderColor(folder ? folder.color : '#0d99ff');
  openModal('folderModal');
  setTimeout(() => els.folderNameInput.focus(), 50);
}

document.getElementById('folderColorSwatches').addEventListener('click', (e) => {
  const swatch = e.target.closest('.swatch');
  if (swatch) setFolderColor(swatch.getAttribute('data-color'));
});
els.folderCustomColor.addEventListener('input', (e) => setFolderColor(e.target.value));

els.folderForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = { name: els.folderNameInput.value.trim(), color: state.selectedFolderColor };
  if (state.editingFolderId) {
    await fetch(`/api/folders/${encodeURIComponent(state.editingFolderId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    showToast('Folder updated');
  } else {
    const res = await fetch('/api/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && state.assigningFileKey && !els.assignFolderModal.classList.contains('hidden')) {
      await fetch(`/api/folders/${encodeURIComponent(data.folder.id)}/files`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileKey: state.assigningFileKey, action: 'add' }),
      });
    }
    showToast('Folder created');
  }
  closeModal('folderModal');
  await fetchState();
  if (state.assigningFileKey && !els.assignFolderModal.classList.contains('hidden')) renderAssignFoldersList();
});

function openAssignFolderModal(fileKey, fileName) {
  state.assigningFileKey = fileKey;
  els.assignFileLabel.textContent = `Select folders for "${fileName}":`;
  renderAssignFoldersList();
  openModal('assignFolderModal');
}

function renderAssignFoldersList() {
  if (!state.folders || state.folders.length === 0) {
    els.assignFoldersList.innerHTML = `<div class="hint" style="font-size:12px;">No folders yet. Click "+ New Folder" below.</div>`;
    return;
  }
  els.assignFoldersList.innerHTML = state.folders
    .map((fld) => {
      const checked = (fld.fileKeys || []).includes(state.assigningFileKey);
      return `
        <div class="assign-folder-row ${checked ? 'checked' : ''}" data-toggle-assign-folder="${escapeHtml(fld.id)}">
          <div style="display:flex;align-items:center;gap:9px;">
            <span class="folder-dot" style="background:${escapeHtml(fld.color)}"></span>
            <span style="font-weight:500">${escapeHtml(fld.name)}</span>
          </div>
          <span style="font-size:12px;color:${checked ? 'var(--accent)' : 'var(--text-muted)'}">${checked ? '✓ Added' : 'Add'}</span>
        </div>
      `;
    })
    .join('');
}

els.assignFoldersList.addEventListener('click', async (e) => {
  const row = e.target.closest('[data-toggle-assign-folder]');
  if (!row || !state.assigningFileKey) return;
  await fetch(`/api/folders/${encodeURIComponent(row.getAttribute('data-toggle-assign-folder'))}/files`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileKey: state.assigningFileKey, action: 'toggle' }),
  });
  await fetchState();
  renderAssignFoldersList();
});

document.getElementById('quickNewFolderFromAssignBtn').addEventListener('click', () => openFolderModal(null));

els.foldersList.addEventListener('click', (e) => {
  const item = e.target.closest('[data-select-folder]');
  if (item) {
    state.activeTab = 'files';
    state.selectedFolderId = item.getAttribute('data-select-folder');
    state.selectedAccountId = 'all';
    render();
  }
});

els.foldersList.addEventListener('contextmenu', (e) => {
  const item = e.target.closest('[data-context-folder]');
  if (!item) return;
  e.preventDefault();
  state.ctxFolderId = item.getAttribute('data-context-folder');
  const menu = els.folderContextMenu;
  menu.style.left = `${Math.min(e.clientX, window.innerWidth - 200)}px`;
  menu.style.top = `${Math.min(e.clientY, window.innerHeight - 130)}px`;
  menu.classList.remove('hidden');
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('#folderContextMenu')) {
    els.folderContextMenu.classList.add('hidden');
  }
  if (!e.target.closest('#rowActionMenu') && !e.target.closest('[data-row-menu]')) {
    els.rowActionMenu.classList.add('hidden');
  }
  if (!e.target.closest('#notificationsDock')) {
    document.getElementById('notificationsPopover')?.classList.add('hidden');
  }
});

document.getElementById('ctxHandoffBtn').addEventListener('click', () => {
  els.folderContextMenu.classList.add('hidden');
  if (state.ctxFolderId) openHandoffModal(state.ctxFolderId);
});

document.getElementById('ctxEditFolderBtn').addEventListener('click', () => {
  els.folderContextMenu.classList.add('hidden');
  const fld = state.folders.find((f) => f.id === state.ctxFolderId);
  if (fld) openFolderModal(fld);
});

document.getElementById('ctxDeleteFolderBtn').addEventListener('click', async () => {
  els.folderContextMenu.classList.add('hidden');
  if (!state.ctxFolderId) return;
  await fetch(`/api/folders/${encodeURIComponent(state.ctxFolderId)}`, { method: 'DELETE' });
  if (state.selectedFolderId === state.ctxFolderId) state.selectedFolderId = 'all';
  showToast('Folder deleted');
  await fetchState();
});

// Local Folders
function renderLocalFoldersList() {
  if (!state.localFolders || state.localFolders.length === 0) {
    els.localFoldersList.innerHTML = `<div class="hint" style="font-size:12px;">No local folders watched yet.</div>`;
    return;
  }
  els.localFoldersList.innerHTML = state.localFolders
    .map(
      (folder) => `
      <div class="source-item">
        <span style="font-size:12px;word-break:break-all;">${escapeHtml(folder)}</span>
        <button class="mini-btn danger" data-remove-local-folder="${escapeHtml(folder)}">Remove</button>
      </div>
    `
    )
    .join('');
}

async function addLocalFolder(folderPath, createIfMissing = false) {
  const res = await fetch('/api/local-folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folderPath, createIfMissing }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || 'Failed to add folder', true);
  showToast('Local folder added');
  await fetchState();
  renderLocalFoldersList();
}

document.getElementById('pickLocalFoldersBtn').addEventListener('click', () => {
  if (window.webkit?.messageHandlers?.figregator) {
    window.webkit.messageHandlers.figregator.postMessage({ action: 'pickLocalFolders' });
  } else {
    showToast('Paste folder paths above (one per line)');
  }
});

window.onFigregatorFoldersPicked = async (payload) => {
  const paths = payload?.paths || [];
  if (paths.length === 0) return;
  const res = await fetch('/api/local-folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folderPaths: paths }),
  });
  if (res.ok) {
    showToast(`Added ${paths.length} folder(s)`);
    await fetchState();
    renderLocalFoldersList();
  }
};

els.localFolderForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  await addLocalFolder(els.localFolderInput.value, false);
  els.localFolderInput.value = '';
});
document.getElementById('addDefaultBackupFolderBtn').addEventListener('click', () => addLocalFolder('~/Documents/Figma Backups', true));
document.getElementById('addDownloadsFolderBtn').addEventListener('click', () => addLocalFolder('~/Downloads', false));
els.localFoldersList.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-remove-local-folder]');
  if (!btn) return;
  await fetch('/api/local-folders', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ folderPath: btn.getAttribute('data-remove-local-folder') }),
  });
  await fetchState();
  renderLocalFoldersList();
});

// Nav & Accounts
els.navFilesBtn.addEventListener('click', () => {
  state.activeTab = 'files';
  state.selectedAccountId = 'all';
  state.selectedFolderId = 'all';
  render();
});
async function refreshCommentsLive() {
  if (state.commentsLoading) return;
  state.commentsLoading = true;
  if (state.activeTab === 'comments') renderCommentsInbox();
  const act = beginActivity('Checking Figma for new comments...');
  try {
    const res = await fetch('/api/comments/refresh', { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      state.commentsCache = data.comments || [];
      if (Array.isArray(data.notifications)) {
        state.notifications = data.notifications;
        dispatchMacNotifications(state.notifications);
        renderNotifications();
      }
      renderAccounts();
    }
  } catch {
    // Ignore transient fetch errors
  } finally {
    endActivity(act);
    state.commentsLoading = false;
    if (state.activeTab === 'comments') renderCommentsInbox();
  }
}

els.navCommentsBtn.addEventListener('click', () => {
  state.activeTab = 'comments';
  render();
  refreshCommentsLive();
});
els.navLocalBtn.addEventListener('click', () => {
  state.activeTab = 'files';
  state.selectedAccountId = 'local';
  state.selectedFolderId = 'all';
  render();
});

els.navExternalBtn?.addEventListener('click', () => {
  state.activeTab = 'files';
  state.selectedAccountId = 'external';
  state.selectedFolderId = 'all';
  render();
});

document.getElementById('openAddExternalInlineBtn')?.addEventListener('click', () => {
  openModal('addExternalModal');
  setTimeout(() => document.getElementById('externalUrlInput')?.focus(), 50);
});

// External File Form
document.getElementById('addExternalForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = document.getElementById('externalUrlInput').value.trim();
  const fileName = document.getElementById('externalFileNameInput')?.value.trim() || '';
  const ownerName = document.getElementById('externalOwnerNameInput').value.trim();
  const ownerEmail = document.getElementById('externalOwnerEmailInput').value.trim();
  const btn = document.getElementById('saveExternalBtn');
  btn.disabled = true;
  btn.textContent = 'Adding...';
  try {
    const res = await fetch('/api/external-files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, fileName, ownerName, ownerEmail }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to add external file');
    document.getElementById('addExternalForm').reset();
    closeModal('addExternalModal');
    state.activeTab = 'files';
    state.selectedAccountId = 'external';
    state.selectedFolderId = 'all';
    showToast(`Added "${data.externalFile.name}"`);
    await fetchState();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Add External File';
  }
});

// File Note Modal & Form
let activeNoteFileId = null;
function openFileNoteModal(fileId, fileName, currentNote) {
  activeNoteFileId = fileId;
  document.getElementById('fileNoteTitle').textContent = fileName ? `Note · ${fileName}` : 'File Note';
  document.getElementById('fileNoteInput').value = currentNote || '';
  openModal('fileNoteModal');
  setTimeout(() => document.getElementById('fileNoteInput')?.focus(), 50);
}

async function saveFileNote(noteText) {
  if (!activeNoteFileId) return;
  const res = await fetch('/api/files/note', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileId: activeNoteFileId, note: noteText }),
  });
  if (!res.ok) {
    showToast('Failed to save note', true);
    return;
  }
  closeModal('fileNoteModal');
  showToast(noteText.trim() ? 'Note saved' : 'Note cleared');
  await fetchState();
}

document.getElementById('fileNoteForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  await saveFileNote(document.getElementById('fileNoteInput').value);
});

document.getElementById('clearFileNoteBtn')?.addEventListener('click', async () => {
  await saveFileNote('');
});

async function togglePinFile(fileId) {
  const res = await fetch('/api/files/pin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileId }),
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || 'Failed to update pin', true);
  showToast(data.pinned ? 'Pinned to sidebar' : 'Unpinned');
  await fetchState();
}

document.getElementById('pinnedList')?.addEventListener('click', async (e) => {
  const unpinBtn = e.target.closest('[data-unpin-sidebar]');
  if (unpinBtn) {
    e.stopPropagation();
    await togglePinFile(unpinBtn.getAttribute('data-unpin-sidebar'));
    return;
  }
  const localItem = e.target.closest('[data-open-local]');
  if (localItem) {
    openLocalFig(localItem.getAttribute('data-open-local'), localItem.getAttribute('data-open-name'));
    return;
  }
  const keyItem = e.target.closest('[data-open-key]');
  if (keyItem) {
    openInFigmaMac(
      keyItem.getAttribute('data-open-key'),
      keyItem.getAttribute('data-open-name'),
      keyItem.getAttribute('data-account-id')
    );
  }
});

// Custom Right-Click Context Menu for Cards, Rows & Pinned Sidebar Items
const cardContextMenu = document.getElementById('cardContextMenu');
function closeCardContextMenu() {
  cardContextMenu?.classList.add('hidden');
}

document.addEventListener('click', (e) => {
  if (cardContextMenu && !cardContextMenu.contains(e.target)) closeCardContextMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeCardContextMenu();
});

function openFileContextMenu(e, targetEl) {
  if (!targetEl || !cardContextMenu) return;
  e.preventDefault();
  e.stopPropagation();

  const localPath = targetEl.getAttribute('data-open-local');
  const key = targetEl.getAttribute('data-open-key');
  const accountId = targetEl.getAttribute('data-account-id') || '';
  const fileObj = localPath
    ? state.files.find((f) => f.isLocal && f.localPath === localPath)
    : state.files.find((f) => f.key === key && (!accountId || f.accountId === accountId));
  if (!fileObj) return;

  const idForPinNote = fileObj.isLocal ? fileObj.localPath : fileObj.key;
  const items = [];

  if (fileObj.isLocal) {
    items.push(`<button class="context-menu-item" data-ctx-act="open-local">Open .fig in Figma</button>`);
    items.push(`<button class="context-menu-item" data-ctx-act="finder">Show in Finder</button>`);
  } else {
    items.push(`<button class="context-menu-item" data-ctx-act="open-figma">Open in Figma ↗</button>`);
    items.push(`<button class="context-menu-item" data-ctx-act="browser">Open in Browser</button>`);
    items.push(`<button class="context-menu-item" data-ctx-act="copy">Copy Figma Link</button>`);
    items.push(`<button class="context-menu-item" data-ctx-act="download">Download .fig</button>`);
    items.push(`<button class="context-menu-item" data-ctx-act="details">File Details</button>`);
  }
  items.push(`<button class="context-menu-item" data-ctx-act="pin">${fileObj.isPinned ? 'Unpin from Sidebar' : 'Pin to Sidebar'}</button>`);
  items.push(`<button class="context-menu-item" data-ctx-act="note">${fileObj.note ? 'Edit Note' : 'Add Note'}</button>`);
  items.push(`<button class="context-menu-item" data-ctx-act="folder">Add to Folder</button>`);
  if (fileObj.isExternal) {
    items.push(`<button class="context-menu-item danger" data-ctx-act="remove-external">Remove External File</button>`);
  } else if (fileObj.source === 'pinned') {
    items.push(`<button class="context-menu-item danger" data-ctx-act="remove-pinned">Remove File</button>`);
  }

  cardContextMenu.innerHTML = items.join('');
  cardContextMenu.classList.remove('hidden');

  const x = Math.min(e.clientX, window.innerWidth - 205);
  const y = Math.min(e.clientY, window.innerHeight - 310);
  cardContextMenu.style.left = `${x}px`;
  cardContextMenu.style.top = `${y}px`;

  cardContextMenu.onclick = async (ev) => {
    const btn = ev.target.closest('[data-ctx-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-ctx-act');
    closeCardContextMenu();

    if (act === 'open-local') openLocalFig(fileObj.localPath, fileObj.name);
    else if (act === 'finder') {
      await fetch('/api/reveal-local-fig', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ localPath: fileObj.localPath }) });
    } else if (act === 'open-figma') openInFigmaMac(fileObj.key, fileObj.name, fileObj.accountId);
    else if (act === 'browser') window.open(`https://www.figma.com/design/${encodeURIComponent(fileObj.key)}`, '_blank', 'noopener,noreferrer');
    else if (act === 'copy') {
      await navigator.clipboard.writeText(`https://www.figma.com/design/${fileObj.key}`);
      showToast('Figma link copied');
    } else if (act === 'download') triggerDownloadLocalFig(fileObj.key, fileObj.name, fileObj.accountId);
    else if (act === 'details') openFileDetailsModal(fileObj.key, fileObj.accountId, fileObj.name);
    else if (act === 'pin') await togglePinFile(idForPinNote);
    else if (act === 'note') openFileNoteModal(idForPinNote, fileObj.name, fileObj.note || '');
    else if (act === 'folder') openAssignFolderModal(fileObj.key, fileObj.name);
    else if (act === 'remove-external') {
      await fetch(`/api/external-files/${encodeURIComponent(fileObj.key)}`, { method: 'DELETE' });
      showToast('External file removed');
      await fetchState();
    } else if (act === 'remove-pinned') {
      await fetch(`/api/accounts/${encodeURIComponent(fileObj.accountId)}/sources`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'file', id: fileObj.key }),
      });
      showToast('File removed');
      await fetchState();
    }
  };
}

els.filesContainer.addEventListener('contextmenu', (e) => {
  openFileContextMenu(e, e.target.closest('.file-card, .file-row'));
});

document.getElementById('pinnedList')?.addEventListener('contextmenu', (e) => {
  openFileContextMenu(e, e.target.closest('.pinned-nav-item'));
});

function closeAccountsPopover() {
  els.accountsPopover?.classList.add('hidden');
  els.accountsTriggerBtn?.classList.remove('open');
}

els.accountsTriggerBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  const isHidden = els.accountsPopover.classList.contains('hidden');
  els.accountsPopover.classList.toggle('hidden', !isHidden);
  els.accountsTriggerBtn.classList.toggle('open', isHidden);
});

document.addEventListener('click', (e) => {
  if (els.accountsDock && !els.accountsDock.contains(e.target)) {
    closeAccountsPopover();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeAccountsPopover();
});

els.accountsList.addEventListener('click', async (e) => {
  const manageBtn = e.target.closest('[data-manage-sources]');
  if (manageBtn) {
    e.stopPropagation();
    closeAccountsPopover();
    openSourcesModal(manageBtn.getAttribute('data-manage-sources'));
    return;
  }
  const removeBtn = e.target.closest('[data-remove-account]');
  if (removeBtn) {
    e.stopPropagation();
    const id = removeBtn.getAttribute('data-remove-account');
    if (removeBtn.dataset.armed !== '1') {
      removeBtn.dataset.armed = '1';
      removeBtn.textContent = '?';
      setTimeout(() => { if (removeBtn.isConnected) { removeBtn.dataset.armed = '0'; removeBtn.textContent = '✕'; } }, 2500);
      return;
    }
    await fetch(`/api/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (state.selectedAccountId === id) state.selectedAccountId = 'all';
    showToast('Account removed');
    await fetchState();
    return;
  }
  const card = e.target.closest('[data-select-account]');
  if (card) {
    state.selectedAccountId = card.getAttribute('data-select-account');
    state.selectedFolderId = 'all';
    closeAccountsPopover();
    render();
  }
});

// Comments click -> jump to node in Figma Mac app
els.commentsContainer.addEventListener('click', (e) => {
  const card = e.target.closest('[data-comment-key]');
  if (!card) return;
  openInFigmaMac(
    card.getAttribute('data-comment-key'),
    card.getAttribute('data-comment-file'),
    card.getAttribute('data-comment-acc'),
    card.getAttribute('data-comment-node')
  );
});

// Files grid/list clicks
els.filesContainer.addEventListener('click', async (e) => {
  const rowMenuBtn = e.target.closest('[data-row-menu]');
  if (rowMenuBtn) {
    e.stopPropagation();
    const key = rowMenuBtn.getAttribute('data-row-menu');
    const accId = rowMenuBtn.getAttribute('data-account-id') || '';
    const f = state.files.find((x) => x.key === key && (!accId || x.accountId === accId));
    if (!f) return;

    const menu = els.rowActionMenu;
    if (f.isLocal) {
      menu.innerHTML = `
        <button type="button" class="context-menu-item" data-rm-open-local="${escapeHtml(f.localPath)}" data-rm-name="${escapeHtml(f.name)}">Open .fig in Figma</button>
        <button type="button" class="context-menu-item" data-rm-folder="${escapeHtml(f.key)}" data-rm-name="${escapeHtml(f.name)}">Add to Folder</button>
        <button type="button" class="context-menu-item" data-rm-finder="${escapeHtml(f.localPath)}">Show in Finder</button>
      `;
    } else {
      const delItem =
        f.source === 'pinned'
          ? `<button type="button" class="context-menu-item danger" data-rm-remove="${escapeHtml(f.key)}" data-rm-acc="${escapeHtml(f.accountId)}">Remove</button>`
          : '';
      menu.innerHTML = `
        <button type="button" class="context-menu-item" data-rm-open="${escapeHtml(f.key)}" data-rm-acc="${escapeHtml(f.accountId)}" data-rm-name="${escapeHtml(f.name)}">Open in Figma</button>
        <button type="button" class="context-menu-item" data-rm-details="${escapeHtml(f.key)}" data-rm-acc="${escapeHtml(f.accountId)}" data-rm-name="${escapeHtml(f.name)}">Details</button>
        <button type="button" class="context-menu-item" data-rm-dl-fig="${escapeHtml(f.key)}" data-rm-acc="${escapeHtml(f.accountId)}" data-rm-name="${escapeHtml(f.name)}">Download Local .fig</button>
        <button type="button" class="context-menu-item" data-rm-folder="${escapeHtml(f.key)}" data-rm-name="${escapeHtml(f.name)}">Add to Folder</button>
        <button type="button" class="context-menu-item" data-rm-copy="https://www.figma.com/design/${escapeHtml(f.key)}">Copy Link</button>
        <a class="context-menu-item" href="https://www.figma.com/design/${escapeHtml(f.key)}" target="_blank" rel="noreferrer">Open in Browser</a>
        ${delItem}
      `;
    }
    const rect = rowMenuBtn.getBoundingClientRect();
    menu.style.left = `${Math.min(rect.right - 185, window.innerWidth - 200)}px`;
    menu.style.top = `${Math.min(rect.bottom + 6, window.innerHeight - 220)}px`;
    menu.classList.remove('hidden');
    return;
  }
  const jumpAccBtn = e.target.closest('[data-jump-account]');
  if (jumpAccBtn) {
    e.stopPropagation();
    state.activeTab = 'files';
    state.selectedAccountId = jumpAccBtn.getAttribute('data-jump-account');
    state.selectedFolderId = 'all';
    state.searchQuery = '';
    els.searchInput.value = '';
    render();
    return;
  }
  const jumpFolderBtn = e.target.closest('[data-jump-folder]');
  if (jumpFolderBtn) {
    e.stopPropagation();
    state.activeTab = 'files';
    state.selectedFolderId = jumpFolderBtn.getAttribute('data-jump-folder');
    state.selectedAccountId = 'all';
    state.searchQuery = '';
    els.searchInput.value = '';
    render();
    return;
  }
  const assignFolderBtn = e.target.closest('[data-assign-folder]');
  if (assignFolderBtn) {
    e.stopPropagation();
    openAssignFolderModal(assignFolderBtn.getAttribute('data-assign-folder'), assignFolderBtn.getAttribute('data-file-name'));
    return;
  }
  const copyBtn = e.target.closest('[data-copy-link]');
  if (copyBtn) {
    e.stopPropagation();
    await navigator.clipboard.writeText(copyBtn.getAttribute('data-copy-link'));
    showToast('Figma link copied');
    return;
  }
  const pinBtn = e.target.closest('[data-pin-file]');
  if (pinBtn) {
    e.stopPropagation();
    await togglePinFile(pinBtn.getAttribute('data-pin-file'));
    return;
  }
  const commentBubble = e.target.closest('[data-open-file-comments]');
  if (commentBubble) {
    e.stopPropagation();
    state.activeTab = 'comments';
    state.selectedAccountId = 'all';
    state.selectedFolderId = 'all';
    render();
    return;
  }
  const editNoteBtn = e.target.closest('[data-edit-note]');
  if (editNoteBtn) {
    e.stopPropagation();
    openFileNoteModal(
      editNoteBtn.getAttribute('data-edit-note'),
      editNoteBtn.getAttribute('data-file-name'),
      editNoteBtn.getAttribute('data-note')
    );
    return;
  }
  const removeExternalBtn = e.target.closest('[data-remove-external]');
  if (removeExternalBtn) {
    e.stopPropagation();
    if (removeExternalBtn.dataset.armed !== '1') {
      removeExternalBtn.dataset.armed = '1';
      removeExternalBtn.style.color = '#fca5a5';
      setTimeout(() => { if (removeExternalBtn.isConnected) { removeExternalBtn.dataset.armed = '0'; removeExternalBtn.style.color = ''; } }, 2500);
      return;
    }
    await fetch(`/api/external-files/${encodeURIComponent(removeExternalBtn.getAttribute('data-remove-external'))}`, {
      method: 'DELETE',
    });
    showToast('External file removed');
    await fetchState();
    return;
  }
  const removeFileBtn = e.target.closest('[data-remove-file]');
  if (removeFileBtn) {
    e.stopPropagation();
    if (removeFileBtn.dataset.armed !== '1') {
      removeFileBtn.dataset.armed = '1';
      removeFileBtn.style.color = '#fca5a5';
      setTimeout(() => { if (removeFileBtn.isConnected) { removeFileBtn.dataset.armed = '0'; removeFileBtn.style.color = ''; } }, 2500);
      return;
    }
    await fetch(`/api/accounts/${encodeURIComponent(removeFileBtn.getAttribute('data-account-id'))}/sources`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'file', id: removeFileBtn.getAttribute('data-remove-file') }),
    });
    showToast('File removed');
    await fetchState();
    return;
  }
  const revealLocalBtn = e.target.closest('[data-reveal-local]');
  if (revealLocalBtn) {
    e.stopPropagation();
    await fetch('/api/reveal-local-fig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPath: revealLocalBtn.getAttribute('data-reveal-local') }),
    });
    return;
  }
  const dlFigBtn = e.target.closest('[data-download-fig]');
  if (dlFigBtn) {
    e.stopPropagation();
    triggerDownloadLocalFig(
      dlFigBtn.getAttribute('data-download-fig'),
      dlFigBtn.getAttribute('data-file-name'),
      dlFigBtn.getAttribute('data-account-id')
    );
    return;
  }

  const inspectBtn = e.target.closest('[data-inspect-file]');
  if (inspectBtn) {
    e.stopPropagation();
    openFileDetailsModal(
      inspectBtn.getAttribute('data-inspect-file'),
      inspectBtn.getAttribute('data-account-id'),
      inspectBtn.getAttribute('data-file-name')
    );
    return;
  }
  const localTarget = e.target.closest('[data-open-local]');
  if (localTarget) {
    openLocalFig(localTarget.getAttribute('data-open-local'), localTarget.getAttribute('data-open-name'));
    return;
  }
  const target = e.target.closest('[data-open-key]');
  if (!target) return;
  openInFigmaMac(
    target.getAttribute('data-open-key'),
    target.getAttribute('data-open-name'),
    target.getAttribute('data-account-id'),
    target.getAttribute('data-open-node') || ''
  );
});

els.searchInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  state.aiSearchKeys = null;
  document.getElementById('aiSearchBtn').classList.remove('active');
  renderFiles();
});

els.clearSearchBtn.addEventListener('click', () => {
  state.searchQuery = '';
  state.aiSearchKeys = null;
  document.getElementById('aiSearchBtn').classList.remove('active');
  els.searchInput.value = '';
  render();
});

// Theme & Hide Previews Toggles (inside Settings → General)
function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  els.toggleThemeBtn.textContent = state.theme === 'light' ? 'Light Mode' : 'Dark Mode';
}

function applyThumbnailsToggle() {
  els.toggleImagesBtn.textContent = state.hideThumbnails ? 'Previews: Off' : 'Previews: On';
}

applyTheme();
applyThumbnailsToggle();

els.toggleThemeBtn.addEventListener('click', () => {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  localStorage.setItem('figregator_theme', state.theme);
  applyTheme();
});

els.toggleImagesBtn.addEventListener('click', () => {
  state.hideThumbnails = !state.hideThumbnails;
  localStorage.setItem('figregator_hide_thumbs', state.hideThumbnails ? '1' : '0');
  applyThumbnailsToggle();
  const thumbs = els.filesContainer.querySelectorAll('.file-thumb');
  if (thumbs.length > 0 && state.viewMode === 'grid') {
    thumbs.forEach((t) => t.classList.toggle('thumb-collapsed', state.hideThumbnails));
    if (!state.hideThumbnails) {
      setTimeout(() => renderFiles(), 260);
    }
  } else {
    renderFiles();
  }
});

// List View 3-dots Action Menu
els.rowActionMenu.addEventListener('click', async (e) => {
  const item = e.target.closest('button, a');
  if (!item) return;
  els.rowActionMenu.classList.add('hidden');

  if (item.hasAttribute('data-rm-open-local')) {
    openLocalFig(item.getAttribute('data-rm-open-local'), item.getAttribute('data-rm-name'));
  } else if (item.hasAttribute('data-rm-finder')) {
    await fetch('/api/reveal-local-fig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPath: item.getAttribute('data-rm-finder') }),
    });
  } else if (item.hasAttribute('data-rm-open')) {
    openInFigmaMac(item.getAttribute('data-rm-open'), item.getAttribute('data-rm-name'), item.getAttribute('data-rm-acc'));
  } else if (item.hasAttribute('data-rm-details')) {
    openFileDetailsModal(item.getAttribute('data-rm-details'), item.getAttribute('data-rm-acc'), item.getAttribute('data-rm-name'));
  } else if (item.hasAttribute('data-rm-dl-fig')) {
    triggerDownloadLocalFig(item.getAttribute('data-rm-dl-fig'), item.getAttribute('data-rm-name'), item.getAttribute('data-rm-acc'));
  } else if (item.hasAttribute('data-rm-folder')) {
    openAssignFolderModal(item.getAttribute('data-rm-folder'), item.getAttribute('data-rm-name'));
  } else if (item.hasAttribute('data-rm-copy')) {
    await navigator.clipboard.writeText(item.getAttribute('data-rm-copy'));
    showToast('Figma link copied');
  } else if (item.hasAttribute('data-rm-remove')) {
    await fetch(`/api/accounts/${encodeURIComponent(item.getAttribute('data-rm-acc'))}/sources`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'file', id: item.getAttribute('data-rm-remove') }),
    });
    showToast('File removed');
    await fetchState();
  }
});

// Sort & View Controls inside Settings -> General
els.settingsSortSelect?.addEventListener('change', (e) => {
  state.sortBy = e.target.value;
  state.selectedProject = 'all';
  renderProjectFilter();
  renderFiles();
});

els.gridViewBtn.addEventListener('click', () => {
  state.viewMode = 'grid';
  els.gridViewBtn.classList.add('active');
  els.listViewBtn.classList.remove('active');
  renderFiles();
});
els.listViewBtn.addEventListener('click', () => {
  state.viewMode = 'list';
  els.listViewBtn.classList.add('active');
  els.gridViewBtn.classList.remove('active');
  renderFiles();
});

els.syncAllBtn.addEventListener('click', async () => {
  els.syncIcon.classList.add('spin');
  els.syncAllBtn.disabled = true;
  const act = beginActivity('Syncing Figma accounts, comments & notifications...');
  try {
    await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    showToast('Synced all accounts');
    await fetchState();
  } finally {
    endActivity(act);
    els.syncIcon.classList.remove('spin');
    els.syncAllBtn.disabled = false;
  }
});

els.quickAddForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('quickAddSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'Detecting...';
  const act = beginActivity('Detecting owner & importing Figma links...');
  try {
    const res = await fetch('/api/sources/auto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: els.quickAddInput.value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to detect account');

    const rows = (data.results || []).map((r) => {
      if (r.status === 'added') return `<div class="source-item"><div><span class="source-badge">${escapeHtml(r.type)}</span> <strong>${escapeHtml(r.name || r.id)}</strong></div><span style="color:var(--success)">→ ${escapeHtml(r.accountHandle)}</span></div>`;
      if (r.status === 'already_exists') return `<div class="source-item"><div><span class="source-badge">${escapeHtml(r.type)}</span> ${escapeHtml(r.id)}</div><span style="color:var(--text-muted)">Already in ${escapeHtml(r.accountHandle)}</span></div>`;
      return `<div class="source-item"><div><span class="source-badge">${escapeHtml(r.type)}</span> ${escapeHtml(r.id)}</div><span style="color:var(--danger)">No access</span></div>`;
    });
    els.quickAddResults.innerHTML = rows.join('');
    els.quickAddResults.classList.remove('hidden');
    const addedCount = (data.results || []).filter((r) => r.status === 'added').length;
    if (addedCount > 0) {
      els.quickAddInput.value = '';
      showToast(`Added ${addedCount} source(s)`);
    }
    await fetchState();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    endActivity(act);
    btn.disabled = false;
    btn.textContent = 'Detect & Import';
  }
});

els.patForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = document.getElementById('patSubmitBtn');
  submitBtn.disabled = true;
  submitBtn.textContent = 'Connecting...';
  try {
    const res = await fetch('/api/accounts/pat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: els.patInput.value, teamInput: els.patTeamInput.value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to connect');
    els.patInput.value = '';
    els.patTeamInput.value = '';
    closeModal('addAccountModal');
    showToast(`Connected ${data.account.handle}`);
    await fetchState();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Connect';
  }
});

els.autoDiscoverBtn?.addEventListener('click', () => {
  if (!state.activeSourceAccountId) return;
  window.webkit?.messageHandlers?.figregator?.postMessage({ action: 'discover', accountId: state.activeSourceAccountId });
});

window.onFigregatorDiscoverComplete = async (msg) => {
  showToast(msg || 'Discovered and synced Figma sources');
  await fetchState();
  if (state.activeSourceAccountId) {
    const updatedAcc = state.accounts.find((a) => a.id === state.activeSourceAccountId);
    if (updatedAcc) renderAccountSources(updatedAcc);
  }
};

window.onFigregatorClipboard = (payload) => {
  const url = payload?.url;
  if (!url) return;
  // Ignore if already tracked
  const alreadyTracked = state.files.some((f) => f.key && url.includes(f.key));
  if (alreadyTracked) return;
  state.clipboardUrl = url;
  renderSmartBanners();
};

els.addSourceForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('addSourceSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'Syncing...';
  try {
    const res = await fetch(`/api/accounts/${encodeURIComponent(state.activeSourceAccountId)}/sources/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: els.sourceInput.value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to add sources');
    els.sourceInput.value = '';
    showToast(`Imported ${data.discovered} source(s) · ${data.fileCount} files`);
    await fetchState();
    const updatedAcc = state.accounts.find((a) => a.id === state.activeSourceAccountId);
    if (updatedAcc) renderAccountSources(updatedAcc);
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Import';
  }
});

els.accountSourcesList.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-delete-source-type]');
  if (!btn) return;
  await fetch(`/api/accounts/${encodeURIComponent(state.activeSourceAccountId)}/sources`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: btn.getAttribute('data-delete-source-type'), id: btn.getAttribute('data-delete-source-id') }),
  });
  await fetchState();
  const updatedAcc = state.accounts.find((a) => a.id === state.activeSourceAccountId);
  if (updatedAcc) renderAccountSources(updatedAcc);
});

els.oauthSettingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await fetch('/api/settings/oauth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId: els.oauthClientIdInput.value, clientSecret: els.oauthClientSecretInput.value }),
  });
  if (res.ok) {
    showToast('OAuth settings saved');
    await fetchState();
  }
});

function triggerDownloadLocalFig(key, name, accountId) {
  const acc = state.accounts.find((a) => a.id === accountId);
  if (window.webkit?.messageHandlers?.figregator) {
    window.webkit.messageHandlers.figregator.postMessage({
      action: 'downloadLocalFig',
      key,
      name: name || key,
      accountId: accountId || '',
      accountHandle: acc?.handle || '',
      accountEmail: acc?.email || '',
    });
  } else {
    window.open(`https://www.figma.com/design/${key}`, '_blank');
    showToast('Open in browser and click File → Save local copy...');
  }
}

let activeDownloadActivity = null;
window.onFigregatorDownloadProgress = (p) => {
  const banner = els.downloadProgressBanner;
  if (!p || !p.active) {
    banner.classList.add('hidden');
    if (activeDownloadActivity) {
      endActivity(activeDownloadActivity);
      activeDownloadActivity = null;
    }
    return;
  }
  if (!activeDownloadActivity) {
    activeDownloadActivity = beginActivity(`Downloading ${p.name || 'local .fig'}...`);
  }
  const doneStr = formatBytes(p.completedBytes || 0);
  const totalStr = p.totalBytes > 0 ? ` / ${formatBytes(p.totalBytes)}` : '';
  const pct = p.totalBytes > 0 ? Math.min(100, Math.round((p.fraction || 0) * 100)) : null;
  const elapsed = Math.round(p.elapsedSeconds || 0);
  let etaStr = `${elapsed}s elapsed`;
  if (pct && pct > 2 && p.totalBytes > p.completedBytes && elapsed > 0) {
    const rate = p.completedBytes / elapsed;
    const remSec = Math.max(1, Math.round((p.totalBytes - p.completedBytes) / rate));
    etaStr = `${elapsed}s elapsed · ~${remSec}s left`;
  }
  banner.classList.remove('hidden');
  banner.innerHTML = `
    <div class="download-progress-top">
      <span>Downloading <strong>${escapeHtml(p.name || 'Figma file')}</strong></span>
      <span style="color:var(--text-muted);font-size:12px;">${doneStr}${totalStr}${pct !== null ? ` (${pct}%)` : ''} · ${etaStr}</span>
    </div>
    <div class="download-progress-track">
      <div class="download-progress-fill" style="width:${pct !== null ? pct : 35}%;"></div>
    </div>
  `;
};

window.onFigregatorLocalSaved = async (fileName) => {
  showToast(`Saved local .fig for "${fileName}"`);
  await fetchState();
  if (state.detailsTarget && !els.fileDetailsModal.classList.contains('hidden')) {
    const updated = state.files.find(
      (f) => f.key === state.detailsTarget.key && f.accountId === state.detailsTarget.accountId
    );
    if (updated) renderFileDetailsBody(updated, false);
  }
};

function formatLagDuration(ms) {
  const mins = Math.max(1, Math.floor(ms / 60000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 24) return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `${days}d ${remHrs}h` : `${days}d`;
}

// File Details Modal
function formatFullDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

function renderFileDetailsBody(file, loading = false) {
  if (loading) {
    els.fileDetailsBody.innerHTML = `<div class="hint" style="padding: 18px 0; text-align: center;">Loading project details...</div>`;
    return;
  }
  const ins = file?.insights || {};
  const acc = state.accounts.find((a) => a.id === file?.accountId);
  const createdStr = ins.createdAt ? formatFullDate(ins.createdAt) : 'Not exposed by Figma API';
  const modifiedStr = formatFullDate(ins.lastModified || file?.lastModified);
  const versionStr = ins.latestVersionLabel
    ? `${ins.latestVersionLabel} (${ins.versionCount} saved)`
    : ins.versionCount
      ? `${ins.versionCount} saved${ins.fileVersion ? ` · #${ins.fileVersion}` : ''}`
      : ins.fileVersion
        ? `#${ins.fileVersion}`
        : '—';
  const hoursStr = ins.estimatedHours > 0 ? `~${ins.estimatedHours} hrs` : ins.inspectedAt ? 'No timestamps' : 'Click Refresh';

  const people = Array.isArray(ins.people) && ins.people.length > 0
    ? ins.people
    : acc
      ? [{ id: acc.id, handle: acc.handle, imgUrl: acc.imgUrl, email: acc.email || '', roles: ['Account'] }]
      : [];

  const peopleHtml = people
    .map((p) => {
      const avatar = p.imgUrl
        ? `<img class="avatar" src="${escapeHtml(p.imgUrl)}" alt="" />`
        : `<div class="avatar">${escapeHtml((p.handle || 'F')[0].toUpperCase())}</div>`;
      return `
        <div class="person-row">
          <div class="person-meta">
            ${avatar}
            <div>
              <div style="font-weight:600;">${escapeHtml(p.handle)}</div>
              <div class="person-email">${p.email ? escapeHtml(p.email) : 'Email hidden by Figma API'}</div>
            </div>
          </div>
          <span class="source-badge" style="margin:0;">${escapeHtml((p.roles || []).join(' · '))}</span>
        </div>
      `;
    })
    .join('');

  // Local .fig Sync Status
  let localSyncHtml = '';
  if (file && !file.isLocal) {
    const lc = file.localCopy;
    const hasLocal = Boolean(lc && file.localCopyExists !== false);
    if (!hasLocal) {
      localSyncHtml = `
        <div class="detail-box" style="grid-column: 1 / -1; display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:14px;">
          <div>
            <div class="detail-label">Local .fig Copy</div>
            <div class="detail-value" style="color:var(--text-muted); font-weight:500;">Not downloaded locally yet</div>
          </div>
          <button type="button" class="btn btn-primary" id="detailsDownloadFigBtn">Download .fig</button>
        </div>
      `;
    } else {
      const remoteTime = new Date(ins.lastModified || file.lastModified || 0).getTime();
      const localSyncedTime = new Date(lc.syncedRemoteModified || 0).getTime();
      const behindMs = remoteTime - localSyncedTime;
      const isSynced = behindMs <= 60_000;
      const statusBadge = isSynced
        ? `<span class="triage-pill note" style="background:rgba(34,197,94,0.18);color:#86efac;">Synced ✓</span>`
        : `<span class="triage-pill urgent">Behind by ${escapeHtml(formatLagDuration(behindMs))}</span>`;
      localSyncHtml = `
        <div class="detail-box" style="grid-column: 1 / -1; display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:14px;">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <span class="detail-label" style="margin:0;">Local .fig Copy</span>
              ${statusBadge}
            </div>
            <div class="detail-value" style="font-size:12px;font-weight:500;color:var(--text-muted);">
              Saved ${formatRelativeTime(lc.savedAt)} · ${formatBytes(lc.sizeBytes)}
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button type="button" class="mini-btn" id="detailsOpenLocalBtn">Open</button>
            <button type="button" class="btn btn-secondary" style="padding:5px 10px;font-size:11.5px;" id="detailsSyncFigBtn">${isSynced ? 'Re-Sync' : 'Sync .fig'}</button>
          </div>
        </div>
      `;
    }
  }

  els.fileDetailsBody.innerHTML = `
    <div class="details-grid">
      <div class="detail-box"><div class="detail-label">Created</div><div class="detail-value">${escapeHtml(createdStr)}</div></div>
      <div class="detail-box"><div class="detail-label">Last Modified</div><div class="detail-value">${escapeHtml(modifiedStr)}</div></div>
      <div class="detail-box"><div class="detail-label">Version</div><div class="detail-value">${escapeHtml(versionStr)}</div></div>
      <div class="detail-box"><div class="detail-label">Work Time</div><div class="detail-value">${escapeHtml(hoursStr)}</div></div>
      ${localSyncHtml}
    </div>
    <div class="sidebar-label" style="padding:0 0 6px;">People (${people.length})</div>
    <div class="people-list">${peopleHtml || '<div class="hint">No people info.</div>'}</div>
  `;

  document.getElementById('detailsDownloadFigBtn')?.addEventListener('click', () => {
    triggerDownloadLocalFig(file.key, file.name, file.accountId);
  });
  document.getElementById('detailsSyncFigBtn')?.addEventListener('click', () => {
    triggerDownloadLocalFig(file.key, file.name, file.accountId);
  });
  document.getElementById('detailsOpenLocalBtn')?.addEventListener('click', () => {
    if (file.localCopy?.path) openLocalFig(file.localCopy.path, file.name);
  });
}

async function refreshFileDetails(key, accountId) {
  const file = state.files.find((f) => f.key === key && f.accountId === accountId);
  renderFileDetailsBody(file, true);
  els.refreshFileDetailsBtn.disabled = true;
  const act = beginActivity(`Loading details for ${file?.name || 'file'}...`);
  try {
    const res = await fetch(`/api/files/${encodeURIComponent(key)}/inspect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to fetch details');
    await fetchState();
    const updated = state.files.find((f) => f.key === key && f.accountId === accountId);
    renderFileDetailsBody(updated, false);
  } catch (err) {
    showToast(err.message, true);
    renderFileDetailsBody(file, false);
  } finally {
    endActivity(act);
    els.refreshFileDetailsBtn.disabled = false;
  }
}

function openFileDetailsModal(key, accountId, fileName) {
  state.detailsTarget = { key, accountId, fileName };
  els.detailsFileName.textContent = fileName || 'File Details';
  const file = state.files.find((f) => f.key === key && f.accountId === accountId);
  openModal('fileDetailsModal');
  if (file?.insights) renderFileDetailsBody(file, false);
  else refreshFileDetails(key, accountId);
}

els.refreshFileDetailsBtn.addEventListener('click', () => {
  if (state.detailsTarget) refreshFileDetails(state.detailsTarget.key, state.detailsTarget.accountId);
});

// Feedback Tab handlers
document.getElementById('copyDiagnosticsBtn')?.addEventListener('click', async () => {
  const diag = [
    `Figregator v${state.version || '1.2.0'} (BETA)`,
    `Accounts: ${state.accounts.length}`,
    `Files: ${state.files.length}`,
    `Folders: ${state.folders.length}`,
    `Theme: ${document.documentElement.getAttribute('data-theme') || 'dark'}`,
  ].join('\n');
  try {
    await navigator.clipboard.writeText(diag);
    showToast('Diagnostics copied');
  } catch {
    showToast('Could not copy diagnostics', true);
  }
});

document.getElementById('feedbackForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const cat = document.getElementById('feedbackCategorySelect')?.value || 'bug';
  const title = document.getElementById('feedbackTitleInput')?.value.trim() || '';
  const body = document.getElementById('feedbackBodyInput')?.value.trim() || '';
  const repo = state.repoUrl || 'https://github.com/arashpush/figregator';
  const fullBody = `${body}\n\n---\n- Figregator: v${state.version || '1.2.0'} [BETA]\n- Category: ${cat}\n- Accounts: ${state.accounts.length}, Files: ${state.files.length}`;
  const url = `${repo}/issues/new?title=${encodeURIComponent(`[${cat.toUpperCase()}] ${title}`)}&body=${encodeURIComponent(fullBody)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
  showToast('Opening GitHub Issues...');
});

// Cmd+K shortcut for search
window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    els.searchInput.focus();
  }
});

// Handle OAuth redirect query params
const params = new URLSearchParams(window.location.search);
if (params.get('connected')) {
  showToast(`Connected ${params.get('connected')} via OAuth`);
  window.history.replaceState({}, '', '/');
} else if (params.get('authError')) {
  showToast(`OAuth error: ${params.get('authError')}`, true);
  window.history.replaceState({}, '', '/');
}

let masonryResizeTimer = null;
window.addEventListener('resize', () => {
  if (state.viewMode !== 'grid' || state.activeTab !== 'files' || state.searchQuery.trim()) return;
  clearTimeout(masonryResizeTimer);
  masonryResizeTimer = setTimeout(() => renderFiles(), 120);
});

document.getElementById('notificationsBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  document.getElementById('notificationsPopover')?.classList.toggle('hidden');
});

document.getElementById('markAllNotifsReadBtn')?.addEventListener('click', async () => {
  const res = await fetch('/api/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const data = await res.json();
  if (res.ok) {
    state.notifications = data.notifications || [];
    renderNotifications();
  }
});

document.getElementById('clearNotifsBtn')?.addEventListener('click', async () => {
  const res = await fetch('/api/notifications/clear', { method: 'POST' });
  const data = await res.json();
  if (res.ok) {
    state.notifications = data.notifications || [];
    renderNotifications();
  }
});

document.getElementById('notificationsList')?.addEventListener('click', async (e) => {
  const item = e.target.closest('[data-notif-id]');
  if (!item) return;
  const id = item.getAttribute('data-notif-id');
  const key = item.getAttribute('data-notif-key');
  const accId = item.getAttribute('data-notif-acc');
  const nodeId = item.getAttribute('data-notif-node');

  await fetch('/api/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  const target = state.notifications.find((n) => n.id === id);
  if (target) target.read = true;
  renderNotifications();
  document.getElementById('notificationsPopover')?.classList.add('hidden');

  if (key) {
    const f = state.files.find((x) => x.key === key);
    openInFigmaMac(key, f?.name || 'Figma File', accId, nodeId || '');
  }
});

document.getElementById('requestNotifPermBtn')?.addEventListener('click', async () => {
  if (state.notifPermission === 'granted') {
    if (window.webkit?.messageHandlers?.figregator) {
      window.webkit.messageHandlers.figregator.postMessage({
        action: 'sendMacNotification',
        title: 'Figregator',
        body: 'macOS notifications are synced and working!',
      });
    } else if ('Notification' in window) {
      new Notification('Figregator', { body: 'Browser notifications are working!' });
    }
    showToast('Test notification sent');
    return;
  }

  if (window.webkit?.messageHandlers?.figregator) {
    window.webkit.messageHandlers.figregator.postMessage({ action: 'requestNotificationPermission' });
  } else if ('Notification' in window) {
    const perm = await Notification.requestPermission();
    state.notifPermission = perm === 'granted' ? 'granted' : perm === 'denied' ? 'denied' : 'not_determined';
    updateNotifPermissionUI();
  }
});

checkNotifPermission();
fetchState();

// Periodically pull updated state (comments, notifications, file updates) every 30s
setInterval(() => {
  if (!document.hidden) fetchState();
}, 30_000);
