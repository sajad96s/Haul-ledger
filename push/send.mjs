// Sends the evening reminder to every phone that turned notifications on.
// Run by .github/workflows/reminders.yml. Logs counts and anonymous device outcomes, never endpoints, keys or emails.
import { pathToFileURL } from 'node:url';
import { localParts, buildMessage } from './message.mjs';

const GONE = new Set([404, 410]);

// Why one send failed: the push service's host, HTTP status and reply. The full endpoint is a private
// address for that phone, so it is cut down to its host wherever it appears.
function sendError({ endpoint, keys }, e) {
  let host = '';
  try { host = new URL(endpoint).host; } catch { /* not a URL */ }
  const raw = (e && e.body != null && String(e.body).trim()) || (e && e.message) || String(e);
  const reason = hideSecrets(String(raw), [keys.p256dh, keys.auth])
    .split(endpoint).join(host || '[endpoint]')
    .replace(/https?:\/\/[^\s"'<>]+/gi, '[url]')
    .replace(/[^\s"'<>@]+@[^\s"'<>@]+\.[^\s"'<>@]+/g, '[email]').slice(0, 300);
  return { host, status: e && Number.isInteger(e.statusCode) ? e.statusCode : null, reason };
}

// What to check, from the push services' replies. Empty when nothing failed.
export function sendHint(errors) {
  if (!errors.length) return '';
  if (errors.some((x) => x.status === 401 || x.status === 403 || /BadJwtToken|VapidPkHashMismatch|BadAuth/i.test(x.reason))) {
    return 'The push service refused the sender\'s signature. Check VAPID_PUBLIC is exactly the key in index.html, VAPID_PRIVATE is the private key from the same pair, and VAPID_SUBJECT is mailto: followed by a real email address.';
  }
  return 'A push service refused the notification. Ask Claude about the reason shown above.';
}

// A scheduled job can be delayed past midnight. Use the most recent 8:05 p.m.
// in the configured zone, rather than discarding the run based on its start hour.
function reminderDate(now, tz, scheduled) {
  const { ymd, hour } = localParts(scheduled ? new Date(+now - 5 * 60_000) : now, tz);
  if (!scheduled || hour >= 20) return ymd;
  const previous = new Date(ymd + 'T00:00:00Z');
  previous.setUTCDate(previous.getUTCDate() - 1);
  return previous.toISOString().slice(0, 10);
}

export async function run({ db, send, now, tz, force, scheduled = false }) {
  const ymd = reminderDate(now, tz, scheduled && !force);
  const out = { date: ymd, devices: 0, attempted: 0, sent: 0, failed: 0, removed: 0,
    alreadySent: 0, checkpointFailed: 0, outcomes: [], errors: [] };
  if (!force && !scheduled && localParts(now, tz).hour < 20) return { ...out, skipped: 'before-evening' };
  const state = force ? {} : await db.getDeliveryState();
  const subs = await db.listSubs();
  out.devices = subs.length;
  if (!subs.length) return { ...out, skipped: 'no-devices' };
  const accepted = new Set(state.deliveryDate === ymd ? state.acceptedIds : []);
  subs.forEach((s, i) => {
    if (state.lastSent !== ymd && !accepted.has(s.id)) return;
    out.alreadySent++;
    out.outcomes[i] = { device: i + 1, outcome: 'accepted-earlier' };
  });
  if (out.alreadySent === out.devices) return { ...out, skipped: 'already-sent' };

  const payload = JSON.stringify(buildMessage(await db.getLedger(), ymd));
  // Save progress after each acceptance so a rerun retries only unfinished sends.
  for (const [i, sub] of subs.entries()) {
    if (out.outcomes[i]) continue;
    const status = { device: i + 1, outcome: 'accepted' };
    out.outcomes[i] = status;
    out.attempted++;
    try {
      await send({ endpoint: sub.endpoint, keys: sub.keys }, payload);
    } catch (e) {
      out.failed++;
      status.outcome = 'failed';
      out.errors.push({ device: i + 1, ...sendError(sub, e) });
      if (GONE.has(e && e.statusCode)) {
        status.outcome = 'expired';
        try { await db.deleteSub(sub.id); out.removed++; }
        catch { status.outcome = 'expired-cleanup-failed'; }
      }
      continue;
    }
    out.sent++;
    if (!force) {
      accepted.add(sub.id);
      try { await db.saveAccepted(ymd, [...accepted]); }
      catch { status.outcome = 'accepted-checkpoint-failed'; out.checkpointFailed++; }
    }
  }
  return out;
}

export function reportResult(result, secrets = [], log = console.log) {
  log(hideSecrets(JSON.stringify(result), secrets));
  const hint = sendHint(result.errors);
  if (hint) log(hint);
  if (result.skipped) {
    log('Reminder did not send: ' + result.skipped + '.');
  } else {
    log('Push providers accepted ' + result.sent + ' of ' + result.attempted + ' attempts. ' +
      result.alreadySent + ' device(s) were accepted earlier. Phone display is unverified.');
  }
  return result.skipped || result.failed || result.checkpointFailed || !result.sent ? 1 : 0;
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
    async getDeliveryState() { const s = await state.get(); return s.exists ? s.data() : {}; },
    async saveAccepted(deliveryDate, acceptedIds) {
      await state.set({ deliveryDate, acceptedIds }, { merge: true });
    },
  };
}

// The pieces of a secret that must never reach the log: the whole value, each line of it,
// and for the Firebase key (JSON), every string inside it and each line of those.
function secretPieces(value) {
  const out = new Set();
  const add = (s) => {
    if (typeof s !== 'string') return;
    if (s.trim().length >= 6) out.add(s.trim());
    for (const line of s.split(/\r?\n/)) if (line.trim().length >= 6) out.add(line.trim());
  };
  add(value);
  try { const j = JSON.parse(value); if (j && typeof j === 'object') Object.values(j).forEach(add); } catch { /* not JSON */ }
  return [...out].sort((a, b) => b.length - a.length);
}

// Replaces every piece of every secret in msg with [hidden].
export function hideSecrets(msg, secrets = []) {
  let out = String(msg);
  for (const s of secrets) for (const p of secretPieces(s)) out = out.split(p).join('[hidden]');
  return out;
}

// One log line saying what failed and why, with every secret value replaced by [hidden].
export function describeError(e, secrets = []) {
  let msg = String((e && e.message) || (e && e.code) || e || 'unknown error');
  if (e && e.code != null && !msg.includes(String(e.code))) msg = e.code + ': ' + msg;
  msg = hideSecrets(msg, secrets);
  return 'Reminder run failed' + (e && e.stage ? ' (' + e.stage + ')' : '') + ': ' + msg + (e && e.hint ? '\n' + e.hint : '');
}

// Runs one setup step, labelling any error with where it happened and what to check.
async function step(stage, hint, fn) {
  try { return await fn(); } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e));
    err.stage = stage; err.hint = hint; throw err;
  }
}

async function main() {
  const env = process.env;
  const need = ['FIREBASE_SERVICE_ACCOUNT', 'VAPID_PUBLIC', 'VAPID_PRIVATE', 'VAPID_SUBJECT'];
  const missing = need.filter((k) => !env[k]);
  if (missing.length) { console.error('Missing GitHub secret(s): ' + missing.join(', ')); process.exit(1); }
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getFirestore } = await import('firebase-admin/firestore');
  const webpush = (await import('web-push')).default;
  const account = await step('reading FIREBASE_SERVICE_ACCOUNT', 'Paste the whole text of the key file you downloaded from Firebase, from the first { to the last }.', () => {
    // JSON.parse's own message quotes part of the input, so it is replaced, never printed.
    try { return JSON.parse(env.FIREBASE_SERVICE_ACCOUNT); } catch { throw new Error('it is not valid JSON.'); }
  });
  await step('loading the Firebase key', 'Generate a new key in Firebase (Project settings > Service accounts) and paste the whole file into FIREBASE_SERVICE_ACCOUNT.',
    () => initializeApp({ credential: cert(account) }));
  await step('checking the notification keys', 'Check that VAPID_SUBJECT starts with mailto:, and that VAPID_PUBLIC and VAPID_PRIVATE are the right way round, with no spaces, quotes or line breaks.',
    () => webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC, env.VAPID_PRIVATE));
  const result = await step('reading the ledger or sending', 'PERMISSION_DENIED or UNAUTHENTICATED means the Firebase key is not for the haul-ledger project.', () => run({
    db: firestoreDb(getFirestore()),
    send: (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 4 * 3600, urgency: 'normal', timeout: 15_000 }),
    now: new Date(),
    tz: 'America/Los_Angeles',
    force: env.FORCE === 'true',
    scheduled: env.SCHEDULED === 'true',
  }));
  const secrets = need.map((k) => env[k]).filter(Boolean);
  process.exitCode = reportResult(result, secrets);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    const secrets = ['FIREBASE_SERVICE_ACCOUNT', 'VAPID_PUBLIC', 'VAPID_PRIVATE', 'VAPID_SUBJECT'].map((k) => process.env[k]).filter(Boolean);
    console.error(describeError(e, secrets));
    process.exit(1);
  });
}
