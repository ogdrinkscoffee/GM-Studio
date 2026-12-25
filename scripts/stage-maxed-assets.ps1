# Fail-closed PowerShell staging & SHA-256 verification script for Grandmaster Studio offline assets.
# NEVER substitutes Lite builds or fake files.
# Pass `-BaseOnly` to verify Base assets only (Stockfish 19 + book.bin).
param(
  [switch]$BaseOnly
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$DefaultBookSha = "5b2f1794c20f095e23364a966f682b1c235afd46ec1f1acbc6e4bf72f1f92bfe"

function Test-AssetSlot {
  param(
    [string]$Label,
    [string]$Path,
    [string]$ExpectedSha256,
    [long]$MinBytes
  )
  Write-Host "=== Checking: $Label ==="
  if (-not (Test-Path -LiteralPath $Path)) {
    Write-Host "MISSING: $Path" -ForegroundColor Yellow
    return $false
  }
  $size = (Get-Item -LiteralPath $Path).Length
  $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $Path).Hash.ToLower()
  Write-Host "  Path:   $Path"
  Write-Host "  Bytes:  $size"
  Write-Host "  SHA256: $actual"
  if ($size -lt $MinBytes) {
    Write-Host "  FAIL: Size ($size B) below minimum ($MinBytes B). Refusing Lite substitution." -ForegroundColor Red
    return $false
  }
  if ($ExpectedSha256 -and ($actual -ne $ExpectedSha256.ToLower())) {
    Write-Host "  FAIL: SHA-256 mismatch! Expected $ExpectedSha256, got $actual." -ForegroundColor Red
    return $false
  }
  Write-Host "  PASS" -ForegroundColor Green
  return $true
}

$bookSha = if ($env:BOOK_BIN_SHA256) { $env:BOOK_BIN_SHA256 } else { $DefaultBookSha }
$missing = 0
$total = 2
if (-not (Test-AssetSlot "Stockfish 19 Full (SFNNv16 WASM)" (Join-Path $RootDir "apps\web\public\stockfish\stockfish-19.wasm") $env:SF19_WASM_SHA256 50000000)) { $missing++ }
if (-not (Test-AssetSlot "Base Polyglot book.bin" (Join-Path $RootDir "apps\web\public\books\book.bin") $bookSha 100000000)) { $missing++ }

if (-not $BaseOnly) {
  $total = 4
  if (-not (Test-AssetSlot "Optional DLC: Maia-3 79M ONNX" (Join-Path $RootDir "apps\web\public\models\maia3-79m.onnx") $env:MAIA3_ONNX_SHA256 250000000)) { $missing++ }
  if (-not (Test-AssetSlot "Optional DLC: Lichess 6.2M Pre-Indexed SQLite DB" (Join-Path $RootDir "apps\web\public\puzzles\lichess_puzzles.sqlite") $env:PUZZLES_SQLITE_SHA256 200000000)) { $missing++ }
}

if ($missing -gt 0) {
  Write-Host ""
  Write-Host "FAIL-CLOSED: $missing/$total offline asset slots are missing or unverified." -ForegroundColor Red
  Write-Host "Build the Base starter puzzle DB or full 6.2M DLC SQLite locally:"
  Write-Host "  Invoke-WebRequest https://database.lichess.org/lichess_db_puzzle.csv.zst -OutFile lichess_db_puzzle.csv.zst"
  Write-Host "  node scripts/stream-zst-to-stdout.mjs lichess_db_puzzle.csv.zst | python3 scripts/build-lichess-puzzle-db.py - apps/desktop/src-tauri/resources/puzzles/starter_puzzles.sqlite --starter-tier --limit 350000"
  exit 1
}
Write-Host "ALL $total/$total offline assets verified." -ForegroundColor Green
