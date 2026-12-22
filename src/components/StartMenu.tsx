import { useMemo, useState } from 'react';
import {
  Camera,
  Cpu,
  Gamepad2,
  Moon,
  Package,
  Power,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Sun,
  UploadCloud,
} from 'lucide-react';
import type { AppId, GameEntry, Language, OsProfile, ThemeMode } from '../types';

interface StartMenuProps {
  isOpen: boolean;
  language: Language;
  theme: ThemeMode;
  osList: OsProfile[];
  games: GameEntry[];
  onClose: () => void;
  onOpenApp: (id: AppId) => void;
  onLaunchOs: (os: OsProfile) => void;
  onLaunchGame: (game: GameEntry) => void;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
  onSystemReset: () => void;
}

export function StartMenu({
  isOpen,
  language,
  theme,
  osList,
  games,
  onClose,
  onOpenApp,
  onLaunchOs,
  onLaunchGame,
  onToggleTheme,
  onToggleLanguage,
  onSystemReset,
}: StartMenuProps) {
  const [query, setQuery] = useState('');

  const pinnedApps: Array<{ id: AppId; label: string; sub: string; icon: typeof Cpu; tone: string }> = [
    {
      id: 'setup',
      label: language === 'ms' ? 'Setup Pantas' : 'Quick Setup',
      sub: 'URL · Folder · QR',
      icon: UploadCloud,
      tone: 'bg-sky-600/15 text-sky-600 dark:text-sky-400',
    },
    {
      id: 'os-runner',
      label: language === 'ms' ? 'Multi-OS' : 'Multi-OS',
      sub: 'Win95–11 · macOS · Linux',
      icon: Cpu,
      tone: 'bg-indigo-600/15 text-indigo-600 dark:text-indigo-400',
    },
    {
      id: 'emulator',
      label: language === 'ms' ? 'Emulator Game' : 'Game Emulator',
      sub: 'PS1–PS5 · GB · Android',
      icon: Gamepad2,
      tone: 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400',
    },
    {
      id: 'controller',
      label: language === 'ms' ? 'Controller' : 'Controllers',
      sub: 'Gamepad · Keymap',
      icon: Sliders,
      tone: 'bg-amber-600/15 text-amber-600 dark:text-amber-400',
    },
    {
      id: 'media',
      label: language === 'ms' ? 'Kamera & Video' : 'Camera & Media',
      sub: 'Live · Online · Local',
      icon: Camera,
      tone: 'bg-rose-600/15 text-rose-600 dark:text-rose-400',
    },
    {
      id: 'diagnostics',
      label: language === 'ms' ? 'Auto-Baiki' : 'Auto-Repair',
      sub: 'Diagnosis · Reboot',
      icon: ShieldCheck,
      tone: 'bg-teal-600/15 text-teal-600 dark:text-teal-400',
    },
    {
      id: 'win-builder',
      label: language === 'ms' ? 'Build EXE' : 'Windows EXE',
      sub: 'Win 7/8/10/11 Pack',
      icon: Package,
      tone: 'bg-blue-600/15 text-blue-600 dark:text-blue-400',
    },
    {
      id: 'settings',
      label: language === 'ms' ? 'Tetapan' : 'Settings',
      sub: 'Theme · Policy',
      icon: Settings,
      tone: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
    },
  ];

  const filteredOs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return osList.slice(0, 4);
    return osList.filter((o) => o.name.toLowerCase().includes(q) || o.category.includes(q)).slice(0, 6);
  }, [osList, query]);

  const filteredGames = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return games.slice(0, 4);
    return games.filter((g) => g.title.toLowerCase().includes(q) || g.platformLabel.toLowerCase().includes(q)).slice(0, 6);
  }, [games, query]);

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-[900]" onClick={onClose} />
      <div
        role="dialog"
        aria-label="Start Menu"
        className="fixed bottom-14 left-1/2 -translate-x-1/2 z-[950] w-[min(620px,calc(100vw-20px))] max-h-[calc(100vh-80px)] rounded-xl border border-slate-200/80 dark:border-slate-700/70 mica-surface shadow-[0_28px_70px_-15px_rgba(2,6,23,0.55)] flex flex-col overflow-hidden animate-win-open"
      >
        {/* Search */}
        <div className="p-5 pb-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                language === 'ms'
                  ? 'Cari OS, game ROM, atau aplikasi...'
                  : 'Search OS, game ROMs, or apps...'
              }
              className="w-full rounded-lg border border-slate-300/80 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto win-scroll px-5 pb-4 space-y-5">
          {/* Pinned Apps */}
          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-3">
              {language === 'ms' ? 'Aplikasi Utama' : 'Pinned'}
            </p>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {pinnedApps.map((app) => {
                const Icon = app.icon;
                return (
                  <button
                    key={app.id}
                    onClick={() => {
                      onOpenApp(app.id);
                      onClose();
                    }}
                    className="flex flex-col items-center gap-2 rounded-lg p-3 text-center hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors"
                  >
                    <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${app.tone}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 w-full">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                        {app.label}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick launch OS & Games */}
          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200/70 dark:border-slate-800">
            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                {language === 'ms' ? 'Lancar OS Pantas' : 'Quick Boot OS'}
              </p>
              <div className="space-y-1">
                {filteredOs.map((os) => (
                  <button
                    key={os.id}
                    onClick={() => {
                      onLaunchOs(os);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors"
                  >
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                      {os.name}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      {os.version}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                {language === 'ms' ? 'Game Retro & ROM' : 'Retro Games & ROMs'}
              </p>
              <div className="space-y-1">
                {filteredGames.map((game) => (
                  <button
                    key={game.id}
                    onClick={() => {
                      onLaunchGame(game);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors"
                  >
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                      {game.title}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      {game.platformLabel}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-t border-slate-200/80 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/60">
          <div className="flex items-center gap-2">
            <button
              onClick={onToggleLanguage}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {language === 'ms' ? 'Bahasa: BM' : 'Language: EN'}
            </button>
            <button
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>
          <button
            onClick={() => {
              onSystemReset();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Power className="h-3.5 w-3.5" />
            {language === 'ms' ? 'Reboot Shell' : 'Reboot Shell'}
          </button>
        </div>
      </div>
    </>
  );
}
