import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { describeError } from '../push/send.mjs';

const SEND = new URL('../push/send.mjs', import.meta.url).pathname;
const hasDeps = existsSync(new URL('../push/node_modules/web-push', import.meta.url));
const PUB = (readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/VAPID_PUBLIC='([^']+)'/) || [])[1];
// A well-formed dummy private key: 32 bytes, never a real one.
const DUMMY_PRIV = Buffer.from(Array.from({ length: 32 }, (_, i) => i + 1)).toString('base64url');
// A throwaway service account with a real (freshly generated, never used) RSA key, so firebase-admin accepts it
// and the run gets as far as the step under test. FAKE_PEM is a look-alike used only for the redaction test.
const PEM = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
const DUMMY_SA = JSON.stringify({ type: 'service_account', project_id: 'dummy', private_key: PEM, client_email: 'x@dummy.iam.gserviceaccount.com' });
const FAKE_SA = JSON.stringify({ type: 'service_account', private_key: '-----BEGIN PRIVATE KEY-----\nDUMMYKEYLINEONE1234\nDUMMYKEYLINETWO5678\n-----END PRIVATE KEY-----\n', client_email: 'x@dummy.iam.gserviceaccount.com' });

function cli(over) {
  const env = { PATH: process.env.PATH, FIREBASE_SERVICE_ACCOUNT: DUMMY_SA, VAPID_PUBLIC: PUB, VAPID_PRIVATE: DUMMY_PRIV, VAPID_SUBJECT: 'mailto:someone@example.com', FORCE: 'true', ...over };
  const r = spawnSync('node', [SEND], { env, encoding: 'utf8', timeout: 60000 });
  return { status: r.status, out: r.stderr + r.stdout };
}

test('describeError: shows the real message and the stage', () => {
  const e = new Error('Vapid subject is not a valid URL. x'); e.stage = 'checking the notification keys'; e.hint = 'Check the subject.';
  assert.equal(describeError(e, []), 'Reminder run failed (checking the notification keys): Vapid subject is not a valid URL. x\nCheck the subject.');
});

test('describeError: keeps an error code alongside the message', () => {
  const e = new Error('Missing or insufficient permissions.'); e.code = 7;
  assert.equal(describeError(e, []), 'Reminder run failed: 7: Missing or insufficient permissions.');
});

test('describeError: never prints a secret value, a line of one, or a value inside a JSON secret', () => {
  const e = new Error('bad value AAAA-secret-BBBB and DUMMYKEYLINETWO5678 and x@dummy.iam.gserviceaccount.com');
  const s = describeError(e, ['AAAA-secret-BBBB', FAKE_SA]);
  assert.ok(!s.includes('AAAA-secret-BBBB'), s);
  assert.ok(!s.includes('DUMMYKEYLINETWO5678'), s);
  assert.ok(!s.includes('x@dummy.iam.gserviceaccount.com'), s);
  assert.ok(s.includes('[hidden]'));
});

test('describeError: a thrown non-Error still prints something useful', () =>
  assert.equal(describeError('boom', []), 'Reminder run failed: boom'));

test('cli: a subject without mailto: names the real problem', { skip: !hasDeps, timeout: 60000 }, () => {
  const r = cli({ VAPID_SUBJECT: 'someone@example.com' });
  assert.equal(r.status, 1);
  assert.match(r.out, /checking the notification keys/);
  assert.match(r.out, /Vapid subject is not a valid URL/);
  assert.match(r.out, /mailto:/);
  assert.ok(!r.out.includes('someone@example.com'), r.out);
});

test('cli: swapped keys name the real problem without printing either key', { skip: !hasDeps, timeout: 60000 }, () => {
  const r = cli({ VAPID_PUBLIC: DUMMY_PRIV, VAPID_PRIVATE: PUB });
  assert.equal(r.status, 1);
  assert.match(r.out, /Vapid public key should be 65 bytes long/);
  assert.ok(!r.out.includes(DUMMY_PRIV) && !r.out.includes(PUB), r.out);
});

test('cli: a Firebase key cut short says so without echoing any of it', { skip: !hasDeps, timeout: 60000 }, () => {
  const r = cli({ FIREBASE_SERVICE_ACCOUNT: DUMMY_SA.slice(0, 120) });
  assert.equal(r.status, 1);
  assert.match(r.out, /not valid JSON/);
  assert.ok(!r.out.includes('PRIVATE KEY') && !r.out.includes('service_account'), r.out);
});
