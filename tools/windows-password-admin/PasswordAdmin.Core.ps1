$script:MaraProject = 'mara-christian-school'

function Get-MaraCloudCli {
    $command = Get-Command gcloud.cmd -ErrorAction SilentlyContinue
    if ($command) { return $command.Source }
    $paths = @(
        (Join-Path $env:LOCALAPPDATA 'Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd'),
        (Join-Path $env:ProgramFiles 'Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd')
    )
    foreach ($path in $paths) { if (Test-Path -LiteralPath $path -PathType Leaf) { return $path } }
    return $null
}

function Get-MaraAccessToken {
    param([Parameter(Mandatory)][string]$CloudCli)
    $token = & $CloudCli auth print-access-token --quiet 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $token) { throw 'Google sign-in is required. Select Sign in to Google first.' }
    return ([string]$token).Trim()
}

function Get-MaraCloudAccount {
    param([Parameter(Mandatory)][string]$CloudCli)
    $account = & $CloudCli config get-value account --quiet 2>$null
    if ($LASTEXITCODE -ne 0 -or -not $account -or $account -eq '(unset)') { return $null }
    return ([string]$account).Trim()
}

function Get-MaraRequestError {
    param([int]$Status, [string]$Details)
    if ($Status -eq 401) { return 'Google sign-in expired. Select Sign in to Google again.' }
    if ($Status -eq 403) {
        if ($Details -match 'SERVICE_DISABLED|accessNotConfigured|has not been used|API has not been enabled') {
            return 'The Identity Toolkit API is disabled for the school project. A project owner must enable it in Google Cloud.'
        }
        if ($Details -match 'serviceusage\.services\.use|USER_PROJECT_DENIED|SERVICE_USAGE_DENIED|Service Usage Consumer') {
            return 'The signed-in Google account needs Service Usage Consumer permission on the school project.'
        }
        if ($Details -match 'firebaseauth\.users\.(get|update)') {
            return 'The signed-in Google account needs Firebase Authentication Admin permission on the school project.'
        }
        return 'Google denied access. Check the Google account shown and its Firebase Authentication Admin and Service Usage Consumer permissions on mara-christian-school.'
    }
    if ($Status -eq 404) { return 'The school project or account could not be found.' }
    if ($Status -eq 400) { return 'Firebase rejected the request. Check the account and the new password requirements.' }
    if ($Status -eq 429) { return 'Google is limiting requests. Wait a moment and try again.' }
    return 'Could not contact Firebase. Check the internet connection and try again.'
}

function Invoke-MaraAccountRequest {
    param([Parameter(Mandatory)][string]$Token, [Parameter(Mandatory)][ValidateSet('lookup','update')][string]$Action,
          [Parameter(Mandatory)][hashtable]$Body)
    $uri = "https://identitytoolkit.googleapis.com/v1/projects/$script:MaraProject/accounts:$Action"
    $json = $Body | ConvertTo-Json -Depth 5 -Compress
    try {
        return Invoke-RestMethod -Method Post -Uri $uri -Headers @{ Authorization = "Bearer $Token"; 'X-Goog-User-Project' = $script:MaraProject } -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec 30 -ErrorAction Stop
    } catch {
        $status = $null
        if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
        $details = [string]$_.ErrorDetails.Message
        throw (Get-MaraRequestError -Status ([int]$status) -Details $details)
    } finally { $json = $null }
}

function Find-MaraAccount {
    param([Parameter(Mandatory)][string]$Token, [Parameter(Mandatory)][string]$Email)
    $result = Invoke-MaraAccountRequest -Token $Token -Action lookup -Body @{ email = @($Email.Trim()) }
    $account = @($result.users | Where-Object { $_.email -ieq $Email.Trim() }) | Select-Object -First 1
    if (-not $account -or -not $account.localId) { throw 'No Firebase account was found with that email.' }
    return [pscustomobject]@{ Id = $account.localId; Email = $account.email; Name = $account.displayName }
}

function Set-MaraAccountPassword {
    param([Parameter(Mandatory)][string]$Token, [Parameter(Mandatory)][string]$UserId,
          [Parameter(Mandatory)][string]$Password)
    if ($Password.Length -lt 12) { throw 'Use a password with at least 12 characters.' }
    $result = Invoke-MaraAccountRequest -Token $Token -Action update -Body @{ localId = $UserId; password = $Password }
    if ($result.localId -ne $UserId) { throw 'Firebase did not confirm the selected account. Check the account before trying again.' }
}

function Write-MaraResetAudit {
    param([string]$Email, [string]$UserId)
    $folder = Join-Path $env:LOCALAPPDATA 'MaraSchoolAdmin'
    New-Item -ItemType Directory -Path $folder -Force -ErrorAction Stop | Out-Null
    $entry = @{ time = (Get-Date).ToUniversalTime().ToString('o'); email = $Email; uid = $UserId; action = 'password reset' } | ConvertTo-Json -Compress
    Add-Content -LiteralPath (Join-Path $folder 'password-reset-audit.jsonl') -Value $entry -Encoding UTF8 -ErrorAction Stop
}
