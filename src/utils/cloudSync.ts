import type {
  CloudSyncConfig,
  ControllerConfig,
  GameEntry,
  Language,
  OsProfile,
} from '../types';
import { loadJson, saveJson } from './storage';

const CONFIG_KEY = 'omniwin_cloud_sync_cfg';
const PASS_SESSION_KEY = 'omniwin_cloud_sync_pass';
const PASS_LOCAL_KEY = 'omniwin_cloud_sync_pass_local';
const KV_PREFIX = 'omniwin_cloud_kv_';
const SYNC_CODE_PREFIX = 'OMNIWIN-SYNC:v1:';

export interface CloudSnapshotPayload {
  schemaVersion: 1;
  updatedAt: string;
  deviceLabel: string;
  language: Language;
  highScores: Record<string, number>;
  saveStates: Record<string, { score: number; savedAt: string }>;
  controllerConfig: ControllerConfig | null;
  customOs: OsProfile[];
  customGames: GameEntry[];
}

export interface EncryptedEnvelope {
  version: 1;
  vaultId: string;
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  updatedAt: string;
  keyCount: number;
}

export interface SyncActionResult {
  ok: boolean;
  mode: 'local-kv' | 'remote-kv' | 'bundle';
  keyCount: number;
  updatedAt: string;
  message: string;
  fallbackUsed?: boolean;
}

function sanitizeVaultId(raw: string): string {
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 48);
  return clean || 'default-vault';
}

export function isValidEndpointUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getDefaultCloudSyncConfig(): CloudSyncConfig {
  return {
    enabled: true,
    autoSync: true,
    vaultId: 'omniwin-main',
    endpointUrl: '',
    rememberPassphrase: false,
    lastSyncedAt: null,
    lastKeyCount: 0,
  };
}

export function loadCloudSyncConfig(): CloudSyncConfig {
  return {
    ...getDefaultCloudSyncConfig(),
    ...loadJson<Partial<CloudSyncConfig>>(CONFIG_KEY, {}),
  };
}

export function saveCloudSyncConfig(config: CloudSyncConfig): void {
  saveJson(CONFIG_KEY, {
    ...config,
    vaultId: sanitizeVaultId(config.vaultId),
    endpointUrl: config.endpointUrl.trim(),
  });
}

export function loadPassphrase(remember: boolean): string {
  try {
    const sessionVal = window.sessionStorage.getItem(PASS_SESSION_KEY);
    if (sessionVal) return sessionVal;
    if (remember) {
      return window.localStorage.getItem(PASS_LOCAL_KEY) || '';
    }
    return '';
  } catch {
    return '';
  }
}

export function savePassphrase(passphrase: string, remember: boolean): void {
  try {
    if (passphrase) {
      window.sessionStorage.setItem(PASS_SESSION_KEY, passphrase);
    } else {
      window.sessionStorage.removeItem(PASS_SESSION_KEY);
    }
    if (remember && passphrase) {
      window.localStorage.setItem(PASS_LOCAL_KEY, passphrase);
    } else {
      window.localStorage.removeItem(PASS_LOCAL_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(enc.encode(passphrase)),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function collectLocalSaves(): CloudSnapshotPayload {
  const highScores = loadJson<Record<string, number>>('omniwin_highscores', {});
  const saveStates: Record<string, { score: number; savedAt: string }> = {};

  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith('omniwin_savestate_')) {
        const gameId = key.replace('omniwin_savestate_', '');
        const state = loadJson<{ score: number; savedAt: string } | null>(key, null);
        if (state && typeof state.score === 'number') {
          saveStates[gameId] = state;
        }
      }
    }
  } catch {
    // Ignore storage enumeration issues
  }

  const controllerConfig = loadJson<ControllerConfig | null>('omniwin_controller', null);
  const customOs = loadJson<OsProfile[]>('omniwin_custom_os', []);
  const customGames = loadJson<GameEntry[]>('omniwin_custom_games', []);
  const language = loadJson<Language>('omniwin_lang', 'ms');

  const deviceLabel =
    typeof navigator !== 'undefined' ? navigator.platform || 'OmniWin Web' : 'OmniWin';

  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    deviceLabel,
    language,
    highScores,
    saveStates,
    controllerConfig,
    customOs,
    customGames,
  };
}

export function countSnapshotKeys(payload: CloudSnapshotPayload): number {
  return (
    Object.keys(payload.highScores || {}).length +
    Object.keys(payload.saveStates || {}).length +
    (payload.controllerConfig ? 1 : 0) +
    (payload.customOs?.length || 0) +
    (payload.customGames?.length || 0)
  );
}

export function applyCloudSaves(payload: CloudSnapshotPayload): number {
  if (payload.highScores && typeof payload.highScores === 'object') {
    const existing = loadJson<Record<string, number>>('omniwin_highscores', {});
    const merged: Record<string, number> = { ...existing };
    Object.entries(payload.highScores).forEach(([gameId, score]) => {
      if (typeof score === 'number' && score > (merged[gameId] || 0)) {
        merged[gameId] = score;
      }
    });
    saveJson('omniwin_highscores', merged);
  }

  if (payload.saveStates && typeof payload.saveStates === 'object') {
    Object.entries(payload.saveStates).forEach(([gameId, state]) => {
      if (state && typeof state.score === 'number' && typeof state.savedAt === 'string') {
        saveJson(`omniwin_savestate_${gameId}`, state);
      }
    });
  }

  if (payload.controllerConfig) {
    saveJson('omniwin_controller', payload.controllerConfig);
  }

  if (Array.isArray(payload.customOs) && payload.customOs.length > 0) {
    saveJson('omniwin_custom_os', payload.customOs);
  }

  if (Array.isArray(payload.customGames) && payload.customGames.length > 0) {
    saveJson('omniwin_custom_games', payload.customGames);
  }

  if (payload.language === 'ms' || payload.language === 'en') {
    saveJson('omniwin_lang', payload.language);
  }

  return countSnapshotKeys(payload);
}

export async function encryptPayload(
  payload: CloudSnapshotPayload,
  passphrase: string,
  vaultId: string
): Promise<EncryptedEnvelope> {
  if (!window.crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters.');
  }

  const iterations = 100000;
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, iterations);

  const enc = new TextEncoder();
  const plaintext = enc.encode(JSON.stringify(payload));
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(plaintext)
  );

  return {
    version: 1,
    vaultId: sanitizeVaultId(vaultId),
    algorithm: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    updatedAt: payload.updatedAt,
    keyCount: countSnapshotKeys(payload),
  };
}

export async function decryptPayload(
  envelope: EncryptedEnvelope,
  passphrase: string
): Promise<CloudSnapshotPayload> {
  if (!window.crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable in this browser context.');
  }
  if (!envelope || envelope.version !== 1 || !envelope.ciphertext || !envelope.iv || !envelope.salt) {
    throw new Error('Invalid encrypted vault envelope.');
  }
  if (!passphrase) {
    throw new Error('Passphrase is required to decrypt saved data.');
  }

  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const iterations = envelope.iterations || 100000;

  const key = await deriveAesKey(passphrase, salt, iterations);

  let plainBuffer: ArrayBuffer;
  try {
    plainBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext)
    );
  } catch {
    throw new Error('Decryption failed — wrong passphrase or corrupted encrypted save.');
  }

  const dec = new TextDecoder();
  const parsed = JSON.parse(dec.decode(plainBuffer)) as CloudSnapshotPayload;
  if (!parsed || parsed.schemaVersion !== 1) {
    throw new Error('Unsupported save schema version.');
  }
  return parsed;
}

function buildRemoteUrl(endpointUrl: string, vaultId: string): string {
  const base = endpointUrl.trim().replace(/\/+$/, '');
  return `${base}/${encodeURIComponent(sanitizeVaultId(vaultId))}`;
}

export async function pushToCloudKv(
  config: CloudSyncConfig,
  passphrase: string
): Promise<SyncActionResult> {
  const vaultId = sanitizeVaultId(config.vaultId);
  const payload = collectLocalSaves();
  const envelope = await encryptPayload(payload, passphrase, vaultId);

  // Always update built-in encrypted local KV store first
  saveJson(`${KV_PREFIX}${vaultId}`, envelope);

  const trimmedEndpoint = config.endpointUrl.trim();
  if (trimmedEndpoint) {
    if (!isValidEndpointUrl(trimmedEndpoint)) {
      return {
        ok: false,
        mode: 'remote-kv',
        keyCount: envelope.keyCount,
        updatedAt: envelope.updatedAt,
        message: 'Invalid endpoint URL (must start with https:// or http://).',
      };
    }

    try {
      const target = buildRemoteUrl(trimmedEndpoint, vaultId);
      const res = await fetch(target, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(envelope),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return {
        ok: true,
        mode: 'remote-kv',
        keyCount: envelope.keyCount,
        updatedAt: envelope.updatedAt,
        message: `Encrypted & synced ${envelope.keyCount} items to remote KV vault "${vaultId}".`,
      };
    } catch (err) {
      return {
        ok: true,
        mode: 'local-kv',
        keyCount: envelope.keyCount,
        updatedAt: envelope.updatedAt,
        fallbackUsed: true,
        message: `Remote KV unreachable (${(err as Error).message}). Saved safely in encrypted local vault "${vaultId}".`,
      };
    }
  }

  return {
    ok: true,
    mode: 'local-kv',
    keyCount: envelope.keyCount,
    updatedAt: envelope.updatedAt,
    message: `Encrypted & saved ${envelope.keyCount} items to local KV vault "${vaultId}".`,
  };
}

export async function pullFromCloudKv(
  config: CloudSyncConfig,
  passphrase: string
): Promise<{ result: SyncActionResult; payload?: CloudSnapshotPayload }> {
  const vaultId = sanitizeVaultId(config.vaultId);
  let envelope: EncryptedEnvelope | null = null;
  let mode: SyncActionResult['mode'] = 'local-kv';
  let fallbackUsed = false;

  const trimmedEndpoint = config.endpointUrl.trim();
  if (trimmedEndpoint) {
    if (!isValidEndpointUrl(trimmedEndpoint)) {
      return {
        result: {
          ok: false,
          mode: 'remote-kv',
          keyCount: 0,
          updatedAt: new Date().toISOString(),
          message: 'Invalid endpoint URL (must start with https:// or http://).',
        },
      };
    }

    try {
      const target = buildRemoteUrl(trimmedEndpoint, vaultId);
      const res = await fetch(target, { method: 'GET' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      envelope = (await res.json()) as EncryptedEnvelope;
      mode = 'remote-kv';
      saveJson(`${KV_PREFIX}${vaultId}`, envelope);
    } catch {
      fallbackUsed = true;
      envelope = loadJson<EncryptedEnvelope | null>(`${KV_PREFIX}${vaultId}`, null);
    }
  } else {
    envelope = loadJson<EncryptedEnvelope | null>(`${KV_PREFIX}${vaultId}`, null);
  }

  if (!envelope) {
    return {
      result: {
        ok: false,
        mode,
        keyCount: 0,
        updatedAt: new Date().toISOString(),
        message: `No encrypted snapshot found in vault "${vaultId}". Push a save first.`,
      },
    };
  }

  const payload = await decryptPayload(envelope, passphrase);
  const count = applyCloudSaves(payload);

  return {
    payload,
    result: {
      ok: true,
      mode,
      keyCount: count,
      updatedAt: envelope.updatedAt,
      fallbackUsed,
      message: fallbackUsed
        ? `Remote unreachable — restored ${count} items from encrypted local vault "${vaultId}".`
        : `Restored ${count} encrypted items from ${mode === 'remote-kv' ? 'remote' : 'local'} KV vault "${vaultId}".`,
    },
  };
}

export async function exportEncryptedBundle(
  config: CloudSyncConfig,
  passphrase: string
): Promise<{ filename: string; syncCode: string; envelope: EncryptedEnvelope }> {
  const payload = collectLocalSaves();
  const envelope = await encryptPayload(payload, passphrase, config.vaultId);
  const json = JSON.stringify(envelope, null, 2);
  const syncCode = `${SYNC_CODE_PREFIX}${bytesToBase64(new TextEncoder().encode(JSON.stringify(envelope)))}`;

  const blob = new Blob([json], { type: 'application/json' });
  const filename = `omniwin-cloud-save-${sanitizeVaultId(config.vaultId)}.enc.json`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);

  return { filename, syncCode, envelope };
}

export async function importEncryptedBundle(
  rawInput: string,
  passphrase: string
): Promise<{ payload: CloudSnapshotPayload; keyCount: number }> {
  const trimmed = rawInput.trim();
  let jsonStr = trimmed;
  if (trimmed.startsWith(SYNC_CODE_PREFIX)) {
    const encoded = trimmed.slice(SYNC_CODE_PREFIX.length);
    const bytes = base64ToBytes(encoded);
    jsonStr = new TextDecoder().decode(bytes);
  }
  const envelope = JSON.parse(jsonStr) as EncryptedEnvelope;
  const payload = await decryptPayload(envelope, passphrase);
  const keyCount = applyCloudSaves(payload);
  return { payload, keyCount };
}

export function listLocalVaults(): Array<{ vaultId: string; updatedAt: string; keyCount: number }> {
  const vaults: Array<{ vaultId: string; updatedAt: string; keyCount: number }> = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(KV_PREFIX)) {
        const env = loadJson<EncryptedEnvelope | null>(key, null);
        if (env && env.updatedAt) {
          vaults.push({
            vaultId: env.vaultId || key.replace(KV_PREFIX, ''),
            updatedAt: env.updatedAt,
            keyCount: env.keyCount || 0,
          });
        }
      }
    }
  } catch {
    // Ignore storage enumeration errors
  }
  return vaults.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}
