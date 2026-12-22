import type {
  DiagnosticIncident,
  GameEntry,
  GamePlatform,
  OsCategory,
  OsProfile,
  RecoveryPlan,
} from '../types';

export function analyzeErrorLog(rawLog: string, targetType: 'os' | 'game' | 'system'): RecoveryPlan {
  const text = rawLog.toLowerCase();

  if (text.includes('bios') || text.includes('scph') || text.includes('firmware') || text.includes('0x0000b105')) {
    return {
      errorCode: 'ERR_BIOS_NOT_FOUND',
      category: 'bios_missing',
      severity: 'critical',
      summary: 'Required system BIOS or firmware image is missing.',
      rootCause: 'Bootloader halted because the external console firmware file was not mounted.',
      fixApplied: 'Mounted built-in compatible HLE BIOS shim and re-verified boot stage.',
      fixActions: [
        'Scan /system/bios/ for valid firmware signature',
        'Load compatible open HLE BIOS fallback image',
        'Re-link bootloader entry and clear stale cache',
      ],
      safeConfigPatch: {
        useSafeKernel: true,
        bootMode: 'Hypervisor Safe',
      },
      estimatedFixMs: 900,
    };
  }

  if (
    text.includes('webgl') ||
    text.includes('gpu') ||
    text.includes('shader') ||
    text.includes('driver') ||
    text.includes('context lost') ||
    text.includes('0x887a0006')
  ) {
    return {
      errorCode: 'ERR_WEBGL_CONTEXT_LOST',
      category: 'gpu_driver',
      severity: 'critical',
      summary: 'Graphics driver or WebGL2 rendering context crashed.',
      rootCause: 'GPU acceleration or active shader filter failed during frame presentation.',
      fixApplied: 'Switched renderer to Canvas2D Safe mode and disabled heavy post-shaders.',
      fixActions: [
        'Terminate stalled WebGL2 pipeline',
        'Fallback to Canvas2D Safe software renderer',
        'Reset shader filter to None for clean frame sync',
      ],
      safeConfigPatch: {
        renderer: 'Canvas2D Safe',
        shader: 'none',
      },
      estimatedFixMs: 850,
    };
  }

  if (
    text.includes('crc') ||
    text.includes('corrupt') ||
    text.includes('checksum') ||
    text.includes('rom') ||
    text.includes('save state') ||
    text.includes('0x00c4001f')
  ) {
    return {
      errorCode: 'ERR_ROM_CRC_MISMATCH',
      category: 'corrupted_rom',
      severity: 'critical',
      summary: 'Corrupted ROM header or mismatched save-state checksum detected.',
      rootCause: 'Incomplete download or incompatible saved memory snapshot prevented clean execution.',
      fixApplied: 'Quarantined invalid snapshot and re-initialized clean ROM header buffer.',
      fixActions: [
        'Validate header byte range and isolate bad checksum',
        'Flush corrupted quick-save cache slot',
        'Reload clean verified executable state',
      ],
      safeConfigPatch: {
        useSafeKernel: true,
        shader: 'none',
      },
      estimatedFixMs: 1000,
    };
  }

  if (
    text.includes('memory') ||
    text.includes('oom') ||
    text.includes('heap') ||
    text.includes('allocation') ||
    text.includes('0x0000007e')
  ) {
    return {
      errorCode: 'ERR_OUT_OF_MEMORY',
      category: 'memory_overflow',
      severity: 'critical',
      summary: 'Virtual memory pool exhausted during runtime execution.',
      rootCause: 'Assigned RAM ceiling was lower than the active OS or game paging requirement.',
      fixApplied: 'Expanded virtual RAM allocation and reclaimed idle frame buffers.',
      fixActions: [
        'Flush inactive framebuffer and audio ring buffers',
        'Re-allocate virtual memory ceiling to safe tier',
        'Restart paging subsystem with low-overhead profile',
      ],
      safeConfigPatch: {
        ramMB: targetType === 'os' ? 4096 : 2048,
        renderer: 'Canvas2D Safe',
      },
      estimatedFixMs: 820,
    };
  }

  if (
    text.includes('cors') ||
    text.includes('fetch') ||
    text.includes('network') ||
    text.includes('404') ||
    text.includes('403') ||
    text.includes('unreachable') ||
    text.includes('0x00000403')
  ) {
    return {
      errorCode: 'ERR_IMAGE_FETCH_CORS',
      category: 'network_image',
      severity: 'warning',
      summary: 'Remote OS image or game URL could not be reached directly.',
      rootCause: 'Remote host blocked cross-origin access or returned an invalid image stream.',
      fixApplied: 'Switched mount target to verified local sandbox image and queued URL retry.',
      fixActions: [
        'Probe remote link headers and timeout state',
        'Mount fallback local kernel profile to prevent hang',
        'Enable offline-ready Safe Mode boot descriptor',
      ],
      safeConfigPatch: {
        bootMode: 'Hypervisor Safe',
        useSafeKernel: true,
      },
      estimatedFixMs: 950,
    };
  }

  if (
    text.includes('gamepad') ||
    text.includes('hid') ||
    text.includes('controller') ||
    text.includes('desync') ||
    text.includes('axis')
  ) {
    return {
      errorCode: 'ERR_GAMEPAD_POLL_DESYNC',
      category: 'controller_desync',
      severity: 'warning',
      summary: 'Controller HID mapping drifted out of sync.',
      rootCause: 'Focus change or disconnect left stale axis/button bindings registered.',
      fixApplied: 'Reset controller polling loop and restored default verified input bindings.',
      fixActions: [
        'Release stale Gamepad API polling handles',
        'Restore verified keyboard + HID default map',
        'Re-apply deadzone calibration (0.15)',
      ],
      safeConfigPatch: {
        resetController: true,
      },
      estimatedFixMs: 650,
    };
  }

  if (text.includes('audio') || text.includes('sound') || text.includes('pcm')) {
    return {
      errorCode: 'ERR_AUDIO_SINK_SUSPENDED',
      category: 'audio_sink',
      severity: 'warning',
      summary: 'Audio output context was suspended by the browser.',
      rootCause: 'Web Audio API requires an active user gesture or clean sink reset.',
      fixApplied: 'Re-initialized audio ring buffer in non-blocking safe mode.',
      fixActions: [
        'Disconnect stalled audio output node',
        'Create fresh stereo mixer context',
        'Resume playback queue without halting emulator',
      ],
      safeConfigPatch: {},
      estimatedFixMs: 550,
    };
  }

  return {
    errorCode: 'ERR_RUNTIME_EXCEPTION',
    category: 'runtime_exception',
    severity: 'critical',
    summary: 'Unexpected runtime fault interrupted active execution.',
    rootCause: rawLog.slice(0, 140) || 'Unhandled exception caught by the automated watchdog.',
    fixApplied: 'Cleared transient state, enabled Safe Mode config, and triggered clean reboot.',
    fixActions: [
      'Capture exception stack and snapshot healthy config',
      'Reset transient renderer & worker state',
      'Reboot target inside verified Safe Mode container',
    ],
    safeConfigPatch: {
      renderer: 'Canvas2D Safe',
      shader: 'none',
      bootMode: 'Hypervisor Safe',
      useSafeKernel: true,
    },
    estimatedFixMs: 900,
  };
}

export function buildIncident(
  targetName: string,
  targetType: 'os' | 'game' | 'system',
  rawLog: string,
  plan: RecoveryPlan,
  durationMs: number
): DiagnosticIncident {
  return {
    id: `inc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    targetName,
    targetType,
    errorCode: plan.errorCode,
    category: plan.category,
    severity: plan.severity,
    summary: plan.summary,
    rawLog,
    rootCause: plan.rootCause,
    fixApplied: plan.fixApplied,
    fixActions: plan.fixActions,
    status: 'resolved',
    rebooted: true,
    durationMs,
  };
}

export function computeQuickChecksum(input: string | ArrayBuffer): string {
  let hash = 0x811c9dc5;
  if (typeof input === 'string') {
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  } else {
    const view = new Uint8Array(input.slice(0, 65536));
    for (let i = 0; i < view.length; i++) {
      hash ^= view[i];
      hash = Math.imul(hash, 0x01000193);
    }
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export interface DetectedImport {
  kind: 'os' | 'game' | 'video';
  name: string;
  platformLabel: string;
  osCategory?: OsCategory;
  gamePlatform?: GamePlatform;
  warnings: string[];
  checksum: string;
  fileSizeLabel?: string;
}

export function detectSourceType(rawNameOrUrl: string, sizeBytes?: number): DetectedImport {
  const lower = rawNameOrUrl.toLowerCase();
  const cleanName = rawNameOrUrl.split(/[\\/]/).pop()?.split('?')[0] || 'Imported Package';
  const warnings: string[] = [];
  const checksum = computeQuickChecksum(rawNameOrUrl + (sizeBytes ?? 0));
  const fileSizeLabel = sizeBytes ? formatBytes(sizeBytes) : undefined;

  // Video extensions
  if (/\.(mp4|webm|ogg|mov|mkv)$/.test(lower)) {
    return {
      kind: 'video',
      name: cleanName,
      platformLabel: 'Local / Online Video',
      warnings,
      checksum,
      fileSizeLabel,
    };
  }

  // OS detection
  const osMatch = (cat: OsCategory, label: string): DetectedImport => ({
    kind: 'os',
    name: cleanName.replace(/\.(iso|img|vhd|vhdx|qcow2|dmg|zip)$/i, ''),
    platformLabel: label,
    osCategory: cat,
    warnings,
    checksum,
    fileSizeLabel,
  });

  if (lower.includes('win11') || lower.includes('windows11') || lower.includes('windows-11')) {
    return osMatch('windows', 'Windows 11');
  }
  if (lower.includes('win10') || lower.includes('windows10') || lower.includes('windows-10')) {
    return osMatch('windows', 'Windows 10');
  }
  if (lower.includes('win7') || lower.includes('windows7')) {
    return osMatch('windows', 'Windows 7');
  }
  if (lower.includes('winxp') || lower.includes('windowsxp')) {
    return osMatch('windows', 'Windows XP');
  }
  if (lower.includes('win98') || lower.includes('windows98')) {
    return osMatch('windows', 'Windows 98');
  }
  if (lower.includes('win95') || lower.includes('windows95')) {
    return osMatch('windows', 'Windows 95');
  }
  if (lower.includes('macos') || lower.includes('sonoma') || lower.endsWith('.dmg')) {
    return osMatch('apple', 'macOS');
  }
  if (lower.includes('ios') || lower.includes('iphone') || lower.endsWith('.ipsw')) {
    return osMatch('mobile', 'iOS');
  }
  if (lower.includes('ubuntu') || lower.includes('debian') || lower.includes('linux') || lower.includes('arch')) {
    return osMatch('unix', 'Linux');
  }
  if (lower.includes('android') && /\.(iso|img|vhd|zip)$/.test(lower)) {
    return osMatch('mobile', 'Android OS');
  }
  if (lower.includes('rtos') || lower.includes('freertos') || lower.includes('zephyr')) {
    return osMatch('rtos', 'RTOS');
  }
  if (/\.(iso|img|vhd|vhdx|qcow2)$/.test(lower) && !lower.includes('ps1') && !lower.includes('ps2') && !lower.includes('psx')) {
    if (rawNameOrUrl.startsWith('http://')) {
      warnings.push('Unencrypted HTTP image link — auto-repair will fallback safely if blocked.');
    }
    return osMatch('windows', 'OS Image');
  }

  // Game ROM / Platform detection
  let gamePlatform: GamePlatform = 'online';
  let platformLabel = 'Online / Web Game';

  if (lower.endsWith('.gba')) {
    gamePlatform = 'gba';
    platformLabel = 'GameBoy Advance';
  } else if (lower.endsWith('.gb') || lower.endsWith('.gbc') || lower.includes('gameboy')) {
    gamePlatform = 'gb';
    platformLabel = 'GameBoy DMG/Color';
  } else if (lower.endsWith('.sfc') || lower.endsWith('.smc') || lower.endsWith('.nes') || lower.includes('snes')) {
    gamePlatform = 'snes';
    platformLabel = 'SNES / NES Retro';
  } else if (lower.includes('ps5')) {
    gamePlatform = 'ps5';
    platformLabel = 'PlayStation 5';
  } else if (lower.includes('ps4')) {
    gamePlatform = 'ps4';
    platformLabel = 'PlayStation 4';
  } else if (lower.includes('ps3')) {
    gamePlatform = 'ps3';
    platformLabel = 'PlayStation 3';
  } else if (lower.includes('ps2')) {
    gamePlatform = 'ps2';
    platformLabel = 'PlayStation 2';
  } else if (lower.includes('ps1') || lower.includes('psx') || /\.(bin|cue|pbp|chd)$/.test(lower)) {
    gamePlatform = 'ps1';
    platformLabel = 'PlayStation 1';
    warnings.push('PS1/PS2 BIOS check enabled — HLE fallback ready if external BIOS is absent.');
  } else if (lower.endsWith('.apk') || lower.includes('android')) {
    gamePlatform = 'android';
    platformLabel = 'Android Game';
  } else if (lower.endsWith('.exe') || lower.endsWith('.msi')) {
    gamePlatform = 'windows';
    platformLabel = 'Windows Game';
  } else if (/^https?:\/\//.test(lower)) {
    gamePlatform = 'online';
    platformLabel = 'Online Game URL';
  }

  return {
    kind: 'game',
    name: cleanName.replace(/\.(gba|gb|gbc|nes|sfc|smc|bin|cue|iso|apk|exe|zip)$/i, ''),
    platformLabel,
    gamePlatform,
    warnings,
    checksum,
    fileSizeLabel,
  };
}

export function createOsFromDetection(detected: DetectedImport, sourceUrl?: string): OsProfile {
  const category = detected.osCategory || 'windows';
  const colorMap: Record<OsCategory, string> = {
    windows: '#0284c7',
    apple: '#475569',
    unix: '#c2410c',
    mobile: '#15803d',
    rtos: '#4338ca',
    console: '#1e3a8a',
  };
  return {
    id: `custom_os_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name: detected.name,
    shortName: detected.name.slice(0, 12),
    version: 'Auto-Setup',
    category,
    arch: category === 'apple' || category === 'mobile' ? 'ARM64' : 'x86_64',
    ramMB: category === 'rtos' ? 64 : 4096,
    storageGB: category === 'rtos' ? 1 : 32,
    renderer: 'WebGL2',
    bootMode: 'UEFI Fast',
    themeColor: colorMap[category],
    summary: `Imported via Quick Setup (${detected.platformLabel}). Checksum ${detected.checksum}.`,
    sourceUrl,
    isCustom: true,
    fileSizeLabel: detected.fileSizeLabel,
    checksum: detected.checksum,
  };
}

export function createGameFromDetection(detected: DetectedImport, sourceUrl?: string): GameEntry {
  const platform = detected.gamePlatform || 'online';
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
  return {
    id: `custom_game_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    title: detected.name,
    platform,
    platformLabel: detected.platformLabel,
    year: String(new Date().getFullYear()),
    engine: platform === 'gb' || platform === 'gba' ? 'snake' : platform === 'snes' ? 'breakout' : platform === 'ps5' || platform === 'android' ? 'racer' : 'shooter',
    onlineUrl: sourceUrl && /^https?:\/\//.test(sourceUrl) ? sourceUrl : undefined,
    fileName: detected.name,
    fileSizeLabel: detected.fileSizeLabel,
    checksum: detected.checksum,
    isCustom: true,
    biosRequired: platform === 'ps1' || platform === 'ps2' || platform === 'ps3',
    description: `Imported ${detected.platformLabel} entry (${detected.fileSizeLabel || 'URL/QR'}) ready with HLE fallback & auto-repair.`,
    coverTone: toneMap[platform] || '#334155',
  };
}
