import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  Gamepad2,
  HardDrive,
  Link2,
  Maximize2,
  RotateCcw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type {
  AutoRepairSettings,
  DiagnosticIncident,
  GameEntry,
  Language,
  OsProfile,
  RecoveryPlan,
  VmDiskSlot,
} from '../types';
import { FAULT_PRESETS } from '../data/catalog';
import { RecoveryOverlay } from './RecoveryOverlay';
import { RealVmView, type RealVmMediaSource } from './RealVmView';
import { playBootChime } from '../utils/audio';

interface OsRunnerAppProps {
  osList: OsProfile[];
  activeOsId: string;
  language: Language;
  repairSettings: AutoRepairSettings;
  muted: boolean;
  games: GameEntry[];
  vmBuffers: Record<string, ArrayBuffer>;
  onSelectOs: (id: string) => void;
  onUpdateOs: (os: OsProfile) => void;
  onMountLocalImage: (file: File) => Promise<void>;
  onBootImageUrl: (url: string, slot: VmDiskSlot) => void;
  onLaunchGame: (game: GameEntry) => void;
  onIncident: (incident: DiagnosticIncident) => void;
}

function detectSlotFromName(name: string, sizeBytes?: number): VmDiskSlot {
  const lower = name.toLowerCase();
  if (lower.endsWith('.iso')) return 'cdrom';
  if (lower.includes('bzimage') || lower.includes('vmlinuz')) return 'bzimage';
  if (lower.endsWith('.fda') || lower.endsWith('.flp')) return 'fda';
  if (typeof sizeBytes === 'number' && sizeBytes > 0 && sizeBytes <= 2.9 * 1024 * 1024) {
    return 'fda';
  }
  return 'hda';
}

export function OsRunnerApp({
  osList,
  activeOsId,
  language,
  repairSettings,
  muted,
  games,
  vmBuffers,
  onSelectOs,
  onUpdateOs,
  onMountLocalImage,
  onBootImageUrl,
  onLaunchGame,
  onIncident,
}: OsRunnerAppProps) {
  const activeOs = useMemo(
    () => osList.find((o) => o.id === activeOsId) || osList[0],
    [osList, activeOsId]
  );

  const [booting, setBooting] = useState(false);
  const [safeMode, setSafeMode] = useState(false);
  const [faultMenuOpen, setFaultMenuOpen] = useState(false);
  const [activeFault, setActiveFault] = useState<string | null>(null);
  const [lastFixNote, setLastFixNote] = useState<string | null>(null);
  const [urlBarOpen, setUrlBarOpen] = useState(false);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [ramOverride, setRamOverride] = useState<number>(64);

  const [notepadText, setNotepadText] = useState(
    'OmniWin 11 Multi-OS Sandbox\n\nEdit notes inside Windows 95/98 or mount a real Windows 95/98/DOS .IMG/.ISO into the v86 x86 VM.'
  );
  const [calcDisplay, setCalcDisplay] = useState('0');
  const [termLines, setTermLines] = useState<string[]>([
    'Ubuntu 24.04.1 LTS (Preview Shell)',
    'Select "Linux BusyBox (Real ISO)" in the left panel for a real x86 Linux VM.',
    'Type "help" for available commands.',
  ]);
  const [termInput, setTermInput] = useState('');
  const [rtosTick, setRtosTick] = useState(10420);
  const [rtosPaused, setRtosPaused] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const diskInputRef = useRef<HTMLInputElement | null>(null);

  const realVmSource: RealVmMediaSource | null = useMemo(() => {
    const buffer = vmBuffers[activeOs.id];
    if (buffer) {
      return {
        slot: activeOs.vmImage?.slot || detectSlotFromName(activeOs.name, buffer.byteLength),
        buffer,
        label: activeOs.shortName || activeOs.name,
      };
    }
    if (activeOs.vmImage?.isRealVm && activeOs.vmImage.url) {
      return {
        slot: activeOs.vmImage.slot,
        url: activeOs.vmImage.url,
        label: activeOs.shortName || activeOs.name,
      };
    }
    if (activeOs.sourceUrl && /\.(iso|img|bin|fda|flp|hdd|raw)(\?.*)?$/i.test(activeOs.sourceUrl)) {
      return {
        slot: detectSlotFromName(activeOs.sourceUrl),
        url: activeOs.sourceUrl,
        label: activeOs.shortName || activeOs.name,
      };
    }
    return null;
  }, [activeOs, vmBuffers]);

  const realVmList = useMemo(
    () => osList.filter((o) => Boolean(o.vmImage?.isRealVm || vmBuffers[o.id])),
    [osList, vmBuffers]
  );
  const previewList = useMemo(
    () => osList.filter((o) => !o.vmImage?.isRealVm && !vmBuffers[o.id]),
    [osList, vmBuffers]
  );

  useEffect(() => {
    const initialRam = activeOs.ramMB && activeOs.ramMB <= 512 ? activeOs.ramMB : 128;
    setRamOverride(initialRam);
    setLastFixNote(null);
    setActiveFault(null);
    if (!realVmSource) {
      setBooting(true);
      const t = window.setTimeout(() => setBooting(false), 450);
      return () => window.clearTimeout(t);
    } else {
      setBooting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOs?.id]);

  // RTOS preview live tick
  useEffect(() => {
    if (realVmSource || activeOs?.category !== 'rtos' || rtosPaused || booting || activeFault) return;
    const id = window.setInterval(() => setRtosTick((t) => t + 16), 250);
    return () => window.clearInterval(id);
  }, [realVmSource, activeOs?.category, rtosPaused, booting, activeFault]);

  const triggerPreviewBoot = (withChime = true) => {
    setBooting(true);
    setFaultMenuOpen(false);
    if (withChime) playBootChime(muted);
    window.setTimeout(() => setBooting(false), 500);
  };

  const handleTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = termInput.trim();
    if (!cmd) return;
    const lower = cmd.toLowerCase();
    let out = '';
    if (lower === 'help') {
      out = 'Commands: help, ls, whoami, uname -a, neofetch, date, clear, reboot';
    } else if (lower === 'ls') {
      out = 'Desktop  Documents  ROMs  BIOS  images  auto_repair.log';
    } else if (lower === 'whoami') {
      out = 'razif@omniwin';
    } else if (lower === 'uname -a') {
      out = 'Linux omniwin-preview 6.8.0-generic x86_64 GNU/Linux';
    } else if (lower === 'neofetch') {
      out = `OS: ${activeOs.name} | Arch: ${activeOs.arch} | RAM: ${activeOs.ramMB}MB | Mode: Preview Shell`;
    } else if (lower === 'date') {
      out = new Date().toString();
    } else if (lower === 'clear') {
      setTermLines([]);
      setTermInput('');
      return;
    } else if (lower === 'reboot') {
      setTermInput('');
      triggerPreviewBoot(true);
      return;
    } else {
      out = `bash: ${cmd}: command not found (try "help")`;
    }
    setTermLines((prev) => [...prev, `razif@omniwin:~$ ${cmd}`, out].slice(-20));
    setTermInput('');
  };

  const handleRecoveryComplete = (plan: RecoveryPlan, incident: DiagnosticIncident) => {
    onIncident(incident);
    setActiveFault(null);
    setSafeMode(true);
    setLastFixNote(`${plan.errorCode} repaired · ${plan.fixApplied}`);
    const safeRam = realVmSource ? 64 : plan.safeConfigPatch.ramMB || activeOs.ramMB;
    setRamOverride(safeRam);
    onUpdateOs({
      ...activeOs,
      renderer: plan.safeConfigPatch.renderer || activeOs.renderer,
      ramMB: realVmSource ? safeRam : plan.safeConfigPatch.ramMB || activeOs.ramMB,
      bootMode: plan.safeConfigPatch.bootMode || activeOs.bootMode,
    });
    if (!realVmSource) triggerPreviewBoot(true);
  };

  const handleSubmitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
      setActiveFault(`[NET] ERR_IMAGE_FETCH_CORS (0x00000403): Invalid URL scheme "${trimmed}". Use https://, http://, or /path.`);
      return;
    }
    onBootImageUrl(trimmed, detectSlotFromName(trimmed));
    setImageUrlInput('');
    setUrlBarOpen(false);
  };

  const toggleFullscreen = () => {
    if (!viewportRef.current) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void viewportRef.current.requestFullscreen?.();
  };

  const osFaults = FAULT_PRESETS.filter((f) => f.targetType === 'os' || f.id === 'bios');

  return (
    <div className="h-full w-full flex flex-col md:flex-row overflow-hidden">
      {/* Hidden local disk image picker */}
      <input
        ref={diskInputRef}
        type="file"
        accept=".iso,.img,.bin,.fda,.flp,.hdd,.vhd,.raw"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onMountLocalImage(f);
          e.target.value = '';
        }}
      />

      {/* Left sidebar OS catalog */}
      <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 flex flex-col max-h-44 md:max-h-none">
        <div className="p-3 border-b border-slate-200/70 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {language === 'ms' ? 'Mesin Maya & OS' : 'Virtual OS & VMs'}
            </p>
            <button
              onClick={() => diskInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-600 text-white text-[11px] font-medium hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
            >
              <HardDrive className="h-3 w-3" />
              Mount ISO
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto win-scroll p-2 space-y-3">
          {/* Real x86 WebAssembly VMs */}
          <div className="space-y-1">
            <p className="px-2 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
              {language === 'ms' ? 'VM x86 Sebenar (v86 WASM)' : 'Real x86 VMs (v86 WASM)'}
            </p>
            {realVmList.map((os) => {
              const selected = os.id === activeOs.id;
              return (
                <button
                  key={os.id}
                  onClick={() => onSelectOs(os.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors ${
                    selected
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-800 dark:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{os.name}</p>
                    <p
                      className={`text-[10px] font-mono-tabular truncate ${
                        selected ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {os.vmImage?.slot.toUpperCase() || 'DISK'} · {os.vmImage?.sizeLabel || os.fileSizeLabel || 'LOCAL'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Preview Shells (user can mount own ISO/IMG) */}
          <div className="space-y-1 pt-2 border-t border-slate-200/70 dark:border-slate-800">
            <p className="px-2 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {language === 'ms' ? 'Profil & Shell Pratonton' : 'Preview Profiles (Mount ISO)'}
            </p>
            {previewList.map((os) => {
              const selected = os.id === activeOs.id;
              return (
                <button
                  key={os.id}
                  onClick={() => onSelectOs(os.id)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                    selected
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{os.name}</p>
                    <p
                      className={`text-[10px] truncate ${
                        selected ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {os.version} · {os.arch}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Right VM Stage */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* VM Header Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 shrink-0">
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeOs.name}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
              {realVmSource
                ? `REAL x86 VM · v86 WASM · ${safeMode ? 'Safe Mode' : 'SeaBIOS'}`
                : `Preview Shell · ${activeOs.arch} · ${activeOs.ramMB}MB`}
            </p>
          </div>

          <div className="flex items-center gap-1.5 relative">
            <button
              onClick={() => setUrlBarOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Boot URL</span>
            </button>

            {!realVmSource && (
              <button
                onClick={() => triggerPreviewBoot(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reboot
              </button>
            )}

            <div className="relative">
              <button
                onClick={() => setFaultMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-amber-500/50 bg-amber-500/10 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Test Fault</span>
              </button>
              {faultMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setFaultMenuOpen(false)} />
                  <div className="absolute right-0 mt-1.5 w-52 z-30 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 space-y-0.5">
                    {osFaults.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => {
                          setFaultMenuOpen(false);
                          setActiveFault(f.rawLog);
                        }}
                        className="w-full text-left px-3 py-2 rounded-md text-xs text-slate-700 dark:text-slate-200 hover:bg-amber-500/10 hover:text-amber-600 dark:hover:text-amber-300 transition-colors"
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {!realVmSource && (
              <button
                onClick={toggleFullscreen}
                aria-label="Fullscreen"
                className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Boot URL Inline Bar */}
        {urlBarOpen && (
          <form
            onSubmit={handleSubmitUrl}
            className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0"
          >
            <input
              type="text"
              value={imageUrlInput}
              onChange={(e) => setImageUrlInput(e.target.value)}
              placeholder="https://example.com/os-image.iso or .img (requires CORS)..."
              autoFocus
              className="flex-1 min-w-0 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-mono-tabular text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-md bg-sky-600 text-white text-xs font-semibold hover:bg-sky-500 whitespace-nowrap shrink-0"
            >
              Boot in VM
            </button>
          </form>
        )}

        {lastFixNote && (
          <div className="flex items-center gap-2 px-4 py-1.5 bg-emerald-500/10 border-b border-emerald-500/30 text-[11px] text-emerald-700 dark:text-emerald-300 shrink-0">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{lastFixNote}</span>
          </div>
        )}

        {/* Active VM / Preview Viewport */}
        <div ref={viewportRef} className="relative flex-1 min-h-0 overflow-hidden bg-black">
          {activeFault && (
            <RecoveryOverlay
              targetName={activeOs.name}
              targetType="os"
              rawLog={activeFault}
              settings={repairSettings}
              muted={muted}
              onComplete={handleRecoveryComplete}
              onCancel={() => setActiveFault(null)}
            />
          )}

          {realVmSource ? (
            <RealVmView
              osProfile={activeOs}
              mediaSource={realVmSource}
              language={language}
              ramMBOverride={ramOverride}
              onRamChange={setRamOverride}
              onMountLocalImage={(file) => void onMountLocalImage(file)}
              onFault={(rawLog) => setActiveFault(rawLog)}
            />
          ) : booting ? (
            <div className="h-full w-full flex flex-col items-center justify-center bg-black text-slate-200 gap-4 p-6">
              <Cpu className="h-9 w-9 text-sky-400" />
              <div className="text-center space-y-1">
                <p className="font-display text-lg font-medium">{activeOs.name}</p>
                <p className="text-xs font-mono-tabular text-slate-400">
                  {safeMode ? 'Starting Safe Mode preview shell...' : `Opening ${activeOs.shortName} preview shell...`}
                </p>
              </div>
            </div>
          ) : activeOs.id === 'win95' || activeOs.id === 'win98' ? (
            <div className="h-full w-full bg-[#008080] flex flex-col justify-between p-4 text-slate-900 select-none">
              <div className="flex items-center justify-between gap-2 bg-[#c0c0c0] border border-slate-700 px-3 py-1.5 text-[11px] mb-3">
                <span className="truncate font-medium">
                  {language === 'ms'
                    ? 'Pratonton desktop — muat naik fail .IMG/.ISO Windows 95/98 anda untuk boot x86 sebenar.'
                    : 'Desktop preview — mount your own Windows 95/98 .IMG/.ISO to boot real x86 hardware.'}
                </span>
                <button
                  onClick={() => diskInputRef.current?.click()}
                  className="px-2 py-0.5 bg-[#000080] text-white font-bold whitespace-nowrap shrink-0"
                >
                  Mount Image
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-[110px_1fr] gap-4 flex-1 min-h-0">
                <div className="flex md:flex-col gap-4 text-white text-[11px] font-medium">
                  <div className="flex flex-col items-center gap-1 w-16 text-center">
                    <div className="h-9 w-9 bg-slate-200 border border-slate-500 flex items-center justify-center text-slate-900 font-bold text-xs">
                      PC
                    </div>
                    <span>My Computer</span>
                  </div>
                  <div className="flex flex-col items-center gap-1 w-16 text-center">
                    <div className="h-9 w-9 bg-amber-200 border border-slate-500 flex items-center justify-center text-slate-900 font-bold text-xs">
                      DOS
                    </div>
                    <span>MS-DOS</span>
                  </div>
                </div>
                <div className="bg-[#c0c0c0] border-2 border-t-white border-l-white border-r-slate-700 border-b-slate-700 flex flex-col max-h-64 md:max-h-80 shadow-md">
                  <div className="bg-[#000080] text-white text-xs font-bold px-2 py-1 flex items-center justify-between">
                    <span>Notepad - welcome.txt</span>
                    <span>_</span>
                  </div>
                  <textarea
                    value={notepadText}
                    onChange={(e) => setNotepadText(e.target.value)}
                    className="flex-1 bg-white text-slate-900 font-mono text-xs p-2 resize-none focus:outline-none select-text"
                  />
                </div>
              </div>
              <div className="h-8 -mx-4 -mb-4 bg-[#c0c0c0] border-t-2 border-white flex items-center justify-between px-2 text-xs">
                <button
                  onClick={() => triggerPreviewBoot(true)}
                  className="px-3 py-0.5 font-bold bg-[#c0c0c0] border-2 border-t-white border-l-white border-r-slate-700 border-b-slate-700"
                >
                  Start
                </button>
                <span className="px-2 py-0.5 border border-t-slate-600 border-l-slate-600 border-r-white border-b-white font-mono-tabular">
                  {activeOs.shortName}
                </span>
              </div>
            </div>
          ) : activeOs.category === 'unix' ? (
            <div className="h-full w-full bg-[#1e1022] text-slate-100 flex flex-col font-mono text-xs p-4">
              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10 text-slate-300">
                <div className="flex items-center gap-2 min-w-0">
                  <Terminal className="h-4 w-4 text-orange-400 shrink-0" />
                  <span className="truncate">razif@omniwin: ~ ({activeOs.name})</span>
                </div>
                <button
                  onClick={() => onSelectOs('vm-linux')}
                  className="px-2.5 py-1 rounded bg-orange-600 text-white text-[11px] font-sans font-medium hover:bg-orange-500 whitespace-nowrap shrink-0"
                >
                  Boot Real Linux ISO
                </button>
              </div>
              <div className="flex-1 overflow-y-auto win-scroll space-y-1.5 leading-relaxed">
                {termLines.map((line, i) => (
                  <p key={i} className={line.startsWith('razif@') ? 'text-emerald-400' : 'text-slate-200'}>
                    {line}
                  </p>
                ))}
              </div>
              <form onSubmit={handleTerminalSubmit} className="flex items-center gap-2 pt-3 border-t border-white/10">
                <span className="text-emerald-400 shrink-0">razif@omniwin:~$</span>
                <input
                  value={termInput}
                  onChange={(e) => setTermInput(e.target.value)}
                  placeholder="Type help, neofetch, ls, uname -a..."
                  className="flex-1 bg-transparent text-slate-100 focus:outline-none placeholder:text-slate-500"
                />
              </form>
            </div>
          ) : activeOs.category === 'rtos' ? (
            <div className="h-full w-full bg-slate-950 text-slate-100 p-5 flex flex-col gap-4 overflow-y-auto win-scroll">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-display text-base font-semibold">{activeOs.name} Scheduler (Preview)</h4>
                  <p className="text-xs font-mono-tabular text-slate-400">
                    System Tick: {rtosTick} ms · Heap Free: {activeOs.ramMB - 14} MB
                  </p>
                </div>
                <button
                  onClick={() => setRtosPaused((p) => !p)}
                  className="px-3 py-1.5 rounded-md bg-indigo-600 text-xs font-medium text-white hover:bg-indigo-500"
                >
                  {rtosPaused ? 'Resume Scheduler' : 'Pause Tick'}
                </button>
              </div>
              <table className="w-full text-left text-xs border border-slate-800">
                <thead className="bg-slate-900 text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Task</th>
                    <th className="px-3 py-2">Priority</th>
                    <th className="px-3 py-2">State</th>
                    <th className="px-3 py-2 text-right">Stack</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 font-mono-tabular">
                  <tr>
                    <td className="px-3 py-2 text-slate-100">hid_controller_poll</td>
                    <td className="px-3 py-2 text-slate-300">High (4)</td>
                    <td className="px-3 py-2 text-emerald-400">{rtosPaused ? 'Suspended' : 'Running'}</td>
                    <td className="px-3 py-2 text-right text-slate-300">2.4 KB</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-100">watchdog_auto_repair</td>
                    <td className="px-3 py-2 text-slate-300">Critical (5)</td>
                    <td className="px-3 py-2 text-emerald-400">Armed</td>
                    <td className="px-3 py-2 text-right text-slate-300">1.8 KB</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : activeOs.id === 'ios' ? (
            <div className="h-full w-full flex items-center justify-center bg-slate-900 p-4">
              <div className="w-[240px] h-full max-h-[430px] rounded-[2rem] border-4 border-slate-700 bg-gradient-to-b from-slate-900 via-sky-950 to-slate-950 p-4 flex flex-col justify-between shadow-2xl">
                <div className="mx-auto h-4 w-20 rounded-full bg-black" />
                <div className="space-y-3">
                  <div className="rounded-xl bg-black/50 px-3 py-2 text-right font-mono-tabular text-xl text-white">
                    {calcDisplay}
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-xs font-medium">
                    {['7', '8', '9', '/', '4', '5', '6', '*', '1', '2', '3', '-', '0', 'C', '=', '+'].map((key) => (
                      <button
                        key={key}
                        onClick={() => {
                          if (key === 'C') setCalcDisplay('0');
                          else if (key === '=') {
                            try {
                              if (/^[0-9+\-*/.\s]+$/.test(calcDisplay)) {
                                // eslint-disable-next-line no-new-func
                                const res = Function(`"use strict";return (${calcDisplay})`)();
                                setCalcDisplay(String(res).slice(0, 10));
                              }
                            } catch {
                              setCalcDisplay('Error');
                            }
                          } else {
                            setCalcDisplay((prev) => (prev === '0' ? key : (prev + key).slice(0, 12)));
                          }
                        }}
                        className={`h-9 rounded-lg ${
                          key === '=' || ['+', '-', '*', '/'].includes(key)
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-white hover:bg-slate-700'
                        }`}
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mx-auto h-1 w-24 rounded-full bg-white/40" />
              </div>
            </div>
          ) : activeOs.category === 'console' ? (
            <div className="h-full w-full bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 p-6 flex flex-col justify-between text-white overflow-y-auto win-scroll">
              <div>
                <p className="text-xs text-sky-300 font-medium">PlayStation System Deck</p>
                <h4 className="font-display text-2xl font-semibold mt-1">PS1 · PS2 · PS3 · PS4 · PS5</h4>
                <p className="text-xs text-slate-300 mt-1 max-w-md">
                  Select a title below to launch in the emulator with DualSense mapping and HLE BIOS recovery.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-6">
                {games.slice(0, 6).map((g) => (
                  <button
                    key={g.id}
                    onClick={() => onLaunchGame(g)}
                    className="rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 p-3 text-left transition-colors"
                  >
                    <p className="text-xs font-semibold truncate">{g.title}</p>
                    <p className="text-[11px] text-sky-200 mt-0.5">{g.platformLabel}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div
              className="h-full w-full flex flex-col justify-between p-5 text-white"
              style={{
                background: `linear-gradient(145deg, ${activeOs.themeColor} 0%, #0f172a 78%)`,
              }}
            >
              <div className="flex items-center justify-between text-xs text-white/85 pb-3 border-b border-white/15">
                <span className="font-semibold">{activeOs.name} · Preview Profile</span>
                <span className="font-mono-tabular">{activeOs.arch} · {activeOs.ramMB} MB</span>
              </div>

              <div className="my-auto max-w-lg space-y-4">
                <h4 className="font-display text-2xl font-semibold">{activeOs.name}</h4>
                <p className="text-sm text-white/85 leading-relaxed">
                  {language === 'ms'
                    ? 'Imej OS berhak cipta / ARM ini tidak disertakan. Anda boleh memasang fail .ISO / .IMG x86 anda sendiri terus ke dalam VM v86 sebenar, atau beralih ke KolibriOS / Linux / FreeDOS / Windows 1.01 di panel kiri.'
                    : 'Copyrighted or ARM-native OS images are not bundled. Mount your own x86 .ISO / .IMG disk image straight into the real v86 VM, or boot KolibriOS / Linux / FreeDOS / Windows 1.01 from the left sidebar.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => diskInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-slate-900 text-xs font-semibold hover:bg-slate-100 transition-colors"
                  >
                    <HardDrive className="h-4 w-4" />
                    {language === 'ms' ? 'Pasang .ISO / .IMG Ke VM Sebenar' : 'Mount Local .ISO / .IMG into Real VM'}
                  </button>
                  <button
                    onClick={() => onSelectOs('vm-kolibri')}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/15 text-white text-xs font-medium hover:bg-white/25 transition-colors"
                  >
                    <Cpu className="h-4 w-4" />
                    Boot KolibriOS (Real GUI)
                  </button>
                  <button
                    onClick={() => onLaunchGame(games[0])}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/15 text-white text-xs font-medium hover:bg-white/25 transition-colors"
                  >
                    <Gamepad2 className="h-4 w-4" />
                    Retro Emulator
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-white/70 pt-3 border-t border-white/15">
                <span>Hypervisor: v86 WebAssembly x86</span>
                <span>Auto-Repair: Armed</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
