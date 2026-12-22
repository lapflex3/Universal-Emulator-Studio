import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cpu,
  Gamepad2,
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
} from '../types';
import { FAULT_PRESETS } from '../data/catalog';
import { RecoveryOverlay } from './RecoveryOverlay';
import { playBootChime } from '../utils/audio';

interface OsRunnerAppProps {
  osList: OsProfile[];
  activeOsId: string;
  language: Language;
  repairSettings: AutoRepairSettings;
  muted: boolean;
  games: GameEntry[];
  onSelectOs: (id: string) => void;
  onUpdateOs: (os: OsProfile) => void;
  onLaunchGame: (game: GameEntry) => void;
  onIncident: (incident: DiagnosticIncident) => void;
}

export function OsRunnerApp({
  osList,
  activeOsId,
  language,
  repairSettings,
  muted,
  games,
  onSelectOs,
  onUpdateOs,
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
  const [notepadText, setNotepadText] = useState(
    'OmniWin 11 Multi-OS Sandbox\n\nEdit notes inside Windows 95/98 or test Auto-Repair from the toolbar.'
  );
  const [calcDisplay, setCalcDisplay] = useState('0');
  const [termLines, setTermLines] = useState<string[]>([
    'Ubuntu 24.04.1 LTS (OmniWin Kernel 6.8.0-generic)',
    'Type "help" for available commands.',
  ]);
  const [termInput, setTermInput] = useState('');
  const [rtosTick, setRtosTick] = useState(10420);
  const [rtosPaused, setRtosPaused] = useState(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const triggerBoot = (withChime = true) => {
    setBooting(true);
    setFaultMenuOpen(false);
    if (withChime) playBootChime(muted);
    window.setTimeout(() => setBooting(false), 620);
  };

  useEffect(() => {
    triggerBoot(false);
    setLastFixNote(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOs?.id]);

  // RTOS live tick simulation
  useEffect(() => {
    if (activeOs?.category !== 'rtos' || rtosPaused || booting || activeFault) return;
    const id = window.setInterval(() => setRtosTick((t) => t + 16), 250);
    return () => window.clearInterval(id);
  }, [activeOs?.category, rtosPaused, booting, activeFault]);

  const handleTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = termInput.trim();
    if (!cmd) return;
    const lower = cmd.toLowerCase();
    let out = '';
    if (lower === 'help') {
      out = 'Commands: help, ls, whoami, uname -a, neofetch, date, ps, cat /etc/os-release, clear, reboot';
    } else if (lower === 'ls') {
      out = 'Desktop  Documents  ROMs  BIOS  images  auto_repair.log';
    } else if (lower === 'whoami') {
      out = 'razif@omniwin';
    } else if (lower === 'uname -a') {
      out = 'Linux omniwin-vm 6.8.0-45-generic #45-Ubuntu x86_64 GNU/Linux';
    } else if (lower === 'neofetch') {
      out = `OS: ${activeOs.name} | Arch: ${activeOs.arch} | RAM: ${activeOs.ramMB}MB | Renderer: ${activeOs.renderer}`;
    } else if (lower === 'date') {
      out = new Date().toString();
    } else if (lower === 'ps') {
      out = 'PID 1 systemd | PID 142 emu-bridge | PID 209 auto-diagnosis-watchdog';
    } else if (lower === 'cat /etc/os-release') {
      out = `PRETTY_NAME="${activeOs.name}"\nVERSION_ID="${activeOs.version}"\nID=ubuntu`;
    } else if (lower === 'clear') {
      setTermLines([]);
      setTermInput('');
      return;
    } else if (lower === 'reboot') {
      setTermInput('');
      triggerBoot(true);
      setTermLines(['System rebooted cleanly.']);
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
    onUpdateOs({
      ...activeOs,
      renderer: plan.safeConfigPatch.renderer || activeOs.renderer,
      ramMB: plan.safeConfigPatch.ramMB || activeOs.ramMB,
      bootMode: plan.safeConfigPatch.bootMode || activeOs.bootMode,
    });
    triggerBoot(true);
  };

  const toggleFullscreen = () => {
    if (!viewportRef.current) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void viewportRef.current.requestFullscreen?.();
    }
  };

  const osFaults = FAULT_PRESETS.filter((f) => f.targetType === 'os' || f.id === 'bios');

  return (
    <div className="h-full w-full flex flex-col md:flex-row overflow-hidden">
      {/* Left sidebar OS catalog */}
      <aside className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50 flex flex-col max-h-40 md:max-h-none">
        <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            {language === 'ms' ? 'Senarai OS' : 'OS Environments'} ({osList.length})
          </p>
        </div>
        <div className="flex-1 overflow-y-auto win-scroll p-2 space-y-1 flex md:block gap-1 overflow-x-auto">
          {osList.map((os) => {
            const selected = os.id === activeOs.id;
            return (
              <button
                key={os.id}
                onClick={() => onSelectOs(os.id)}
                className={`shrink-0 md:w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left transition-colors ${
                  selected
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">{os.name}</p>
                  <p
                    className={`text-[11px] truncate ${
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
      </aside>

      {/* Right VM Stage */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* VM Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40 shrink-0">
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeOs.name}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
              {activeOs.ramMB}MB RAM · {activeOs.renderer} · {safeMode ? 'Safe Mode' : activeOs.bootMode}
            </p>
          </div>

          <div className="flex items-center gap-1.5 relative">
            <button
              onClick={() => triggerBoot(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reboot
            </button>

            <div className="relative">
              <button
                onClick={() => setFaultMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-amber-500/50 bg-amber-500/10 text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Test Fault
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

            <button
              onClick={toggleFullscreen}
              aria-label="Fullscreen"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {lastFixNote && (
          <div className="flex items-center gap-2 px-4 py-1.5 bg-emerald-500/10 border-b border-emerald-500/30 text-[11px] text-emerald-700 dark:text-emerald-300 shrink-0">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{lastFixNote}</span>
          </div>
        )}

        {/* Active Simulated OS Screen */}
        <div ref={viewportRef} className="relative flex-1 min-h-0 overflow-hidden bg-slate-950">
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

          {booting ? (
            <div className="h-full w-full flex flex-col items-center justify-center bg-black text-slate-200 gap-4 p-6">
              <Cpu className="h-9 w-9 text-sky-400" />
              <div className="text-center space-y-1">
                <p className="font-display text-lg font-medium">{activeOs.name}</p>
                <p className="text-xs font-mono-tabular text-slate-400">
                  {safeMode ? 'Starting Safe Mode verified kernel...' : `Booting ${activeOs.bootMode} · ${activeOs.ramMB}MB RAM...`}
                </p>
              </div>
              <div className="w-48 h-1 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full w-2/3 bg-sky-500 rounded-full" />
              </div>
            </div>
          ) : activeOs.id === 'win95' || activeOs.id === 'win98' ? (
            /* Authentic Classic Windows 95 / 98 Desktop */
            <div className="h-full w-full bg-[#008080] flex flex-col justify-between p-4 text-slate-900 select-none">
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

                {/* Classic Notepad */}
                <div className="bg-[#c0c0c0] border-2 border-t-white border-l-white border-r-slate-700 border-b-slate-700 flex flex-col max-h-72 md:max-h-80 shadow-md">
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
                  onClick={() => triggerBoot(true)}
                  className="px-3 py-0.5 font-bold bg-[#c0c0c0] border-2 border-t-white border-l-white border-r-slate-700 border-b-slate-700 active:border-t-slate-700 active:border-l-slate-700"
                >
                  Start
                </button>
                <span className="px-2 py-0.5 border border-t-slate-600 border-l-slate-600 border-r-white border-b-white font-mono-tabular">
                  {activeOs.shortName}
                </span>
              </div>
            </div>
          ) : activeOs.category === 'unix' ? (
            /* Interactive Linux Ubuntu Terminal */
            <div className="h-full w-full bg-[#1e1022] text-slate-100 flex flex-col font-mono text-xs p-4">
              <div className="flex items-center gap-2 pb-2 mb-2 border-b border-white/10 text-slate-300">
                <Terminal className="h-4 w-4 text-orange-400" />
                <span>razif@omniwin: ~ ({activeOs.name})</span>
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
            /* Real-Time OS Task Scheduler */
            <div className="h-full w-full bg-slate-950 text-slate-100 p-5 flex flex-col gap-4 overflow-y-auto win-scroll">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h4 className="font-display text-base font-semibold">{activeOs.name} Scheduler</h4>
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
                    <td className="px-3 py-2 text-slate-100">audio_pcm_mixer</td>
                    <td className="px-3 py-2 text-slate-300">High (3)</td>
                    <td className="px-3 py-2 text-sky-400">Ready</td>
                    <td className="px-3 py-2 text-right text-slate-300">4.1 KB</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-100">watchdog_auto_repair</td>
                    <td className="px-3 py-2 text-slate-300">Critical (5)</td>
                    <td className="px-3 py-2 text-emerald-400">Armed</td>
                    <td className="px-3 py-2 text-right text-slate-300">1.8 KB</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-100">video_frame_sync</td>
                    <td className="px-3 py-2 text-slate-300">Medium (2)</td>
                    <td className="px-3 py-2 text-slate-300">Blocked</td>
                    <td className="px-3 py-2 text-right text-slate-300">8.0 KB</td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : activeOs.id === 'ios' ? (
            /* Interactive iOS Simulator */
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
            /* PlayStation XMB / PS5 Game Deck */
            <div className="h-full w-full bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 p-6 flex flex-col justify-between text-white overflow-y-auto win-scroll">
              <div>
                <p className="text-xs text-sky-300 font-medium">PlayStation Universal System Deck</p>
                <h4 className="font-display text-2xl font-semibold mt-1">PS1 · PS2 · PS3 · PS4 · PS5</h4>
                <p className="text-xs text-slate-300 mt-1 max-w-md">
                  Select a title below to launch directly in the emulator with DualSense mapping and HLE BIOS recovery.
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
            /* macOS / Android / Windows XP–11 Interactive Shell */
            <div
              className="h-full w-full flex flex-col justify-between p-5 text-white"
              style={{
                background: `linear-gradient(145deg, ${activeOs.themeColor} 0%, #0f172a 78%)`,
              }}
            >
              <div className="flex items-center justify-between text-xs text-white/85 pb-3 border-b border-white/15">
                <span className="font-semibold">{activeOs.name} · {activeOs.version}</span>
                <span className="font-mono-tabular">{activeOs.arch} · {activeOs.ramMB} MB</span>
              </div>

              <div className="my-auto max-w-lg space-y-4">
                <h4 className="font-display text-2xl font-semibold">{activeOs.name}</h4>
                <p className="text-sm text-white/80 leading-relaxed">{activeOs.summary}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => onLaunchGame(games[0])}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-slate-900 text-xs font-semibold hover:bg-slate-100 transition-colors"
                  >
                    <Gamepad2 className="h-4 w-4" />
                    Launch Retro Game
                  </button>
                  <button
                    onClick={() => setActiveFault(FAULT_PRESETS[1].rawLog)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/15 text-white text-xs font-medium hover:bg-white/25 transition-colors"
                  >
                    <AlertTriangle className="h-4 w-4" />
                    Simulate Driver Crash
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-white/70 pt-3 border-t border-white/15">
                <span>Renderer: {activeOs.renderer}</span>
                <span>Watchdog: Armed</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
