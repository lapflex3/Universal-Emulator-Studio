import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  FolderOpen,
  Link2,
  Loader2,
  Play,
  QrCode,
  ShieldCheck,
  StopCircle,
  Upload,
} from 'lucide-react';
import type {
  AutoRepairSettings,
  DiagnosticIncident,
  GameEntry,
  Language,
  MediaItem,
  OsProfile,
  RecoveryPlan,
} from '../types';
import {
  buildAutoLoadPlan,
  planToGameEntry,
  planToMediaItem,
  planToOsProfile,
  type AutoLoadPlan,
} from '../utils/autoLoader';
import { formatBytes } from '../utils/diagnostics';
import { WALLPAPERS } from '../data/catalog';
import { RecoveryOverlay } from './RecoveryOverlay';

interface QuickSetupAppProps {
  language: Language;
  repairSettings: AutoRepairSettings;
  osList: OsProfile[];
  muted: boolean;
  onAddAndLaunchOs: (os: OsProfile) => void;
  onAddAndLaunchGame: (game: GameEntry) => void;
  onAddMedia: (item: MediaItem) => void;
  onIncident: (incident: DiagnosticIncident) => void;
}

type Tab = 'link' | 'folder' | 'qr';

interface ScannedBatchItem {
  id: string;
  plan: AutoLoadPlan;
  objectUrl?: string;
}

const SAMPLE_INPUTS = [
  { label: 'Local Path: Windows 7 (.iso)', value: 'D:\\OS_Images\\windows7_sp1_x64.iso' },
  { label: 'Local Path: PS2 ROM (.bin)', value: 'C:\\ROMs\\PS2\\tekken_tag_ps2.bin' },
  { label: 'URL: Windows 98 SE (.iso)', value: 'https://images.omniwin.local/windows98se.iso' },
  { label: 'URL: Ubuntu 24.04 (.iso)', value: 'https://images.omniwin.local/ubuntu-24.04-desktop.iso' },
  { label: 'URL: GameBoy ROM (.gba)', value: 'https://roms.omniwin.local/pocket_snake.gba' },
  {
    label: 'Broken URL (Test Auto-Repair)',
    value: 'http://broken-host.invalid/missing_win11.iso',
  },
];

export function QuickSetupApp({
  language,
  repairSettings,
  osList,
  muted,
  onAddAndLaunchOs,
  onAddAndLaunchGame,
  onAddMedia,
  onIncident,
}: QuickSetupAppProps) {
  const [tab, setTab] = useState<Tab>('link');
  const [sourceInput, setSourceInput] = useState('');
  const [inspectedPlan, setInspectedPlan] = useState<AutoLoadPlan | null>(null);
  const [isSettingUp, setIsSettingUp] = useState(false);
  const [setupProgress, setSetupProgress] = useState<string[]>([]);
  const [batchItems, setBatchItems] = useState<ScannedBatchItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [activeFault, setActiveFault] = useState<{
    plan: AutoLoadPlan;
    rawLog: string;
    objectUrl?: string;
  } | null>(null);

  // QR scanner state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const [qrActive, setQrActive] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrResult, setQrResult] = useState<string | null>(null);
  const [shareTarget, setShareTarget] = useState<string>(osList[0]?.id || 'win11');
  const [shareQrDataUrl, setShareQrDataUrl] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const qrImageInputRef = useRef<HTMLInputElement | null>(null);

  // Generate structured scannable QR code JSON payload
  useEffect(() => {
    const os = osList.find((o) => o.id === shareTarget) || osList[0];
    if (!os) return;
    const payload = JSON.stringify({
      type: 'os',
      name: os.name,
      platform: os.category,
      ramMB: os.ramMB,
      url: `https://omniwin.local/boot/${encodeURIComponent(os.id)}.iso?name=${encodeURIComponent(os.name)}`,
    });
    void QRCode.toDataURL(payload, {
      width: 220,
      margin: 2,
      color: { dark: '#0f172a', light: '#f8fafc' },
    })
      .then(setShareQrDataUrl)
      .catch(() => setShareQrDataUrl(''));
  }, [shareTarget, osList]);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setQrActive(false);
  };

  useEffect(() => () => stopCamera(), []);
  useEffect(() => {
    if (tab !== 'qr') stopCamera();
  }, [tab]);

  // Live preview detection as user types URL or local folder path
  useEffect(() => {
    const trimmed = sourceInput.trim();
    if (trimmed.length >= 4) {
      setInspectedPlan(buildAutoLoadPlan(trimmed));
    } else {
      setInspectedPlan(null);
    }
  }, [sourceInput]);

  const commitLaunch = (plan: AutoLoadPlan, objectUrl?: string) => {
    if (plan.targetKind === 'os') {
      onAddAndLaunchOs(planToOsProfile(plan));
    } else if (plan.targetKind === 'game') {
      onAddAndLaunchGame(planToGameEntry(plan));
    } else {
      onAddMedia(planToMediaItem(plan, objectUrl));
    }
  };

  const executePlan = (plan: AutoLoadPlan, objectUrl?: string) => {
    setSetupProgress([]);
    setIsSettingUp(true);
    setInspectedPlan(plan);

    plan.steps.forEach((step, idx) => {
      window.setTimeout(() => {
        setSetupProgress((prev) => [...prev, step]);
        if (idx === plan.steps.length - 1) {
          if (plan.validationError) {
            setIsSettingUp(false);
            setActiveFault({
              plan,
              rawLog: plan.validationError,
              objectUrl,
            });
          } else {
            window.setTimeout(() => {
              setIsSettingUp(false);
              commitLaunch(plan, objectUrl);
            }, 260);
          }
        }
      }, 240 * (idx + 1));
    });
  };

  const handleUniversalSubmit = (overrideValue?: string) => {
    const raw = (overrideValue ?? sourceInput).trim();
    if (!raw) return;
    setSourceInput(raw);
    const plan = buildAutoLoadPlan(raw);
    executePlan(plan);
  };

  const processFiles = (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;

    const detectedItems: ScannedBatchItem[] = list.slice(0, 40).map((file) => {
      const plan = buildAutoLoadPlan(file.name, { forcedMode: 'file', sizeBytes: file.size });
      let objectUrl: string | undefined;
      if (plan.targetKind === 'video') {
        objectUrl = URL.createObjectURL(file);
        onAddMedia(planToMediaItem(plan, objectUrl));
      }
      return {
        id: `${file.name}_${file.size}_${Math.random().toString(36).slice(2, 5)}`,
        plan,
        objectUrl,
      };
    });

    setBatchItems((prev) => [...detectedItems, ...prev].slice(0, 50));

    if (detectedItems.length === 1 && detectedItems[0].plan.targetKind !== 'video') {
      executePlan(detectedItems[0].plan, detectedItems[0].objectUrl);
    }
  };

  const handleNativeDesktopFolder = async () => {
    const bridge = (
      window as unknown as {
        omniwinDesktop?: { pickFolder: () => Promise<string | null> };
      }
    ).omniwinDesktop;

    if (bridge?.pickFolder) {
      const picked = await bridge.pickFolder();
      if (picked) handleUniversalSubmit(picked);
      return;
    }
    folderInputRef.current?.click();
  };

  const startQrScanner = async () => {
    setQrError(null);
    setQrResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setQrActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const scanFrame = () => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || !streamRef.current) return;
        if (video.readyState === video.HAVE_ENOUGH_DATA) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height);
            if (code?.data) {
              setQrResult(code.data);
              stopCamera();
              const plan = buildAutoLoadPlan(code.data, { forcedMode: 'qr' });
              executePlan(plan);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };
      rafRef.current = requestAnimationFrame(scanFrame);
    } catch {
      setQrError(
        language === 'ms'
          ? 'Kamera tidak dapat diakses. Muat naik gambar QR atau guna pautan pantas.'
          : 'Camera unavailable. Upload a QR code image or paste an OS link/path instead.'
      );
      setQrActive(false);
    }
  };

  const handleQrImageUpload = (file: File | null) => {
    if (!file) return;
    setQrError(null);
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(data.data, data.width, data.height);
        if (decoded?.data) {
          setQrResult(decoded.data);
          const plan = buildAutoLoadPlan(decoded.data, { forcedMode: 'qr' });
          executePlan(plan);
        } else {
          setQrError('No valid QR code found in that image.');
        }
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      setQrError('Failed to read image file.');
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleRecoveryComplete = (repairPlan: RecoveryPlan, incident: DiagnosticIncident) => {
    onIncident(incident);
    const pending = activeFault;
    setActiveFault(null);
    if (!pending) return;

    const patchedPlan: AutoLoadPlan = {
      ...pending.plan,
      validationError: undefined,
      runtime: {
        ...pending.plan.runtime,
        renderer: repairPlan.safeConfigPatch.renderer || 'Canvas2D Safe',
        bootMode: repairPlan.safeConfigPatch.bootMode || 'Hypervisor Safe',
        ramMB: repairPlan.safeConfigPatch.ramMB || pending.plan.runtime.ramMB,
      },
    };
    commitLaunch(patchedPlan, pending.objectUrl);
  };

  return (
    <div className="relative h-full w-full flex flex-col overflow-hidden">
      {activeFault && (
        <RecoveryOverlay
          targetName={activeFault.plan.displayName}
          targetType={activeFault.plan.targetKind === 'video' ? 'os' : activeFault.plan.targetKind}
          rawLog={activeFault.rawLog}
          settings={repairSettings}
          muted={muted}
          onComplete={handleRecoveryComplete}
          onCancel={() => setActiveFault(null)}
        />
      )}

      {/* Hero banner */}
      <div className="relative h-32 sm:h-36 shrink-0 overflow-hidden border-b border-slate-200/80 dark:border-slate-800">
        <img
          src={WALLPAPERS.lab}
          alt="Auto-loader studio banner"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/70 to-slate-950/35" />
        <div className="absolute inset-0 flex flex-col justify-center px-6 py-4 max-w-3xl">
          <h1 className="font-display text-xl sm:text-2xl font-semibold text-white leading-tight">
            {language === 'ms' ? 'Auto-Loader Universal OS & Game ROM' : 'Universal Auto-Loader Engine'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
            {language === 'ms'
              ? 'Terima path folder tempatan (C:\\ROMs\\), URL imej terus, atau kod QR — auto-kesan platform, konfigurasi runtime & lancar serta-merta.'
              : 'Accepts local folder paths, direct image URLs, or QR scans — auto-detects target OS/platform, configures runtime parameters, and launches smoothly.'}
          </p>
        </div>
      </div>

      {/* Mode segmented tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 shrink-0">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
          {[
            { id: 'link' as Tab, label: language === 'ms' ? 'URL / Path Lokal' : 'Path / Image URL', icon: Link2 },
            { id: 'folder' as Tab, label: language === 'ms' ? 'Pilih Folder / Fail' : 'Browse Folder', icon: FolderOpen },
            { id: 'qr' as Tab, label: language === 'ms' ? 'Imbas QR' : 'Scan QR', icon: QrCode },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
          {repairSettings.autoFixEnabled ? 'Auto-Fix & Reboot Active' : 'Manual Mode'}
        </span>
      </div>

      {/* Main scrollable content */}
      <div className="flex-1 overflow-y-auto win-scroll p-6 space-y-5">
        {isSettingUp && (
          <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium text-sky-700 dark:text-sky-300">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Configuring runtime & booting environment...</span>
            </div>
            <ul className="space-y-1">
              {setupProgress.map((line) => (
                <li
                  key={line}
                  className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 font-mono-tabular"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {tab === 'link' && (
          <div className="space-y-5 max-w-4xl">
            <div className="space-y-2">
              <label
                htmlFor="autoload-input"
                className="block text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                {language === 'ms'
                  ? 'Masukkan path folder tempatan, URL imej OS/ROM, atau JSON payload QR'
                  : 'Enter a local folder path, direct OS/ROM image URL, or QR JSON payload'}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="autoload-input"
                  type="text"
                  value={sourceInput}
                  onChange={(e) => setSourceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleUniversalSubmit();
                  }}
                  placeholder="C:\ROMs\PS2\game.iso  or  https://host/ubuntu-24.04.iso"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-mono-tabular text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                />
                <button
                  onClick={() => handleUniversalSubmit()}
                  disabled={!sourceInput.trim() || isSettingUp}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-sky-600 text-white text-sm font-medium hover:bg-sky-500 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="h-4 w-4" />
                  Auto-Load & Launch
                </button>
              </div>
            </div>

            {/* Live Detected Runtime Plan Inspector */}
            {inspectedPlan && !isSettingUp && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/75 dark:bg-slate-900/60 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cpu className="h-4 w-4 text-sky-500 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      Detected Plan: {inspectedPlan.platformLabel}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                    Confidence: {inspectedPlan.confidence} · CRC {inspectedPlan.checksum}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Arch</p>
                    <p className="font-mono-tabular font-medium text-slate-800 dark:text-slate-100">
                      {inspectedPlan.runtime.arch}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Memory</p>
                    <p className="font-mono-tabular font-medium text-slate-800 dark:text-slate-100">
                      {inspectedPlan.runtime.ramMB} MB
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Renderer</p>
                    <p className="font-medium text-slate-800 dark:text-slate-100">
                      {inspectedPlan.runtime.renderer}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Win Compat</p>
                    <p className="font-medium text-emerald-600 dark:text-emerald-400 truncate">
                      {inspectedPlan.runtime.windowsCompatTier}
                    </p>
                  </div>
                </div>

                {inspectedPlan.warnings.length > 0 && (
                  <div className="space-y-1 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    {inspectedPlan.warnings.map((w) => (
                      <p key={w} className="text-[11px] text-amber-600 dark:text-amber-400">
                        • {w}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Quick Test Inputs */}
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {language === 'ms' ? 'Contoh pantas (path tempatan, URL & ujian auto-repair):' : 'Quick examples (local paths, URLs & fault recovery):'}
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {SAMPLE_INPUTS.map((item) => {
                  const isFaultTest = item.value.includes('broken-host');
                  return (
                    <button
                      key={item.value}
                      onClick={() => handleUniversalSubmit(item.value)}
                      className={`group flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                        isFaultTest
                          ? 'border-amber-500/40 bg-amber-500/5 hover:bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 hover:border-sky-500/60 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {isFaultTest && <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
                        <span className="text-xs font-medium truncate">{item.label}</span>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-sky-500" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'folder' && (
          <div className="space-y-5 max-w-3xl">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files) processFiles(e.dataTransfer.files);
              }}
              className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                isDragging
                  ? 'border-sky-500 bg-sky-500/10'
                  : 'border-slate-300 dark:border-slate-700 bg-white/50 dark:bg-slate-900/40'
              }`}
            >
              <Upload className="h-8 w-8 mx-auto text-sky-500 mb-3" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                {language === 'ms'
                  ? 'Tarik & lepas folder/fail ISO, ROM game, atau video di sini'
                  : 'Drag and drop OS images, game ROMs, or local videos here'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                .iso · .img · .vhd · .gba · .gb · .nes · .sfc · .bin · .apk · .exe · .mp4
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  webkitdirectory=""
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) processFiles(e.target.files);
                  }}
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) processFiles(e.target.files);
                  }}
                />
                <button
                  onClick={handleNativeDesktopFolder}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5" />
                  {language === 'ms' ? 'Pilih Folder' : 'Browse Folder'}
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {language === 'ms' ? 'Pilih Fail' : 'Select Files'}
                </button>
              </div>
            </div>

            {batchItems.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Indexed Files ({batchItems.length})
                </p>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50">
                  {batchItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                          {item.plan.displayName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                          {item.plan.platformLabel} · {item.plan.runtime.ramMB}MB · {item.plan.fileSizeLabel || formatBytes(0)} · {item.plan.checksum}
                        </p>
                      </div>
                      <button
                        onClick={() => executePlan(item.plan, item.objectUrl)}
                        className="px-3 py-1.5 rounded-md bg-sky-600 text-white text-xs font-medium hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
                      >
                        Launch
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'qr' && (
          <div className="grid md:grid-cols-2 gap-6 max-w-4xl">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {language === 'ms' ? 'Imbas Kod QR (OS / ROM)' : 'Scan QR Code'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Supports plain URLs, local paths, and structured JSON auto-loader payloads.
                </p>
              </div>

              <div className="relative aspect-video rounded-lg overflow-hidden bg-slate-950 border border-slate-800 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${qrActive ? 'block' : 'hidden'}`}
                />
                <canvas ref={canvasRef} className="hidden" />
                {!qrActive && (
                  <div className="text-center px-4">
                    <QrCode className="h-10 w-10 text-slate-600 mx-auto mb-2" />
                    <p className="text-xs text-slate-400 truncate max-w-[260px]">
                      {qrResult ? `Scanned: ${qrResult}` : 'Camera scanner standby'}
                    </p>
                  </div>
                )}
              </div>

              {qrError && (
                <p className="text-xs text-amber-600 dark:text-amber-400">{qrError}</p>
              )}

              <div className="flex flex-wrap gap-2">
                {!qrActive ? (
                  <button
                    onClick={startQrScanner}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-medium hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Start Camera
                  </button>
                ) : (
                  <button
                    onClick={stopCamera}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-500 transition-colors whitespace-nowrap shrink-0"
                  >
                    <StopCircle className="h-3.5 w-3.5" />
                    Stop Camera
                  </button>
                )}

                <input
                  ref={qrImageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleQrImageUpload(e.target.files?.[0] || null)}
                />
                <button
                  onClick={() => qrImageInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload QR Image
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 p-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Generate Auto-Load QR Code
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Encodes full OS runtime metadata (name, platform, RAM, boot URL) for instant scan-to-boot.
                </p>
              </div>

              <select
                value={shareTarget}
                onChange={(e) => setShareTarget(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
              >
                {osList.map((os) => (
                  <option key={os.id} value={os.id}>
                    {os.name} ({os.version})
                  </option>
                ))}
              </select>

              <div className="flex flex-col items-center gap-3 py-2">
                {shareQrDataUrl ? (
                  <img
                    src={shareQrDataUrl}
                    alt="Generated auto-load OS QR code"
                    className="h-44 w-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-2"
                  />
                ) : (
                  <div className="h-44 w-44 rounded-lg bg-slate-200 dark:bg-slate-800" />
                )}
                <button
                  onClick={() => {
                    const os = osList.find((o) => o.id === shareTarget);
                    if (os) onAddAndLaunchOs(os);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  <Play className="h-3.5 w-3.5" />
                  Boot This OS Now
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
