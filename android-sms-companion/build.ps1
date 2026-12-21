param(
  [string]$AndroidJar = "$env:ANDROID_HOME\platforms\android-35\android.jar",
  [string]$BuildTools = "$env:ANDROID_HOME\build-tools\35.0.0",
  [string]$JavaHome = $env:JAVA_HOME,
  [Parameter(Mandatory=$true)][string]$KeyStore
)
$ErrorActionPreference = 'Stop'
if (!(Test-Path $AndroidJar) -or !(Test-Path "$BuildTools\aapt.exe") -or !(Test-Path "$JavaHome\bin\javac.exe")) {
  throw 'Provide AndroidJar, BuildTools and JavaHome for Android SDK 35 and JDK 17 or newer.'
}
$env:JAVA_HOME = $JavaHome
$root = $PSScriptRoot
$stage = Join-Path $root ('.build\' + [guid]::NewGuid().ToString())
$classes = Join-Path $stage 'classes'
$dex = Join-Path $stage 'dex'
New-Item -ItemType Directory -Force $classes, $dex | Out-Null
function Invoke-BuildTool([string]$program, [string[]]$arguments) {
  & $program @arguments
  if ($LASTEXITCODE -ne 0) { throw "Build tool failed: $program" }
}
$sources = @(Get-ChildItem (Join-Path $root 'src') -Recurse -Filter '*.java' | ForEach-Object FullName)
Invoke-BuildTool "$JavaHome\bin\javac.exe" (@('-encoding','UTF-8','-source','8','-target','8','-classpath',$AndroidJar,'-d',$classes) + $sources)
$classFiles = @(Get-ChildItem $classes -Recurse -Filter '*.class' | ForEach-Object FullName)
Invoke-BuildTool "$BuildTools\d8.bat" (@('--lib',$AndroidJar,'--min-api','26','--output',$dex) + $classFiles)
$unsigned = Join-Path $stage 'unsigned.apk'
Invoke-BuildTool "$BuildTools\aapt.exe" @('package','-f','-M',(Join-Path $root 'AndroidManifest.xml'),'-I',$AndroidJar,'-F',$unsigned)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::Open($unsigned, [System.IO.Compression.ZipArchiveMode]::Update)
try {
  Get-ChildItem $dex -Filter '*.dex' | ForEach-Object {
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $_.Name, [System.IO.Compression.CompressionLevel]::NoCompression) | Out-Null
  }
} finally { $archive.Dispose() }
$aligned = Join-Path $stage 'aligned.apk'
Invoke-BuildTool "$BuildTools\zipalign.exe" @('-f','4',$unsigned,$aligned)
if (!(Test-Path -LiteralPath $KeyStore)) {
  Invoke-BuildTool "$JavaHome\bin\keytool.exe" @('-genkeypair','-keystore',$KeyStore,'-storetype','PKCS12','-storepass','android','-keypass','android','-alias','mara-sms','-keyalg','RSA','-keysize','2048','-validity','10000','-dname','CN=Mara SMS Companion')
}
$output = Join-Path $root 'Mara-SMS-Companion.apk'
Invoke-BuildTool "$BuildTools\apksigner.bat" @('sign','--ks',$KeyStore,'--ks-key-alias','mara-sms','--ks-pass','pass:android','--key-pass','pass:android','--out',$output,$aligned)
Invoke-BuildTool "$BuildTools\apksigner.bat" @('verify','--verbose',$output)
Write-Output "Built $output"
