const state = {
  version: '1.0.0',
  repoUrl: 'https://github.com/arashpush/figregator',
  accounts: [],
  files: [],
  localFolders: [],
  folders: [],
  oauthConfigured: false,
  oauthClientId: '',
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
};

const els = {
  totalFilesBadge: document.getElementById('totalFilesBadge'),
  allCount: document.getElementById('allCount'),
  localCount: document.getElementById('localCount'),
  navFilesBtn: document.getElementById('navFilesBtn'),
  navLocalBtn: document.getElementById('navLocalBtn'),
  foldersList: document.getElementById('foldersList'),
  accountsList: document.getElementById('accountsList'),
  searchInput: document.getElementById('searchInput'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),
  projectFilter: document.getElementById('projectFilter'),
  sortSelect: document.getElementById('sortSelect'),
  viewToggleGroup: document.getElementById('viewToggleGroup'),
  gridViewBtn: document.getElementById('gridViewBtn'),
  listViewBtn: document.getElementById('listViewBtn'),
  syncAllBtn: document.getElementById('syncAllBtn'),
  syncIcon: document.getElementById('syncIcon'),
  statusBanner: document.getElementById('statusBanner'),
  activeFilterBar: document.getElementById('activeFilterBar'),
  emptyState: document.getElementById('emptyState'),
  filesContainer: document.getElementById('filesContainer'),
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

function getAllSourcesList() {
  const list = [];
  for (const acc of state.accounts) {
    for (const t of acc.teams || []) {
      const fileCount = state.files.filter((f) => f.accountId === acc.id && f.teamId === t.id).length;
      list.push({ type: 'team', id: t.id, name: t.name || `Team ${t.id}`, account: acc, fileCount });
    }
    for (const p of acc.pinnedProjects || []) {
      const fileCount = state.files.filter((f) => f.accountId === acc.id && f.projectId === String(p.id)).length;
      list.push({ type: 'project', id: String(p.id), name: p.name || `Project ${p.id}`, account: acc, fileCount });
    }
    for (const f of acc.pinnedFiles || []) {
      list.push({ type: 'file', id: f.key, name: f.name || f.key, account: acc, fileCount: 1 });
    }
  }
  return list;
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
  state.oauthConfigured = Boolean(data.oauthConfigured);
  state.oauthClientId = data.oauthClientId || '';
  render();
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

async function openInFigmaMac(fileKey, fileName, accountId) {
  showToast(`Opening "${fileName}" in Figma...`);
  try {
    const res = await fetch('/api/open-in-figma', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: fileKey, accountId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Failed to launch Figma app', true);
    } else {
      await fetchState();
    }
  } catch {
    window.location.href = `figma://file/${fileKey}`;
  }
}

function getFilteredFiles() {
  const q = state.searchQuery.trim().toLowerCase();
  const activeFolder =
    state.selectedFolderId !== 'all'
      ? state.folders.find((fld) => fld.id === state.selectedFolderId)
      : null;

  let list = state.files.filter((f) => {
    if (activeFolder && !(activeFolder.fileKeys || []).includes(f.key)) {
      return false;
    }
    if (state.selectedAccountId === 'local' && !f.isLocal) {
      return false;
    }
    if (
      state.selectedAccountId !== 'all' &&
      state.selectedAccountId !== 'local' &&
      f.accountId !== state.selectedAccountId
    ) {
      return false;
    }
    if (state.selectedProject !== 'all' && f.projectName !== state.selectedProject) {
      return false;
    }
    if (!q) return true;
    return (
      (f.name || '').toLowerCase().includes(q) ||
      (f.projectName || '').toLowerCase().includes(q) ||
      (f.teamName || '').toLowerCase().includes(q) ||
      (f.accountHandle || '').toLowerCase().includes(q) ||
      (f.accountEmail || '').toLowerCase().includes(q)
    );
  });

  if (state.sortBy === 'name') {
    list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  } else if (state.sortBy === 'modified') {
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
    els.foldersList.innerHTML = `<div class="hint" style="padding: 4px 8px; font-size: 11.5px; margin: 0;">No folders yet.</div>`;
    return;
  }

  const existingKeys = new Set(state.files.map((f) => f.key));
  els.foldersList.innerHTML = state.folders
    .map((fld) => {
      const count = (fld.fileKeys || []).filter((k) => existingKeys.has(k)).length;
      const isActive = state.selectedFolderId === fld.id;
      return `
        <div class="folder-nav-item ${isActive ? 'active' : ''}" data-select-folder="${escapeHtml(fld.id)}">
          <span class="folder-dot" style="background:${escapeHtml(fld.color)}"></span>
          <span class="folder-nav-name">${escapeHtml(fld.name)}</span>
          <div class="folder-row-actions">
            <button class="folder-mini-icon" data-edit-folder="${escapeHtml(fld.id)}" title="Edit folder">✎</button>
            <button class="folder-mini-icon" data-delete-folder="${escapeHtml(fld.id)}" title="Delete folder">✕</button>
          </div>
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
  els.localCount.textContent = String(localFilesCount);
  els.totalFilesBadge.textContent = `${state.files.length} files · ${state.accounts.length} accounts`;

  els.navFilesBtn.classList.toggle('active', state.selectedAccountId === 'all' && state.selectedFolderId === 'all');
  els.navLocalBtn.classList.toggle('active', state.selectedAccountId === 'local' && state.selectedFolderId === 'all');

  if (state.accounts.length === 0) {
    els.accountsList.innerHTML = `<div class="hint" style="padding: 8px; font-size: 12px;">No accounts connected yet.</div>`;
    return;
  }

  els.accountsList.innerHTML = state.accounts
    .map((acc) => {
      const count = state.files.filter((f) => f.accountId === acc.id).length;
      const teamCount = acc.teams?.length || 0;
      const isActive = state.selectedAccountId === acc.id;
      const initial = (acc.handle || acc.email || 'F')[0].toUpperCase();
      const avatarHtml = acc.imgUrl
        ? `<img class="avatar" src="${escapeHtml(acc.imgUrl)}" alt="" />`
        : `<div class="avatar">${escapeHtml(initial)}</div>`;

      return `
        <div class="account-card ${isActive ? 'active' : ''}" data-select-account="${escapeHtml(acc.id)}">
          <div class="account-top">
            ${avatarHtml}
            <div class="account-meta">
              <div class="account-name">${escapeHtml(acc.handle)}</div>
              <div class="account-email">${escapeHtml(acc.email || acc.authType.toUpperCase())}</div>
            </div>
            <span class="nav-count">${count}</span>
          </div>
          <div class="account-actions">
            <span>${teamCount} team${teamCount === 1 ? '' : 's'}</span>
            <div class="account-btns">
              <button class="mini-btn" data-manage-sources="${escapeHtml(acc.id)}" title="Add Teams or Auto-Discover">+ Add</button>
              <button class="mini-btn danger" data-remove-account="${escapeHtml(acc.id)}" title="Remove Account">✕</button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderProjectFilter() {
  const relevantFiles =
    state.selectedAccountId === 'all'
      ? state.files
      : state.files.filter((f) => f.accountId === state.selectedAccountId);

  const projects = [...new Set(relevantFiles.map((f) => f.projectName).filter(Boolean))].sort();
  const prev = state.selectedProject;
  els.projectFilter.innerHTML =
    `<option value="all">All Projects (${projects.length})</option>` +
    projects.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');

  if (projects.includes(prev)) {
    els.projectFilter.value = prev;
  } else {
    state.selectedProject = 'all';
    els.projectFilter.value = 'all';
  }
}

function renderActiveFilterBar() {
  if (state.selectedFolderId !== 'all') {
    const fld = state.folders.find((x) => x.id === state.selectedFolderId);
    if (fld) {
      els.activeFilterBar.classList.remove('hidden');
      els.activeFilterBar.innerHTML = `
        <span style="display:flex;align-items:center;gap:8px;">
          <span class="folder-dot" style="background:${escapeHtml(fld.color)}"></span>
          <span>Folder: <strong style="color:var(--text)">${escapeHtml(fld.name)}</strong></span>
        </span>
        <button class="mini-btn" id="clearAccountFilterBtn">Show All Files</button>
      `;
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
      <span>Showing <strong style="color:var(--text)">Local .fig Files</strong> from watched Mac folders</span>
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
    <span>Filtered by account: <strong style="color:var(--text)">${escapeHtml(acc.handle)}</strong> (${escapeHtml(acc.email || acc.authType)})</span>
    <button class="mini-btn" id="clearAccountFilterBtn">Show All Accounts</button>
  `;
  document.getElementById('clearAccountFilterBtn')?.addEventListener('click', () => {
    state.selectedAccountId = 'all';
    render();
  });
}

function renderFiles() {
  els.projectFilter.classList.remove('hidden');
  els.sortSelect.classList.remove('hidden');
  els.viewToggleGroup.classList.remove('hidden');

  const filtered = getFilteredFiles();
  els.clearSearchBtn.classList.toggle('hidden', !state.searchQuery);

  if (state.accounts.length === 0) {
    els.filesContainer.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    els.emptyState.innerHTML = `
      <h3>Connect your Figma accounts</h3>
      <p>
        Add all your personal and work Figma accounts using Personal Access Tokens or OAuth 2.0,
        then paste any Project, Team, or File link to search and launch everything from one place.
      </p>
      <button class="btn btn-primary" onclick="openModal('addAccountModal')">+ Add First Account</button>
    `;
    return;
  }

  if (state.files.length === 0) {
    els.filesContainer.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    els.emptyState.innerHTML = `
      <h3>No files indexed yet</h3>
      <p>
        Click <strong>+ Add Link</strong> in the top bar and paste any Figma Project, Team, or Draft link —
        Figregator will automatically detect which account owns it and sync all files.
      </p>
      <button class="btn btn-primary" onclick="document.getElementById('openQuickAddBtn').click()">+ Add Link</button>
    `;
    return;
  }

  if (filtered.length === 0) {
    els.filesContainer.innerHTML = '';
    els.emptyState.classList.remove('hidden');
    els.emptyState.innerHTML = `
      <h3>No matching files</h3>
      <p>Try a different search query or clear your project/account filter.</p>
    `;
    return;
  }

  els.emptyState.classList.add('hidden');
  els.filesContainer.classList.remove('hidden');
  els.filesContainer.className = state.viewMode === 'grid' ? 'files-grid' : 'files-list';

  const extSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
  const copySvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
  const trashSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>`;
  const folderSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>`;
  const folderPlusSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>`;
  const infoSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;

  const getFileFolderPills = (fileKey) => {
    const matching = state.folders.filter((fld) => (fld.fileKeys || []).includes(fileKey));
    if (matching.length === 0) return '';
    return `<div class="card-folder-pills">${matching
      .map(
        (fld) =>
          `<button class="card-folder-pill" data-jump-folder="${escapeHtml(fld.id)}" title="Filter by ${escapeHtml(fld.name)}"><span class="folder-dot" style="width:7px;height:7px;background:${escapeHtml(fld.color)}"></span>${escapeHtml(fld.name)}</button>`
      )
      .join('')}</div>`;
  };

  if (state.viewMode === 'grid') {
    els.filesContainer.innerHTML = filtered
      .map((f) => {
        const folderPills = getFileFolderPills(f.key);
        if (f.isLocal) {
          return `
            <div class="file-card" data-open-local="${escapeHtml(f.localPath)}" data-open-name="${escapeHtml(f.name)}">
              <div class="file-thumb">
                <div class="thumb-placeholder" style="display:flex;flex-direction:column;align-items:center;gap:6px;">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#a855f7" stroke-width="1.6">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                  </svg>
                  <span style="font-size:11px;color:#d8b4fe">${formatBytes(f.sizeBytes)}</span>
                </div>
                <span class="open-badge">Open .fig in Figma ↗</span>
              </div>
              <div class="file-body">
                <div class="file-title-row">
                  <div class="file-name">${escapeHtml(f.name)}</div>
                  <div class="file-actions-inline">
                    <button class="card-action-btn" data-assign-folder="${escapeHtml(f.key)}" data-file-name="${escapeHtml(f.name)}" title="Add to Folder">${folderPlusSvg}</button>
                    <button class="card-action-btn" data-reveal-local="${escapeHtml(f.localPath)}" title="Show in Finder">${folderSvg}</button>
                  </div>
                </div>
                <div class="file-path">${escapeHtml(f.teamName)} › ${escapeHtml(f.projectName)}</div>
                ${folderPills}
                <div class="file-footer">
                  <span class="local-badge">LOCAL .FIG</span>
                  <span>${formatRelativeTime(f.lastModified)}</span>
                </div>
              </div>
            </div>
          `;
        }

        const thumb = f.thumbnailUrl
          ? `<img src="${escapeHtml(f.thumbnailUrl)}" alt="${escapeHtml(f.name)}" loading="lazy" />`
          : `<div class="thumb-placeholder">No Preview</div>`;
        const acctImg = f.accountImg
          ? `<img src="${escapeHtml(f.accountImg)}" alt="" />`
          : `<span class="pill-dot" style="background:var(--accent)"></span>`;
        const removeBtn =
          f.source === 'pinned'
            ? `<button class="card-action-btn danger" data-remove-file="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" title="Remove from Figregator">${trashSvg}</button>`
            : '';

        return `
          <div class="file-card" data-open-key="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-open-name="${escapeHtml(f.name)}">
            <div class="file-thumb">
              ${thumb}
              <span class="open-badge">Open in Figma ↗</span>
            </div>
            <div class="file-body">
              <div class="file-title-row">
                <div class="file-name">${escapeHtml(f.name)}</div>
                <div class="file-actions-inline">
                  <button class="card-action-btn" data-inspect-file="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-file-name="${escapeHtml(f.name)}" title="File details (created, version, hours, people)">${infoSvg}</button>
                  <button class="card-action-btn" data-assign-folder="${escapeHtml(f.key)}" data-file-name="${escapeHtml(f.name)}" title="Add to Folder">${folderPlusSvg}</button>
                  <button class="card-action-btn" data-copy-link="https://www.figma.com/design/${escapeHtml(f.key)}" title="Copy Figma Link">${copySvg}</button>
                  <a
                    class="card-action-btn"
                    href="https://www.figma.com/design/${escapeHtml(f.key)}"
                    target="_blank"
                    rel="noreferrer"
                    title="Open in Browser"
                    onclick="event.stopPropagation()"
                  >${extSvg}</a>
                  ${removeBtn}
                </div>
              </div>
              <div class="file-path">${escapeHtml(f.teamName)} › ${escapeHtml(f.projectName)}</div>
              ${folderPills}
              <div class="file-footer">
                <div class="account-pill">
                  ${acctImg}
                  <span>${escapeHtml(f.accountHandle)}</span>
                </div>
                <span>${formatRelativeTime(f.lastOpenedAt || f.lastModified)}</span>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  } else {
    els.filesContainer.innerHTML = filtered
      .map((f) => {
        if (f.isLocal) {
          return `
            <div class="file-row" data-open-local="${escapeHtml(f.localPath)}" data-open-name="${escapeHtml(f.name)}">
              <div class="row-thumb"><span class="local-badge">.FIG</span></div>
              <div class="file-name">${escapeHtml(f.name)}</div>
              <div class="file-path">${escapeHtml(f.teamName)} › ${escapeHtml(f.projectName)} (${formatBytes(f.sizeBytes)})</div>
              <div class="account-pill"><span class="local-badge">LOCAL .FIG</span></div>
              <div style="color:var(--text-muted);font-size:11px">${formatRelativeTime(f.lastModified)}</div>
              <div style="display:flex;justify-content:flex-end;gap:6px;">
                <button class="mini-btn" data-assign-folder="${escapeHtml(f.key)}" data-file-name="${escapeHtml(f.name)}">Folder</button>
                <button class="mini-btn" data-reveal-local="${escapeHtml(f.localPath)}">Finder</button>
              </div>
            </div>
          `;
        }
        const thumb = f.thumbnailUrl
          ? `<img src="${escapeHtml(f.thumbnailUrl)}" alt="" loading="lazy" />`
          : `<span style="font-size:10px;color:#777">FIG</span>`;
        const delBtn =
          f.source === 'pinned'
            ? `<button class="mini-btn danger" data-remove-file="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}">✕</button>`
            : '';
        return `
          <div class="file-row" data-open-key="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-open-name="${escapeHtml(f.name)}">
            <div class="row-thumb">${thumb}</div>
            <div class="file-name">${escapeHtml(f.name)}</div>
            <div class="file-path">${escapeHtml(f.teamName)} › ${escapeHtml(f.projectName)}</div>
            <div class="account-pill"><span>${escapeHtml(f.accountHandle)}</span></div>
            <div style="color:var(--text-muted);font-size:11px">${formatRelativeTime(f.lastOpenedAt || f.lastModified)}</div>
            <div style="display:flex;justify-content:flex-end;gap:6px;">
              <button class="mini-btn" data-inspect-file="${escapeHtml(f.key)}" data-account-id="${escapeHtml(f.accountId)}" data-file-name="${escapeHtml(f.name)}">Details</button>
              <button class="mini-btn" data-assign-folder="${escapeHtml(f.key)}" data-file-name="${escapeHtml(f.name)}">Folder</button>
              <button class="mini-btn" data-copy-link="https://www.figma.com/design/${escapeHtml(f.key)}">Copy</button>
              ${delBtn}
            </div>
          </div>
        `;
      })
      .join('');
  }
}

function render() {
  renderAccounts();
  renderProjectFilter();
  renderActiveFilterBar();
  renderFiles();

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
    els.oauthClientIdInput.value = state.oauthClientId || '';
    els.callbackUrlPreview.textContent = `${window.location.origin}/api/auth/figma/callback`;
    document.getElementById('aboutVersionLabel').textContent = `Version ${state.version} · macOS`;
    document.getElementById('aboutRepoLink').href = state.repoUrl;
  }
};

function switchSettingsTab(tabId) {
  document.querySelectorAll('[data-settings-tab]').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-settings-tab') === tabId);
  });
  document.querySelectorAll('.settings-pane').forEach((p) => {
    p.classList.toggle('hidden', p.id !== tabId);
  });
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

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
    els.accountSourcesList.innerHTML = `<div class="hint" style="font-size:12px;">No teams or files added to this account yet.</div>`;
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
document.getElementById('sidebarAddAccountBtn').addEventListener('click', () => openModal('addAccountModal'));
document.getElementById('openSettingsBtn').addEventListener('click', () => {
  switchSettingsTab('settingsLocalTab');
  openModal('settingsModal');
});

document.querySelectorAll('[data-settings-tab]').forEach((btn) => {
  btn.addEventListener('click', () => switchSettingsTab(btn.getAttribute('data-settings-tab')));
});

document.getElementById('checkUpdateBtn').addEventListener('click', async () => {
  const btn = document.getElementById('checkUpdateBtn');
  const statusEl = document.getElementById('updateStatusText');
  btn.disabled = true;
  btn.textContent = 'Checking...';
  statusEl.textContent = 'Checking GitHub...';
  statusEl.style.color = 'var(--text-muted)';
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
document.getElementById('openCreateFolderBtn').addEventListener('click', () => openFolderModal(null));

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

els.folderCustomColor.addEventListener('input', (e) => {
  setFolderColor(e.target.value);
});

els.folderForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: els.folderNameInput.value.trim(),
    color: state.selectedFolderColor,
  };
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
    if (res.ok && state.assigningFileKey && !document.getElementById('assignFolderModal').classList.contains('hidden')) {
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
  if (state.assigningFileKey && !document.getElementById('assignFolderModal').classList.contains('hidden')) {
    renderAssignFoldersList();
  }
});

function openAssignFolderModal(fileKey, fileName) {
  state.assigningFileKey = fileKey;
  els.assignFileLabel.textContent = `Select folders for "${fileName}":`;
  renderAssignFoldersList();
  openModal('assignFolderModal');
}

function renderAssignFoldersList() {
  if (!state.folders || state.folders.length === 0) {
    els.assignFoldersList.innerHTML = `<div class="hint" style="font-size:12px;">No folders created yet. Click "+ New Folder" below.</div>`;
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
  const folderId = row.getAttribute('data-toggle-assign-folder');
  await fetch(`/api/folders/${encodeURIComponent(folderId)}/files`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileKey: state.assigningFileKey, action: 'toggle' }),
  });
  await fetchState();
  renderAssignFoldersList();
});

document.getElementById('quickNewFolderFromAssignBtn').addEventListener('click', () => {
  openFolderModal(null);
});

els.foldersList.addEventListener('click', async (e) => {
  const editBtn = e.target.closest('[data-edit-folder]');
  if (editBtn) {
    e.stopPropagation();
    const fld = state.folders.find((f) => f.id === editBtn.getAttribute('data-edit-folder'));
    if (fld) openFolderModal(fld);
    return;
  }

  const delBtn = e.target.closest('[data-delete-folder]');
  if (delBtn) {
    e.stopPropagation();
    if (delBtn.dataset.armed !== '1') {
      delBtn.dataset.armed = '1';
      delBtn.textContent = '?';
      setTimeout(() => {
        if (delBtn.isConnected) {
          delBtn.dataset.armed = '0';
          delBtn.textContent = '✕';
        }
      }, 2500);
      return;
    }
    const id = delBtn.getAttribute('data-delete-folder');
    await fetch(`/api/folders/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (state.selectedFolderId === id) state.selectedFolderId = 'all';
    showToast('Folder deleted');
    await fetchState();
    return;
  }

  const item = e.target.closest('[data-select-folder]');
  if (item) {
    state.selectedFolderId = item.getAttribute('data-select-folder');
    state.selectedAccountId = 'all';
    render();
  }
});

window.openLocalFoldersModal = function openLocalFoldersModal() {
  switchSettingsTab('settingsLocalTab');
  openModal('settingsModal');
};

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
  if (!res.ok) {
    showToast(data.error || 'Failed to add folder', true);
    return;
  }
  showToast('Local folder added');
  await fetchState();
  renderLocalFoldersList();
}

els.localFolderForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  await addLocalFolder(els.localFolderInput.value, false);
  els.localFolderInput.value = '';
});

document.getElementById('addDefaultBackupFolderBtn').addEventListener('click', () => {
  addLocalFolder('~/Documents/Figma Backups', true);
});
document.getElementById('addDownloadsFolderBtn').addEventListener('click', () => {
  addLocalFolder('~/Downloads', false);
});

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
document.getElementById('openQuickAddBtn').addEventListener('click', () => {
  els.quickAddResults.classList.add('hidden');
  els.quickAddResults.innerHTML = '';
  openModal('quickAddModal');
  setTimeout(() => els.quickAddInput.focus(), 50);
});

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close')));
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.add('hidden'));
    btn.classList.add('active');
    document.getElementById(btn.getAttribute('data-tab')).classList.remove('hidden');
  });
});

els.navFilesBtn.addEventListener('click', () => {
  state.selectedAccountId = 'all';
  state.selectedFolderId = 'all';
  render();
});

els.navLocalBtn.addEventListener('click', () => {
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
      removeBtn.textContent = 'Sure?';
      setTimeout(() => {
        if (removeBtn.isConnected) {
          removeBtn.dataset.armed = '0';
          removeBtn.textContent = '✕';
        }
      }, 3000);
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

els.filesContainer.addEventListener('click', async (e) => {
  const jumpFolderBtn = e.target.closest('[data-jump-folder]');
  if (jumpFolderBtn) {
    e.stopPropagation();
    state.selectedFolderId = jumpFolderBtn.getAttribute('data-jump-folder');
    state.selectedAccountId = 'all';
    render();
    return;
  }

  const assignFolderBtn = e.target.closest('[data-assign-folder]');
  if (assignFolderBtn) {
    e.stopPropagation();
    openAssignFolderModal(
      assignFolderBtn.getAttribute('data-assign-folder'),
      assignFolderBtn.getAttribute('data-file-name')
    );
    return;
  }

  const copyBtn = e.target.closest('[data-copy-link]');
  if (copyBtn) {
    e.stopPropagation();
    const url = copyBtn.getAttribute('data-copy-link');
    try {
      await navigator.clipboard.writeText(url);
      showToast('Figma link copied to clipboard');
    } catch {
      showToast(url);
    }
    return;
  }

  const removeFileBtn = e.target.closest('[data-remove-file]');
  if (removeFileBtn) {
    e.stopPropagation();
    if (removeFileBtn.dataset.armed !== '1') {
      removeFileBtn.dataset.armed = '1';
      removeFileBtn.title = 'Click again to confirm removal';
      removeFileBtn.style.color = '#fca5a5';
      setTimeout(() => {
        if (removeFileBtn.isConnected) {
          removeFileBtn.dataset.armed = '0';
          removeFileBtn.style.color = '';
        }
      }, 3000);
      return;
    }
    const key = removeFileBtn.getAttribute('data-remove-file');
    const accId = removeFileBtn.getAttribute('data-account-id');
    await fetch(`/api/accounts/${encodeURIComponent(accId)}/sources`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'file', id: key }),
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

  const localTarget = e.target.closest('[data-open-local]');
  if (localTarget) {
    openLocalFig(localTarget.getAttribute('data-open-local'), localTarget.getAttribute('data-open-name'));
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

  const target = e.target.closest('[data-open-key]');
  if (!target) return;
  openInFigmaMac(
    target.getAttribute('data-open-key'),
    target.getAttribute('data-open-name'),
    target.getAttribute('data-account-id')
  );
});

els.searchInput.addEventListener('input', (e) => {
  state.searchQuery = e.target.value;
  renderFiles();
});

els.clearSearchBtn.addEventListener('click', () => {
  state.searchQuery = '';
  els.searchInput.value = '';
  renderFiles();
});

els.projectFilter.addEventListener('change', (e) => {
  state.selectedProject = e.target.value;
  renderFiles();
});

els.sortSelect.addEventListener('change', (e) => {
  state.sortBy = e.target.value;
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
  btn.textContent = 'Detecting & Syncing...';
  try {
    const res = await fetch('/api/sources/auto', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: els.quickAddInput.value }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to detect account');

    const rows = (data.results || []).map((r) => {
      if (r.status === 'added') {
        return `<div class="source-item"><div><span class="source-badge">${escapeHtml(r.type)}</span> <strong>${escapeHtml(r.name || r.id)}</strong></div><span style="color:var(--success)">→ ${escapeHtml(r.accountHandle)}</span></div>`;
      }
      if (r.status === 'already_exists') {
        return `<div class="source-item"><div><span class="source-badge">${escapeHtml(r.type)}</span> ${escapeHtml(r.id)}</div><span style="color:var(--text-muted)">Already in ${escapeHtml(r.accountHandle)}</span></div>`;
      }
      return `<div class="source-item"><div><span class="source-badge">${escapeHtml(r.type)}</span> ${escapeHtml(r.id)}</div><span style="color:var(--danger)">No connected account has access</span></div>`;
    });

    els.quickAddResults.innerHTML = rows.join('');
    els.quickAddResults.classList.remove('hidden');

    const addedCount = (data.results || []).filter((r) => r.status === 'added').length;
    if (addedCount > 0) {
      els.quickAddInput.value = '';
      showToast(`Added ${addedCount} source(s) automatically`);
    }
    await fetchState();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Detect Account & Import';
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
      body: JSON.stringify({
        token: els.patInput.value,
        teamInput: els.patTeamInput.value,
      }),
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
    submitBtn.textContent = 'Connect Account';
  }
});

els.autoDiscoverBtn?.addEventListener('click', () => {
  if (!state.activeSourceAccountId) return;
  window.webkit?.messageHandlers?.figregator?.postMessage({
    action: 'discover',
    accountId: state.activeSourceAccountId,
  });
});

window.onFigregatorDiscoverComplete = async (msg) => {
  showToast(msg || 'Discovered and synced Figma sources');
  await fetchState();
  if (state.activeSourceAccountId) {
    const updatedAcc = state.accounts.find((a) => a.id === state.activeSourceAccountId);
    if (updatedAcc) renderAccountSources(updatedAcc);
  }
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
    showToast(`Imported ${data.discovered} source(s) · ${data.fileCount} files synced`);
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
  const type = btn.getAttribute('data-delete-source-type');
  const id = btn.getAttribute('data-delete-source-id');
  await fetch(`/api/accounts/${encodeURIComponent(state.activeSourceAccountId)}/sources`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, id }),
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
    body: JSON.stringify({
      clientId: els.oauthClientIdInput.value,
      clientSecret: els.oauthClientSecretInput.value,
    }),
  });
  if (res.ok) {
    showToast('OAuth settings saved');
    await fetchState();
  }
});

function formatFullDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

function renderFileDetailsBody(file, loading = false) {
  if (loading) {
    els.fileDetailsBody.innerHTML = `<div class="hint" style="padding: 18px 0; text-align: center;">Loading project details from Figma...</div>`;
    return;
  }

  const ins = file?.insights || {};
  const acc = state.accounts.find((a) => a.id === file?.accountId);
  const createdStr = ins.createdAt
    ? formatFullDate(ins.createdAt)
    : 'Not exposed by Figma API (no saved version history)';
  const modifiedStr = formatFullDate(ins.lastModified || file?.lastModified);
  const versionStr = ins.latestVersionLabel
    ? `${ins.latestVersionLabel} (${ins.versionCount} saved)`
    : ins.versionCount
      ? `${ins.versionCount} saved version(s)${ins.fileVersion ? ` · #${ins.fileVersion}` : ''}`
      : ins.fileVersion
        ? `#${ins.fileVersion}`
        : '—';
  const hoursStr =
    ins.estimatedHours > 0
      ? `~${ins.estimatedHours} hrs (est. from ${ins.versionCount} versions)`
      : ins.inspectedAt
        ? 'No version timestamps available'
        : 'Click Refresh to check';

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
      const emailText = p.email ? escapeHtml(p.email) : 'Email hidden by Figma API';
      return `
        <div class="person-row">
          <div class="person-meta">
            ${avatar}
            <div>
              <div style="font-weight:600;">${escapeHtml(p.handle)}</div>
              <div class="person-email">${emailText}</div>
            </div>
          </div>
          <span class="source-badge" style="margin:0;">${escapeHtml((p.roles || []).join(' · '))}</span>
        </div>
      `;
    })
    .join('');

  els.fileDetailsBody.innerHTML = `
    <div class="details-grid">
      <div class="detail-box">
        <div class="detail-label">Created</div>
        <div class="detail-value">${escapeHtml(createdStr)}</div>
      </div>
      <div class="detail-box">
        <div class="detail-label">Last Modified</div>
        <div class="detail-value">${escapeHtml(modifiedStr)}</div>
      </div>
      <div class="detail-box">
        <div class="detail-label">Version</div>
        <div class="detail-value">${escapeHtml(versionStr)}</div>
      </div>
      <div class="detail-box">
        <div class="detail-label">Work Time</div>
        <div class="detail-value">${escapeHtml(hoursStr)}</div>
      </div>
    </div>
    <div class="sidebar-label" style="padding:0 0 6px;">People Working on This File (${people.length})</div>
    <div class="people-list">${peopleHtml || '<div class="hint">No people info available.</div>'}</div>
    <p class="micro-hint" style="margin-top:8px;">
      Note: Figma's API only returns emails for your own connected accounts; contributor emails are hidden by Figma for privacy.
    </p>
  `;
}

async function refreshFileDetails(key, accountId) {
  const file = state.files.find((f) => f.key === key && f.accountId === accountId);
  renderFileDetailsBody(file, true);
  els.refreshFileDetailsBtn.disabled = true;
  els.refreshFileDetailsBtn.textContent = 'Refreshing...';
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
    els.refreshFileDetailsBtn.textContent = 'Refresh from Figma';
  }
}

function openFileDetailsModal(key, accountId, fileName) {
  state.detailsTarget = { key, accountId, fileName };
  els.detailsFileName.textContent = fileName || 'File Details';
  const file = state.files.find((f) => f.key === key && f.accountId === accountId);
  openModal('fileDetailsModal');
  if (file?.insights) {
    renderFileDetailsBody(file, false);
  } else {
    refreshFileDetails(key, accountId);
  }
}

els.refreshFileDetailsBtn.addEventListener('click', () => {
  if (!state.detailsTarget) return;
  refreshFileDetails(state.detailsTarget.key, state.detailsTarget.accountId);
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
