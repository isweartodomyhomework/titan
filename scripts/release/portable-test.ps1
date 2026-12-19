# The portable zip writes only into its own folder (#961).
#
# Unzips the release zip into a temp folder (with a space in its path, as a
# player's often has), starts the launcher, lets it run, stops it, and then
# expects its `data` folder next to the exe and nothing of it in AppData or
# the registry. Run it before anything installs the launcher: on a machine
# that has had it, the outside folders exist already and the test fails.
#
#   pwsh scripts/release/portable-test.ps1 -Zip <titan-launcher-portable-x64.zip> -Version <x.y.z>
param(
	[Parameter(Mandatory)] [string] $Zip,
	[Parameter(Mandatory)] [string] $Version,
	# How long the launcher runs after its data folder appears: long enough
	# for the window, WebView2 and the first settings and log writes.
	[int] $Seconds = 20
)
$ErrorActionPreference = 'Stop'

# Where the installed launcher keeps its data, and its link handler.
$Outside = "$env:APPDATA\tf.titan.desktop", "$env:LOCALAPPDATA\tf.titan.desktop", 'HKCU:\Software\Classes\titan-desktop'
$Failures = [System.Collections.Generic.List[string]]::new()

function Assert-That([bool] $Holds, [string] $What) {
	if ($Holds) {
		Write-Host "  ok: $What"
	} else {
		Write-Host "  FAILED: $What"
		$Failures.Add($What)
	}
}

$before = @($Outside | Where-Object { Test-Path $_ })
if ($before) {
	Write-Host "::error::the launcher has been here before, the test cannot tell what the zip writes: $($before -join ', ')"
	exit 1
}

$folder = Join-Path ([IO.Path]::GetTempPath()) "Titan portable $([IO.Path]::GetRandomFileName())"
Expand-Archive -LiteralPath $Zip -DestinationPath $folder
$exe = Join-Path $folder 'titan-desktop.exe'
$data = Join-Path $folder 'data'

$names = @(Get-ChildItem -LiteralPath $folder -Force | ForEach-Object Name | Sort-Object)
Assert-That (($names -join ',') -eq 'portable,README.txt,titan-desktop.exe') "the zip holds the exe, the portable marker and README.txt: $($names -join ', ')"
Assert-That (Test-Path -LiteralPath (Join-Path $folder 'portable') -PathType Leaf) 'portable is a file: the launcher only takes a file as the marker'
$product = (Get-Item -LiteralPath $exe).VersionInfo.ProductVersion
Assert-That ($product -match "^$([regex]::Escape($Version))(\.0)?$") "titan-desktop.exe is version $Version ($product)"
$webview = Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' -ErrorAction SilentlyContinue
Write-Host "  WebView2 runtime: $(if ($webview) { $webview.pv } else { 'not found' })"

$app = Start-Process -FilePath $exe -WorkingDirectory $folder -PassThru
$deadline = (Get-Date).AddSeconds(60)
while (-not (Test-Path -LiteralPath $data) -and -not $app.HasExited -and (Get-Date) -lt $deadline) {
	Start-Sleep -Milliseconds 500
}
if (Test-Path -LiteralPath $data) {
	Start-Sleep -Seconds $Seconds
}
Assert-That (-not $app.HasExited) "the launcher was still running$(if ($app.HasExited) { " (it exited with $($app.ExitCode))" })"
if (-not $app.HasExited) {
	$app.Kill($true)
	$app.WaitForExit(30000) | Out-Null
}
# WebView2 runs in its own processes; they hold files in data\webview.
Get-CimInstance Win32_Process -Filter "Name = 'msedgewebview2.exe'" |
	Where-Object { $_.CommandLine -and $_.CommandLine.Contains($folder) } |
	ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

Assert-That (Test-Path -LiteralPath $data -PathType Container) "the launcher made $data"
foreach ($path in $Outside) {
	Assert-That (-not (Test-Path $path)) "nothing at $path"
}
if (Test-Path -LiteralPath $data) {
	Write-Host '  data folder:'
	Get-ChildItem -LiteralPath $data -Recurse -Depth 1 | ForEach-Object { Write-Host "    $($_.FullName.Substring($data.Length + 1))" }
}

Start-Sleep -Seconds 2
Remove-Item -LiteralPath $folder -Recurse -Force -ErrorAction SilentlyContinue
if ($Failures.Count -gt 0) {
	foreach ($failure in $Failures) {
		Write-Host "::error::$failure"
	}
	exit 1
}
Write-Host 'The portable launcher wrote only into its own folder.'
