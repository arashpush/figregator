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
  navFilesBtn: document.getElementById('navFilesBtn'),
  navCommentsBtn: document.getElementById('navCommentsBtn'),
  navLocalBtn: document.getElementById('navLocalBtn'),
  foldersList: document.getElementById('foldersList'),
  accountsList: document.getElementById('accountsList'),
  searchInput: document.getElementById('searchInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  customFilterWrap: document.getElementById('customFilterWrap'),
  customFilterBtn: document.getElementById('customFilterBtn'),
  customFilterLabel: document.getElementById('customFilterLabel'),
  customFilterMenu: document.getElementById('customFilterMenu'),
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
  state.oauthConfigured = Boolean(data.oauthConfigured);
  state.oauthClientId = data.oauthClientId || '';
  state.aiConfig = data.aiConfig || { provider: 'apple', hasApiKey: false, model: '', customBaseUrl: '' };
  render();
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
    if (activeFolder && !(activeFolder.fileKeys || []).includes(f.key)) return false;
    if (state.selectedAccountId === 'local' && !f.isLocal) return false;
    if (state.selectedAccountId !== 'all' && state.selectedAccountId !== 'local' && f.accountId !== state.selectedAccountId) {
      return false;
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
        (f.accountEmail || '').toLowerCase().includes(q);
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
      const col = escapeHtml(fld.color || '#0d99ff');
      return `
        <div class="folder-nav-item ${isActive ? 'active' : ''}" data-select-folder="${escapeHtml(fld.id)}" data-context-folder="${escapeHtml(fld.id)}">
          <span class="folder-icon-svg" style="color:${col}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" opacity="0.9">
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

function renderAccounts() {
  renderFoldersSidebar();
  const localFilesCount = state.files.filter((f) => f.isLocal).length;
  els.allCount.textContent = String(state.files.length);
  els.commentsCount.textContent = String(state.commentsCache.length);
  els.localCount.textContent = String(localFilesCount);
  els.totalFilesBadge.textContent = `${state.files.length} files · ${state.accounts.length} accounts`;

  els.navFilesBtn.classList.toggle('active', state.activeTab === 'files' && state.selectedAccountId === 'all' && state.selectedFolderId === 'all');
  els.navCommentsBtn.classList.toggle('active', state.activeTab === 'comments');
  els.navLocalBtn.classList.toggle('active', state.activeTab === 'files' && state.selectedAccountId === 'local' && state.selectedFolderId === 'all');

  if (state.accounts.length === 0) {
    els.accountsList.innerHTML = `<div class="hint" style="padding: 8px; font-size: 12px;">No accounts yet.</div>`;
    return;
  }

  els.accountsList.innerHTML = state.accounts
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

  const projects = [...new Set(relevantFiles.map((f) => f.projectName).filter(Boolean))].sort();
  if (state.selectedProject !== 'all' && !projects.includes(state.selectedProject)) {
    state.selectedProject = 'all';
  }

  els.customFilterLabel.textContent =
    state.selectedProject !== 'all'
      ? `Project: ${state.selectedProject}`
      : SORT_LABELS[state.sortBy] || 'Last Used';

  const sortItems = Object.entries(SORT_LABELS)
    .map(([val, label]) => {
      const active = state.selectedProject === 'all' && state.sortBy === val ? 'active' : '';
      return `<button type="button" class="dropdown-item ${active}" data-dd-sort="${val}"><span>${label}</span>${active ? '<span>✓</span>' : ''}</button>`;
    })
    .join('');

  const projItems = [
    `<button type="button" class="dropdown-item ${state.selectedProject === 'all' ? 'active' : ''}" data-dd-project="all"><span>All Projects (${projects.length})</span>${state.selectedProject === 'all' ? '<span>✓</span>' : ''}</button>`,
    ...projects.map((p) => {
      const active = state.selectedProject === p ? 'active' : '';
      return `<button type="button" class="dropdown-item ${active}" data-dd-project="${escapeHtml(p)}"><span>${escapeHtml(p)}</span>${active ? '<span>✓</span>' : ''}</button>`;
    }),
  ].join('');

  els.customFilterMenu.innerHTML = `
    <div class="dropdown-group-label">Sort By</div>
    ${sortItems}
    <div class="dropdown-group-label" style="margin-top:4px;">Projects</div>
    ${projItems}
  `;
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

function renderFiles() {
  els.commentsContainer.classList.add('hidden');
  els.customFilterWrap.classList.remove('hidden');
  els.viewToggleGroup.classList.remove('hidden');
  els.toggleImagesBtn.classList.remove('hidden');

  const filtered = getFilteredFiles();
  els.clearSearchBtn.classList.toggle('hidden', !state.searchQuery);

  if (state.accounts.length === 0 && filtered.length === 0) {
    els.filesContainer.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    els.emptyState.innerHTML = `
      <h3>Connect your Figma accounts</h3>
      <p>Add your personal and work Figma accounts, then paste any Project, Team, or Draft link.</p>
      <button class="btn btn-primary" onclick="openModal('addAccountModal')">+ Add Account</button>
    `;
    return;
  }

  if (filtered.length === 0) {
    els.filesContainer.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    els.emptyState.innerHTML = `
      <h3>No files found</h3>
      <p>Try a different search, clear filters, or add a Figma link with the <strong>+</strong> button above.</p>
    `;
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

  const getFileFolderPills = (fileKey) => {
    const matching = state.folders.filter((fld) => (fld.fileKeys || []).includes(fileKey));
    if (matching.length === 0) return '';
    return `<div class="card-folder-pills">${matching
      .map((fld) => {
        const col = fld.color || '#0d99ff';
        const bg = hexToRgba(col, 0.16);
        const border = hexToRgba(col, 0.3);
        return `<button class="card-folder-pill" data-jump-folder="${escapeHtml(fld.id)}" style="background:${bg};color:${escapeHtml(col)};border:1px solid ${border};">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/></svg>
          <span>${escapeHtml(fld.name)}</span>
        </button>`;
      })
      .join('')}</div>`;
  };

  if (state.viewMode === 'grid') {
    els.filesContainer.innerHTML = filtered
      .map((f) => {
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
                <div class="file-footer">
                  <span class="local-badge">LOCAL .FIG</span>
                  <span class="time-upper">${formatRelativeTime(f.lastOpenedAt || f.lastModified)}</span>
                </div>
                <div class="file-actions-bar">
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
        const removeBtn =
          f.source === 'pinned'
            ? `<button class="card-action-btn danger" data-remove-file="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-tip="Remove">${trashSvg}</button>`
            : '';
        const changedBadge = f.changedSinceLastSync ? `<span class="changed-dot">Updated</span>` : '';

        return `
          <div class="file-card" data-open-key="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-open-name="${escapeHtml(f.name)}">
            <div class="file-thumb ${collapsedCls}">
              ${thumb}
              ${changedBadge}
              <span class="open-badge">Open in Figma ↗</span>
            </div>
            <div class="file-body">
              <div class="file-name">${escapeHtml(f.name)}</div>
              <div class="file-path">${escapeHtml(f.teamName)} › ${escapeHtml(f.projectName)}</div>
              ${folderPills}
              <div class="file-footer">
                <div class="account-pill">
                  ${acctImg}
                  <span>${escapeHtml(f.accountHandle)}</span>
                </div>
                <span class="time-upper">${formatRelativeTime(f.lastOpenedAt || f.lastModified)}</span>
              </div>
              <div class="file-actions-bar">
                <button class="card-action-btn" data-inspect-file="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-file-name="${escapeHtml(f.name)}" data-tip="Details">${infoSvg}</button>
                <button class="card-action-btn" data-download-fig="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-file-name="${escapeHtml(f.name)}" data-tip="Download .fig">${dlSvg}</button>
                <button class="card-action-btn" data-assign-folder="${escapeHtml(f.key)}" data-file-name="${escapeHtml(f.name)}" data-tip="Add to folder">${folderPlusSvg}</button>
                <button class="card-action-btn" data-copy-link="https://www.figma.com/design/${escapeHtml(f.key)}" data-tip="Copy link">${copySvg}</button>
                <a class="card-action-btn" href="https://www.figma.com/design/${escapeHtml(f.key)}" target="_blank" rel="noreferrer" data-tip="Open in browser" onclick="event.stopPropagation()">${extSvg}</a>
                ${removeBtn}
              </div>
            </div>
          </div>
        `;
      })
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
            <div class="file-path">${escapeHtml(f.teamName)} › ${escapeHtml(f.projectName)}</div>
            <div class="account-pill"><span>${escapeHtml(f.accountHandle)}</span></div>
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
  els.filesContainer.classList.add('hidden');
  els.emptyState.classList.add('hidden');
  els.customFilterWrap.classList.add('hidden');
  els.viewToggleGroup.classList.add('hidden');
  els.toggleImagesBtn.classList.add('hidden');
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
      ? `<div class="empty-state" style="margin-top:32px;"><h3>No open comments</h3><p>Click Refresh Comments to fetch unresolved comments across all your Figma files.</p></div>`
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
            return `
              <div class="comment-card" data-comment-key="${escapeHtml(c.fileKey)}" data-comment-acc="${escapeHtml(c.accountId)}" data-comment-node="${escapeHtml(c.nodeId)}" data-comment-file="${escapeHtml(c.fileName)}">
                ${avatar}
                <div class="comment-body">
                  <div class="comment-top">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <strong>${escapeHtml(c.user?.handle || 'User')}</strong>
                      ${triageHtml}
                    </div>
                    <span class="comment-meta time-upper">${formatRelativeTime(c.createdAt)}</span>
                  </div>
                  ${shortNoteHtml}
                  <div class="comment-msg">${escapeHtml(c.message)}</div>
                  <div class="comment-meta">${escapeHtml(c.fileName)} · ${escapeHtml(c.accountHandle)}</div>
                </div>
              </div>
            `;
          })
          .join('');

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

  els.commentsContainer.innerHTML = `
    <div class="comments-header">
      <div>
        <div style="font-size:16px;font-weight:600;">Comments Inbox (${filtered.length})</div>
        <div style="font-size:11.5px;color:var(--text-muted);">Click any comment to jump straight to that frame in Figma Mac app.</div>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-secondary" id="aiTriageCommentsBtn">✨ AI Triage</button>
        <button class="btn btn-secondary" id="refreshCommentsBtn">Refresh</button>
      </div>
    </div>
    ${summaryHtml}
    <div class="triage-filter-row">${filterPillsHtml}</div>
    ${rowsHtml}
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

function render() {
  renderAccounts();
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
  const keyInput = document.getElementById('aiApiKeyInput');
  const modelInput = document.getElementById('aiModelInput');
  const urlInput = document.getElementById('aiCustomUrlInput');

  sel.value = state.aiConfig?.provider || 'apple';
  modelInput.value = state.aiConfig?.model || '';
  urlInput.value = state.aiConfig?.customBaseUrl || '';
  keyInput.placeholder = state.aiConfig?.hasApiKey ? '•••••••• (saved — paste to replace)' : 'Paste API key (kept local)';

  const updateVisibility = () => {
    const p = sel.value;
    keyWrap.classList.toggle('hidden', p === 'apple');
    urlWrap.classList.toggle('hidden', p !== 'custom');
    modelWrap.classList.toggle('hidden', p === 'apple');
  };
  updateVisibility();
  sel.onchange = updateVisibility;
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
document.getElementById('openAddAccountBtn').addEventListener('click', () => openModal('addAccountModal'));
document.getElementById('openSettingsBtn').addEventListener('click', () => {
  switchSettingsTab('settingsAiTab');
  openModal('settingsModal');
});

// AI Settings Form & Test
document.getElementById('aiSettingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    provider: document.getElementById('aiProviderSelect').value,
    apiKey: document.getElementById('aiApiKeyInput').value,
    model: document.getElementById('aiModelInput').value,
    customBaseUrl: document.getElementById('aiCustomUrlInput').value,
  };
  const res = await fetch('/api/settings/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (res.ok) {
    document.getElementById('aiApiKeyInput').value = '';
    showToast('AI settings saved');
    await fetchState();
  }
});

document.getElementById('testAiBtn').addEventListener('click', async () => {
  const btn = document.getElementById('testAiBtn');
  btn.disabled = true;
  btn.textContent = 'Testing...';
  try {
    // Save current selections first
    await fetch('/api/settings/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: document.getElementById('aiProviderSelect').value,
        apiKey: document.getElementById('aiApiKeyInput').value,
        model: document.getElementById('aiModelInput').value,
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

// AI Smart Auto-Group Folders
document.getElementById('aiSuggestFoldersBtn').addEventListener('click', async () => {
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
  }
});
document.getElementById('openCreateFolderBtn').addEventListener('click', () => openFolderModal(null));
document.getElementById('openQuickAddBtn').addEventListener('click', () => {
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
  if (!e.target.closest('#customFilterWrap')) {
    els.customFilterMenu.classList.add('hidden');
    els.customFilterBtn.classList.remove('open');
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
els.navCommentsBtn.addEventListener('click', () => {
  state.activeTab = 'comments';
  render();
});
els.navLocalBtn.addEventListener('click', () => {
  state.activeTab = 'files';
  state.selectedAccountId = 'local';
  state.selectedFolderId = 'all';
  render();
});

els.accountsList.addEventListener('click', async (e) => {
  const manageBtn = e.target.closest('[data-manage-sources]');
  if (manageBtn) {
    e.stopPropagation();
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
  const jumpFolderBtn = e.target.closest('[data-jump-folder]');
  if (jumpFolderBtn) {
    e.stopPropagation();
    state.activeTab = 'files';
    state.selectedFolderId = jumpFolderBtn.getAttribute('data-jump-folder');
    state.selectedAccountId = 'all';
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
  openInFigmaMac(target.getAttribute('data-open-key'), target.getAttribute('data-open-name'), target.getAttribute('data-account-id'));
});

els.searchInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  state.aiSearchKeys = null;
  document.getElementById('aiSearchBtn').classList.remove('active');
  if (state.activeTab === 'comments') renderCommentsInbox();
  else renderFiles();
});

els.clearSearchBtn.addEventListener('click', () => {
  state.searchQuery = '';
  state.aiSearchKeys = null;
  document.getElementById('aiSearchBtn').classList.remove('active');
  els.searchInput.value = '';
  if (state.activeTab === 'comments') renderCommentsInbox();
  else renderFiles();
});

// Theme & Hide Previews Toggles
function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  els.toggleThemeBtn.setAttribute('data-tip', state.theme === 'light' ? 'Dark Mode' : 'Light Mode');
  els.toggleThemeBtn.classList.toggle('active', state.theme === 'light');
}

function applyThumbnailsToggle() {
  els.toggleImagesBtn.classList.toggle('active', state.hideThumbnails);
  els.toggleImagesBtn.setAttribute('data-tip', state.hideThumbnails ? 'Show Previews' : 'Hide Previews');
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

// Custom Capsule Dropdown
els.customFilterBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  const isOpen = !els.customFilterMenu.classList.contains('hidden');
  els.customFilterMenu.classList.toggle('hidden', isOpen);
  els.customFilterBtn.classList.toggle('open', !isOpen);
});

els.customFilterMenu.addEventListener('click', (e) => {
  const sortBtn = e.target.closest('[data-dd-sort]');
  if (sortBtn) {
    state.sortBy = sortBtn.getAttribute('data-dd-sort');
    state.selectedProject = 'all';
    els.customFilterMenu.classList.add('hidden');
    els.customFilterBtn.classList.remove('open');
    renderProjectFilter();
    renderFiles();
    return;
  }
  const projBtn = e.target.closest('[data-dd-project]');
  if (projBtn) {
    state.selectedProject = projBtn.getAttribute('data-dd-project');
    els.customFilterMenu.classList.add('hidden');
    els.customFilterBtn.classList.remove('open');
    renderProjectFilter();
    renderFiles();
  }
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
  try {
    await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    showToast('Synced all accounts');
    await fetchState();
  } finally {
    els.syncIcon.classList.remove('spin');
    els.syncAllBtn.disabled = false;
  }
});

els.quickAddForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('quickAddSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'Detecting...';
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
  if (window.webkit?.messageHandlers?.figregator) {
    window.webkit.messageHandlers.figregator.postMessage({
      action: 'downloadLocalFig',
      key,
      name: name || key,
      accountId: accountId || '',
    });
  } else {
    window.open(`https://www.figma.com/design/${key}`, '_blank');
    showToast('Open in browser and click File → Save local copy...');
  }
}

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

fetchState();
