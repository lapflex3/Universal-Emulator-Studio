; Optional Inno Setup Script (supports Windows 7 SP1 through Windows 11)
#define MyAppName "OmniWin 11 Emulator"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "RazifApps@Nasadef™"
#define MyAppExeName "OmniWin 11 Emulator.exe"

[Setup]
AppId={{8F92A4C1-41B2-4F55-9C10-2E1A9450E701}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\{#MyAppName}
DefaultGroupName={#MyAppName}
MinVersion=6.1sp1
ArchitecturesInstallIn64BitMode=x64
OutputDir=release
OutputBaseFilename=OmniWin-11-InnoSetup-{#MyAppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "release\win-unpacked\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "Launch {#MyAppName}"; Flags: nowait postinstall skipifsilent
