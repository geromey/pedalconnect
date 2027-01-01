// Sends a recording to the server, then the same one again each time it grows. Keeps the key that lets its owner delete it.
const PLACE = 'pedalconnect-sent';
const load = () => { try { return JSON.parse(localStorage.getItem(PLACE)) ?? []; } catch { return []; } };
const keep = (list) => { try { localStorage.setItem(PLACE, JSON.stringify(list)); } catch {} };

async function call(method, path = '', body, key) {
  const keepalive = !!body && globalThis.document?.visibilityState === 'hidden' && new Blob([body]).size < 60000; // lets a closed page finish; browsers refuse more
  let response;
  try { response = await fetch(`./api/captures${path}`, { method, body, keepalive, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(key ? { authorization: `Bearer ${key}` } : {}) } }); } catch { throw new Error('The PedalConnect server does not answer.'); }
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(answer.error ?? 'The PedalConnect server does not accept recordings.'), { status: response.status });
  return answer;
}

export class Sender {
  /** changed() is called whenever `state` changes: 'nothing', 'sending', 'sent' or 'failed' (see `error`). */
  constructor(changed) { this.changed = changed; this.renew(); }
  /** The next recording is another one. */
  renew() { this.current = null; this.contactSaved = false; this.contactError = ''; this.state = 'nothing'; this.error = ''; this.queue = Promise.resolve(); this.waiting = false; }
  set(state, error = '') { this.state = state; this.error = error; this.changed(); }
  /** text() gives the recording as it is when its turn comes: one waiting is enough, unless it carries an email. */
  send(text, email) {
    if (email === undefined) { if (this.waiting) return this.queue; this.waiting = true; }
    return this.queue = this.queue.then(async () => {
      if (email === undefined) this.waiting = false;
      this.set('sending');
      try {
        if (this.current) await call('PUT', `/${this.current.id}`, text(), this.current.key);
        else { this.current = await call('POST', '', text()); keep([...load(), { ...this.current, date: new Date().toISOString().slice(0, 10) }]); }
        // Only the final form can request or withdraw a notification.
        if (email !== undefined && (email || this.contactSaved || this.contactError)) {
          try {
            await call('PUT', `/${this.current.id}/contact`, JSON.stringify({ email }), this.current.key);
            this.contactSaved = !!email; this.contactError = '';
          } catch (error) { this.contactError = error.message; }
        }
        this.set('sent');
      } catch (error) { this.set('failed', error.message); }
    });
  }
  /** Every recording sent from this browser */
  get sent() {
    const list = load();
    if (this.current && !list.some((s) => s.id === this.current.id)) list.push(this.current); // storage may be disabled
    return list;
  }
  async forget() {
    await this.queue;
    for (const { id, key } of this.sent) { await call('DELETE', `/${id}`, undefined, key).catch((e) => { if (e.status !== 404) throw e; }); keep(load().filter((s) => s.id !== id)); }
    this.renew(); this.changed();
  }
}
