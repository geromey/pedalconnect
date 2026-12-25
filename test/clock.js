// A clock the tests move by hand: minutes of riding take milliseconds. Import it before anything else.
const breathe = globalThis.setImmediate;
let now = 1000, count = 0;
const timers = new Map();
Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
const plan = (every) => (run, ms = 0, ...args) => { timers.set(++count, { at: now + ms, run: () => run(...args), every: every ? ms : 0 }); return count; };
globalThis.setTimeout = plan(false); globalThis.setInterval = plan(true);
globalThis.clearTimeout = globalThis.clearInterval = (id) => timers.delete(id);
const settle = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => breathe(r)); };

/** Lets `ms` go by. */
export async function pass(ms) {
  const end = now + ms;
  await settle();
  for (;;) {
    const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
    if (!next) break;
    const [id, timer] = next;
    now = Math.max(now, timer.at);
    if (timer.every) timer.at += timer.every; else timers.delete(id);
    timer.run(); await settle();
  }
  now = end;
}
/** Waits for a promise while time goes by. */
export async function during(promise, ms = 1000) { await pass(ms); return promise; }
