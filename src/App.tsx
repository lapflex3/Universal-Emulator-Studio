import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Cpu,
  Gamepad2,
  Package,
  Settings,
  ShieldCheck,
  Sliders,
  UploadCloud,
} from 'lucide-react';
import type {
  AppId,
  AppToast,
  AutoRepairSettings,
  CloudSyncConfig,
  ControllerConfig,
  DiagnosticIncident,
  GameEntry,
  Language,
  MediaItem,
  OsProfile,
  ThemeMode,
  VmDiskSlot,
  WindowState,
} from './types';
import {
  DEFAULT_CONTROLLER_CONFIG,
  DEFAULT_REPAIR_SETTINGS,
  GAME_CATALOG,
  OS_CATALOG,
  SAMPLE_VIDEO_SOURCES,
  WALLPAPERS,
} from './data/catalog';
import { loadJson, saveJson } from './utils/storage';
import { createGameFromDetection, detectSourceType } from './utils/diagnostics';
import {
  loadCloudSyncConfig,
  loadPassphrase,
  pullFromCloudKv,
  pushToCloudKv,
  saveCloudSyncConfig,
  savePassphrase,
} from './utils/cloudSync';
import { Watermark } from './components/Watermark';
import { DesktopWindow } from './components/DesktopWindow';
import { StartMenu } from './components/StartMenu';
import { Taskbar } from './components/Taskbar';
import { BgMusicPlayer } from './components/BgMusicPlayer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { QuickSetupApp } from './components/QuickSetupApp';
import { OsRunnerApp } from './components/OsRunnerApp';
import { EmulatorApp } from './components/EmulatorApp';
import { ControllerApp } from './components/ControllerApp';
import { MediaHubApp } from './components/MediaHubApp';
import { DiagnosticsApp } from './components/DiagnosticsApp';
import { WindowsBuilderApp } from './components/WindowsBuilderApp';
import { SettingsApp } from './components/SettingsApp';

function createInitialWindows(): Record<AppId, WindowState> {
  return {
    setup: {
      id: 'setup',
      title: 'Quick Setup — URL · Folder · QR',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      snap: 'none',
      x: 136,
      y: 36,
      width: 960,
      height: 610,
      zIndex: 10,
    },
    'os-runner': {
      id: 'os-runner',
      title: 'Real Virtual OS Emulator (v86 x86)',
      isOpen: true,
      isMinimized: false,
      isMaximized: false,
      snap: 'none',
      x: 120,
      y: 28,
      width: 1040,
      height: 650,
      zIndex: 14,
    },
    emulator: {
      id: 'emulator',
      title: 'Universal Retro Game Emulator',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      snap: 'none',
      x: 192,
      y: 64,
      width: 1020,
      height: 640,
      zIndex: 10,
    },
    controller: {
      id: 'controller',
      title: 'Controller & Keymap Manager',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      snap: 'none',
      x: 220,
      y: 78,
      width: 820,
      height: 580,
      zIndex: 10,
    },
    media: {
      id: 'media',
      title: 'Live Camera & Video Player',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      snap: 'none',
      x: 196,
      y: 58,
      width: 920,
      height: 610,
      zIndex: 10,
    },
    diagnostics: {
      id: 'diagnostics',
      title: 'Auto-Diagnosis, Repair & Reboot',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      snap: 'none',
      x: 176,
      y: 50,
      width: 980,
      height: 620,
      zIndex: 10,
    },
    'win-builder': {
      id: 'win-builder',
      title: 'Windows Installer & EXE Builder (Win 7/8/10/11)',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      snap: 'none',
      x: 184,
      y: 54,
      width: 960,
      height: 620,
      zIndex: 10,
    },
    settings: {
      id: 'settings',
      title: 'System Settings',
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      snap: 'none',
      x: 240,
      y: 80,
      width: 780,
      height: 560,
      zIndex: 10,
    },
  };
}

const APP_ICONS: Record<AppId, typeof Cpu> = {
  setup: UploadCloud,
  'os-runner': Cpu,
  emulator: Gamepad2,
  controller: Sliders,
  media: Camera,
  diagnostics: ShieldCheck,
  'win-builder': Package,
  settings: Settings,
};

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadJson<ThemeMode>('omniwin_theme', 'dark'));
  const [language, setLanguage] = useState<Language>(() => loadJson<Language>('omniwin_lang', 'ms'));
  const [wallpaperKey, setWallpaperKey] = useState<keyof typeof WALLPAPERS>(() =>
    loadJson<keyof typeof WALLPAPERS>('omniwin_wallpaper', 'dark')
  );
  const [muted, setMuted] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [windows, setWindows] = useState<Record<AppId, WindowState>>(createInitialWindows);
  const [topZ, setTopZ] = useState(16);
  const [focusedId, setFocusedId] = useState<AppId | null>('os-runner');

  // Encrypted KV Cloud Save Sync state
  const [cloudConfig, setCloudConfig] = useState<CloudSyncConfig>(() => loadCloudSyncConfig());
  const [cloudPassphrase, setCloudPassphrase] = useState<string>(() =>
    loadPassphrase(loadCloudSyncConfig().rememberPassphrase)
  );
  const [cloudBusy, setCloudBusy] = useState(false);
  const [syncRevision, setSyncRevision] = useState(0);
  const autoSyncTimerRef = useRef<number | null>(null);

  // Persisted OS, Games, Controller, Media, Repair Policy, Diagnostics History
  const [osList, setOsList] = useState<OsProfile[]>(() => {
    const custom = loadJson<OsProfile[]>('omniwin_custom_os', []);
    return [...custom, ...OS_CATALOG];
  });
  const [activeOsId, setActiveOsId] = useState<string>('vm-kolibri');
  const [vmBuffers, setVmBuffers] = useState<Record<string, ArrayBuffer>>({});

  const [games, setGames] = useState<GameEntry[]>(() => {
    const custom = loadJson<GameEntry[]>('omniwin_custom_games', []);
    return [...custom, ...GAME_CATALOG];
  });
  const [activeGameId, setActiveGameId] = useState<string>('gb-snake');

  const [controllerConfig, setControllerConfig] = useState<ControllerConfig>(() =>
    loadJson<ControllerConfig>('omniwin_controller', DEFAULT_CONTROLLER_CONFIG)
  );
  const [gamepadCount, setGamepadCount] = useState(0);

  const [repairSettings, setRepairSettings] = useState<AutoRepairSettings>(() =>
    loadJson<AutoRepairSettings>('omniwin_repair_settings', DEFAULT_REPAIR_SETTINGS)
  );

  const [incidents, setIncidents] = useState<DiagnosticIncident[]>(() =>
    loadJson<DiagnosticIncident[]>('omniwin_incidents', [])
  );

  const [playlist, setPlaylist] = useState<MediaItem[]>(() =>
    SAMPLE_VIDEO_SOURCES.map((s) => ({
      id: s.id,
      name: s.name,
      url: s.url,
      type: s.type,
      addedAt: new Date().toISOString(),
    }))
  );

  const [toasts, setToasts] = useState<AppToast[]>([]);

  // Sync theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveJson('omniwin_theme', theme);
  }, [theme]);

  useEffect(() => {
    saveJson('omniwin_lang', language);
  }, [language]);

  useEffect(() => {
    saveJson('omniwin_wallpaper', wallpaperKey);
  }, [wallpaperKey]);

  useEffect(() => {
    saveJson('omniwin_controller', controllerConfig);
  }, [controllerConfig]);

  useEffect(() => {
    saveJson('omniwin_repair_settings', repairSettings);
  }, [repairSettings]);

  useEffect(() => {
    saveJson('omniwin_incidents', incidents);
  }, [incidents]);

  useEffect(() => {
    saveCloudSyncConfig(cloudConfig);
  }, [cloudConfig]);

  useEffect(() => {
    savePassphrase(cloudPassphrase, cloudConfig.rememberPassphrase);
  }, [cloudPassphrase, cloudConfig.rememberPassphrase]);

  const pushToast = useCallback((message: string, tone: AppToast['tone'] = 'info') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const focusWindow = useCallback(
    (id: AppId) => {
      setTopZ((prev) => {
        const nextZ = prev + 1;
        setWindows((wins) => ({
          ...wins,
          [id]: {
            ...wins[id],
            isOpen: true,
            isMinimized: false,
            zIndex: nextZ,
          },
        }));
        return nextZ;
      });
      setFocusedId(id);
      setStartOpen(false);
      setMusicOpen(false);
    },
    []
  );

  const reloadRestoredState = useCallback(() => {
    const customOs = loadJson<OsProfile[]>('omniwin_custom_os', []);
    setOsList([...customOs, ...OS_CATALOG]);
    const customGames = loadJson<GameEntry[]>('omniwin_custom_games', []);
    setGames([...customGames, ...GAME_CATALOG]);
    const restoredCtrl = loadJson<ControllerConfig>('omniwin_controller', DEFAULT_CONTROLLER_CONFIG);
    setControllerConfig(restoredCtrl);
    const restoredLang = loadJson<Language>('omniwin_lang', language);
    if (restoredLang === 'ms' || restoredLang === 'en') setLanguage(restoredLang);
    setSyncRevision((r) => r + 1);
  }, [language]);

  const handleCloudPush = useCallback(async () => {
    if (!cloudPassphrase || cloudPassphrase.length < 4) {
      pushToast(
        language === 'ms'
          ? 'Masukkan frasa laluan enkripsi (min 4 aksara) di Settings → Cloud Save Sync.'
          : 'Enter an encryption passphrase (min 4 chars) in Settings → Cloud Save Sync.',
        'warning'
      );
      focusWindow('settings');
      return;
    }
    setCloudBusy(true);
    try {
      const res = await pushToCloudKv(cloudConfig, cloudPassphrase);
      if (res.ok) {
        setCloudConfig((prev) => ({
          ...prev,
          lastSyncedAt: res.updatedAt,
          lastKeyCount: res.keyCount,
        }));
        pushToast(res.message, res.fallbackUsed ? 'warning' : 'success');
      } else {
        pushToast(res.message, 'error');
      }
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setCloudBusy(false);
    }
  }, [cloudConfig, cloudPassphrase, focusWindow, language, pushToast]);

  const handleCloudPull = useCallback(async () => {
    if (!cloudPassphrase || cloudPassphrase.length < 4) {
      pushToast(
        language === 'ms'
          ? 'Masukkan frasa laluan enkripsi untuk nyahsulit simpanan.'
          : 'Enter your encryption passphrase to decrypt saved data.',
        'warning'
      );
      focusWindow('settings');
      return;
    }
    setCloudBusy(true);
    try {
      const { result } = await pullFromCloudKv(cloudConfig, cloudPassphrase);
      if (result.ok) {
        reloadRestoredState();
        setCloudConfig((prev) => ({
          ...prev,
          lastSyncedAt: result.updatedAt,
          lastKeyCount: result.keyCount,
        }));
        pushToast(result.message, result.fallbackUsed ? 'warning' : 'success');
      } else {
        pushToast(result.message, 'error');
      }
    } catch (err) {
      pushToast((err as Error).message, 'error');
    } finally {
      setCloudBusy(false);
    }
  }, [cloudConfig, cloudPassphrase, focusWindow, language, pushToast, reloadRestoredState]);

  const scheduleAutoSync = useCallback(() => {
    if (!cloudConfig.enabled || !cloudConfig.autoSync || cloudPassphrase.length < 4) return;
    if (autoSyncTimerRef.current) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await pushToCloudKv(cloudConfig, cloudPassphrase);
        if (res.ok) {
          setCloudConfig((prev) => ({
            ...prev,
            lastSyncedAt: res.updatedAt,
            lastKeyCount: res.keyCount,
          }));
        }
      } catch {
        // Silent background auto-sync; manual sync reports full errors
      }
    }, 1500);
  }, [cloudConfig, cloudPassphrase]);

  useEffect(() => {
    return () => {
      if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    };
  }, []);

  const handleTaskbarClick = (id: AppId) => {
    const win = windows[id];
    if (win.isOpen && !win.isMinimized && focusedId === id) {
      setWindows((prev) => ({ ...prev, [id]: { ...prev[id], isMinimized: true } }));
      setFocusedId(null);
    } else {
      focusWindow(id);
    }
  };

  const handleAddIncident = useCallback(
    (incident: DiagnosticIncident) => {
      setIncidents((prev) => [incident, ...prev].slice(0, 60));
      pushToast(`Auto-repaired ${incident.errorCode} & rebooted ${incident.targetName}.`, 'success');
    },
    [pushToast]
  );

  const handleAddAndLaunchOs = useCallback(
    (os: OsProfile) => {
      setOsList((prev) => {
        if (prev.some((item) => item.id === os.id)) return prev;
        const next = [os, ...prev];
        saveJson(
          'omniwin_custom_os',
          next.filter((item) => item.isCustom)
        );
        return next;
      });
      setActiveOsId(os.id);
      focusWindow('os-runner');
      pushToast(`Booting ${os.name}...`, 'info');
    },
    [focusWindow, pushToast]
  );

  const handleMountLocalImage = useCallback(
    async (file: File) => {
      try {
        const buffer = await file.arrayBuffer();
        const lower = file.name.toLowerCase();
        const slot: VmDiskSlot = lower.endsWith('.iso')
          ? 'cdrom'
          : lower.endsWith('.fda') || lower.endsWith('.flp') || buffer.byteLength <= 2.9 * 1024 * 1024
            ? 'fda'
            : 'hda';
        const id = `vm-local-${Date.now()}`;
        const sizeLabel =
          buffer.byteLength >= 1024 * 1024
            ? `${(buffer.byteLength / 1024 / 1024).toFixed(1)} MB`
            : `${Math.max(1, Math.round(buffer.byteLength / 1024))} KB`;
        const profile: OsProfile = {
          id,
          name: file.name,
          shortName: file.name.replace(/\.[^.]+$/, '').slice(0, 20),
          version: 'Local Image',
          category: 'windows',
          arch: 'x86',
          ramMB: slot === 'cdrom' || slot === 'hda' ? 128 : 64,
          storageGB: 0,
          renderer: 'Software Raster',
          bootMode: 'Legacy BIOS',
          themeColor: '#0284c7',
          summary: `Mounted local disk image (${slot.toUpperCase()}, ${sizeLabel}) inside v86 x86 VM.`,
          isCustom: false,
          fileSizeLabel: sizeLabel,
          vmImage: { slot, sizeLabel, isRealVm: true },
        };
        setVmBuffers((prev) => ({ ...prev, [id]: buffer }));
        setOsList((prev) => [profile, ...prev]);
        setActiveOsId(id);
        focusWindow('os-runner');
        pushToast(`Booting ${file.name} (${slot.toUpperCase()}) in real x86 VM...`, 'success');
      } catch (err) {
        pushToast(`Failed to read disk image: ${(err as Error).message}`, 'error');
      }
    },
    [focusWindow, pushToast]
  );

  const handleBootImageUrl = useCallback(
    (url: string, slot: VmDiskSlot) => {
      const cleanName = url.split('?')[0].split('/').pop() || 'remote-os.img';
      const id = `vm-url-${Date.now()}`;
      const profile: OsProfile = {
        id,
        name: cleanName,
        shortName: cleanName.slice(0, 20),
        version: 'Remote URL',
        category: 'windows',
        arch: 'x86',
        ramMB: slot === 'cdrom' || slot === 'hda' ? 128 : 64,
        storageGB: 0,
        renderer: 'Software Raster',
        bootMode: 'Legacy BIOS',
        themeColor: '#0284c7',
        summary: `Remote bootable image mounted from ${url}`,
        sourceUrl: url,
        isCustom: true,
        vmImage: { url, slot, sizeLabel: 'URL', isRealVm: true },
      };
      handleAddAndLaunchOs(profile);
    },
    [handleAddAndLaunchOs]
  );

  const handleUpdateOs = useCallback((updated: OsProfile) => {
    setOsList((prev) => {
      const next = prev.map((o) => (o.id === updated.id ? updated : o));
      saveJson(
        'omniwin_custom_os',
        next.filter((o) => o.isCustom)
      );
      return next;
    });
  }, []);

  const handleAddAndLaunchGame = useCallback(
    (game: GameEntry) => {
      setGames((prev) => {
        if (prev.some((item) => item.id === game.id)) return prev;
        const next = [game, ...prev];
        saveJson(
          'omniwin_custom_games',
          next.filter((item) => item.isCustom)
        );
        return next;
      });
      setActiveGameId(game.id);
      focusWindow('emulator');
      pushToast(`Launching ${game.title}...`, 'info');
    },
    [focusWindow, pushToast]
  );

  const handleUploadRom = useCallback(
    (file: File) => {
      const detected = detectSourceType(file.name, file.size);
      const game = createGameFromDetection(detected);
      handleAddAndLaunchGame(game);
    },
    [handleAddAndLaunchGame]
  );

  const handleAddMedia = useCallback(
    (item: MediaItem) => {
      setPlaylist((prev) => [item, ...prev].slice(0, 30));
      focusWindow('media');
    },
    [focusWindow]
  );

  const handleToggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      setWallpaperKey(next === 'dark' ? 'dark' : 'light');
      return next;
    });
  };

  const handleResetAllData = () => {
    [
      'omniwin_custom_os',
      'omniwin_custom_games',
      'omniwin_controller',
      'omniwin_repair_settings',
      'omniwin_incidents',
      'omniwin_highscores',
    ].forEach((k) => window.localStorage.removeItem(k));
    setOsList(OS_CATALOG);
    setGames(GAME_CATALOG);
    setControllerConfig(DEFAULT_CONTROLLER_CONFIG);
    setRepairSettings(DEFAULT_REPAIR_SETTINGS);
    setIncidents([]);
    pushToast('Local configuration reset to defaults.', 'info');
  };

  const desktopShortcuts: Array<{ id: AppId; label: string; icon: typeof Cpu; tone: string }> = [
    {
      id: 'setup',
      label: language === 'ms' ? 'Setup Pantas' : 'Quick Setup',
      icon: UploadCloud,
      tone: 'text-sky-300',
    },
    {
      id: 'os-runner',
      label: 'Multi-OS',
      icon: Cpu,
      tone: 'text-indigo-300',
    },
    {
      id: 'emulator',
      label: 'Retro Emulator',
      icon: Gamepad2,
      tone: 'text-emerald-300',
    },
    {
      id: 'controller',
      label: 'Controllers',
      icon: Sliders,
      tone: 'text-amber-300',
    },
    {
      id: 'media',
      label: 'Camera & Video',
      icon: Camera,
      tone: 'text-rose-300',
    },
    {
      id: 'diagnostics',
      label: 'Auto-Repair',
      icon: ShieldCheck,
      tone: 'text-teal-300',
    },
    {
      id: 'win-builder',
      label: 'Build EXE',
      icon: Package,
      tone: 'text-blue-300',
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
      tone: 'text-slate-200',
    },
  ];

  const renderWindowContent = (id: AppId) => {
    if (id === 'setup') {
      return (
        <QuickSetupApp
          language={language}
          repairSettings={repairSettings}
          osList={osList}
          muted={muted}
          onAddAndLaunchOs={handleAddAndLaunchOs}
          onAddAndLaunchGame={handleAddAndLaunchGame}
          onAddMedia={handleAddMedia}
          onIncident={handleAddIncident}
        />
      );
    }
    if (id === 'os-runner') {
      return (
        <OsRunnerApp
          osList={osList}
          activeOsId={activeOsId}
          language={language}
          repairSettings={repairSettings}
          muted={muted}
          games={games}
          vmBuffers={vmBuffers}
          onSelectOs={setActiveOsId}
          onUpdateOs={handleUpdateOs}
          onMountLocalImage={handleMountLocalImage}
          onBootImageUrl={handleBootImageUrl}
          onLaunchGame={handleAddAndLaunchGame}
          onIncident={handleAddIncident}
        />
      );
    }
    if (id === 'emulator') {
      return (
        <EmulatorApp
          games={games}
          activeGameId={activeGameId}
          controllerConfig={controllerConfig}
          repairSettings={repairSettings}
          language={language}
          muted={muted}
          syncRevision={syncRevision}
          cloudSyncEnabled={cloudConfig.enabled}
          cloudSyncBusy={cloudBusy}
          onSelectGame={setActiveGameId}
          onUploadRom={handleUploadRom}
          onResetController={() => setControllerConfig(DEFAULT_CONTROLLER_CONFIG)}
          onIncident={handleAddIncident}
          onSaveMutated={scheduleAutoSync}
          onCloudSyncNow={() => void handleCloudPush()}
        />
      );
    }
    if (id === 'controller') {
      return (
        <ControllerApp
          config={controllerConfig}
          language={language}
          onChange={setControllerConfig}
          onGamepadCountChange={setGamepadCount}
        />
      );
    }
    if (id === 'media') {
      return (
        <MediaHubApp
          language={language}
          playlist={playlist}
          onAddMedia={handleAddMedia}
        />
      );
    }
    if (id === 'diagnostics') {
      return (
        <DiagnosticsApp
          incidents={incidents}
          settings={repairSettings}
          language={language}
          muted={muted}
          onUpdateSettings={setRepairSettings}
          onIncident={handleAddIncident}
          onClearIncidents={() => setIncidents([])}
        />
      );
    }
    if (id === 'win-builder') {
      return <WindowsBuilderApp language={language} onOpenMusic={() => setMusicOpen(true)} />;
    }
    return (
      <SettingsApp
        theme={theme}
        language={language}
        wallpaperKey={wallpaperKey}
        repairSettings={repairSettings}
        cloudConfig={cloudConfig}
        cloudPassphrase={cloudPassphrase}
        cloudBusy={cloudBusy}
        onChangeTheme={setTheme}
        onChangeLanguage={setLanguage}
        onChangeWallpaper={setWallpaperKey}
        onChangeRepair={setRepairSettings}
        onChangeCloudConfig={setCloudConfig}
        onChangeCloudPassphrase={setCloudPassphrase}
        onCloudPush={handleCloudPush}
        onCloudPull={handleCloudPull}
        onCloudImported={(msg) => {
          reloadRestoredState();
          pushToast(msg, 'success');
        }}
        onOpenMusic={() => setMusicOpen(true)}
        onResetAllData={handleResetAllData}
      />
    );
  };

  return (
    <ErrorBoundary
      targetName="OmniWin 11 Shell"
      targetType="system"
      settings={repairSettings}
      onIncident={handleAddIncident}
    >
      <div className="relative h-screen w-screen overflow-hidden select-none bg-slate-950">
        {/* Desktop Wallpaper */}
        <img
          src={WALLPAPERS[wallpaperKey]}
          alt="Windows 11 desktop wallpaper"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
        />
        <div
          className={`absolute inset-0 pointer-events-none ${
            theme === 'dark' ? 'bg-slate-950/20' : 'bg-white/10'
          }`}
        />

        {/* Desktop Shortcut Icons */}
        <main className="relative z-10 h-full w-full p-4 pb-16">
          <div className="grid grid-flow-row sm:grid-flow-col sm:auto-rows-[92px] grid-cols-3 sm:grid-cols-1 gap-2 w-full sm:w-24">
            {desktopShortcuts.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => focusWindow(item.id)}
                  onDoubleClick={() => focusWindow(item.id)}
                  className="group flex flex-col items-center justify-center gap-1.5 rounded-lg p-2 text-center hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 transition-colors"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900/55 border border-white/15 shadow-sm backdrop-blur-md">
                    <Icon className={`h-5 w-5 ${item.tone}`} />
                  </div>
                  <span className="text-[11px] font-medium text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] leading-tight line-clamp-2">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </main>

        {/* Application Windows */}
        {(Object.keys(windows) as AppId[]).map((id) => {
          const win = windows[id];
          const Icon = APP_ICONS[id];
          return (
            <DesktopWindow
              key={id}
              win={win}
              icon={<Icon className="h-4 w-4" />}
              isFocused={focusedId === id}
              onFocus={() => focusWindow(id)}
              onClose={() =>
                setWindows((prev) => ({
                  ...prev,
                  [id]: { ...prev[id], isOpen: false, isMinimized: false, snap: 'none' },
                }))
              }
              onMinimize={() =>
                setWindows((prev) => ({
                  ...prev,
                  [id]: { ...prev[id], isMinimized: true },
                }))
              }
              onToggleMaximize={() =>
                setWindows((prev) => ({
                  ...prev,
                  [id]: {
                    ...prev[id],
                    isMaximized: !prev[id].isMaximized,
                    snap: 'none',
                  },
                }))
              }
              onSnap={(side) =>
                setWindows((prev) => ({
                  ...prev,
                  [id]: {
                    ...prev[id],
                    isMaximized: false,
                    snap: prev[id].snap === side ? 'none' : side,
                  },
                }))
              }
              onMove={(x, y) =>
                setWindows((prev) => ({
                  ...prev,
                  [id]: { ...prev[id], x, y },
                }))
              }
            >
              <ErrorBoundary
                targetName={win.title}
                targetType={id === 'os-runner' ? 'os' : id === 'emulator' ? 'game' : 'system'}
                settings={repairSettings}
                onIncident={handleAddIncident}
              >
                {renderWindowContent(id)}
              </ErrorBoundary>
            </DesktopWindow>
          );
        })}

        {/* Toast notifications */}
        {toasts.length > 0 && (
          <div className="fixed top-4 right-4 z-[960] flex flex-col gap-2 max-w-xs pointer-events-none">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-xl backdrop-blur-md ${
                  t.tone === 'success'
                    ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
                    : t.tone === 'error'
                      ? 'bg-rose-950/90 border-rose-500/40 text-rose-100'
                      : 'bg-slate-900/90 border-slate-700 text-slate-100'
                }`}
              >
                {t.message}
              </div>
            ))}
          </div>
        )}

        {/* Start Menu */}
        <StartMenu
          isOpen={startOpen}
          language={language}
          theme={theme}
          osList={osList}
          games={games}
          onClose={() => setStartOpen(false)}
          onOpenApp={focusWindow}
          onLaunchOs={handleAddAndLaunchOs}
          onLaunchGame={handleAddAndLaunchGame}
          onToggleTheme={handleToggleTheme}
          onToggleLanguage={() => setLanguage((l) => (l === 'ms' ? 'en' : 'ms'))}
          onSystemReset={() => {
            setWindows(createInitialWindows());
            setFocusedId('setup');
            pushToast('OmniWin 11 Shell rebooted cleanly.', 'success');
          }}
        />

        {/* Background Installation Music Player */}
        <BgMusicPlayer
          language={language}
          muted={muted}
          open={musicOpen}
          onToggleMute={() => setMuted((m) => !m)}
          onClose={() => setMusicOpen(false)}
        />

        {/* Taskbar */}
        <Taskbar
          windows={windows}
          focusedId={focusedId}
          startOpen={startOpen}
          musicOpen={musicOpen}
          muted={muted}
          theme={theme}
          language={language}
          gamepadCount={gamepadCount}
          repairSettings={repairSettings}
          cloudSyncEnabled={cloudConfig.enabled}
          onToggleStart={() => {
            setStartOpen((o) => !o);
            setMusicOpen(false);
          }}
          onToggleMusic={() => {
            setMusicOpen((o) => !o);
            setStartOpen(false);
          }}
          onClickApp={handleTaskbarClick}
          onToggleMute={() => setMuted((m) => !m)}
          onToggleTheme={handleToggleTheme}
          onToggleAutoFix={() =>
            setRepairSettings((prev) => ({ ...prev, autoFixEnabled: !prev.autoFixEnabled }))
          }
          onToggleLanguage={() => setLanguage((l) => (l === 'ms' ? 'en' : 'ms'))}
        />

        {/* Explicit user-requested transparent watermark */}
        <Watermark />
      </div>
    </ErrorBoundary>
  );
}
