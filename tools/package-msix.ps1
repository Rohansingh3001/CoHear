param([switch]$Preview)
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
$root = '.preview/msix/win-unpacked'
$pkg = Get-Content package.json -Raw | ConvertFrom-Json
$version = $pkg.version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Use a numeric major.minor.patch version.' }
# Map 0.x previews to 1.x, keeping future major releases monotonic.
$msixVersion = "$([int]($version.Split('.')[0]) + 1).$($version.Split('.')[1]).$($version.Split('.')[2]).0"
# Public Partner Center identity for CoHear (9N7L696L7Q39).
$name = 'RohanSingh.CoHear'
$publisher = 'CN=53380FF1-EBA8-4E93-8E52-672741303968'
$display = 'RohanSingh'
$channel = 'store'
if ($Preview) {
    $channel = 'preview'
    $name = 'CoHear.LocalPreview'
    $publisher = 'CN=CoHear Local Preview'
    $display = $pkg.author
    Write-Warning 'Using local preview identity. Do not submit this build.'
}
$name = [Security.SecurityElement]::Escape($name)
$publisher = [Security.SecurityElement]::Escape($publisher)
$display = [Security.SecurityElement]::Escape($display)
$makeappx = (Get-Command MakeAppx.exe -ErrorAction SilentlyContinue).Source
if (!$makeappx) {
    $paths = @('.preview/sdk/bin/*/x64/makeappx.exe', "${env:ProgramFiles(x86)}/Windows Kits/10/bin/*/x64/makeappx.exe")
    $makeappx = (Get-Item $paths -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1).FullName
}
if (!$makeappx) { throw 'Install the Windows SDK with MakeAppx.exe. See MSIX.md.' }

New-Item -ItemType Directory -Force "$root/Assets", 'release' | Out-Null
Add-Type -AssemblyName System.Drawing
$icon = [Drawing.Image]::FromFile((Resolve-Path 'desktop/icon.png').Path)
try {
    foreach ($size in 44,50,150) {
        $bitmap = [Drawing.Bitmap]::new($icon, $size, $size)
        try { $bitmap.Save("$PWD/$root/Assets/Logo$size.png", [Drawing.Imaging.ImageFormat]::Png) }
        finally { $bitmap.Dispose() }
    }
} finally { $icon.Dispose() }
@"
<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
 xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
 xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
 IgnorableNamespaces="uap rescap">
  <Identity Name="$name" Publisher="$publisher" Version="$msixVersion" ProcessorArchitecture="x64"/>
  <Properties>
    <DisplayName>CoHear</DisplayName>
    <PublisherDisplayName>$display</PublisherDisplayName>
    <Logo>Assets\Logo50.png</Logo>
  </Properties>
  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0"/>
  </Dependencies>
  <Resources><Resource Language="en-US"/></Resources>
  <Applications>
    <Application Id="CoHear" Executable="CoHear.exe" EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements DisplayName="CoHear" Description="$($pkg.description)"
       BackgroundColor="transparent" Square150x150Logo="Assets\Logo150.png" Square44x44Logo="Assets\Logo44.png"/>
    </Application>
  </Applications>
  <Capabilities><rescap:Capability Name="runFullTrust"/></Capabilities>
</Package>
"@ | Set-Content "$root/AppxManifest.xml" -Encoding UTF8
$file = "release/CoHear-$version-win-x64-$channel.msix"
& $makeappx pack /d $root /p $file /o
if ($LASTEXITCODE) { throw 'MSIX packaging failed.' }
$hash = (Get-FileHash $file -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $(Split-Path $file -Leaf)" | Set-Content "$file.sha256" -Encoding ascii
Write-Host "Built unsigned $file ($msixVersion)"
