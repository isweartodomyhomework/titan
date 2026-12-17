# What the silent uninstaller does while another process reads titan-desktop.exe
# (#737). Right after an install, Explorer extracts the app's icon and the
# Application Experience inventory (compattelrunner.exe) reads its version: both
# open the file and map it for a moment. Each trial installs the setup, lets a
# helper process hold the file the way they do, runs the uninstaller meanwhile,
# and tells what it left. Changes this machine: for a throwaway runner only.
#
#   pwsh scripts/release/hold-test.ps1 -Bundles <folder>
#
# Ways of holding, from what Process Monitor shows those readers do:
#   handle    an open handle, reading, sharing read and delete
#   view      a mapped view of the file, its handles closed (GetFileVersionInfo)
#   image     loaded as an image resource (icon extraction)
param(
	[string] $Bundles,
	# The helper: holds -Hold for -Seconds, then writes "<pid>" to -Ready.
	[string] $Hold,
	[string] $Kind,
	[int] $Seconds = 3,
	[string] $Ready
)
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class TitanHold {
	[DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
	static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);
	[DllImport("kernel32.dll", SetLastError = true)]
	static extern IntPtr CreateFileMappingW(IntPtr file, IntPtr security, uint protect, uint sizeHigh, uint sizeLow, IntPtr name);
	[DllImport("kernel32.dll", SetLastError = true)]
	static extern IntPtr MapViewOfFile(IntPtr mapping, uint access, uint offsetHigh, uint offsetLow, UIntPtr size);
	[DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
	static extern IntPtr LoadLibraryExW(string name, IntPtr file, uint flags);
	[DllImport("kernel32.dll")]
	static extern bool CloseHandle(IntPtr handle);

	static IntPtr Open(string file) {
		// GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_DELETE, OPEN_EXISTING
		IntPtr handle = CreateFileW(file, 0x80000000, 1 | 4, IntPtr.Zero, 3, 0, IntPtr.Zero);
		if (handle == new IntPtr(-1)) throw new System.ComponentModel.Win32Exception();
		return handle;
	}

	public static void Take(string kind, string file) {
		if (kind == "handle") {
			Open(file);
		} else if (kind == "view") {
			IntPtr handle = Open(file);
			IntPtr mapping = CreateFileMappingW(handle, IntPtr.Zero, 2 /* PAGE_READONLY */, 0, 0, IntPtr.Zero);
			if (mapping == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
			if (MapViewOfFile(mapping, 4 /* FILE_MAP_READ */, 0, 0, UIntPtr.Zero) == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
			CloseHandle(mapping);
			CloseHandle(handle);
		} else if (kind == "image") {
			// LOAD_LIBRARY_AS_IMAGE_RESOURCE | LOAD_LIBRARY_AS_DATAFILE
			if (LoadLibraryExW(file, IntPtr.Zero, 0x20 | 0x2) == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
		} else {
			throw new ArgumentException("no such way of holding: " + kind);
		}
	}
}
'@

if ($Hold) {
	try {
		[TitanHold]::Take($Kind, $Hold)
		Set-Content $Ready "$PID"
		Start-Sleep -Seconds $Seconds
	} catch {
		Set-Content $Ready "failed: $_"
	}
	exit
}

if (-not $Bundles) { throw '-Bundles is missing' }
$setup = (Get-ChildItem $Bundles -Filter '*-setup.exe').FullName
$folder = "$env:LOCALAPPDATA\Titan Launcher"
$exe = "$folder\titan-desktop.exe"
$entryKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Titan Launcher'
$links = @('Programs', 'DesktopDirectory' | ForEach-Object { Join-Path ([Environment]::GetFolderPath($_)) 'Titan Launcher.lnk' })
$ready = Join-Path $env:SystemRoot 'Temp\titan-hold.txt'
$pwsh = (Get-Process -Id $PID).Path

function Invoke-Uninstaller {
	$run = Start-Process "$folder\uninstall.exe" -ArgumentList '/S', "_?=$folder" -PassThru
	$null = $run.Handle
	if (-not $run.WaitForExit(120000)) { throw 'the uninstaller did not finish' }
	$run.ExitCode
}

function Clear-App {
	if (Test-Path "$folder\uninstall.exe") { $null = Invoke-Uninstaller }
	Remove-Item $folder -Recurse -Force -ErrorAction SilentlyContinue
	Remove-Item $entryKey, 'HKCU:\Software\titan.tf' -Recurse -Force -ErrorAction SilentlyContinue
	Remove-Item $links -Force -ErrorAction SilentlyContinue
}

function Start-Holder([string] $Kind, [string] $As, [int] $Seconds, [string] $File = $exe) {
	Remove-Item $ready -Force -ErrorAction SilentlyContinue
	$arguments = "-NoProfile -File `"$PSCommandPath`" -Hold `"$File`" -Kind $Kind -Seconds $Seconds -Ready `"$ready`""
	if ($As -eq 'SYSTEM') {
		$action = New-ScheduledTaskAction -Execute $pwsh -Argument $arguments
		$null = Register-ScheduledTask -TaskName 'TitanHold' -Action $action -User 'NT AUTHORITY\SYSTEM' -RunLevel Highest -Force
		Start-ScheduledTask -TaskName 'TitanHold'
	} else {
		Start-Process $pwsh -ArgumentList $arguments -WindowStyle Hidden
	}
	$until = (Get-Date).AddSeconds(60)
	while (-not (Test-Path $ready) -or -not (Get-Content $ready -ErrorAction SilentlyContinue)) {
		if ((Get-Date) -gt $until) { throw "the $Kind holder did not start" }
		Start-Sleep -Milliseconds 100
	}
	$said = Get-Content $ready
	if ($said -notmatch '^\d+$') { throw "the $Kind holder $said" }
	[int] $said
}

# First which ways of holding keep a copy of the app from being deleted at all.
Clear-App
$run = Start-Process $setup -ArgumentList '/S' -PassThru
$run.WaitForExit()
$probe = Join-Path $env:SystemRoot 'Temp\titan-probe.exe'
foreach ($kind in 'view', 'image', 'handle') {
	Copy-Item $exe $probe -Force
	$holder = Start-Holder $kind 'user' 3 $probe
	$said = try { Remove-Item $probe -Force; 'deleted' } catch { "not deleted: $($_.Exception.Message)" }
	Write-Host ("{0,-42} {1}" -f "a copy, $kind, held", $said)
	while (Get-Process -Id $holder -ErrorAction SilentlyContinue) { Start-Sleep -Milliseconds 100 }
	Remove-Item $probe -Force -ErrorAction SilentlyContinue
}

$trials = @(
	@{ Kind = ''; As = '' },
	@{ Kind = 'view'; As = 'user' },
	@{ Kind = 'image'; As = 'user' },
	@{ Kind = 'handle'; As = 'user' },
	@{ Kind = 'view'; As = 'SYSTEM' },
	@{ Kind = 'image'; As = 'SYSTEM' },
	@{ Kind = 'handle'; As = 'SYSTEM' }
)
foreach ($trial in $trials) {
	Clear-App
	$run = Start-Process $setup -ArgumentList '/S' -PassThru
	$run.WaitForExit()
	if ($run.ExitCode) { throw "the setup exited with $($run.ExitCode)" }
	# Explorer and the inventory are done with the new file by then, so only
	# the helper reads it.
	Start-Sleep -Seconds 5
	$name = if ($trial.Kind) { "$($trial.Kind), held 3 s by a process of $($trial.As)" } else { 'nothing held' }
	$holder = if ($trial.Kind) { Start-Holder $trial.Kind $trial.As 3 }
	$clock = [Diagnostics.Stopwatch]::StartNew()
	$code = Invoke-Uninstaller
	$took = $clock.ElapsedMilliseconds
	$alive = $holder -and (Get-Process -Id $holder -ErrorAction SilentlyContinue)
	$left = @(
		if (Test-Path $entryKey) { 'uninstall entry' }
		$links | Where-Object { Test-Path $_ } | ForEach-Object { Split-Path (Split-Path $_) -Leaf }
		if (Test-Path $exe) { 'titan-desktop.exe' }
	)
	Write-Host ("{0,-42} exit {1}, {2,5} ms, holder {3}, left: {4}" -f $name, $code, $took,
		$(if (-not $holder) { '-' } elseif ($alive) { 'still there' } else { 'gone' }),
		$(if ($left) { $left -join ', ' } else { 'nothing' }))
	if ($holder) {
		while (Get-Process -Id $holder -ErrorAction SilentlyContinue) { Start-Sleep -Milliseconds 100 }
	}
	Unregister-ScheduledTask -TaskName 'TitanHold' -Confirm:$false -ErrorAction SilentlyContinue
}
Clear-App
