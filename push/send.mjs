// Sends the evening reminder to every phone that turned notifications on.
// Run by .github/workflows/reminders.yml. Logs counts only: never endpoints, keys or emails.
import { pathToFileURL } from 'node:url';
import { localParts, buildMessage } from './message.mjs';

const GONE = new Set([404, 410]);

// db: { getLedger, listSubs, deleteSub, getLastSent, setLastSent }; send(sub, payload) rejects with { statusCode } on failure.
export async function run({ db, send, now, tz, force }) {
  const { ymd, hour } = localParts(now, tz);
  const out = { sent: 0, removed: 0, failed: 0 };
  // 8 p.m. is the target; 9 p.m. catches a run GitHub started late. lastSent keeps it to one a day.
  if (!force && hour !== 20 && hour !== 21) return { skipped: 'hour', ...out };
  if (!force && (await db.getLastSent()) === ymd) return { skipped: 'sent-today', ...out };
  const payload = JSON.stringify(buildMessage(await db.getLedger(), ymd));
  const subs = await db.listSubs();
  const results = await Promise.allSettled(subs.map((s) => send({ endpoint: s.endpoint, keys: s.keys }, payload)));
  for (let i = 0; i < subs.length; i++) {
    const r = results[i];
    if (r.status === 'fulfilled') out.sent++;
    else if (GONE.has(r.reason && r.reason.statusCode)) {
      try { await db.deleteSub(subs[i].id); out.removed++; } catch { out.failed++; }
    } else out.failed++;
  }
  if (!force) await db.setLastSent(ymd);
  return out;
}

// The real store: the ledger at ledgers/main, subscriptions at ledgers/main/push/{sha256(endpoint)}, state at ledgers/main/push/_state.
export function firestoreDb(fs) {
  const main = fs.collection('ledgers').doc('main'), push = main.collection('push'), state = push.doc('_state');
  return {
    async getLedger() { const s = await main.get(); return s.exists ? (s.data().data || null) : null; },
    async listSubs() {
      const q = await push.get();
      return q.docs.filter((d) => d.id !== '_state').map((d) => ({ id: d.id, endpoint: d.get('endpoint'), keys: d.get('keys') }))
        .filter((s) => typeof s.endpoint === 'string' && s.keys);
    },
    async deleteSub(id) { await push.doc(id).delete(); },
    async getLastSent() { const s = await state.get(); return s.exists ? (s.get('lastSent') || null) : null; },
    async setLastSent(ymd) { await state.set({ lastSent: ymd }, { merge: true }); },
  };
}

async function main() {
  const need = ['FIREBASE_SERVICE_ACCOUNT', 'VAPID_PUBLIC', 'VAPID_PRIVATE', 'VAPID_SUBJECT'];
  const missing = need.filter((k) => !process.env[k]);
  if (missing.length) { console.error('Missing GitHub secret(s): ' + missing.join(', ')); process.exit(1); }
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const webpush = (await import('web-push')).default;
  initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  webpush.setVapidDetails(process.env.VAPID_SUBJECT, process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);
  const result = await run({
    db: firestoreDb(getFirestore()),
    send: (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 4 * 3600, urgency: 'normal' }),
    now: new Date(),
    tz: 'America/Los_Angeles',
    force: process.env.FORCE === 'true',
  });
  console.log(JSON.stringify(result));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error('Reminder run failed: ' + (e && e.code || (e && e.name) || 'error')); process.exit(1); });
}
