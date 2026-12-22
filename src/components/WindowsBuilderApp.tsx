import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Info,
  Music,
  Package,
  ShieldCheck,
} from 'lucide-react';
import type { Language } from '../types';
import {
  downloadWindowsInstallerZip,
  generateInstallerFiles,
  type WinArchOption,
  type WinFormatOption,
  type WindowsBuildOptions,
} from '../utils/windowsInstallerPack';

interface WindowsBuilderAppProps {
  language: Language;
  onOpenMusic?: () => void;
}

export function WindowsBuilderApp({ language, onOpenMusic }: WindowsBuilderAppProps) {
  const [opts, setOpts] = useState<WindowsBuildOptions>({
    appName: 'OmniWin 11 Emulator',
    version: '1.0.0',
    publisher: 'RazifApps@Nasadef™',
    arch: 'universal',
    format: 'both',
    legacyGpuSafeMode: true,
    autoCrashReboot: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    registerFileAssociations: true,
  });

  const [selectedFile, setSelectedFile] = useState<string>('installer/build-windows-exe.bat');
  const [downloading, setDownloading] = useState(false);
  const [downloadedName, setDownloadedName] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const generatedFiles = useMemo(() => generateInstallerFiles(opts), [opts]);
  const fileNames = Object.keys(generatedFiles);

  const archFlag =
    opts.arch === 'universal' ? '--x64 --ia32' : opts.arch === 'x64' ? '--x64' : '--ia32';
  const formatFlag = opts.format === 'both' ? 'nsis portable' : opts.format;
  const buildCommand = `npm run build && npx electron-builder --win ${formatFlag} ${archFlag}`;

  const handleDownloadZip = async () => {
    setDownloading(true);
    setDownloadedName(null);
    try {
      const name = await downloadWindowsInstallerZip(opts);
      setDownloadedName(name);
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyCommand = () => {
    void navigator.clipboard?.writeText(buildCommand);
    setCopiedCmd(true);
    window.setTimeout(() => setCopiedCmd(false), 1800);
  };

  return (
    <div className="h-full w-full overflow-y-auto win-scroll p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            {language === 'ms'
              ? 'Pakej Pemasangan Windows & Build EXE'
              : 'Windows Installer Package & EXE Builder'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl leading-relaxed">
            {language === 'ms'
              ? 'Konfigurasi dan muat turun pakej pemasang Windows sebenar (Electron 22 LTS) yang menyokong Windows 7 SP1, 8, 8.1, 10 dan 11 (64-bit & 32-bit).'
              : 'Configure and download a production Electron 22 LTS packaging suite compatible with Windows 7 SP1, 8, 8.1, 10, and 11 (x64 & ia32).'}
          </p>
        </div>

        <button
          onClick={handleDownloadZip}
          disabled={downloading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4" />
          {downloading
            ? 'Generating ZIP...'
            : language === 'ms'
              ? 'Muat Turun Pakej (.zip)'
              : 'Download Installer Pack (.zip)'}
        </button>
      </div>

      {/* Transparent build-host note */}
      <div className="flex items-start gap-3 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-xs text-sky-900 dark:text-sky-100">
        <Info className="h-4 w-4 text-sky-500 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {language === 'ms'
            ? 'Nota: Persekitaran web ini berjalan di Linux, jadi binari .exe tidak dikompil terus di pelayar. Muat turun pakej ZIP ini (atau guna fail yang sudah dijana dalam folder electron/ dan installer/ projek) kemudian klik dua kali build-windows-exe.bat pada Windows untuk menghasilkan Setup.exe & Portable.exe.'
            : 'Note: This cloud preview runs on Linux, so native .exe binaries cannot be compiled inside the browser. Download this ZIP pack (files are also saved directly in /electron and /installer in the project) and run installer/build-windows-exe.bat on Windows to generate Setup.exe & Portable.exe.'}
        </p>
      </div>

      {downloadedName && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Downloaded {downloadedName}</span>
        </div>
      )}

      {/* Compatibility & Build Options */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <Package className="h-4 w-4 text-sky-500" />
            <span>Target Configuration</span>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-500 dark:text-slate-400">App Name</span>
              <input
                type="text"
                value={opts.appName}
                onChange={(e) => setOpts({ ...opts, appName: e.target.value })}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-500 dark:text-slate-400">Version</span>
              <input
                type="text"
                value={opts.version}
                onChange={(e) => setOpts({ ...opts, version: e.target.value })}
                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono-tabular text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Windows Architecture
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'universal', label: 'x64 + x86' },
                  { id: 'x64', label: 'x64 Only' },
                  { id: 'ia32', label: 'x86 (32-bit)' },
                ] as Array<{ id: WinArchOption; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => setOpts({ ...opts, arch: item.id })}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    opts.arch === item.id
                      ? 'bg-sky-600 text-white border-sky-500'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              EXE Package Format
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'both', label: 'Setup + Portable' },
                  { id: 'nsis', label: 'NSIS Setup' },
                  { id: 'portable', label: 'Portable EXE' },
                ] as Array<{ id: WinFormatOption; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  onClick={() => setOpts({ ...opts, format: item.id })}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    opts.format === item.id
                      ? 'bg-sky-600 text-white border-sky-500'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-5 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <span>OS Compatibility & Installer Features</span>
          </div>

          <div className="space-y-2.5 text-xs">
            <label className="flex items-center justify-between">
              <span className="text-slate-700 dark:text-slate-200">
                Win 7 / 8 Legacy GPU Safe Mode
              </span>
              <input
                type="checkbox"
                checked={opts.legacyGpuSafeMode}
                onChange={(e) => setOpts({ ...opts, legacyGpuSafeMode: e.target.checked })}
                className="h-4 w-4 accent-sky-600"
              />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-slate-700 dark:text-slate-200">
                Auto-Reboot Watchdog on Crash
              </span>
              <input
                type="checkbox"
                checked={opts.autoCrashReboot}
                onChange={(e) => setOpts({ ...opts, autoCrashReboot: e.target.checked })}
                className="h-4 w-4 accent-sky-600"
              />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-slate-700 dark:text-slate-200">
                Create Desktop Shortcut
              </span>
              <input
                type="checkbox"
                checked={opts.createDesktopShortcut}
                onChange={(e) => setOpts({ ...opts, createDesktopShortcut: e.target.checked })}
                className="h-4 w-4 accent-sky-600"
              />
            </label>
            <label className="flex items-center justify-between">
              <span className="text-slate-700 dark:text-slate-200">
                Associate .iso / .gba / .gb / .bin
              </span>
              <input
                type="checkbox"
                checked={opts.registerFileAssociations}
                onChange={(e) => setOpts({ ...opts, registerFileAssociations: e.target.checked })}
                className="h-4 w-4 accent-sky-600"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Verified Windows OS Matrix (Electron 22.3.27 LTS)
            </p>
            <p className="text-xs text-slate-700 dark:text-slate-200">
              Windows 7 SP1 · Windows 8 · Windows 8.1 · Windows 10 · Windows 11
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/70">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {language === 'ms'
                  ? 'Termasuk 2 trek muzik latar MP3, Cloud Save AES-256 & dwibahasa BM/EN.'
                  : 'Includes 2 bundled MP3 installation tracks, AES-256 Cloud Save & BM/EN pack.'}
              </p>
              {onOpenMusic && (
                <button
                  onClick={onOpenMusic}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Music className="h-3 w-3 text-sky-500" />
                  {language === 'ms' ? 'Dengar Muzik' : 'Play Music'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* One-line build command */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 p-4 flex items-center justify-between gap-3">
        <code className="font-mono-tabular text-xs text-sky-300 truncate">{buildCommand}</code>
        <button
          onClick={handleCopyCommand}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-800 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          <Copy className="h-3.5 w-3.5" />
          {copiedCmd ? 'Copied' : 'Copy'}
        </button>
      </div>

      {/* Package File Inspector */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 overflow-hidden">
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900">
          <FileCode2 className="h-4 w-4 text-sky-500 mr-1" />
          {fileNames.map((name) => (
            <button
              key={name}
              onClick={() => setSelectedFile(name)}
              className={`px-2.5 py-1 rounded text-[11px] font-mono-tabular transition-colors whitespace-nowrap ${
                selectedFile === name
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {name.split('/').pop()}
            </button>
          ))}
        </div>
        <pre className="p-4 bg-slate-950 text-slate-200 font-mono-tabular text-[11px] leading-relaxed overflow-x-auto max-h-64 win-scroll">
          {generatedFiles[selectedFile]}
        </pre>
      </div>
    </div>
  );
}
