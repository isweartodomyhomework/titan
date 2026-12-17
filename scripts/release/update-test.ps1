# Updates over Titan Desktop on Windows (#723), with the real installers.
#
# The launcher was called Titan Desktop until 0.2.5. Every case installs a
# release of then, or nothing, puts the new setup or MSI over it the way the updater or a
# player does, and then expects one app: one uninstall entry, one Start menu and
# one desktop shortcut, all called Titan Launcher, in the folder the app was in.
# Then it uninstalls and expects nothing left. Changes this machine: for a
# throwaway runner only.
#
#   pwsh scripts/release/update-test.ps1 -Bundles <folder> -Version <x.y.z>
param(
	[Parameter(Mandatory)] [string] $Bundles,
	[Parameter(Mandatory)] [string] $Version
)
$ErrorActionPreference = 'Stop'

# A release with the old name. These files never change.
$OldFiles = 'https://downloads.titan.tf/launcher/releases/0.2.4'
$OldSetupHash = '8e5716912ca6033faa6245e0ed108a83a6771c456a12cfde451f9d6001811a8a'
$OldMsiHash = '1a8b27a4e282f6b6b6c01fe4289b0fb4f560ce362f9322b5b0d030230cc8fc93'

$UninstallKeys = @(
	'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
	'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
	'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
)
$StartMenus = 'Programs', 'CommonPrograms' | ForEach-Object { [Environment]::GetFolderPath($_) }
$Desktops = 'DesktopDirectory', 'CommonDesktopDirectory' | ForEach-Object { [Environment]::GetFolderPath($_) }
$Failures = [System.Collections.Generic.List[string]]::new()

function Get-OldFile([string] $Name, [string] $Hash) {
	$file = Join-Path ([IO.Path]::GetTempPath()) $Name
	if (-not (Test-Path $file)) {
		Invoke-WebRequest "$OldFiles/$Name" -OutFile $file
	}
	if ((Get-FileHash $file).Hash -ne $Hash) {
		throw "$Name is not the released file"
	}
	$file
}

function Invoke-Installer([string] $File, [string[]] $Options) {
	$run = if ($File.EndsWith('.msi')) {
		Start-Process msiexec.exe -ArgumentList (@('/i', "`"$File`"", '/norestart') + $Options) -PassThru
	} else {
		Start-Process $File -ArgumentList $Options -PassThru
	}
	if (-not $run.WaitForExit(240000)) {
		$run.Kill($true)
		throw "$(Split-Path $File -Leaf) $Options did not finish"
	}
	if ($run.ExitCode -notin 0, 3010) {
		throw "$(Split-Path $File -Leaf) $Options exited with $($run.ExitCode)"
	}
}

function Get-Entry {
	@(Get-ItemProperty $UninstallKeys -ErrorAction SilentlyContinue |
		Where-Object { $_.PSObject.Properties['DisplayName'] -and $_.DisplayName -like 'Titan*' })
}

function Get-Shortcut([string[]] $Folders) {
	@(Get-ChildItem $Folders -Recurse -Filter '*.lnk' -ErrorAction SilentlyContinue |
		Where-Object { $_.Name -like '*Titan*' })
}

function Assert-That([bool] $Holds, [string] $What) {
	if ($Holds) {
		Write-Host "  ok    $What"
	} else {
		Write-Host "::error::$script:Case - $What"
		$Failures.Add("$script:Case - $What")
	}
}

function Assert-OneApp([string] $Folder) {
	$entries = Get-Entry
	$names = ($entries | ForEach-Object { "$($_.DisplayName) $($_.DisplayVersion)" }) -join ', '
	Assert-That ($names -eq "Titan Launcher $Version") "one uninstall entry: $names"

	$exe = Join-Path $Folder 'titan-desktop.exe'
	Assert-That (Test-Path $exe) "the app is in $Folder"
	if (Test-Path $exe) {
		$got = (Get-Item $exe).VersionInfo
		Assert-That ($got.ProductVersion -eq $Version) "the app is $($got.ProductName) $($got.ProductVersion)"
	}
	$shell = New-Object -ComObject WScript.Shell
	foreach ($place in @{ Name = 'Start menu'; Folders = $StartMenus }, @{ Name = 'desktop'; Folders = $Desktops }) {
		$links = Get-Shortcut $place.Folders
		Assert-That (($links.Name -join ', ') -eq 'Titan Launcher.lnk') "one $($place.Name) shortcut: $($links.Name -join ', ')"
		foreach ($link in $links) {
			$target = $shell.CreateShortcut($link.FullName).TargetPath
			# An MSI shortcut is resolved by Windows Installer, to a copy of the icon.
			Assert-That ($target -eq $exe -or $target -like '*\Installer\{*') "$($place.Name) shortcut opens $target"
		}
	}
	$oldKeys = 'HKCU:\Software\titan.tf\Titan Desktop', 'HKCU:\Software\titan\Titan Desktop' | Where-Object { Test-Path $_ }
	Assert-That (-not $oldKeys) 'no registry keys of the old name'
}

function Uninstall-App {
	foreach ($entry in Get-Entry) {
		if ($entry.UninstallString -like 'msiexec*') {
			$run = Start-Process msiexec.exe -ArgumentList '/x', $entry.PSChildName, '/quiet', '/norestart' -PassThru
		} else {
			$folder = $entry.InstallLocation.Trim('"')
			# _?= keeps the uninstaller in place, so waiting for it works.
			$run = Start-Process "$folder\uninstall.exe" -ArgumentList '/S', "_?=$folder" -PassThru
		}
		if (-not $run.WaitForExit(240000)) { throw 'the uninstaller did not finish' }
	}
	Assert-That ((Get-Entry).Count -eq 0) 'uninstalled'
	Assert-That ((Get-Shortcut ($StartMenus + $Desktops)).Count -eq 0) 'no shortcut left'
	$left = @("$env:LOCALAPPDATA\Titan Desktop", "$env:LOCALAPPDATA\Titan Launcher", "$env:ProgramFiles\Titan Desktop", "$env:ProgramFiles\Titan Launcher", 'C:\Games\Titan')
	$left | Where-Object { Test-Path $_ } | ForEach-Object {
		Assert-That (-not (Get-ChildItem $_ -Recurse -Filter 'titan-desktop.exe')) "no app left in $_"
		Assert-That (-not (Get-ChildItem $_ -Recurse -Filter '*.lnk')) "no shortcut left in $_"
		Remove-Item $_ -Recurse -Force
	}
	Remove-Item 'HKCU:\Software\titan.tf', 'HKCU:\Software\titan' -Recurse -Force -ErrorAction SilentlyContinue
}

function Test-Update([string] $Name, [scriptblock] $Steps, [string] $Folder) {
	$script:Case = $Name
	Write-Host "::group::$Name"
	try {
		& $Steps
		Assert-OneApp $Folder
		Uninstall-App
	} catch {
		Write-Host "::error::$Name - $_"
		$Failures.Add("$Name - $_")
		try { Uninstall-App } catch { Write-Host "clean-up: $_" }
	}
	Write-Host '::endgroup::'
}

$setup = (Get-ChildItem $Bundles -Filter '*-setup.exe').FullName
$msi = (Get-ChildItem $Bundles -Filter '*.msi').FullName
$oldSetup = Get-OldFile 'Titan.Desktop_0.2.4_x64-setup.exe' $OldSetupHash
$oldMsi = Get-OldFile 'Titan.Desktop_0.2.4_x64_en-US.msi' $OldMsiHash
$local = $env:LOCALAPPDATA
$programs = $env:ProgramFiles

if (Get-Entry) { throw 'Titan is installed on this machine: run this on a throwaway runner' }

Test-Update 'New install, setup' { Invoke-Installer $setup '/S' } "$local\Titan Launcher"
Test-Update 'New install, MSI' { Invoke-Installer $msi '/quiet' } "$programs\Titan Launcher"

Test-Update 'Auto-update of the setup' {
	Invoke-Installer $oldSetup '/S'
	Invoke-Installer $setup '/S', '/UPDATE'
} "$local\Titan Desktop"

Test-Update 'Auto-update, twice' {
	Invoke-Installer $oldSetup '/S'
	Invoke-Installer $setup '/S', '/UPDATE'
	Invoke-Installer $setup '/S', '/UPDATE'
} "$local\Titan Desktop"

Test-Update 'Auto-update in a folder the player picked' {
	Invoke-Installer $oldSetup '/S', '/D=C:\Games\Titan'
	Invoke-Installer $setup '/S', '/UPDATE'
} 'C:\Games\Titan'

Test-Update 'New setup run by hand' {
	Invoke-Installer $oldSetup '/S'
	Invoke-Installer $setup '/P'
} "$local\Titan Desktop"

Test-Update 'New setup run by hand, into another folder' {
	Invoke-Installer $oldSetup '/S'
	Invoke-Installer $setup '/P', '/D=C:\Games\Titan'
} 'C:\Games\Titan'

Test-Update 'Auto-update of the MSI' {
	Invoke-Installer $oldMsi '/quiet'
	Invoke-Installer $msi '/quiet'
} "$programs\Titan Desktop"

Test-Update 'New setup over the old MSI' {
	Invoke-Installer $oldMsi '/quiet'
	Invoke-Installer $setup '/P'
} "$local\Titan Launcher"

if ($Failures.Count) {
	Write-Host "$($Failures.Count) failed:"
	$Failures | ForEach-Object { Write-Host "  $_" }
	exit 1
}
Write-Host 'Every update ends with one Titan Launcher.'
