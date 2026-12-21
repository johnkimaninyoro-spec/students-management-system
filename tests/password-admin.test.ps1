$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\tools\windows-password-admin\PasswordAdmin.Core.ps1')
function Assert-MaraTest($condition, $message) { if (-not $condition) { throw $message } }
$script:requests = @()
function Invoke-RestMethod {
    param($Method, $Uri, $Headers, $ContentType, $Body, $TimeoutSec, $ErrorAction)
    $decoded = [Text.Encoding]::UTF8.GetString($Body) | ConvertFrom-Json
    $script:requests += [pscustomobject]@{ Uri = $Uri; Body = $decoded; Method = $Method }
    Assert-MaraTest ($Headers['X-Goog-User-Project'] -eq 'mara-christian-school') 'Missing quota project.'
    if ($Uri -like '*accounts:lookup') {
        return @{ users = @(@{ localId = 'user-123'; email = 'teacher@school.com'; displayName = 'Teacher' }) }
    }
    return @{ localId = 'user-123' }
}
$account = Find-MaraAccount -Token 'test' -Email 'teacher@school.com'
Assert-MaraTest ($account.Id -eq 'user-123') 'Lookup failed.'
Set-MaraAccountPassword -Token 'test' -UserId $account.Id -Password 'example-password-123'
Assert-MaraTest ($script:requests.Count -eq 2) 'Unexpected request count.'
Assert-MaraTest ($script:requests[1].Uri -eq 'https://identitytoolkit.googleapis.com/v1/projects/mara-christian-school/accounts:update') 'Wrong update endpoint.'
Assert-MaraTest ($script:requests[1].Body.localId -eq 'user-123') 'Wrong account.'
Assert-MaraTest ($script:requests[1].Body.password -eq 'example-password-123') 'Wrong password payload.'
try { Set-MaraAccountPassword -Token 'test' -UserId 'user-123' -Password 'short'; throw 'Validation did not run.' }
catch { if ($_.Exception.Message -ne 'Use a password with at least 12 characters.') { throw } }
Assert-MaraTest ($script:requests.Count -eq 2) 'Invalid password reached API.'
Assert-MaraTest ((Get-MaraRequestError 403 'serviceusage.services.use') -match 'Service Usage Consumer') 'Quota error not identified.'
Assert-MaraTest ((Get-MaraRequestError 403 'firebaseauth.users.get') -match 'Firebase Authentication Admin') 'Auth error not identified.'
Write-Output 'Password admin tests passed.'
