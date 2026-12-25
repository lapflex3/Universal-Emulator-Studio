import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Download,
  HardDrive,
  Keyboard,
  Maximize2,
  MousePointerClick,
  Pause,
  Play,
  RotateCcw,
  Send,
  Terminal,
  Upload,
} from 'lucide-react';
import type { Language, OsProfile, VmDiskSlot } from '../types';

interface V86Instance {
  run: () => Promise<void>;
  stop: () => Promise<void>;
  destroy: () => Promise<void>;
  restart: () => void;
  save_state: () => Promise<ArrayBuffer>;
  restore_state: (state: ArrayBuffer) => Promise<void>;
  get_instruction_counter: () => number;
  is_running: () => boolean;
  lock_mouse: () => void;
  keyboard_send_scancodes: (codes: number[]) => void;
  keyboard_send_text: (str: string) => void;
  screen_make_screenshot: () => HTMLElement;
  serial0_send: (data: string) => void;
  add_listener: (event: string, listener: (arg: unknown) => void) => void;
  remove_listener: (event: string, listener: (arg: unknown) => void) => void;
}

type V86Constructor = new (options: Record<string, unknown>) => V86Instance;

declare global {
  interface Window {
    V86?: V86Constructor;
  }
}

export interface RealVmMediaSource {
  slot: VmDiskSlot;
  url?: string;
  buffer?: ArrayBuffer;
  label: string;
}

interface RealVmViewProps {
  osProfile: OsProfile;
  mediaSource: RealVmMediaSource;
  language: Language;
  ramMBOverride: number;
  onRamChange: (ramMB: number) => void;
  onMountLocalImage: (file: File) => void;
  onFault: (rawLog: string) => void;
}

function ensureV86Loaded(): Promise<V86Constructor> {
  if (typeof window !== 'undefined' && typeof window.V86 === 'function') {
    return Promise.resolve(window.V86);
  }
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-v86-loader="true"]') as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.V86) resolve(window.V86);
        else reject(new Error('libv86.js loaded but window.V86 is undefined'));
      });
      existing.addEventListener('error', () => reject(new Error('Failed to load /v86/libv86.js')));
      return;
    }
    const script = document.createElement('script');
    script.src = '/v86/libv86.js';
    script.async = true;
    script.dataset.v86Loader = 'true';
    script.onload = () => {
      if (window.V86) resolve(window.V86);
      else reject(new Error('libv86.js loaded but window.V86 is undefined'));
    };
    script.onerror = () => reject(new Error('Failed to load /v86/libv86.js'));
    document.head.appendChild(script);
  });
}

function formatInstCount(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}G`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export function RealVmView({
  osProfile,
  mediaSource,
  language,
  ramMBOverride,
  onRamChange,
  onMountLocalImage,
  onFault,
}: RealVmViewProps) {
  const screenRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const emulatorRef = useRef<V86Instance | null>(null);
  const stateInputRef = useRef<HTMLInputElement | null>(null);
  const diskInputRef = useRef<HTMLInputElement | null>(null);
  const serialEndRef = useRef<HTMLDivElement | null>(null);
  const onFaultRef = useRef(onFault);
  onFaultRef.current = onFault;

  const [vmStatus, setVmStatus] = useState<'loading' | 'running' | 'paused' | 'error'>('loading');
  const [progress, setProgress] = useState<{ loaded: number; total: number; file: string } | null>(null);
  const [instructions, setInstructions] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [serialOpen, setSerialOpen] = useState(false);
  const [serialText, setSerialText] = useState('');
  const [serialInput, setSerialInput] = useState('');
  const [quickTypeOpen, setQuickTypeOpen] = useState(false);
  const [quickTypeText, setQuickTypeText] = useState('');
  const [bootNonce, setBootNonce] = useState(0);

  const flashMsg = useCallback((msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 3200);
  }, []);

  // Boot & lifecycle management for real v86 WebAssembly x86 VM
  useEffect(() => {
    let cancelled = false;
    let instance: V86Instance | null = null;

    const destroyPrevious = async () => {
      const prev = emulatorRef.current;
      emulatorRef.current = null;
      if (prev) {
        try {
          await prev.destroy();
        } catch {
          // Ignore teardown errors when switching images quickly
        }
      }
    };

    const boot = async () => {
      setVmStatus('loading');
      setProgress(null);
      setSerialText('');
      setInstructions(0);
      await destroyPrevious();
      if (cancelled || !screenRef.current) return;

      try {
        const V86Ctor = await ensureV86Loaded();
        if (cancelled || !screenRef.current) return;

        // Reset screen host contents cleanly for v86 text/canvas nodes
        const container = screenRef.current;
        container.innerHTML = '<div></div><canvas style="display:none"></canvas>';

        const memMB = Math.max(32, Math.min(512, ramMBOverride || osProfile.ramMB || 64));
        const options: Record<string, unknown> = {
          wasm_path: '/v86/v86.wasm',
          memory_size: memMB * 1024 * 1024,
          vga_memory_size: (memMB >= 128 ? 16 : 8) * 1024 * 1024,
          screen_container: container,
          bios: { url: '/v86/bios/seabios.bin' },
          vga_bios: { url: '/v86/bios/vgabios.bin' },
          autostart: true,
          disable_speaker: true,
          uart1: true,
        };

        const imgSpec: Record<string, unknown> = mediaSource.buffer
          ? { buffer: mediaSource.buffer.slice(0) }
          : mediaSource.url
            ? { url: mediaSource.url }
            : {};

        if (!imgSpec.buffer && !imgSpec.url) {
          throw new Error(`No bootable disk image attached for ${osProfile.name}.`);
        }

        if (mediaSource.slot === 'cdrom') {
          options.cdrom = imgSpec;
        } else if (mediaSource.slot === 'hda') {
          options.hda = imgSpec;
        } else if (mediaSource.slot === 'bzimage') {
          options.bzimage = imgSpec;
        } else {
          options.fda = imgSpec;
        }

        instance = new V86Ctor(options);
        emulatorRef.current = instance;

        instance.add_listener('download-progress', (raw) => {
          if (cancelled || emulatorRef.current !== instance) return;
          const e = raw as { loaded?: number; total?: number; file_name?: string };
          if (e && typeof e.loaded === 'number') {
            setProgress({
              loaded: e.loaded,
              total: typeof e.total === 'number' ? e.total : 0,
              file: String(e.file_name || mediaSource.label),
            });
          }
        });

        instance.add_listener('download-error', (raw) => {
          if (cancelled || emulatorRef.current !== instance) return;
          const e = raw as { file_name?: string; request?: { status?: number } };
          const status = e?.request?.status ?? 0;
          const log = `[NET] ERR_IMAGE_FETCH_CORS (0x00000403): Failed to load VM image "${e?.file_name || mediaSource.label}" (HTTP ${status || 'Network/CORS'}).`;
          setVmStatus('error');
          onFaultRef.current(log);
        });

        instance.add_listener('emulator-ready', () => {
          if (cancelled || emulatorRef.current !== instance) return;
          setProgress(null);
          setVmStatus('running');
        });

        instance.add_listener('emulator-started', () => {
          if (cancelled || emulatorRef.current !== instance) return;
          setVmStatus('running');
        });

        instance.add_listener('emulator-stopped', () => {
          if (cancelled || emulatorRef.current !== instance) return;
          setVmStatus('paused');
        });

        instance.add_listener('serial0-output-byte', (raw) => {
          if (cancelled || emulatorRef.current !== instance) return;
          const byte = Number(raw);
          if (!Number.isFinite(byte)) return;
          const ch = String.fromCharCode(byte);
          setSerialText((prev) => (prev.length > 6000 ? prev.slice(-5000) + ch : prev + ch));
        });
      } catch (err) {
        if (cancelled) return;
        const msg = (err as Error)?.message || 'Unable to initialize x86 WebAssembly CPU';
        setVmStatus('error');
        onFaultRef.current(`[BOOT] ERR_BIOS_NOT_FOUND (0x0000B105): ${msg}`);
      }
    };

    void boot();

    return () => {
      cancelled = true;
      if (emulatorRef.current === instance && instance) {
        emulatorRef.current = null;
        void instance.destroy().catch(() => {});
      }
    };
  }, [mediaSource.url, mediaSource.buffer, mediaSource.slot, mediaSource.label, osProfile.id, osProfile.name, osProfile.ramMB, ramMBOverride, bootNonce]);

  // Real CPU instruction counter polling (live from v86 WASM)
  useEffect(() => {
    const id = window.setInterval(() => {
      const emu = emulatorRef.current;
      if (emu && vmStatus === 'running') {
        try {
          setInstructions(emu.get_instruction_counter());
        } catch {
          // Ignore transient read while resetting
        }
      }
    }, 600);
    return () => window.clearInterval(id);
  }, [vmStatus]);

  useEffect(() => {
    if (serialOpen && serialEndRef.current) {
      serialEndRef.current.scrollIntoView({ block: 'end' });
    }
  }, [serialText, serialOpen]);

  const handleTogglePause = async () => {
    const emu = emulatorRef.current;
    if (!emu) return;
    if (vmStatus === 'running') {
      await emu.stop();
      setVmStatus('paused');
    } else {
      await emu.run();
      setVmStatus('running');
    }
  };

  const handleRestart = () => {
    const emu = emulatorRef.current;
    if (emu) {
      emu.restart();
      setVmStatus('running');
      flashMsg(language === 'ms' ? 'VM x86 dimulakan semula.' : 'x86 VM restarted.');
    } else {
      setBootNonce((n) => n + 1);
    }
  };

  const handleCtrlAltDel = () => {
    const emu = emulatorRef.current;
    if (!emu) return;
    emu.keyboard_send_scancodes([0x1d, 0x38, 0x53, 0xd3, 0xb8, 0x9d]);
    flashMsg('Sent Ctrl+Alt+Del to guest OS.');
  };

  const handleSaveSnapshot = async () => {
    const emu = emulatorRef.current;
    if (!emu) return;
    try {
      flashMsg(language === 'ms' ? 'Menyimpan snapshot RAM VM...' : 'Saving VM RAM snapshot...');
      const buffer = await emu.save_state();
      const blob = new Blob([buffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${osProfile.id}-state-${Date.now()}.bin`;
      a.click();
      URL.revokeObjectURL(url);
      flashMsg(
        language === 'ms'
          ? `Snapshot disimpan (${Math.round(buffer.byteLength / 1024 / 1024)} MB).`
          : `VM snapshot saved (${(buffer.byteLength / 1024 / 1024).toFixed(1)} MB).`
      );
    } catch (err) {
      flashMsg(`Snapshot failed: ${(err as Error).message}`);
    }
  };

  const handleRestoreSnapshot = async (file: File) => {
    const emu = emulatorRef.current;
    if (!emu) return;
    try {
      const buf = await file.arrayBuffer();
      await emu.restore_state(buf);
      setVmStatus('running');
      flashMsg(
        language === 'ms'
          ? `Snapshot dipulihkan daripada ${file.name}.`
          : `VM state restored from ${file.name}.`
      );
    } catch (err) {
      flashMsg(`Restore failed: ${(err as Error).message}`);
    }
  };

  const handleScreenshot = () => {
    const emu = emulatorRef.current;
    if (!emu) return;
    try {
      const img = emu.screen_make_screenshot() as HTMLImageElement;
      if (img?.src) {
        const a = document.createElement('a');
        a.href = img.src;
        a.download = `${osProfile.id}-screen-${Date.now()}.png`;
        a.click();
        flashMsg(language === 'ms' ? 'Tangkapan skrin disimpan.' : 'VM screenshot downloaded.');
      }
    } catch {
      flashMsg('Screenshot unavailable in current text mode.');
    }
  };

  const handleQuickTypeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emu = emulatorRef.current;
    if (!emu || !quickTypeText) return;
    emu.keyboard_send_text(`${quickTypeText}\n`);
    setQuickTypeText('');
    setQuickTypeOpen(false);
  };

  const handleSerialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emu = emulatorRef.current;
    if (!emu || !serialInput.trim()) return;
    emu.serial0_send(`${serialInput}\n`);
    setSerialInput('');
  };

  const toggleFullscreen = () => {
    if (!stageRef.current) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stageRef.current.requestFullscreen?.();
  };

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.loaded / progress.total) * 100))
      : null;

  return (
    <div ref={stageRef} className="relative h-full w-full flex flex-col bg-black overflow-hidden">
      {/* Real Hypervisor Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-slate-950 border-b border-slate-800 text-[11px] shrink-0">
        <div className="flex items-center gap-2 text-slate-300 font-mono-tabular min-w-0">
          <span
            className={`font-semibold ${
              vmStatus === 'running'
                ? 'text-emerald-400'
                : vmStatus === 'paused'
                  ? 'text-amber-400'
                  : vmStatus === 'error'
                    ? 'text-rose-400'
                    : 'text-sky-400'
            }`}
          >
            {vmStatus.toUpperCase()}
          </span>
          <span className="text-slate-600">·</span>
          <span className="truncate">{mediaSource.slot.toUpperCase()}: {mediaSource.label}</span>
          <span className="hidden sm:inline text-slate-600">·</span>
          <span className="hidden sm:inline text-slate-400">
            {formatInstCount(instructions)} inst
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <select
            aria-label="Guest RAM Size"
            value={ramMBOverride}
            onChange={(e) => onRamChange(Number(e.target.value))}
            className="h-6 px-1.5 rounded bg-slate-900 border border-slate-700 text-[11px] font-mono-tabular text-slate-200"
          >
            <option value={64}>64MB</option>
            <option value={128}>128MB</option>
            <option value={256}>256MB</option>
            <option value={512}>512MB</option>
          </select>

          <button
            onClick={() => void handleTogglePause()}
            title={vmStatus === 'running' ? 'Pause VM' : 'Resume VM'}
            className="flex h-6 w-6 items-center justify-center rounded border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            {vmStatus === 'running' ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>

          <button
            onClick={handleRestart}
            title="Reboot VM"
            className="flex h-6 w-6 items-center justify-center rounded border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <RotateCcw className="h-3 w-3" />
          </button>

          <button
            onClick={() => emulatorRef.current?.lock_mouse()}
            title="Capture Mouse (ESC to release)"
            className="inline-flex items-center gap-1 h-6 px-2 rounded border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            <MousePointerClick className="h-3 w-3" />
            <span className="hidden md:inline">Mouse</span>
          </button>

          <button
            onClick={handleCtrlAltDel}
            title="Send Ctrl+Alt+Del"
            className="h-6 px-1.5 rounded border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800 font-mono-tabular whitespace-nowrap"
          >
            C-A-D
          </button>

          <button
            onClick={() => setQuickTypeOpen((v) => !v)}
            title="Send text to keyboard"
            className={`flex h-6 w-6 items-center justify-center rounded border ${
              quickTypeOpen
                ? 'border-sky-500 bg-sky-600 text-white'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Keyboard className="h-3 w-3" />
          </button>

          <button
            onClick={() => setSerialOpen((v) => !v)}
            title="Toggle Serial UART0 Console"
            className={`flex h-6 w-6 items-center justify-center rounded border ${
              serialOpen
                ? 'border-sky-500 bg-sky-600 text-white'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
            }`}
          >
            <Terminal className="h-3 w-3" />
          </button>

          <button
            onClick={() => void handleSaveSnapshot()}
            title="Save VM RAM Snapshot (.bin)"
            className="flex h-6 w-6 items-center justify-center rounded border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-3 w-3" />
          </button>

          <input
            ref={stateInputRef}
            type="file"
            accept=".bin,.state"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleRestoreSnapshot(f);
              e.target.value = '';
            }}
          />
          <button
            onClick={() => stateInputRef.current?.click()}
            title="Restore VM RAM Snapshot"
            className="flex h-6 w-6 items-center justify-center rounded border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <Upload className="h-3 w-3" />
          </button>

          <input
            ref={diskInputRef}
            type="file"
            accept=".iso,.img,.bin,.fda,.hdd,.vhd,.raw"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onMountLocalImage(f);
              e.target.value = '';
            }}
          />
          <button
            onClick={() => diskInputRef.current?.click()}
            title="Mount local .ISO / .IMG / .BIN disk image"
            className="inline-flex items-center gap-1 h-6 px-2 rounded border border-sky-500/50 bg-sky-600/20 text-sky-300 hover:bg-sky-600/30 whitespace-nowrap"
          >
            <HardDrive className="h-3 w-3" />
            <span className="hidden md:inline">Mount ISO</span>
          </button>

          <button
            onClick={handleScreenshot}
            title="Screenshot"
            className="flex h-6 w-6 items-center justify-center rounded border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <Camera className="h-3 w-3" />
          </button>

          <button
            onClick={toggleFullscreen}
            title="Fullscreen VM"
            className="flex h-6 w-6 items-center justify-center rounded border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <Maximize2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="px-3 py-1 bg-sky-950/90 border-b border-sky-500/30 text-[11px] text-sky-200 shrink-0">
          {statusMsg}
        </div>
      )}

      {quickTypeOpen && (
        <form
          onSubmit={handleQuickTypeSubmit}
          className="flex items-center gap-2 px-3 py-1.5 bg-slate-900 border-b border-slate-800 shrink-0"
        >
          <input
            value={quickTypeText}
            onChange={(e) => setQuickTypeText(e.target.value)}
            placeholder={
              language === 'ms'
                ? 'Taip arahan untuk dihantar ke guest OS (cth: dir, ls -la)...'
                : 'Type text/command to send to guest OS (e.g. dir, ls -la)...'
            }
            autoFocus
            className="flex-1 bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-xs font-mono-tabular text-slate-100 focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-sky-600 text-white text-xs font-medium hover:bg-sky-500"
          >
            <Send className="h-3 w-3" />
            Send
          </button>
        </form>
      )}

      {/* Main VGA Screen Area */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center bg-black overflow-hidden">
        <div
          ref={screenRef}
          onClick={() => screenRef.current?.focus()}
          tabIndex={0}
          className="v86-screen-host outline-none"
        >
          <div />
          <canvas style={{ display: 'none' }} />
        </div>

        {vmStatus === 'loading' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/90 text-slate-200 gap-3 p-6">
            <p className="font-display text-base font-semibold">{osProfile.name}</p>
            <p className="text-xs font-mono-tabular text-slate-400">
              {progress
                ? `Loading ${progress.file.split('/').pop()} · ${(progress.loaded / 1024 / 1024).toFixed(2)} MB${pct !== null ? ` (${pct}%)` : ''}`
                : language === 'ms'
                  ? 'Memulakan SeaBIOS & x86 WebAssembly CPU...'
                  : 'Initializing SeaBIOS & x86 WebAssembly CPU...'}
            </p>
            <div className="w-56 h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-sky-500 rounded-full transition-all duration-150"
                style={{ width: `${pct !== null ? pct : 35}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Real Serial UART0 Console */}
      {serialOpen && (
        <div className="h-40 shrink-0 border-t border-slate-800 bg-slate-950 flex flex-col">
          <div className="flex-1 overflow-y-auto win-scroll px-3 py-2 font-mono-tabular text-[11px] text-emerald-300 whitespace-pre-wrap leading-relaxed">
            {serialText || 'UART0 serial ready (outputs appear when guest OS writes to COM1 / ttyS0).'}
            <div ref={serialEndRef} />
          </div>
          <form
            onSubmit={handleSerialSubmit}
            className="flex items-center gap-2 px-3 py-1.5 border-t border-slate-800"
          >
            <span className="text-[11px] font-mono-tabular text-emerald-500">COM1&gt;</span>
            <input
              value={serialInput}
              onChange={(e) => setSerialInput(e.target.value)}
              placeholder="Send serial line..."
              className="flex-1 bg-transparent text-xs font-mono-tabular text-slate-100 focus:outline-none"
            />
          </form>
        </div>
      )}

      {/* Subtle Bottom Hint */}
      <div className="px-3 py-1 bg-slate-950 border-t border-slate-900 flex items-center justify-between text-[10px] text-slate-500 shrink-0">
        <span className="truncate">
          {language === 'ms'
            ? 'v86 x86 WebAssembly · Klik skrin untuk fokus papan kekunci · Klik "Mouse" untuk kawal kursor GUI (ESC keluar)'
            : 'v86 x86 WebAssembly · Click screen for keyboard input · Click "Mouse" to lock cursor for GUI OS (ESC releases)'}
        </span>
        <span className="hidden sm:inline font-mono-tabular shrink-0">SeaBIOS · {ramMBOverride}MB</span>
      </div>
    </div>
  );
}
