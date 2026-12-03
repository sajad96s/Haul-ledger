// Builds the evening notification. Pure: no network, no clock.

// The calendar date and hour at `date` in time zone `tz`.
export function localParts(date, tz) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(date)) p[x.type] = x.value;
  return { ymd: p.year + '-' + p.month + '-' + p.day, hour: +p.hour };
}

const num = (n) => Math.round(n).toLocaleString('en-US');

// ledger is shaped like the app's backup(); today is 'YYYY-MM-DD' in the owners' time zone.
export function buildMessage(ledger, today) {
  const l = ledger || {};
  const logged = (l.blocks || []).some((b) => b && b.date === today) || (l.expenses || []).some((e) => e && e.date === today);
  const lines = [logged ? 'Anything else from today?' : 'Nothing logged today. Add your blocks and expenses.'];
  const odo = +l.odo || 0;
  (l.services || [])
    .filter((s) => s && (+s.every || 0) > 0)
    .map((s) => ({ name: String(s.name || 'Service'), left: (+s.last || 0) + (+s.every || 0) - odo }))
    .filter((s) => s.left <= 500)
    .sort((a, b) => a.left - b.left)
    .forEach((s) => lines.push(s.left < 0 ? s.name + ' overdue by ' + num(-s.left) + ' mi' : s.name + ' due in ' + num(s.left) + ' mi'));
  return { title: 'Haul Ledger', body: lines.join('\n') };
}
