param([switch]$SelfTest)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'PasswordAdmin.Core.ps1')
if ($SelfTest) {
    if ($script:MaraProject -ne 'mara-christian-school') { throw 'Unexpected project.' }
    try { Set-MaraAccountPassword -Token 'test' -UserId 'test' -Password 'short'; throw 'Validation failed.' }
    catch { if ($_.Exception.Message -ne 'Use a password with at least 12 characters.') { throw } }
    Write-Output 'Password Admin self-test passed.'
    exit 0
}
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$form = New-Object System.Windows.Forms.Form
$form.Text = 'Mara School - Password Admin v2'
$form.ClientSize = New-Object System.Drawing.Size(620, 468)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$form.BackColor = [System.Drawing.Color]::FromArgb(246,248,250)

function Add-MaraLabel($text, $x, $y, $width, $height) {
    $control = New-Object System.Windows.Forms.Label
    $control.Text = $text
    $control.Location = New-Object System.Drawing.Point($x,$y)
    $control.Size = New-Object System.Drawing.Size($width,$height)
    $form.Controls.Add($control)
    return $control
}
function Add-MaraButton($text, $x, $y, $width) {
    $control = New-Object System.Windows.Forms.Button
    $control.Text = $text
    $control.Location = New-Object System.Drawing.Point($x,$y)
    $control.Size = New-Object System.Drawing.Size($width,32)
    $form.Controls.Add($control)
    return $control
}
function Add-MaraText($x, $y, $width, $secret) {
    $control = New-Object System.Windows.Forms.TextBox
    $control.Location = New-Object System.Drawing.Point($x,$y)
    $control.Width = $width
    $control.UseSystemPasswordChar = $secret
    $form.Controls.Add($control)
    return $control
}
$heading = Add-MaraLabel 'School password manager' 24 16 565 34
$heading.Font = New-Object System.Drawing.Font('Segoe UI', 17, [System.Drawing.FontStyle]::Bold)
$heading.ForeColor = [System.Drawing.Color]::FromArgb(24,65,85)
$null = Add-MaraLabel 'Direct password reset for authorized school administrators.' 25 54 565 25
$null = Add-MaraLabel '1. Connect your Google administrator account' 25 91 565 25
$install = Add-MaraButton 'Install Google Cloud CLI' 25 120 183
$signin = Add-MaraButton 'Sign in to Google' 219 120 158
$status = Add-MaraLabel '' 25 157 565 39
$status.ForeColor = [System.Drawing.Color]::FromArgb(40,88,106)
$null = Add-MaraLabel '2. Find the school user by email' 25 199 565 24
$emailBox = Add-MaraText 25 227 380 $false
$find = Add-MaraButton 'Find account' 417 225 155
$accountLabel = Add-MaraLabel 'No account selected.' 25 262 565 32
$null = Add-MaraLabel '3. Enter a new password (at least 12 characters)' 25 300 565 24
$passwordBox = Add-MaraText 25 328 270 $true
$confirmBox = Add-MaraText 308 328 264 $true
$null = Add-MaraLabel 'New password' 25 356 270 22
$null = Add-MaraLabel 'Confirm password' 308 356 264 22
$reset = Add-MaraButton 'Reset password' 25 390 175
$reset.Enabled = $false
$null = Add-MaraLabel 'Existing passwords cannot be viewed. No reset email is sent.' 25 434 565 25
$script:selectedMaraAccount = $null

function Update-MaraConnection {
    $cli = Get-MaraCloudCli
    if ($cli) {
        $active = Get-MaraCloudAccount $cli
        if ($active) { $status.Text = 'Google account: ' + $active }
        else { $status.Text = 'Google Cloud CLI found. Sign in, then find an account.' }
        $install.Enabled = $false
        $signin.Enabled = $true
    } else {
        $status.Text = 'Install Google Cloud CLI first. Reopen this tool after installation.'
        $install.Enabled = $true
        $signin.Enabled = $false
    }
}
$install.Add_Click({
    Start-Process 'https://cloud.google.com/sdk/docs/install'
})
$signin.Add_Click({
    try {
        $cli = Get-MaraCloudCli
        if (-not $cli) { Update-MaraConnection; return }
        Start-Process -FilePath $cli -ArgumentList @('auth','login','--force','--brief')
        $status.Text = 'Finish Google sign-in in the opened window, then select Find account.'
    } catch { $status.Text = 'Could not start Google sign-in. Check the installation.' }
})
$emailBox.Add_TextChanged({
    $script:selectedMaraAccount = $null
    $accountLabel.Text = 'No account selected.'
    $reset.Enabled = $false
    $passwordBox.Clear(); $confirmBox.Clear()
})
$find.Add_Click({
    $script:selectedMaraAccount = $null
    $reset.Enabled = $false
    $accountLabel.Text = 'No account selected.'
    $passwordBox.Clear(); $confirmBox.Clear()
    $active = $null
    try {
        $address = $emailBox.Text.Trim()
        if ($address -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$') { throw 'Enter a valid email address.' }
        $cli = Get-MaraCloudCli
        if (-not $cli) { throw 'Install Google Cloud CLI first.' }
        $active = Get-MaraCloudAccount $cli
        $token = Get-MaraAccessToken $cli
        try { $script:selectedMaraAccount = Find-MaraAccount -Token $token -Email $address }
        finally { $token = $null }
        $accountLabel.Text = 'Selected: ' + $script:selectedMaraAccount.Email
        $status.Text = 'Account found. Enter and confirm the new password.'
        $reset.Enabled = $true
    } catch {
        if ($active) { $status.Text = $active + ' - ' + $_.Exception.Message }
        else { $status.Text = $_.Exception.Message }
    }
})
$reset.Add_Click({
    if (-not $script:selectedMaraAccount) { return }
    if ($passwordBox.Text.Length -lt 12) { $status.Text = 'Use at least 12 characters.'; return }
    if ($passwordBox.Text -cne $confirmBox.Text) { $status.Text = 'The passwords do not match.'; return }
    $selected = $script:selectedMaraAccount
    $answer = [System.Windows.Forms.MessageBox]::Show("Reset the password for $($selected.Email)?", 'Confirm password reset', 'YesNo', 'Warning', 'Button2')
    if ($answer -ne [System.Windows.Forms.DialogResult]::Yes) { return }
    $reset.Enabled = $false
    try {
        $cli = Get-MaraCloudCli
        if (-not $cli) { throw 'Google Cloud CLI was not found.' }
        $token = Get-MaraAccessToken $cli
        try {
            $fresh = Find-MaraAccount -Token $token -Email $selected.Email
            if ($fresh.Id -ne $selected.Id) { throw 'The account changed. Find it again before resetting.' }
            Set-MaraAccountPassword -Token $token -UserId $selected.Id -Password $passwordBox.Text
        } finally { $token = $null }
        $passwordBox.Clear(); $confirmBox.Clear()
        $script:selectedMaraAccount = $null
        $accountLabel.Text = 'No account selected.'
        $status.Text = 'Password reset successfully.'
        try { Write-MaraResetAudit -Email $selected.Email -UserId $selected.Id }
        catch { $status.Text = 'Password reset successfully. Local audit log could not be saved.' }
    } catch {
        $status.Text = $_.Exception.Message
        $reset.Enabled = $true
    }
})
$form.Add_FormClosed({ $passwordBox.Clear(); $confirmBox.Clear() })
Update-MaraConnection
[void]$form.ShowDialog()
