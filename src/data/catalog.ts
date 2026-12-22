import type {
  AutoRepairSettings,
  ControllerConfig,
  GameEntry,
  KeyBindings,
  OsProfile,
} from '../types';

export const WALLPAPERS = {
  dark: '/src/assets/images/win11_bloom_dark_1797941900403.jpg',
  light: '/src/assets/images/win11_bloom_light_1797941899551.jpg',
  retro: '/src/assets/images/retro_arcade_cover_1797941900975.jpg',
  lab: '/src/assets/images/os_lab_preview_1797941902919.jpg',
};

export const OS_CATALOG: OsProfile[] = [
  {
    id: 'win11',
    name: 'Windows 11 Pro',
    shortName: 'Win 11',
    version: '24H2',
    category: 'windows',
    arch: 'x86_64',
    ramMB: 8192,
    storageGB: 64,
    renderer: 'WebGL2',
    bootMode: 'UEFI Fast',
    themeColor: '#0284c7',
    summary: 'Modern Fluent desktop with hardware-accelerated shell and universal driver bridge.',
  },
  {
    id: 'win10',
    name: 'Windows 10 Enterprise',
    shortName: 'Win 10',
    version: '22H2',
    category: 'windows',
    arch: 'x86_64',
    ramMB: 4096,
    storageGB: 48,
    renderer: 'WebGL2',
    bootMode: 'UEFI Fast',
    themeColor: '#0369a1',
    summary: 'Stable workstation desktop built for legacy DirectX games and enterprise tools.',
  },
  {
    id: 'win7',
    name: 'Windows 7 Ultimate',
    shortName: 'Win 7',
    version: 'SP1',
    category: 'windows',
    arch: 'x86_64',
    ramMB: 2048,
    storageGB: 32,
    renderer: 'Canvas2D Safe',
    bootMode: 'Legacy BIOS',
    themeColor: '#2563eb',
    summary: 'Classic Aero glass environment ideal for mid-2000s Windows PC titles.',
  },
  {
    id: 'winxp',
    name: 'Windows XP Professional',
    shortName: 'Win XP',
    version: 'SP3',
    category: 'windows',
    arch: 'x86',
    ramMB: 1024,
    storageGB: 16,
    renderer: 'Canvas2D Safe',
    bootMode: 'Legacy BIOS',
    themeColor: '#1d4ed8',
    summary: 'Lightweight retro Windows runtime with fast boot and low memory overhead.',
  },
  {
    id: 'win98',
    name: 'Windows 98 SE',
    shortName: 'Win 98',
    version: '4.10.2222A',
    category: 'windows',
    arch: 'x86',
    ramMB: 256,
    storageGB: 4,
    renderer: 'Software Raster',
    bootMode: 'Legacy BIOS',
    themeColor: '#0d9488',
    summary: 'Classic teal desktop with built-in DOS compatibility for 90s PC games.',
  },
  {
    id: 'win95',
    name: 'Windows 95 OSR2',
    shortName: 'Win 95',
    version: '4.00.950B',
    category: 'windows',
    arch: 'x86',
    ramMB: 128,
    storageGB: 2,
    renderer: 'Software Raster',
    bootMode: 'Legacy BIOS',
    themeColor: '#0f766e',
    summary: 'Original 1995 taskbar workspace for classic shareware and 16/32-bit apps.',
  },
  {
    id: 'macos',
    name: 'macOS Sonoma',
    shortName: 'macOS',
    version: '14.6',
    category: 'apple',
    arch: 'ARM64',
    ramMB: 8192,
    storageGB: 64,
    renderer: 'WebGL2',
    bootMode: 'Hypervisor Safe',
    themeColor: '#475569',
    summary: 'Clean menu bar, Finder workspace, and floating bottom Dock environment.',
  },
  {
    id: 'ios',
    name: 'iOS Mobile',
    shortName: 'iOS',
    version: '18.1',
    category: 'mobile',
    arch: 'ARM64',
    ramMB: 4096,
    storageGB: 32,
    renderer: 'WebGL2',
    bootMode: 'Hypervisor Safe',
    themeColor: '#334155',
    summary: 'Touch-ready phone shell with interactive clock, calculator, and home screen grid.',
  },
  {
    id: 'linux',
    name: 'Linux Ubuntu',
    shortName: 'Ubuntu',
    version: '24.04 LTS',
    category: 'unix',
    arch: 'x86_64',
    ramMB: 4096,
    storageGB: 40,
    renderer: 'WebGL2',
    bootMode: 'UEFI Fast',
    themeColor: '#c2410c',
    summary: 'Interactive POSIX terminal shell with real built-in commands and system info.',
  },
  {
    id: 'android',
    name: 'Android OS',
    shortName: 'Android',
    version: '14',
    category: 'mobile',
    arch: 'ARM64',
    ramMB: 4096,
    storageGB: 32,
    renderer: 'WebGL2',
    bootMode: 'Hypervisor Safe',
    themeColor: '#15803d',
    summary: 'Android launcher built for APK testing, mobile utilities, and touch gaming.',
  },
  {
    id: 'rtos',
    name: 'FreeRTOS Lab',
    shortName: 'RTOS',
    version: '11.1',
    category: 'rtos',
    arch: 'RISC-V / ARM',
    ramMB: 64,
    storageGB: 1,
    renderer: 'Software Raster',
    bootMode: 'Real-Time Microkernel',
    themeColor: '#4338ca',
    summary: 'Deterministic microkernel console with live task scheduling and tick inspector.',
  },
  {
    id: 'psx-os',
    name: 'PlayStation System OS',
    shortName: 'PSX / PS5',
    version: 'Universal',
    category: 'console',
    arch: 'MIPS / x86_64',
    ramMB: 4096,
    storageGB: 64,
    renderer: 'WebGL2',
    bootMode: 'Hypervisor Safe',
    themeColor: '#1e3a8a',
    summary: 'Console home menu bridging PS1 BIOS, PS2/PS3 XMB, and PS4/PS5 game decks.',
  },
];

export const GAME_CATALOG: GameEntry[] = [
  {
    id: 'gb-snake',
    title: 'Pocket Snake',
    platform: 'gb',
    platformLabel: 'GameBoy DMG',
    year: '1989',
    engine: 'snake',
    description: 'Classic 4-shade monochrome handheld arcade action with instant restart and high-score saving.',
    coverTone: '#4d7c0f',
  },
  {
    id: 'ps1-astro',
    title: 'Astro Blaster',
    platform: 'ps1',
    platformLabel: 'PlayStation 1',
    year: '1997',
    engine: 'shooter',
    biosRequired: true,
    description: 'Fast space shooter with enemy waves, rapid laser fire, combo scoring, and CRT support.',
    coverTone: '#1d4ed8',
  },
  {
    id: 'snes-breakout',
    title: 'Brick Breaker DX',
    platform: 'snes',
    platformLabel: 'SNES / GBA',
    year: '1994',
    engine: 'breakout',
    description: 'Smooth paddle physics, multi-tier brick layouts, escalating speed, and arcade SFX.',
    coverTone: '#b45309',
  },
  {
    id: 'ps5-drift',
    title: 'Cyber Drift',
    platform: 'ps5',
    platformLabel: 'PS5 / Android',
    year: '2025',
    engine: 'racer',
    description: 'High-speed highway lane runner built for smooth 60fps keyboard, touch, or DualSense play.',
    coverTone: '#0f766e',
  },
  {
    id: 'ps2-demo',
    title: 'PS2 Classic ISO Profile',
    platform: 'ps2',
    platformLabel: 'PlayStation 2',
    year: '2003',
    fileName: 'ps2_sample_profile.iso',
    description: 'Attach a local .iso/.bin file via Quick Setup or load the built-in Astro Blaster engine.',
    coverTone: '#312e81',
    biosRequired: true,
  },
  {
    id: 'ps3-demo',
    title: 'PS3 Homebrew Deck',
    platform: 'ps3',
    platformLabel: 'PlayStation 3',
    year: '2009',
    fileName: 'ps3_xmb_pack.pkg',
    description: 'Cell-profile launcher compatible with local packages and custom gamepad bindings.',
    coverTone: '#1e293b',
    biosRequired: true,
  },
  {
    id: 'ps4-demo',
    title: 'PS4 Remote / ISO Deck',
    platform: 'ps4',
    platformLabel: 'PlayStation 4',
    year: '2016',
    fileName: 'ps4_remote_profile.pkg',
    description: 'Ready for DualSense controller mapping, 16:9 output, and fast auto-recovery.',
    coverTone: '#0369a1',
  },
  {
    id: 'win-arcade',
    title: 'Windows PC DirectX Pack',
    platform: 'windows',
    platformLabel: 'Windows Games',
    year: '2005',
    fileName: 'win_dx_classic.exe',
    description: 'Drop any Windows PC game installer or launcher folder to auto-index and configure.',
    coverTone: '#0284c7',
  },
  {
    id: 'android-apk',
    title: 'Android APK Runner',
    platform: 'android',
    platformLabel: 'Android Games',
    year: '2024',
    fileName: 'android_game_deck.apk',
    description: 'Import APK bundles from your local folder or URL link with touch-pad overlay support.',
    coverTone: '#15803d',
  },
  {
    id: 'online-web',
    title: 'Web Arcade Sandbox',
    platform: 'online',
    platformLabel: 'Online Games',
    year: '2026',
    onlineUrl: 'https://example.com',
    description: 'Launch HTML5 or cloud-hosted browser games directly inside a framed emulator window.',
    coverTone: '#475569',
  },
];

export const DEFAULT_BINDINGS: KeyBindings = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  a: 'KeyZ',
  b: 'KeyX',
  x: 'KeyA',
  y: 'KeyS',
  l1: 'KeyQ',
  r1: 'KeyE',
  start: 'Enter',
  select: 'ShiftRight',
};

export const DEFAULT_CONTROLLER_CONFIG: ControllerConfig = {
  preset: 'dualsense',
  bindings: DEFAULT_BINDINGS,
  showVirtualPad: false,
  padOpacity: 0.88,
  padScale: 1,
  deadzone: 0.15,
  rumbleEnabled: true,
};

export const DEFAULT_REPAIR_SETTINGS: AutoRepairSettings = {
  autoFixEnabled: true,
  autoRebootEnabled: true,
  rebootDelaySeconds: 3,
  safeModeFallback: true,
};

export const FAULT_PRESETS: Array<{
  id: string;
  label: string;
  rawLog: string;
  targetType: 'os' | 'game';
}> = [
  {
    id: 'bios',
    label: 'BIOS Missing',
    rawLog:
      '[BOOT] ERR_BIOS_NOT_FOUND (0x0000B105): Required console firmware SCPH1001.BIN missing from /system/bios/. Execution halted at stage 1.',
    targetType: 'game',
  },
  {
    id: 'gpu',
    label: 'GPU Driver Crash',
    rawLog:
      '[RENDER] ERR_WEBGL_CONTEXT_LOST (0x887A0006): Display driver reset triggered after shader compile fault. WebGL2 context terminated unexpectedly.',
    targetType: 'os',
  },
  {
    id: 'rom',
    label: 'Corrupted ROM Header',
    rawLog:
      '[LOADER] ERR_ROM_CRC_MISMATCH (0x00C4001F): Header checksum invalid at offset 0x014D. Potential partial download or corrupted save state slot.',
    targetType: 'game',
  },
  {
    id: 'memory',
    label: 'Memory Overflow',
    rawLog:
      '[KERNEL] ERR_OUT_OF_MEMORY (0x0000007E): Virtual heap exhausted during OS paging initialization. Allocation failed at 2048MB ceiling.',
    targetType: 'os',
  },
  {
    id: 'network',
    label: 'Invalid Image Link',
    rawLog:
      '[NET] ERR_IMAGE_FETCH_CORS (0x00000403): Remote OS image link returned unreachable / blocked CORS response. ISO mount aborted.',
    targetType: 'os',
  },
  {
    id: 'controller',
    label: 'Controller Desync',
    rawLog:
      '[HID] ERR_GAMEPAD_POLL_DESYNC (0x0000D351): Input device mapping became stale after focus switch. Axis calibration out of range.',
    targetType: 'game',
  },
];

export const SAMPLE_VIDEO_SOURCES: Array<{
  id: string;
  name: string;
  url: string;
  type: 'youtube' | 'online';
}> = [
  {
    id: 'yt-demo-1',
    name: 'Big Buck Bunny (Open Movie)',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
    type: 'online',
  },
  {
    id: 'yt-demo-2',
    name: 'Sintel Trailer (Open Movie)',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4',
    type: 'online',
  },
];

export function formatKeyLabel(code: string): string {
  if (!code) return 'Unbound';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  if (code === 'Space') return 'Space';
  if (code === 'ShiftRight') return 'R-Shift';
  if (code === 'ShiftLeft') return 'L-Shift';
  return code;
}
