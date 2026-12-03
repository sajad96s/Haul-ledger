# Firestore security rules for Haul Ledger

These rules replace whatever rules your Firebase project has now. They allow exactly what the app uses, and only for your two accounts:

- **The shared ledger**, `ledgers/main`: read and write.
- **Receipt photos**, `ledgers/main/receipts/{id}`:
  - Read and delete.
  - Create, only in the shape the app writes. Any other shape is refused, and so is a photo over 750,000 characters (the app's cap is 700,000).
  - Photos are never edited, so no update is allowed.
- **Notification sign-ups**, `ledgers/main/push/{id}`: one per phone that turned on notifications.
  - Read and delete.
  - Create and update, only in the shape the app writes, and only for the phone's own sign-in. Any other shape is refused.
  - The evening reminder itself is sent from GitHub with a Firebase key, which these rules don't limit. See `push-setup.md`.
- **Everything else** in the database is closed.

## The rules

Replace the two email addresses with the ones you and your wife sign in with, in lower case.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isOwner() {
      return request.auth != null
        && request.auth.token.email in ['YOUR-EMAIL@example.com', 'WIFE-EMAIL@example.com'];
    }

    match /ledgers/main {
      allow read, write: if isOwner();

      match /receipts/{rid} {
        allow read, delete: if isOwner();
        allow create: if isOwner()
          && request.resource.data.keys().hasOnly(['full', 'thumb', 'w', 'h', 'createdAt', 'by'])
          && request.resource.data.full is string
          && request.resource.data.full.size() <= 750000
          && request.resource.data.thumb is string
          && request.resource.data.thumb.size() <= 200000
          && request.resource.data.by == request.auth.token.email;
      }

      match /push/{pid} {
        allow read, delete: if isOwner();
        allow create, update: if isOwner()
          && pid.matches('^[0-9a-f]{64}$')
          && request.resource.data.keys().hasOnly(['endpoint', 'keys', 'by', 'createdAt'])
          && request.resource.data.endpoint is string
          && request.resource.data.endpoint.size() <= 1000
          && request.resource.data.endpoint.matches('^https://.*')
          && request.resource.data['keys'] is map
          && request.resource.data['keys'].keys().hasOnly(['p256dh', 'auth'])
          && request.resource.data['keys'].p256dh is string && request.resource.data['keys'].p256dh.size() <= 200
          && request.resource.data['keys'].auth is string && request.resource.data['keys'].auth.size() <= 100
          && request.resource.data.by == request.auth.token.email;
      }
    }
  }
}
```

## Pasting them in from your phone

1. In your phone's browser, open console.firebase.google.com and sign in with the Google account that owns the project.
2. Open the **haul-ledger** project. If the page is cramped, use the browser's "Request desktop site" option.
3. In the menu, tap **Firestore Database**, then the **Rules** tab.
4. Select all the text in the editor and delete it. Paste the rules above, then change the two email addresses.
5. Tap **Publish**. Rules take effect within about a minute.

## Checking it worked

On one phone, add an expense with a photo. The header should say "Synced", not "Receipt photo not saved". On the other phone, open that pay week's **Receipts** folder: the photo should be there.

For notifications: on one phone, go to More > Notifications and tap **Turn on notifications**. The card should then say "On for this phone." If it says "Could not save" instead, check the rules were published.

If the app shows **Not allowed** in the header after you publish, one of the email addresses doesn't match a sign-in exactly. Fix it and publish again.
