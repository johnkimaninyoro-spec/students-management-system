# Mara School Password Admin

Version 2 shows the active Google account and distinguishes permission problems during account lookup.

Run `Start-Password-Admin.cmd` on the authorized administrator's Windows PC.

1. If prompted, install Google Cloud CLI from the official Google installer page. Reopen the tool after installation.
2. Select **Sign in to Google** and use the Google account authorized to manage Firebase Authentication in the `mara-christian-school` project. Finish sign-in in the browser and terminal window.
3. Enter the school user's login email and select **Find account**.
4. Enter and confirm a new password of at least 12 characters, then select **Reset password** and confirm.

No previous password or email reset link is needed. Existing passwords cannot be retrieved. The user must receive the new password through a trusted channel. Google Cloud access is required for each PC using this tool. The Google account needs Firebase Authentication Admin or equivalent project permissions. The tool cannot grant those permissions.

Passwords and access tokens are not written to the tool's audit log. Successful resets are recorded locally in `%LOCALAPPDATA%\MaraSchoolAdmin\password-reset-audit.jsonl`. Keep the computer and Google account secure. This is a privileged local utility and should only be used by authorized administrators.
