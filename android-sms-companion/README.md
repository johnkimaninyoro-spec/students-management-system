# Mara SMS Companion

Install Mara-SMS-Companion.apk from the school's HTTPS website on the Android phone with the school's SMS SIM. Android may ask you to allow installation from your browser. Only install the file from the school website.

1. Sign in with the same approved admin or finance account used on the school website.
2. Set the desired default SMS SIM in Android settings.
3. On the website, open Parent Notifications, select students and enter one shared message without student placeholders. Choose Send batch to Android.
4. Open the companion, review the message and count, then confirm. Grant SMS permission when Android asks and confirm again. Keep the app open while sending.
5. The website shows progress. Messages are sent individually to protect parent phone numbers. SMS charges or bundles apply per message. Sent means accepted by the phone, not confirmed delivered. Uncertain attempts are never automatically retried.

Each batch supports up to 100 unique phone numbers. The companion needs internet to retrieve batches and update progress. Android or the carrier may impose sending limits. Test with one consenting recipient first. This app does not send WhatsApp messages.

## Building

Requires JDK 17+, Android SDK platform 35 and build-tools 35. Run build.ps1 with the SDK paths, JavaHome and KeyStore parameters. The signing key is generated if it does not exist. Keep the original keystore private and backed up securely for future updates. Never commit the keystore. The build script uses the local signing password 'android'; use a protected signing process for production distribution.
