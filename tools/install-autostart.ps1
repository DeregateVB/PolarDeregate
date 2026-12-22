# Lets Windows start the helper's local process (tools/watchdog.js) hidden at sign-in. No administrator rights needed.
#   powershell -ExecutionPolicy Bypass -File tools\install-autostart.ps1            install
#   powershell -ExecutionPolicy Bypass -File tools\install-autostart.ps1 -Remove    remove
# With -OwnBrowser it also opens the game in your standard browser when the helper is not running there, and updates itself.
param([switch]$Remove, [switch]$OwnBrowser)
$root = Split-Path $PSScriptRoot -Parent; $link = Join-Path ([Environment]::GetFolderPath('Startup')) 'polarlogix-helper.vbs'
if ($Remove) { if (Test-Path $link) { Remove-Item $link }; "removed: $link"; return }
$node = (Get-Command node -ErrorAction Stop).Source
Set-Content -Path $link -Encoding Unicode -Value "CreateObject(`"WScript.Shell`").Run `"`"`"$node`"`" `"`"$root\tools\watchdog.js`"`"`", 0, False"
"starts with Windows: $link"
$dir = Join-Path $root 'history'; New-Item -ItemType Directory -Force $dir | Out-Null; $file = Join-Path $dir 'keep.json'
$c = if (Test-Path $file) { Get-Content $file -Raw | ConvertFrom-Json } else { New-Object PSObject }
function Set-Key($k, $v) { $c | Add-Member -NotePropertyName $k -NotePropertyValue $v -Force }
if (-not $c.url) { Set-Key 'url' 'https://polarlogix.de/play' }
if ($OwnBrowser) { Set-Key 'openBrowser' $true; Set-Key 'update' $true; if (-not $c.phoneTopic) { Set-Key 'phoneTopic' ('h-' + [guid]::NewGuid().ToString('N')) } }
[IO.File]::WriteAllText($file, ($c | ConvertTo-Json))
if ($c.phoneTopic) { "phone topic (keep it to yourself): $($c.phoneTopic)" }
