import { useEffect, useState } from 'react';
import {
  Camera,
  Cpu,
  Gamepad2,
  LayoutGrid,
  Moon,
  Music,
  Package,
  ShieldCheck,
  Sliders,
  Sun,
  UploadCloud,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppId, AutoRepairSettings, Language, ThemeMode, WindowState } from '../types';

interface TaskbarProps {
  windows: Record<AppId, WindowState>;
  focusedId: AppId | null;
  startOpen: boolean;
  musicOpen: boolean;
  muted: boolean;
  theme: ThemeMode;
  language: Language;
  gamepadCount: number;
  repairSettings: AutoRepairSettings;
  cloudSyncEnabled: boolean;
  onToggleStart: () => void;
  onToggleMusic: () => void;
  onClickApp: (id: AppId) => void;
  onToggleMute: () => void;
  onToggleTheme: () => void;
  onToggleAutoFix: () => void;
  onToggleLanguage: () => void;
}

const PINNED_ORDER: Array<{ id: AppId; label: string; icon: typeof Cpu }> = [
  { id: 'setup', label: 'Quick Setup', icon: UploadCloud },
  { id: 'os-runner', label: 'Multi-OS', icon: Cpu },
  { id: 'emulator', label: 'Emulator', icon: Gamepad2 },
  { id: 'controller', label: 'Controller', icon: Sliders },
  { id: 'media', label: 'Media', icon: Camera },
  { id: 'diagnostics', label: 'Auto-Repair', icon: ShieldCheck },
  { id: 'win-builder', label: 'Build EXE', icon: Package },
];

export function Taskbar({
  windows,
  focusedId,
  startOpen,
  musicOpen,
  muted,
  theme,
  language,
  gamepadCount,
  repairSettings,
  cloudSyncEnabled,
  onToggleStart,
  onToggleMusic,
  onClickApp,
  onToggleMute,
  onToggleTheme,
  onToggleAutoFix,
  onToggleLanguage,
}: TaskbarProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [trayOpen, setTrayOpen] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const timeStr = now.toLocaleTimeString(language === 'ms' ? 'ms-MY' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const dateStr = now.toLocaleDateString(language === 'ms' ? 'ms-MY' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <>
      {trayOpen && (
        <>
          <div className="fixed inset-0 z-[900]" onClick={() => setTrayOpen(false)} />
          <div
            role="dialog"
            aria-label="Quick Settings"
            className="fixed bottom-14 right-3 z-[950] w-72 rounded-xl border border-slate-200/80 dark:border-slate-700/70 mica-surface shadow-2xl p-4 space-y-3 animate-win-open"
          >
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              {language === 'ms' ? 'Tetapan Pantas' : 'Quick Settings'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onToggleAutoFix}
                className={`flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  repairSettings.autoFixEnabled
                    ? 'bg-sky-600 text-white border-sky-500'
                    : 'bg-white/60 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
                <span className="text-xs font-medium whitespace-nowrap">
                  Auto-Repair {repairSettings.autoFixEnabled ? 'On' : 'Off'}
                </span>
              </button>

              <button
                onClick={onToggleMute}
                className={`flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  !muted
                    ? 'bg-sky-600 text-white border-sky-500'
                    : 'bg-white/60 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span className="text-xs font-medium whitespace-nowrap">
                  {muted ? 'Muted' : 'Audio On'}
                </span>
              </button>

              <button
                onClick={onToggleTheme}
                className="flex flex-col items-start gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-900/60 px-3 py-2.5 text-left text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                <span className="text-xs font-medium whitespace-nowrap">
                  {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                </span>
              </button>

              <button
                onClick={onToggleLanguage}
                className="flex flex-col items-start gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-900/60 px-3 py-2.5 text-left text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors"
              >
                <LayoutGrid className="h-4 w-4" />
                <span className="text-xs font-medium whitespace-nowrap">
                  {language === 'ms' ? 'BM / EN' : 'EN / BM'}
                </span>
              </button>
            </div>
            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center justify-between">
                <span>{language === 'ms' ? 'Gamepad Disambung' : 'Gamepads Connected'}</span>
                <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200">
                  {gamepadCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>{language === 'ms' ? 'Cloud Save KV' : 'Cloud Save KV'}</span>
                <span className="font-mono-tabular font-medium text-slate-800 dark:text-slate-200">
                  {cloudSyncEnabled ? 'AES-256' : 'Off'}
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      <footer className="fixed inset-x-0 bottom-0 h-12 z-[920] taskbar-glass border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between px-3 select-none">
        {/* Left spacer for true Windows 11 centered dock */}
        <div className="hidden sm:flex items-center gap-2 min-w-[120px] text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate">
          <span>OmniWin 11</span>
        </div>

        {/* Center pinned taskbar icons */}
        <nav aria-label="Taskbar Apps" className="flex items-center gap-1 mx-auto">
          <button
            onClick={onToggleStart}
            aria-label="Start Menu"
            title="Start"
            className={`relative flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
              startOpen
                ? 'bg-sky-600/20 text-sky-600 dark:text-sky-400'
                : 'hover:bg-slate-900/10 dark:hover:bg-white/10 text-sky-600 dark:text-sky-400'
            }`}
          >
            {/* Clean 4-pane Windows 11 geometric mark */}
            <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true">
              <rect x="2" y="2" width="7.2" height="7.2" rx="1.2" />
              <rect x="10.8" y="2" width="7.2" height="7.2" rx="1.2" />
              <rect x="2" y="10.8" width="7.2" height="7.2" rx="1.2" />
              <rect x="10.8" y="10.8" width="7.2" height="7.2" rx="1.2" />
            </svg>
          </button>

          {PINNED_ORDER.map((item) => {
            const Icon = item.icon;
            const win = windows[item.id];
            const isOpen = win?.isOpen;
            const isActive = isOpen && !win.isMinimized && focusedId === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onClickApp(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`relative flex h-9 w-9 items-center justify-center rounded-md transition-colors ${
                  isActive
                    ? 'bg-slate-900/12 dark:bg-white/15 text-sky-600 dark:text-sky-300'
                    : 'hover:bg-slate-900/10 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                {isOpen && (
                  <span
                    className={`absolute bottom-1 left-1/2 -translate-x-1/2 h-[2.5px] rounded-full transition-all ${
                      isActive ? 'w-4 bg-sky-500' : 'w-1.5 bg-slate-400 dark:bg-slate-500'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right system tray */}
        <div className="flex items-center gap-0.5 sm:min-w-[148px] justify-end">
          <button
            onClick={onToggleMusic}
            aria-label={language === 'ms' ? 'Muzik Latar' : 'Installation Music'}
            title={language === 'ms' ? 'Muzik Latar Pemasangan' : 'Installation Music'}
            className={`flex h-9 w-8 items-center justify-center rounded-md transition-colors ${
              musicOpen
                ? 'bg-sky-600/20 text-sky-600 dark:text-sky-400'
                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10'
            }`}
          >
            <Music className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => setTrayOpen((o) => !o)}
            aria-label="Quick Settings"
            className="flex items-center gap-1.5 h-9 px-2 rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 transition-colors"
          >
            <ShieldCheck
              className={`h-3.5 w-3.5 ${
                repairSettings.autoFixEnabled ? 'text-emerald-500' : 'text-slate-400'
              }`}
            />
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>

          <button
            onClick={() => setTrayOpen((o) => !o)}
            className="flex flex-col items-end justify-center h-9 px-2 rounded-md hover:bg-slate-900/10 dark:hover:bg-white/10 transition-colors leading-tight"
          >
            <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 tabular-nums">
              {timeStr}
            </span>
            <span className="hidden sm:inline text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              {dateStr}
            </span>
          </button>
        </div>
      </footer>
    </>
  );
}
