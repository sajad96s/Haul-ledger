# Turning on the evening reminder

Haul Ledger can send both of your iPhones one notification every evening at 8 p.m. Pacific. It reminds you to log the day's blocks and expenses, and adds a line for any truck service that's within 500 miles of due, like "Oil change due in 120 mi". That line comes back every evening until someone taps **done** on the service in More.

The notification is sent by a small schedule on GitHub, for free. Setting it up takes about 15 minutes, once. You need:

- the Google account that owns the Firebase project, and
- your GitHub account.

Do steps 2 to 4 in Safari. If a page is cramped, use "Request desktop site". The GitHub app can't add secrets.

## 1. Wait for the change to be live

This only works after this change is merged into the main branch. GitHub Pages then publishes it within a few minutes. To check, open the app and look in **More**. If there's a **Notifications** card, it's live.

## 2. Paste the updated Firestore rules

The rules now also allow each phone to save its notification sign-up. Follow [firestore-rules.md](firestore-rules.md) and paste the whole rules block again, with your two email addresses.

## 3. Give GitHub a Firebase key

The schedule needs to read your ledger to know what to say.

1. Open console.firebase.google.com and the **haul-ledger** project.
2. Tap the gear icon, then **Project settings**, then the **Service accounts** tab.
3. Tap **Generate new private key**, then **Generate key**. A file ending in `.json` downloads.
4. Open that file and copy **all** of its text. On iPhone: open the Files app, go to **Downloads**, tap the file, then select all and copy. If your phone won't show the text, do this step on a computer.
5. Open github.com/sajad96s/Haul-ledger. Go to **Settings**, then **Secrets and variables**, then **Actions**, then **New repository secret**.
6. Name: `FIREBASE_SERVICE_ACCOUNT`. Secret: paste the text. Tap **Add secret**.
7. Delete the downloaded file from your phone. Anyone with that file can read and change your ledger.

## 4. Add the three notification keys

Add each of these the same way, under **New repository secret**:

| Name | Secret |
|---|---|
| `VAPID_PUBLIC` | `BHL17ShV8VfBWyRaCtuWNb6p_Ka_Low8k7I6WRlbfvI4VMeMP0VyJeVtsjnFRXrQSPNeDx7UsG7Dnxcx6hEdbPY` |
| `VAPID_PRIVATE` | The private key Claude gave you once, in chat. It's never stored in the repo. |
| `VAPID_SUBJECT` | `mailto:` followed by your own email, for example `mailto:you@example.com` |

The public key is meant to be public. It's also in the app's code. Keep the private key to yourself. If it's ever lost, ask Claude to make a new pair. You'd both then turn notifications off and on again.

## 5. Turn it on, on each phone

Do this on your phone and on your wife's.

1. **If Haul Ledger is already on your Home Screen, delete it** (press and hold, then **Remove App**, then **Delete from Home Screen**). Your ledger is saved online, so nothing is lost. iPhone only offers notifications to a Home Screen app added after this change.
2. In Safari, open sajad96s.github.io/Haul-ledger, tap **Share**, then **Add to Home Screen**.
3. Open Haul Ledger **from the Home Screen** and sign in.
4. Go to **More**, then **Notifications**, then tap **Turn on notifications**, and tap **Allow**.
5. The card should now say "On for this phone."

You need iOS 16.4 or newer: **Settings**, then **General**, then **About**, then **iOS Version**.

## 6. Send a test

1. On github.com/sajad96s/Haul-ledger, tap **Actions**, then **reminders** in the list of workflows.
2. Tap **Run workflow**, tick **force**, then tap the green **Run workflow** button.
3. Both phones should get a notification within a minute or two.

A test like this doesn't use up that evening's reminder.

## Good to know

- **It is scheduled for 8:05 p.m. Pacific.** A late GitHub job still attempts the most recent evening’s reminder. In Arizona in winter, that's 9 p.m. on your clock. From March to November it's 8 p.m. there too.
- **It comes every evening.** If you've already logged something that day, it just asks "Anything else from today?"
- **GitHub pauses the schedule if the repo goes 60 days with no changes.** It emails you first. To turn it back on: **Actions**, then **reminders**, then **Enable workflow**.
- **Signing out turns notifications off on that phone.** Turn them on again in More after you sign back in.
- **To stop them for a while:** tap **Turn off** in More, or switch Haul Ledger off in iPhone **Settings**, then **Notifications**.

## If a notification doesn't arrive

1. **Check the card on that phone:** More, then **Notifications**. It should say "On for this phone."
   - "Notifications are blocked": go to iPhone **Settings**, then **Notifications**, then **Haul Ledger**, and allow them.
   - "Open Haul Ledger from your Home Screen": you're in a Safari tab, or the app was added before this change. Redo step 5.
2. **Check the run on GitHub:** **Actions**, then **reminders**, then the latest run, then **send**, then the `node send.mjs` step.
   - "Missing GitHub secret(s)" names the secret to add (steps 3 and 4).
   - "Reminder run failed (…)" says which step failed, the real reason, and what to check next. Keys are never printed: they show as `[hidden]`. To fix a secret, open it and use **Update secret** to paste it again.
   - `devices` is the subscription count and `attempted` is the number contacted this run. `sent` counts push provider acceptances. Check the phones to confirm actual display. Each numbered device has an anonymous outcome such as `accepted`, `failed`, `expired`, or `accepted-earlier`.
   - `"skipped":"no-devices"` means there were no active subscription records. Check that both phones show notifications are on. `"skipped":"already-sent"` means all current devices were already accepted for that evening. `"skipped":"before-evening"` means a manual run was started too early without **force**. Skips and failed attempts appear red in Actions.
   - A failed attempt includes the provider status and a redacted reason. An expired subscription is removed when possible. If the log shows a checkpoint failure, a push may have been accepted even though the job is red.
   - For a partial scheduled send, rerun the job before the following evening's schedule. It retries outstanding subscriptions for the same evening. A forced test deliberately sends to every subscribed device without using or updating the evening checkpoint.
