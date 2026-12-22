import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Download,
  Eye,
  EyeOff,
  Lock,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import type {
  AutoRepairSettings,
  CloudSyncConfig,
  DriverProbeResult,
  Language,
  ThemeMode,
} from '../types';
import { WALLPAPERS } from '../data/catalog';
import {
  exportEncryptedBundle,
  importEncryptedBundle,
  isValidEndpointUrl,
  listLocalVaults,
} from '../utils/cloudSync';
import { probeAllDrivers } from '../utils/driverRegistry';

interface SettingsAppProps {
  theme: ThemeMode;
  language: Language;
  wallpaperKey: keyof typeof WALLPAPERS;
  repairSettings: AutoRepairSettings;
  cloudConfig: CloudSyncConfig;
  cloudPassphrase: string;
  cloudBusy: boolean;
  onChangeTheme: (theme: ThemeMode) => void;
  onChangeLanguage: (lang: Language) => void;
  onChangeWallpaper: (key: keyof typeof WALLPAPERS) => void;
  onChangeRepair: (next: AutoRepairSettings) => void;
  onChangeCloudConfig: (next: CloudSyncConfig) => void;
  onChangeCloudPassphrase: (pass: string) => void;
  onCloudPush: () => Promise<void>;
  onCloudPull: () => Promise<void>;
  onCloudImported: (message: string) => void;
  onOpenMusic: () => void;
  onResetAllData: () => void;
}

export function SettingsApp({
  theme,
  language,
  wallpaperKey,
  repairSettings,
  cloudConfig,
  cloudPassphrase,
  cloudBusy,
  onChangeTheme,
  onChangeLanguage,
  onChangeWallpaper,
  onChangeRepair,
  onChangeCloudConfig,
  onChangeCloudPassphrase,
  onCloudPush,
  onCloudPull,
  onCloudImported,
  onOpenMusic,
  onResetAllData,
}: SettingsAppProps) {
  const [showPass, setShowPass] = useState(false);
  const [syncNote, setSyncNote] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [importCode, setImportCode] = useState('');
  const [lastSyncCode, setLastSyncCode] = useState('');
  const [drivers, setDrivers] = useState<DriverProbeResult[]>(() => probeAllDrivers());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const localVaults = listLocalVaults();
  const endpointValid = isValidEndpointUrl(cloudConfig.endpointUrl);

  const flashNote = (text: string, tone: 'ok' | 'err' = 'ok') => {
    setSyncNote({ text, tone });
    window.setTimeout(() => setSyncNote(null), 4000);
  };

  const handleExportEncrypted = async () => {
    try {
      const { filename, syncCode } = await exportEncryptedBundle(cloudConfig, cloudPassphrase);
      setLastSyncCode(syncCode);
      flashNote(
        language === 'ms'
          ? `Backup terenkripsi dimuat turun: ${filename}`
          : `Encrypted backup downloaded: ${filename}`,
        'ok'
      );
    } catch (err) {
      flashNote((err as Error).message, 'err');
    }
  };

  const handleCopySyncCode = () => {
    if (!lastSyncCode) return;
    void navigator.clipboard?.writeText(lastSyncCode);
    flashNote(
      language === 'ms' ? 'Kod sync terenkripsi disalin.' : 'Encrypted sync code copied.',
      'ok'
    );
  };

  const handleImportText = async () => {
    try {
      const { keyCount } = await importEncryptedBundle(importCode, cloudPassphrase);
      setImportCode('');
      const msg =
        language === 'ms'
          ? `Berjaya memulihkan ${keyCount} item terenkripsi.`
          : `Restored ${keyCount} encrypted save items.`;
      flashNote(msg, 'ok');
      onCloudImported(msg);
    } catch (err) {
      flashNote((err as Error).message, 'err');
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const { keyCount } = await importEncryptedBundle(text, cloudPassphrase);
      const msg =
        language === 'ms'
          ? `Berjaya import ${keyCount} item daripada ${file.name}.`
          : `Imported ${keyCount} items from ${file.name}.`;
      flashNote(msg, 'ok');
      onCloudImported(msg);
    } catch (err) {
      flashNote((err as Error).message, 'err');
    }
  };

  const handleReprobeDrivers = () => {
    setDrivers(probeAllDrivers());
  };

  return (
    <div className="h-full w-full overflow-y-auto win-scroll p-6 space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
          {language === 'ms' ? 'Tetapan Sistem' : 'System Settings'}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          {language === 'ms'
            ? 'Sesuaikan tema, Cloud Save terenkripsi, muzik latar, bahasa dan driver sistem.'
            : 'Personalize theme, encrypted cloud saves, background music, language, and system drivers.'}
        </p>
      </div>

      {/* Encrypted Cloud Save Sync (KV Store) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <Cloud className="h-4 w-4 text-sky-500" />
              <span>
                {language === 'ms'
                  ? 'Cloud Save Sync (AES-256-GCM Encrypted KV)'
                  : 'Cloud Save Sync (AES-256-GCM Encrypted KV)'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {language === 'ms'
                ? 'Menyimpan game states, skor tertinggi, keymap & pustaka custom secara terenkripsi menggunakan PBKDF2 + AES-256-GCM.'
                : 'Encrypts game states, high scores, keybindings, and custom library entries using PBKDF2 + AES-256-GCM.'}
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
            <input
              type="checkbox"
              checked={cloudConfig.enabled}
              onChange={(e) => onChangeCloudConfig({ ...cloudConfig, enabled: e.target.checked })}
              className="h-4 w-4 accent-sky-600"
            />
            {cloudConfig.enabled ? (language === 'ms' ? 'Aktif' : 'Enabled') : language === 'ms' ? 'Mati' : 'Off'}
          </label>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-500 dark:text-slate-400">Vault ID</span>
            <input
              type="text"
              value={cloudConfig.vaultId}
              onChange={(e) => onChangeCloudConfig({ ...cloudConfig, vaultId: e.target.value })}
              placeholder="omniwin-main"
              className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-tabular text-slate-900 dark:text-slate-100"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <Lock className="h-3 w-3" />
              {language === 'ms' ? 'Frasa Laluan Enkripsi' : 'Encryption Passphrase'}
            </span>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={cloudPassphrase}
                onChange={(e) => onChangeCloudPassphrase(e.target.value)}
                placeholder={language === 'ms' ? 'Min 4 aksara...' : 'Min 4 characters...'}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 pr-9 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setShowPass((s) => !s)}
                aria-label={showPass ? 'Hide passphrase' : 'Show passphrase'}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </label>
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-slate-500 dark:text-slate-400">
            {language === 'ms'
              ? 'URL Endpoint Remote KV (Pilihan — kosongkan untuk simpanan tempatan terenkripsi)'
              : 'Remote KV Endpoint URL (Optional — leave blank for built-in encrypted local vault)'}
          </span>
          <input
            type="url"
            value={cloudConfig.endpointUrl}
            onChange={(e) => onChangeCloudConfig({ ...cloudConfig, endpointUrl: e.target.value })}
            placeholder="https://your-kv-worker.example.com/vault"
            className={`w-full rounded-md border bg-white dark:bg-slate-950 px-3 py-2 font-mono-tabular text-slate-900 dark:text-slate-100 ${
              endpointValid ? 'border-slate-300 dark:border-slate-700' : 'border-rose-500'
            }`}
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={cloudConfig.autoSync}
                onChange={(e) => onChangeCloudConfig({ ...cloudConfig, autoSync: e.target.checked })}
                className="h-4 w-4 accent-sky-600"
              />
              {language === 'ms' ? 'Auto-Sync bila skor/state berubah' : 'Auto-sync on save/high score'}
            </label>
            <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={cloudConfig.rememberPassphrase}
                onChange={(e) =>
                  onChangeCloudConfig({ ...cloudConfig, rememberPassphrase: e.target.checked })
                }
                className="h-4 w-4 accent-sky-600"
              />
              {language === 'ms' ? 'Ingat frasa laluan di peranti ini' : 'Remember passphrase locally'}
            </label>
          </div>

          {cloudConfig.lastSyncedAt && (
            <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
              Last: {new Date(cloudConfig.lastSyncedAt).toLocaleTimeString()} · {cloudConfig.lastKeyCount} items
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => void onCloudPush()}
            disabled={cloudBusy || !cloudConfig.enabled || !endpointValid}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            {cloudBusy
              ? language === 'ms'
                ? 'Menyegerak...'
                : 'Syncing...'
              : language === 'ms'
                ? 'Sync Sekarang (Push)'
                : 'Sync Now (Push)'}
          </button>

          <button
            onClick={() => void onCloudPull()}
            disabled={cloudBusy || !cloudConfig.enabled || !endpointValid}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
          >
            <CloudDownload className="h-3.5 w-3.5" />
            {language === 'ms' ? 'Pulih Dari Vault (Pull)' : 'Restore Vault (Pull)'}
          </button>

          <button
            onClick={() => void handleExportEncrypted()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            {language === 'ms' ? 'Eksport .enc.json' : 'Export .enc.json'}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportFile(f);
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            {language === 'ms' ? 'Import Backup' : 'Import Backup'}
          </button>
        </div>

        {lastSyncCode && (
          <div className="flex items-center gap-2 rounded-lg bg-slate-950 px-3 py-2">
            <code className="flex-1 text-[10px] font-mono-tabular text-sky-300 truncate">
              {lastSyncCode}
            </code>
            <button
              onClick={handleCopySyncCode}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 text-[10px] text-slate-100 hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Copy className="h-3 w-3" />
              Copy Code
            </button>
          </div>
        )}

        <div className="flex gap-2">
          <input
            type="text"
            value={importCode}
            onChange={(e) => setImportCode(e.target.value)}
            placeholder={
              language === 'ms'
                ? 'Tampal kod OMNIWIN-SYNC:v1:... untuk import lintas peranti'
                : 'Paste OMNIWIN-SYNC:v1:... code to restore across devices'
            }
            className="flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-[11px] font-mono-tabular text-slate-900 dark:text-slate-100"
          />
          <button
            onClick={() => void handleImportText()}
            disabled={!importCode.trim()}
            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            {language === 'ms' ? 'Pulih Kod' : 'Restore Code'}
          </button>
        </div>

        {syncNote && (
          <p
            className={`text-xs font-medium ${
              syncNote.tone === 'ok'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {syncNote.text}
          </p>
        )}

        {localVaults.length > 0 && (
          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{language === 'ms' ? 'Vault tempatan:' : 'Local vaults:'}</span>
            {localVaults.map((v) => (
              <button
                key={v.vaultId}
                onClick={() => onChangeCloudConfig({ ...cloudConfig, vaultId: v.vaultId })}
                className="font-mono-tabular text-sky-600 dark:text-sky-400 hover:underline"
              >
                {v.vaultId} ({v.keyCount})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Integrated Drivers, Languages & Audio */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {language === 'ms'
                ? 'Driver, Bahasa & Skrip Bersepadu'
                : 'Integrated Drivers, Languages & Runtime Bridges'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {language === 'ms'
                ? 'Imbasan langsung keupayaan pelayar dan jambatan Electron Windows 7/8/10/11.'
                : 'Live capability probe for GPU, audio soundtrack, gamepad HID, crypto KV, and desktop IPC.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onOpenMusic}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {language === 'ms' ? 'Muzik Latar' : 'Open Music Player'}
            </button>
            <button
              onClick={handleReprobeDrivers}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCw className="h-3 w-3" />
              {language === 'ms' ? 'Semak Semula' : 'Re-verify'}
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
          {drivers.map((drv) => (
            <div key={drv.id} className="py-2.5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-3.5 w-3.5 shrink-0 ${
                      drv.status === 'ready'
                        ? 'text-emerald-500'
                        : drv.status === 'fallback'
                          ? 'text-amber-500'
                          : 'text-rose-500'
                    }`}
                  />
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                    {drv.name}
                  </p>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-5 mt-0.5">
                  {drv.detail}
                </p>
              </div>
              <span className="text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0 pt-0.5">
                {drv.version} · {drv.status.toUpperCase()}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Appearance */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-5 space-y-4">
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          {language === 'ms' ? 'Paparan & Tema' : 'Appearance & Theme'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onChangeTheme('dark')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium transition-colors ${
              theme === 'dark'
                ? 'bg-sky-600 text-white border-sky-500'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            Dark Fluent
          </button>
          <button
            onClick={() => onChangeTheme('light')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-medium transition-colors ${
              theme === 'light'
                ? 'bg-sky-600 text-white border-sky-500'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            Light Fluent
          </button>
        </div>

        <div className="pt-2">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">Wallpaper</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                { key: 'dark', label: 'Bloom Dark' },
                { key: 'light', label: 'Bloom Light' },
                { key: 'retro', label: 'Retro Desk' },
                { key: 'lab', label: 'OS Studio' },
              ] as Array<{ key: keyof typeof WALLPAPERS; label: string }>
            ).map((wp) => (
              <button
                key={wp.key}
                onClick={() => onChangeWallpaper(wp.key)}
                className={`group rounded-lg overflow-hidden border text-left transition-all ${
                  wallpaperKey === wp.key
                    ? 'border-sky-500 ring-2 ring-sky-500/40'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="aspect-video overflow-hidden bg-slate-900">
                  <img
                    src={WALLPAPERS[wp.key]}
                    alt={wp.label}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="text-[11px] font-medium px-2 py-1 text-slate-700 dark:text-slate-200">
                  {wp.label}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Language & Auto-Repair */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-5 space-y-4">
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          {language === 'ms' ? 'Bahasa & Polisi Pemulihan' : 'Language & Recovery Policy'}
        </p>

        <div className="flex gap-2">
          <button
            onClick={() => onChangeLanguage('ms')}
            className={`px-3.5 py-1.5 rounded-lg border text-xs font-medium ${
              language === 'ms'
                ? 'bg-sky-600 text-white border-sky-500'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            Bahasa Melayu
          </button>
          <button
            onClick={() => onChangeLanguage('en')}
            className={`px-3.5 py-1.5 rounded-lg border text-xs font-medium ${
              language === 'en'
                ? 'bg-sky-600 text-white border-sky-500'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            English
          </button>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs">
          <label className="flex items-center justify-between">
            <span className="text-slate-700 dark:text-slate-200">
              {language === 'ms' ? 'Auto-Baiki Ralat Dikesan' : 'Auto-Fix Detected Errors'}
            </span>
            <input
              type="checkbox"
              checked={repairSettings.autoFixEnabled}
              onChange={(e) =>
                onChangeRepair({ ...repairSettings, autoFixEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-sky-600"
            />
          </label>
          <label className="flex items-center justify-between">
            <span className="text-slate-700 dark:text-slate-200">
              {language === 'ms' ? 'Auto-Reboot Selepas Baiki' : 'Auto-Reboot After Repair'}
            </span>
            <input
              type="checkbox"
              checked={repairSettings.autoRebootEnabled}
              onChange={(e) =>
                onChangeRepair({ ...repairSettings, autoRebootEnabled: e.target.checked })
              }
              className="h-4 w-4 accent-sky-600"
            />
          </label>
        </div>
      </div>

      {/* Reset Local Data */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-5 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            {language === 'ms' ? 'Reset Konfigurasi Tempatan' : 'Reset Local Configuration'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {language === 'ms'
              ? 'Memadam entri OS/ROM custom, save state, keybinding dan sejarah diagnostik.'
              : 'Clears custom imported OS/ROM entries, saved states, keybindings, and diagnostic history.'}
          </p>
        </div>
        <button
          onClick={onResetAllData}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-500/40 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset All
        </button>
      </div>
    </div>
  );
}
