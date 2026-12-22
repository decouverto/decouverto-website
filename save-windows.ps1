<#
.SYNOPSIS
    Backs up the data of decouverto.fr (walks, songs/sounds, documents, books,
    metadata) to this
    Windows machine with scp. The code is NOT copied (it lives in git).

.DESCRIPTION
    Copied from <RemoteDir> on the server:
      - walks/            walk folders, zips, index.json, first-points.json
      - songs/            audio files + index.json
      - documents/        PDF files, thumbnails + index.json
      - books/            covers + index.json
      - metas.json, shops.json, highlights.json, stats.json

    NOT covered: MongoDB (admin users and sessions). Use mongodump for that.
    A missing JSON file on the server is reported as a warning and skipped.

.PARAMETER Parallel
    Copy the folders at the same time. Needs passwordless SSH (see below).

.EXAMPLE
    .\save-windows.ps1
    .\save-windows.ps1 -Parallel
    .\save-windows.ps1 -Destination D:\backup\decouverto

    If scripts are blocked on your machine:
    powershell -ExecutionPolicy Bypass -File .\save-windows.ps1
#>

# ---------------------------------------------------------------------------
# ONE-TIME SETUP: passwordless SSH login (Windows has no ssh-copy-id)
#
# Without it, scp asks for the server password once per command (8 times here)
# and -Parallel cannot work.
#
# 1. Create a key pair (skip if %USERPROFILE%\.ssh\id_ed25519 already exists):
#
#      ssh-keygen -t ed25519
#
# 2. Install the PUBLIC key on the server. This is the Windows equivalent of
#    ssh-copy-id. Run it in PowerShell; it asks for the server password one
#    last time (adapt user, port and host if they differ):
#
#      Get-Content $env:USERPROFILE\.ssh\id_ed25519.pub | ssh -p 5863 cjung@decouverto.fr "mkdir -p ~/.ssh && chmod 700 ~/.ssh && tr -d '\r' >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
#
#    - "tr -d '\r'" removes the Windows line endings that Windows PowerShell 5.1
#      adds when piping; they would corrupt the key on the server.
#    - The port flag is lowercase -p for ssh but uppercase -P for scp.
#    - In Git Bash or WSL, the real command works too:
#        ssh-copy-id -p 5863 cjung@decouverto.fr
#
# 3. Test. You must get a shell without being asked for the server password:
#
#      ssh -p 5863 cjung@decouverto.fr
#
# 4. Optional, only if your key has a passphrase: load it once per session so
#    scp does not ask for it on every command (first two lines need an
#    administrator PowerShell, and only once):
#
#      Get-Service ssh-agent | Set-Service -StartupType Automatic
#      Start-Service ssh-agent
#      ssh-add $env:USERPROFILE\.ssh\id_ed25519
# ---------------------------------------------------------------------------

[CmdletBinding()]
param(
    [string]$User = 'cjung',
    [string]$Server = 'decouverto.fr',
    [int]$Port = 5863,
    [string]$RemoteDir = '/repos/decouverto-website',
    [string]$Destination = 'C:\repos\perso\decouverto-website-backup',
    [switch]$Parallel
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command scp -ErrorAction SilentlyContinue)) {
    throw 'scp not found. Install the OpenSSH client: Settings > System > Optional features > OpenSSH Client.'
}

$remote = "${User}@${Server}:${RemoteDir}"
$failed = New-Object System.Collections.Generic.List[string]

# The destination must exist: with "scp -r", an existing destination receives
# the folder itself (walks\, songs\...) instead of its content being merged in.
New-Item -ItemType Directory -Force $Destination | Out-Null

function Copy-FromServer {
    param(
        [Parameter(Mandatory)][string]$Name,
        [switch]$Recurse
    )
    $scpArgs = @('-P', $Port)
    if ($Recurse) { $scpArgs += '-r' }
    $scpArgs += "$remote/$Name"
    $scpArgs += $Destination

    Write-Host "==> $Name" -ForegroundColor Cyan
    & scp @scpArgs
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "Failed: $Name (scp exit code $LASTEXITCODE)"
        $failed.Add($Name)
    }
}

# --- Metadata ---------------------------------------------------------------
foreach ($file in 'metas.json', 'shops.json', 'highlights.json', 'stats.json') {
    Copy-FromServer -Name $file
}

# --- Walks, songs (sounds), documents and books ----------------------------
$folders = 'walks', 'songs', 'documents', 'books'
if ($Parallel) {
    Write-Host "==> $($folders -join ', '), in parallel" -ForegroundColor Cyan
    $procs = foreach ($dir in $folders) {
        $p = Start-Process scp -ArgumentList "-P $Port -r `"$remote/$dir`" `"$Destination`"" -NoNewWindow -PassThru
        $null = $p.Handle   # keeps the handle open so ExitCode is readable afterwards
        $p
    }
    $procs | Wait-Process
    for ($i = 0; $i -lt $procs.Count; $i++) {
        if ($procs[$i].ExitCode -ne 0) {
            Write-Warning "Failed: $($folders[$i]) (scp exit code $($procs[$i].ExitCode))"
            $failed.Add($folders[$i])
        }
    }
}
else {
    foreach ($dir in $folders) {
        Copy-FromServer -Name $dir -Recurse
    }
}

# --- Summary ----------------------------------------------------------------
Write-Host ''
if ($failed.Count -eq 0) {
    Write-Host "Backup finished: $Destination" -ForegroundColor Green
}
else {
    Write-Host "Backup finished with errors on: $($failed -join ', ')" -ForegroundColor Yellow
    Write-Host 'A missing metadata file (e.g. stats.json) is harmless; for anything else check the messages above.'
}
Get-ChildItem $Destination | Format-Table Name, Mode, Length -AutoSize
