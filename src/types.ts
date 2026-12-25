export type Language = 'ms' | 'en';
export type ThemeMode = 'dark' | 'light';

export type AppId =
  | 'setup'
  | 'os-runner'
  | 'emulator'
  | 'controller'
  | 'media'
  | 'diagnostics'
  | 'win-builder'
  | 'settings';

export type OsCategory = 'windows' | 'apple' | 'unix' | 'mobile' | 'rtos' | 'console';

export type VmDiskSlot = 'fda' | 'cdrom' | 'hda' | 'bzimage';

export interface OsVmImage {
  url?: string;
  slot: VmDiskSlot;
  sizeLabel: string;
  isRealVm: boolean;
}

export interface OsProfile {
  id: string;
  name: string;
  shortName: string;
  version: string;
  category: OsCategory;
  arch: string;
  ramMB: number;
  storageGB: number;
  renderer: 'WebGL2' | 'Canvas2D Safe' | 'Software Raster';
  bootMode: 'UEFI Fast' | 'Legacy BIOS' | 'Real-Time Microkernel' | 'Hypervisor Safe';
  themeColor: string;
  summary: string;
  sourceUrl?: string;
  isCustom?: boolean;
  fileSizeLabel?: string;
  checksum?: string;
  vmImage?: OsVmImage;
}

export type GamePlatform =
  | 'gb'
  | 'gba'
  | 'snes'
  | 'ps1'
  | 'ps2'
  | 'ps3'
  | 'ps4'
  | 'ps5'
  | 'android'
  | 'windows'
  | 'online'
  | 'arcade';

export type BuiltinEngineId = 'snake' | 'shooter' | 'breakout' | 'racer';

export interface GameEntry {
  id: string;
  title: string;
  platform: GamePlatform;
  platformLabel: string;
  year: string;
  engine?: BuiltinEngineId;
  onlineUrl?: string;
  fileName?: string;
  fileSizeLabel?: string;
  checksum?: string;
  isCustom?: boolean;
  description: string;
  coverTone: string;
  biosRequired?: boolean;
}

export type ShaderMode = 'none' | 'crt' | 'lcd' | 'smooth';
export type AspectMode = 'fit' | '4:3' | '16:9';
export type ControllerPreset = 'dualsense' | 'gameboy' | 'xbox' | 'arcade';

export type ControlAction =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'a'
  | 'b'
  | 'x'
  | 'y'
  | 'l1'
  | 'r1'
  | 'start'
  | 'select';

export type KeyBindings = Record<ControlAction, string>;

export interface ControllerConfig {
  preset: ControllerPreset;
  bindings: KeyBindings;
  showVirtualPad: boolean;
  padOpacity: number;
  padScale: number;
  deadzone: number;
  rumbleEnabled: boolean;
}

export type FaultCategory =
  | 'bios_missing'
  | 'gpu_driver'
  | 'corrupted_rom'
  | 'memory_overflow'
  | 'network_image'
  | 'controller_desync'
  | 'audio_sink'
  | 'runtime_exception';

export interface DiagnosticIncident {
  id: string;
  timestamp: string;
  targetName: string;
  targetType: 'os' | 'game' | 'system';
  errorCode: string;
  category: FaultCategory;
  severity: 'warning' | 'critical';
  summary: string;
  rawLog: string;
  rootCause: string;
  fixApplied: string;
  fixActions: string[];
  status: 'resolved' | 'pending';
  rebooted: boolean;
  durationMs: number;
}

export interface RecoveryPlan {
  errorCode: string;
  category: FaultCategory;
  severity: 'warning' | 'critical';
  summary: string;
  rootCause: string;
  fixApplied: string;
  fixActions: string[];
  safeConfigPatch: {
    renderer?: OsProfile['renderer'];
    ramMB?: number;
    bootMode?: OsProfile['bootMode'];
    shader?: ShaderMode;
    resetController?: boolean;
    useSafeKernel?: boolean;
  };
  estimatedFixMs: number;
}

export interface WindowState {
  id: AppId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  snap: 'none' | 'left' | 'right';
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

export interface AutoRepairSettings {
  autoFixEnabled: boolean;
  autoRebootEnabled: boolean;
  rebootDelaySeconds: number;
  safeModeFallback: boolean;
}

export interface AppToast {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface MediaItem {
  id: string;
  name: string;
  url: string;
  type: 'local' | 'online' | 'youtube';
  addedAt: string;
}

export interface CloudSyncConfig {
  enabled: boolean;
  autoSync: boolean;
  vaultId: string;
  endpointUrl: string;
  rememberPassphrase: boolean;
  lastSyncedAt: string | null;
  lastKeyCount: number;
}

export interface DriverProbeResult {
  id: string;
  name: string;
  category: 'graphics' | 'audio' | 'input' | 'crypto' | 'bios' | 'media' | 'desktop' | 'language';
  status: 'ready' | 'fallback' | 'unavailable';
  detail: string;
  version: string;
}

