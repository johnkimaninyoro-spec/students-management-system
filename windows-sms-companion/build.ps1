param([string]$Compiler = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe")
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
& $Compiler /nologo /codepage:65001 /target:winexe /optimize+ /out:"$root\Mara-SMS-Companion-Windows.exe" /reference:System.dll,System.Core.dll,System.Drawing.dll,System.Windows.Forms.dll,System.Web.Extensions.dll,System.Security.dll "$root\Cloud.cs" "$root\Modem.cs" "$root\Program.cs"
if($LASTEXITCODE -ne 0) { throw 'Build failed.' }
