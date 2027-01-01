You can time solves, practice, study algorithms, read tutorials and view stats on LiFang.io **without signing in**. Practice records stay in your current browser by default. LiFang.io uploads a practice profile only when you sign in and confirm a cloud backup.

## Local data and Bluetooth

Your browser stores profiles, results, practice progress, favorite algorithms and preferences in IndexedDB and local storage. Nicknames and guest photos stay in that browser. We use cookies to remember your language and maintain your session after you sign in.

When you sign in and save a photo under Manage account → Edit profile, your browser crops and compresses it and uploads only the square thumbnail. LiFang.io stores it with your account in Supabase so it is available across devices and linked sign-in methods. Your browser caches the photo to reduce downloads. You can replace it in Edit profile, or choose Remove and then Save to delete it from your account.

If you connect a smart cube, your browser asks you to select a device and grant access. LiFang.io processes the device name, battery level, turns, cube state and gyroscope readings locally to connect, time solves and display the cube. For models that require a Bluetooth address, the browser can save it locally under the device identifier for future connections. You can disconnect the cube or revoke Bluetooth access in your browser.

## Sign in with Google

When you choose Google, Google provides your account identifier, email address, email verification status and basic profile information such as your name and profile picture URL through Supabase Auth. Supabase stores this information in the authentication records for LiFang.io. We use it to verify your identity, show your account details and give you access to your own cloud backup.

Google sign-in and email codes sent to the same verified address can open the same LiFang.io account. LiFang.io does not read your Gmail messages, contacts or Google Drive files, or write practice backups to your Google Drive.

We use Google user data only for the account features described above. We do not sell it, use it for advertising or share it with advertisers. Our use and transfer of Google user data follow the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including its Limited Use requirements.

## Email and WCA sign-in

For email sign-in, Supabase and the email delivery service process your email address to send a code. Supabase verifies the sign-in request. For WCA sign-in, Supabase stores the account identifier and basic profile details that WCA provides, such as your name and WCA ID if available. LiFang.io uses these details to identify and display your account. After verifying both sign-in methods, you can link WCA with email or Google. LiFang.io stores this association so both sign-ins can read and replace the same backup. Unlinking leaves the backup with the account that initiated the link.

## Cloud backups

The Supabase database holds one current backup per LiFang.io user ID. After sign-in, LiFang.io reads a summary including the backup time, profile name and solve count. When you confirm a backup, LiFang.io skips parts already backed up. The browser stores checksums for comparison. LiFang.io downloads the full backup only when you confirm a restore.

When you confirm an upload, the backup includes the profile name and ID, timestamps, results, move counts, splits, daily tests, practice time, favorite algorithms, learning progress and preferences such as cube appearance and timer settings. It excludes Bluetooth addresses, live gyroscope readings and your account photo.

A new backup replaces the previous cloud copy. When restoring, you can create a new local profile or confirm that you want to overwrite the current one. Signing out leaves local data in the browser, where others using the same browser may see it.

## Visits and service logs

The live site counts visits, including guest visits. Your browser generates a random visitor ID and keeps it locally when possible. It sends the ID to our visit counter. Supabase records the ID and visit date in Beijing time to count each browser once per day. The same ID can identify repeat visits across days. This request excludes sign-in cookies and practice records.

Vercel hosts LiFang.io. We use [Web Analytics](https://vercel.com/docs/analytics/privacy-policy) and [Speed Insights](https://vercel.com/docs/speed-insights/privacy-policy) to understand page traffic and loading performance. Data may include the URL, referring page, browser, device type, approximate location and loading times. Vercel and Supabase may also process IP addresses, request times and error logs to operate, secure and troubleshoot their services.

If you email us, we receive your email address and the information you send. Other people may see messages posted on GitHub, QQ or Discord. Keep personal exports, verification codes and account credentials out of public channels.

## Retention and deletion

Local data generally stays in your browser until you clear it or the browser reclaims storage. LiFang.io has no fixed retention schedule for accounts, cloud backups, visitor IDs or service logs. Providers also apply their own retention rules to logs and backup copies.

- **Local data.** Use [Settings](/en/settings) to export, clear or delete a local profile. Clearing site data in your browser also removes local preferences, sign-in information and the visitor ID. Export records you want to keep first. Clearing site data does not delete existing cloud records.
- **Google access.** You can revoke access in your [Google Account connections](https://myaccount.google.com/connections). This does not automatically delete your LiFang.io account or its backup.
- **Account and cloud data.** To request access, correction or deletion of your account details, Google sign-in data or cloud backup, email [{{email}}](mailto:{{email}}). Include your sign-in method and what you want us to do. We may need to verify your identity. Never send passwords, verification codes or access tokens.

Contact LiFang.io at the address above with privacy questions. We publish changes on this page. Before using Google user data for a new purpose, we will notify you and ask for your consent again.
