$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
$previousFlags = $env:RUSTFLAGS
try {
    $env:RUSTFLAGS = '-C target-feature=+crt-static'
    $options = @('--manifest-path','desktop/Cargo.toml','--release','--locked','--target','x86_64-pc-windows-msvc')
    cargo test @options
    if ($LASTEXITCODE -ne 0) { throw 'Rust tests failed.' }
    cargo build @options
    if ($LASTEXITCODE -ne 0) { throw 'Rust build failed.' }
    Copy-Item -LiteralPath 'desktop/target/x86_64-pc-windows-msvc/release/RaidPath.exe' -Destination 'RaidPath.exe' -Force
    Get-Item -LiteralPath 'RaidPath.exe' | Select-Object FullName, Length
} finally {
    $env:RUSTFLAGS = $previousFlags
    Pop-Location
}
