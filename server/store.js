import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const DEFAULT_STORE = {
  oauthConfig: {
    clientId: '',
    clientSecret: '',
  },
  aiConfig: {
    provider: 'apple',
    apiKey: '',
    apiKeys: [],
    model: '',
    customBaseUrl: '',
  },
  localFolders: [],
  folders: [],
  commentsCache: [],
  accounts: [],
  files: [],
  externalFiles: [],
  fileNotes: {},
  pinnedItemKeys: [],
  notifications: [],
};

export function loadStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      fs.writeFileSync(STORE_PATH, JSON.stringify(DEFAULT_STORE, null, 2), 'utf8');
      return structuredClone(DEFAULT_STORE);
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const defaultFolder = path.join(os.homedir(), 'Documents', 'Figma Backups');
    const localFolders = Array.isArray(parsed.localFolders)
      ? parsed.localFolders
      : fs.existsSync(defaultFolder)
        ? [defaultFolder]
        : [];
    return {
      oauthConfig: parsed.oauthConfig || { clientId: '', clientSecret: '' },
      aiConfig: {
        provider: parsed.aiConfig?.provider || 'apple',
        apiKey: parsed.aiConfig?.apiKey || '',
        apiKeys: Array.isArray(parsed.aiConfig?.apiKeys)
          ? parsed.aiConfig.apiKeys
          : parsed.aiConfig?.apiKey
            ? [parsed.aiConfig.apiKey]
            : [],
        model: parsed.aiConfig?.model || '',
        customBaseUrl: parsed.aiConfig?.customBaseUrl || '',
      },
      localFolders,
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      commentsCache: Array.isArray(parsed.commentsCache) ? parsed.commentsCache : [],
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      files: Array.isArray(parsed.files) ? parsed.files : [],
      externalFiles: Array.isArray(parsed.externalFiles) ? parsed.externalFiles : [],
      fileNotes: parsed.fileNotes && typeof parsed.fileNotes === 'object' ? parsed.fileNotes : {},
      pinnedItemKeys: Array.isArray(parsed.pinnedItemKeys) ? parsed.pinnedItemKeys : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    };
  } catch (err) {
    console.error('Failed to load store:', err);
    return structuredClone(DEFAULT_STORE);
  }
}

export function saveStore(store) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function sanitizeAccount(account) {
  return {
    id: account.id,
    handle: account.handle,
    email: account.email,
    imgUrl: account.imgUrl,
    authType: account.authType,
    teams: account.teams || [],
    pinnedProjects: account.pinnedProjects || [],
    pinnedFiles: account.pinnedFiles || [],
    lastSyncedAt: account.lastSyncedAt || null,
    syncError: account.syncError || null,
  };
}

export function getOAuthCredentials(store) {
  const clientId = process.env.FIGMA_CLIENT_ID || store.oauthConfig?.clientId || '';
  const clientSecret = process.env.FIGMA_CLIENT_SECRET || store.oauthConfig?.clientSecret || '';
  return {
    clientId: clientId.trim(),
    clientSecret: clientSecret.trim(),
    configured: Boolean(clientId.trim() && clientSecret.trim()),
  };
}
