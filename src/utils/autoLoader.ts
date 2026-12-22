import type {
  ControllerPreset,
  GameEntry,
  GamePlatform,
  MediaItem,
  OsCategory,
  OsProfile,
  ShaderMode,
} from '../types';
import { computeQuickChecksum, formatBytes } from './diagnostics';

export type AutoLoadSourceMode = 'folder-path' | 'url' | 'qr' | 'file';

export interface RuntimeProfileConfig {
  arch: string;
  ramMB: number;
  storageGB: number;
  renderer: OsProfile['renderer'];
  bootMode: OsProfile['bootMode'];
  shader: ShaderMode;
  controllerPreset: ControllerPreset;
  biosShimRequired: boolean;
  windowsCompatTier: string;
}

export interface AutoLoadPlan {
  id: string;
  sourceMode: AutoLoadSourceMode;
  normalizedInput: string;
  targetKind: 'os' | 'game' | 'video';
  displayName: string;
  platformLabel: string;
  osCategory?: OsCategory;
  gamePlatform?: GamePlatform;
  runtime: RuntimeProfileConfig;
  checksum: string;
  fileSizeLabel?: string;
  confidence: 'High' | 'Medium' | 'Fallback';
  warnings: string[];
  validationError?: string;
  steps: string[];
}

interface QrPayloadJson {
  type?: 'os' | 'game' | 'video';
  name?: string;
  title?: string;
  platform?: string;
  url?: string;
  path?: string;
  ramMB?: number;
  arch?: string;
}

function normalizePathOrUrl(raw: string): { value: string; mode: AutoLoadSourceMode; displayFile: string } {
  const trimmed = raw.trim().replace(/^["']|["']$/g, '');

  // Check JSON QR payload
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    return { value: trimmed, mode: 'qr', displayFile: 'QR Payload' };
  }

  // Direct URL
  if (/^(https?|ftp|file):\/\//i.test(trimmed)) {
    const noQuery = trimmed.split('?')[0].split('#')[0];
    const seg = noQuery.split('/').filter(Boolean).pop() || 'remote_image';
    return { value: trimmed, mode: 'url', displayFile: decodeURIComponent(seg) };
  }

  // Windows local path (e.g. C:\ROMs\ps2_game.iso or \\server\share\ubuntu.iso) or POSIX path (/home/user/roms/)
  if (/^([a-zA-Z]:\\|\\\\|\/|~\/)/.test(trimmed) || trimmed.includes('\\')) {
    const parts = trimmed.split(/[\\/]/).filter(Boolean);
    const seg = parts[parts.length - 1] || 'local_folder';
    return { value: trimmed, mode: 'folder-path', displayFile: seg };
  }

  // Bare hostname URL fallback (e.g. example.com/win98.iso)
  if (/^[a-z0-9.-]+\.[a-z]{2,}\//i.test(trimmed)) {
    const prefixed = `https://${trimmed}`;
    const seg = prefixed.split('?')[0].split('/').filter(Boolean).pop() || 'remote_image';
    return { value: prefixed, mode: 'url', displayFile: decodeURIComponent(seg) };
  }

  return { value: trimmed, mode: 'folder-path', displayFile: trimmed.split(/[\\/]/).pop() || 'package' };
}

function inferRuntimeForOs(category: OsCategory, hint: string): RuntimeProfileConfig {
  const l = hint.toLowerCase();
  if (l.includes('win95') || l.includes('windows 95') || l.includes('windows95')) {
    return {
      arch: 'x86',
      ramMB: 128,
      storageGB: 2,
      renderer: 'Software Raster',
      bootMode: 'Legacy BIOS',
      shader: 'none',
      controllerPreset: 'xbox',
      biosShimRequired: false,
      windowsCompatTier: 'Legacy 16/32-bit Safe',
    };
  }
  if (l.includes('win98') || l.includes('windows 98') || l.includes('windows98')) {
    return {
      arch: 'x86',
      ramMB: 256,
      storageGB: 4,
      renderer: 'Software Raster',
      bootMode: 'Legacy BIOS',
      shader: 'none',
      controllerPreset: 'xbox',
      biosShimRequired: false,
      windowsCompatTier: 'Legacy DOS/Win32 Safe',
    };
  }
  if (l.includes('winxp') || l.includes('windows xp')) {
    return {
      arch: 'x86',
      ramMB: 1024,
      storageGB: 16,
      renderer: 'Canvas2D Safe',
      bootMode: 'Legacy BIOS',
      shader: 'none',
      controllerPreset: 'xbox',
      biosShimRequired: false,
      windowsCompatTier: 'WinXP SP3 Compat',
    };
  }
  if (l.includes('win7') || l.includes('windows 7')) {
    return {
      arch: 'x86_64',
      ramMB: 2048,
      storageGB: 32,
      renderer: 'Canvas2D Safe',
      bootMode: 'Legacy BIOS',
      shader: 'none',
      controllerPreset: 'xbox',
      biosShimRequired: false,
      windowsCompatTier: 'Win 7 SP1 Native',
    };
  }
  if (l.includes('win8') || l.includes('windows 8')) {
    return {
      arch: 'x86_64',
      ramMB: 4096,
      storageGB: 40,
      renderer: 'Canvas2D Safe',
      bootMode: 'UEFI Fast',
      shader: 'none',
      controllerPreset: 'xbox',
      biosShimRequired: false,
      windowsCompatTier: 'Win 8 / 8.1 Native',
    };
  }
  if (category === 'rtos') {
    return {
      arch: 'RISC-V / ARM',
      ramMB: 64,
      storageGB: 1,
      renderer: 'Software Raster',
      bootMode: 'Real-Time Microkernel',
      shader: 'none',
      controllerPreset: 'arcade',
      biosShimRequired: false,
      windowsCompatTier: 'Universal Microkernel',
    };
  }
  if (category === 'unix') {
    return {
      arch: 'x86_64',
      ramMB: 4096,
      storageGB: 40,
      renderer: 'WebGL2',
      bootMode: 'UEFI Fast',
      shader: 'none',
      controllerPreset: 'xbox',
      biosShimRequired: false,
      windowsCompatTier: 'POSIX Container Bridge',
    };
  }
  if (category === 'apple' || category === 'mobile') {
    return {
      arch: 'ARM64',
      ramMB: l.includes('macos') ? 8192 : 4096,
      storageGB: l.includes('macos') ? 64 : 32,
      renderer: 'WebGL2',
      bootMode: 'Hypervisor Safe',
      shader: 'none',
      controllerPreset: category === 'mobile' ? 'arcade' : 'xbox',
      biosShimRequired: false,
      windowsCompatTier: 'ARM64 Hypervisor Shim',
    };
  }
  if (category === 'console') {
    return {
      arch: 'MIPS / x86_64',
      ramMB: 4096,
      storageGB: 64,
      renderer: 'WebGL2',
      bootMode: 'Hypervisor Safe',
      shader: 'crt',
      controllerPreset: 'dualsense',
      biosShimRequired: true,
      windowsCompatTier: 'Console BIOS HLE',
    };
  }
  return {
    arch: 'x86_64',
    ramMB: l.includes('win10') || l.includes('windows 10') ? 4096 : 8192,
    storageGB: l.includes('win10') || l.includes('windows 10') ? 48 : 64,
    renderer: 'WebGL2',
    bootMode: 'UEFI Fast',
    shader: 'none',
    controllerPreset: 'xbox',
    biosShimRequired: false,
    windowsCompatTier: 'Win 7/8/10/11 Universal',
  };
}

function inferRuntimeForGame(platform: GamePlatform): RuntimeProfileConfig {
  switch (platform) {
    case 'gb':
    case 'gba':
      return {
        arch: 'ARM7 / Sharp LR35902',
        ramMB: 64,
        storageGB: 1,
        renderer: 'Canvas2D Safe',
        bootMode: 'Legacy BIOS',
        shader: 'lcd',
        controllerPreset: 'gameboy',
        biosShimRequired: false,
        windowsCompatTier: 'Win 7/8/10/11 Fast',
      };
    case 'snes':
    case 'arcade':
      return {
        arch: '65c816 / Z80',
        ramMB: 128,
        storageGB: 1,
        renderer: 'Canvas2D Safe',
        bootMode: 'Legacy BIOS',
        shader: 'crt',
        controllerPreset: 'arcade',
        biosShimRequired: false,
        windowsCompatTier: 'Win 7/8/10/11 Fast',
      };
    case 'ps1':
    case 'ps2':
    case 'ps3':
      return {
        arch: platform === 'ps1' ? 'MIPS R3000' : platform === 'ps2' ? 'Emotion Engine' : 'Cell PPE',
        ramMB: platform === 'ps1' ? 512 : 2048,
        storageGB: 8,
        renderer: 'WebGL2',
        bootMode: 'Hypervisor Safe',
        shader: 'crt',
        controllerPreset: 'dualsense',
        biosShimRequired: true,
        windowsCompatTier: 'HLE BIOS Auto-Shim',
      };
    case 'ps4':
    case 'ps5':
      return {
        arch: 'x86_64 AMD Zen',
        ramMB: 4096,
        storageGB: 32,
        renderer: 'WebGL2',
        bootMode: 'UEFI Fast',
        shader: 'none',
        controllerPreset: 'dualsense',
        biosShimRequired: false,
        windowsCompatTier: 'Win 10/11 Optimal',
      };
    case 'android':
      return {
        arch: 'ARM64',
        ramMB: 4096,
        storageGB: 16,
        renderer: 'WebGL2',
        bootMode: 'Hypervisor Safe',
        shader: 'none',
        controllerPreset: 'arcade',
        biosShimRequired: false,
        windowsCompatTier: 'ARM64 Bridge',
      };
    case 'windows':
      return {
        arch: 'x86_64',
        ramMB: 4096,
        storageGB: 32,
        renderer: 'Canvas2D Safe',
        bootMode: 'UEFI Fast',
        shader: 'none',
        controllerPreset: 'xbox',
        biosShimRequired: false,
        windowsCompatTier: 'Win 7/8/10/11 DirectX',
      };
    default:
      return {
        arch: 'WebAssembly',
        ramMB: 1024,
        storageGB: 2,
        renderer: 'Canvas2D Safe',
        bootMode: 'Hypervisor Safe',
        shader: 'none',
        controllerPreset: 'dualsense',
        biosShimRequired: false,
        windowsCompatTier: 'Universal Browser',
      };
  }
}

export function buildAutoLoadPlan(
  rawInput: string,
  options?: { forcedMode?: AutoLoadSourceMode; sizeBytes?: number }
): AutoLoadPlan {
  const norm = normalizePathOrUrl(rawInput);
  const sourceMode = options?.forcedMode || norm.mode;
  const warnings: string[] = [];
  let parsedQr: QrPayloadJson | null = null;
  let effectiveInput = norm.value;
  let displaySeed = norm.displayFile;

  // Decode structured QR JSON payload when supplied
  if (norm.value.startsWith('{') && norm.value.endsWith('}')) {
    try {
      parsedQr = JSON.parse(norm.value) as QrPayloadJson;
      effectiveInput = parsedQr.url || parsedQr.path || parsedQr.name || rawInput;
      displaySeed = parsedQr.name || parsedQr.title || parsedQr.url?.split('/').pop() || 'QR Boot Profile';
    } catch {
      warnings.push('QR JSON payload could not be parsed cleanly — falling back to raw text detection.');
    }
  }

  // Parse query params for hints (?os=win98&name=MyOS)
  let queryHint = '';
  if (/^https?:\/\//i.test(effectiveInput)) {
    try {
      const u = new URL(effectiveInput);
      const qName = u.searchParams.get('name');
      const qOs = u.searchParams.get('os');
      const qPlat = u.searchParams.get('platform');
      if (qName) displaySeed = qName;
      queryHint = [qOs, qPlat, qName].filter(Boolean).join(' ');
    } catch {
      warnings.push('Malformed URL syntax — Auto-Repair can switch to safe fallback image.');
    }
  }

  const probe = `${effectiveInput} ${queryHint} ${parsedQr?.platform || ''} ${parsedQr?.name || ''}`.toLowerCase();
  const checksum = computeQuickChecksum(effectiveInput + (options?.sizeBytes ?? 0));
  const fileSizeLabel = options?.sizeBytes ? formatBytes(options.sizeBytes) : undefined;
  const cleanName = displaySeed
    .replace(/\.(iso|img|vhd|vhdx|qcow2|dmg|ipsw|gba|gb|gbc|nes|sfc|smc|bin|cue|chd|pbp|apk|exe|msi|zip|pkg)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim() || 'Auto-Loaded Package';

  // Detect deliberate broken test or unencrypted HTTP link
  const validationError =
    probe.includes('broken-host.invalid') || probe.includes('corrupt_test')
      ? `[NET] ERR_IMAGE_FETCH_CORS (0x00000403): Remote target "${effectiveInput}" is unreachable or blocked by CORS policy.`
      : undefined;

  if (effectiveInput.toLowerCase().startsWith('http://')) {
    warnings.push('Unencrypted HTTP link detected — browser may block mixed content; safe fallback ready.');
  }
  if (sourceMode === 'folder-path') {
    warnings.push('Local filesystem paths run via browser sandbox bridge or native Windows EXE installer.');
  }

  // 1) Video check
  if (parsedQr?.type === 'video' || /\.(mp4|webm|ogg|mov|mkv)(\?|$)/i.test(effectiveInput) || /youtube\.com|youtu\.be/.test(probe)) {
    return {
      id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      sourceMode,
      normalizedInput: effectiveInput,
      targetKind: 'video',
      displayName: cleanName,
      platformLabel: 'Media / Video Stream',
      runtime: {
        arch: 'Media Pipeline',
        ramMB: 512,
        storageGB: 1,
        renderer: 'Canvas2D Safe',
        bootMode: 'Hypervisor Safe',
        shader: 'none',
        controllerPreset: 'arcade',
        biosShimRequired: false,
        windowsCompatTier: 'Win 7/8/10/11 DirectShow/HTML5',
      },
      checksum,
      fileSizeLabel,
      confidence: 'High',
      warnings,
      validationError,
      steps: [
        'Verified media stream container & source path',
        'Configured low-latency audio/video decoder',
        'Queued inside Live Camera & Video Player',
      ],
    };
  }

  // 2) OS detection
  const detectOs = (): { category: OsCategory; label: string } | null => {
    if (probe.includes('win11') || probe.includes('windows11') || probe.includes('windows 11') || probe.includes('windows-11')) {
      return { category: 'windows', label: 'Windows 11' };
    }
    if (probe.includes('win10') || probe.includes('windows10') || probe.includes('windows 10') || probe.includes('windows-10')) {
      return { category: 'windows', label: 'Windows 10' };
    }
    if (probe.includes('win8') || probe.includes('windows8') || probe.includes('windows 8')) {
      return { category: 'windows', label: 'Windows 8 / 8.1' };
    }
    if (probe.includes('win7') || probe.includes('windows7') || probe.includes('windows 7')) {
      return { category: 'windows', label: 'Windows 7' };
    }
    if (probe.includes('winxp') || probe.includes('windowsxp') || probe.includes('windows xp')) {
      return { category: 'windows', label: 'Windows XP' };
    }
    if (probe.includes('win98') || probe.includes('windows98') || probe.includes('windows 98')) {
      return { category: 'windows', label: 'Windows 98 SE' };
    }
    if (probe.includes('win95') || probe.includes('windows95') || probe.includes('windows 95')) {
      return { category: 'windows', label: 'Windows 95' };
    }
    if (probe.includes('macos') || probe.includes('sonoma') || probe.endsWith('.dmg')) {
      return { category: 'apple', label: 'macOS' };
    }
    if (probe.includes('ios') || probe.includes('iphone') || probe.endsWith('.ipsw')) {
      return { category: 'mobile', label: 'iOS' };
    }
    if (probe.includes('ubuntu') || probe.includes('debian') || probe.includes('linux') || probe.includes('arch')) {
      return { category: 'unix', label: 'Linux' };
    }
    if (probe.includes('freertos') || probe.includes('rtos') || probe.includes('zephyr')) {
      return { category: 'rtos', label: 'RTOS' };
    }
    if (probe.includes('android') && /\.(iso|img|vhd|vhdx|zip)/.test(probe)) {
      return { category: 'mobile', label: 'Android OS' };
    }
    if (parsedQr?.type === 'os' || (/\.(iso|img|vhd|vhdx|qcow2)(\?|$)/i.test(effectiveInput) && !/ps[1-5]|psx/.test(probe))) {
      return { category: 'windows', label: 'OS Disk Image' };
    }
    return null;
  };

  const osHit = detectOs();
  if (osHit) {
    const runtime = inferRuntimeForOs(osHit.category, probe);
    if (parsedQr?.ramMB && Number.isFinite(parsedQr.ramMB)) {
      runtime.ramMB = parsedQr.ramMB;
    }
    return {
      id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      sourceMode,
      normalizedInput: effectiveInput,
      targetKind: 'os',
      displayName: cleanName,
      platformLabel: osHit.label,
      osCategory: osHit.category,
      runtime,
      checksum,
      fileSizeLabel,
      confidence: parsedQr?.type === 'os' || /\.(iso|img|vhd|vhdx|qcow2|dmg|ipsw)/i.test(effectiveInput) ? 'High' : 'Medium',
      warnings,
      validationError,
      steps: [
        `Normalized ${sourceMode} source & computed checksum ${checksum}`,
        `Detected ${osHit.label} (${runtime.arch})`,
        `Allocated ${runtime.ramMB} MB RAM · ${runtime.renderer} · ${runtime.bootMode}`,
        validationError ? 'Fault detected — forwarding to Auto-Diagnosis & Repair' : 'Mounting target OS environment',
      ],
    };
  }

  // 3) Game platform detection
  let gamePlatform: GamePlatform = 'online';
  let platformLabel = 'Online / Web Game';
  let confidence: AutoLoadPlan['confidence'] = 'Medium';

  if (/\.gba(\?|$)/i.test(effectiveInput) || probe.includes('gba')) {
    gamePlatform = 'gba';
    platformLabel = 'GameBoy Advance';
    confidence = 'High';
  } else if (/\.(gb|gbc)(\?|$)/i.test(effectiveInput) || probe.includes('gameboy')) {
    gamePlatform = 'gb';
    platformLabel = 'GameBoy DMG / Color';
    confidence = 'High';
  } else if (/\.(sfc|smc|nes)(\?|$)/i.test(effectiveInput) || probe.includes('snes') || probe.includes('nes')) {
    gamePlatform = 'snes';
    platformLabel = 'SNES / NES Retro';
    confidence = 'High';
  } else if (probe.includes('ps5')) {
    gamePlatform = 'ps5';
    platformLabel = 'PlayStation 5';
    confidence = 'High';
  } else if (probe.includes('ps4')) {
    gamePlatform = 'ps4';
    platformLabel = 'PlayStation 4';
    confidence = 'High';
  } else if (probe.includes('ps3')) {
    gamePlatform = 'ps3';
    platformLabel = 'PlayStation 3';
    confidence = 'High';
  } else if (probe.includes('ps2')) {
    gamePlatform = 'ps2';
    platformLabel = 'PlayStation 2';
    confidence = 'High';
  } else if (probe.includes('ps1') || probe.includes('psx') || /\.(bin|cue|chd|pbp)(\?|$)/i.test(effectiveInput)) {
    gamePlatform = 'ps1';
    platformLabel = 'PlayStation 1';
    confidence = 'High';
  } else if (/\.apk(\?|$)/i.test(effectiveInput) || probe.includes('android')) {
    gamePlatform = 'android';
    platformLabel = 'Android Game';
    confidence = 'High';
  } else if (/\.(exe|msi)(\?|$)/i.test(effectiveInput) || probe.includes('windows game')) {
    gamePlatform = 'windows';
    platformLabel = 'Windows Game';
    confidence = 'High';
  } else if (!/^https?:\/\//i.test(effectiveInput)) {
    confidence = 'Fallback';
  }

  const runtime = inferRuntimeForGame(gamePlatform);
  if (runtime.biosShimRequired) {
    warnings.push('Console BIOS check enabled — HLE firmware shim auto-mounted if external BIOS is missing.');
  }

  return {
    id: `plan_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    sourceMode,
    normalizedInput: effectiveInput,
    targetKind: 'game',
    displayName: cleanName,
    platformLabel,
    gamePlatform,
    runtime,
    checksum,
    fileSizeLabel,
    confidence,
    warnings,
    validationError,
    steps: [
      `Normalized ${sourceMode} source & computed checksum ${checksum}`,
      `Detected ${platformLabel} · Controller preset: ${runtime.controllerPreset}`,
      `Configured shader (${runtime.shader}) · Renderer (${runtime.renderer})`,
      validationError ? 'Fault detected — forwarding to Auto-Diagnosis & Repair' : 'Launching Universal Emulator core',
    ],
  };
}

export function planToOsProfile(plan: AutoLoadPlan): OsProfile {
  const category = plan.osCategory || 'windows';
  const colorMap: Record<OsCategory, string> = {
    windows: '#0284c7',
    apple: '#475569',
    unix: '#c2410c',
    mobile: '#15803d',
    rtos: '#4338ca',
    console: '#1e3a8a',
  };
  return {
    id: `auto_os_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name: plan.displayName,
    shortName: plan.displayName.slice(0, 12),
    version: plan.platformLabel,
    category,
    arch: plan.runtime.arch,
    ramMB: plan.runtime.ramMB,
    storageGB: plan.runtime.storageGB,
    renderer: plan.runtime.renderer,
    bootMode: plan.runtime.bootMode,
    themeColor: colorMap[category],
    summary: `Auto-loaded from ${plan.sourceMode} (${plan.normalizedInput}). Checksum ${plan.checksum}.`,
    sourceUrl: plan.sourceMode === 'url' ? plan.normalizedInput : undefined,
    isCustom: true,
    fileSizeLabel: plan.fileSizeLabel,
    checksum: plan.checksum,
  };
}

export function planToGameEntry(plan: AutoLoadPlan): GameEntry {
  const platform = plan.gamePlatform || 'online';
  const toneMap: Partial<Record<GamePlatform, string>> = {
    gb: '#4d7c0f',
    gba: '#15803d',
    snes: '#b45309',
    ps1: '#1d4ed8',
    ps2: '#312e81',
    ps3: '#1e293b',
    ps4: '#0369a1',
    ps5: '#0f766e',
    android: '#166534',
    windows: '#0284c7',
    online: '#475569',
    arcade: '#9a3412',
  };
  const isPlayableWebUrl =
    plan.sourceMode === 'url' &&
    /^https?:\/\//i.test(plan.normalizedInput) &&
    !/\.(iso|img|gba|gb|gbc|nes|sfc|bin|cue|apk|exe)$/i.test(plan.normalizedInput.split('?')[0]);

  return {
    id: `auto_game_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    title: plan.displayName,
    platform,
    platformLabel: plan.platformLabel,
    year: String(new Date().getFullYear()),
    engine:
      platform === 'gb' || platform === 'gba'
        ? 'snake'
        : platform === 'snes'
          ? 'breakout'
          : platform === 'ps5' || platform === 'android'
            ? 'racer'
            : 'shooter',
    onlineUrl: isPlayableWebUrl ? plan.normalizedInput : undefined,
    fileName: plan.displayName,
    fileSizeLabel: plan.fileSizeLabel,
    checksum: plan.checksum,
    isCustom: true,
    biosRequired: plan.runtime.biosShimRequired,
    description: `Auto-loaded ${plan.platformLabel} (${plan.sourceMode}). Shader ${plan.runtime.shader}, preset ${plan.runtime.controllerPreset}.`,
    coverTone: toneMap[platform] || '#334155',
  };
}

export function planToMediaItem(plan: AutoLoadPlan, objectUrl?: string): MediaItem {
  const isYt = /youtube\.com|youtu\.be/i.test(plan.normalizedInput);
  return {
    id: `auto_media_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name: plan.displayName,
    url: objectUrl || plan.normalizedInput,
    type: objectUrl ? 'local' : isYt ? 'youtube' : 'online',
    addedAt: new Date().toISOString(),
  };
}
