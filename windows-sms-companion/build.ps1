param(
    [string]$Compiler = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe",
    [string]$SdkReferences = ""
)
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
if (!$SdkReferences) {
    $cache=Join-Path $env:LOCALAPPDATA 'MaraSmsBuild\sdk-10.0.26100.4948'
    $SdkReferences=Join-Path $cache 'ref\netstandard2.0'
    if (!(Test-Path (Join-Path $SdkReferences 'Windows.Devices.Sms.LegacySmsApiContract.winmd'))) {
        New-Item -ItemType Directory -Path $cache -Force | Out-Null
        $package=Join-Path $cache 'sdk.zip'
        Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/microsoft.windows.sdk.contracts/10.0.26100.4948/microsoft.windows.sdk.contracts.10.0.26100.4948.nupkg' -OutFile $package -UseBasicParsing
        Expand-Archive -LiteralPath $package -DestinationPath $cache -Force
        Remove-Item -LiteralPath $package
    }
}
$fx=Split-Path -Parent $Compiler
$refs=@(
    "/reference:$fx\System.Runtime.dll",
    "/reference:$SdkReferences\Windows.Foundation.UniversalApiContract.winmd",
    "/reference:$SdkReferences\Windows.Foundation.FoundationContract.winmd",
    "/reference:$SdkReferences\Windows.Devices.Sms.LegacySmsApiContract.winmd"
)
& $Compiler /nologo /codepage:65001 /target:winexe /optimize+ /out:"$root\Mara-SMS-Companion-Windows.exe" /reference:System.dll,System.Core.dll,System.Drawing.dll,System.Windows.Forms.dll,System.Web.Extensions.dll,System.Security.dll @refs "$root\Cloud.cs" "$root\Modem.cs" "$root\WindowsSms.cs" "$root\Program.cs"
if($LASTEXITCODE -ne 0) { throw 'Build failed.' }
