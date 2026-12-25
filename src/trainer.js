// The control side of a smart trainer. It acts on a real machine: the slope is bounded, moves gradually, and goes back to zero at the end.
import { slopeCommand } from './signals.js';

const ANSWER = 3000, IDLE = 1000, MOVING = 500; // ms
const TOO_MANY = 5; // commands in a row without an answer
const hasResult = (view) => view.byteLength >= 3 && view.getUint8(0) === 0x80;

export class Trainer {
  /** control: characteristic 2ad9, already sending its answers. sent(bytes) is told about every command. */
  constructor(control, sent = () => {}) {
    this.control = control; this.sent = sent;
    this.queue = Promise.resolve();
    this.slope = 0; // the road's slope, on its way to the one asked
    this.closed = false;
    this.wake = () => {};
  }

  /** Sends a command once the one before is over, and waits for the trainer's answer. */
  command(bytes) {
    const next = this.queue.then(() => this.ask(bytes));
    this.queue = next.catch(() => {});
    return next;
  }

  ask(bytes) {
    const { control } = this;
    return new Promise((resolve, reject) => {
      const end = (error) => { clearTimeout(timer); control.removeEventListener('characteristicvaluechanged', answer); if (error) reject(error); else resolve(); };
      const answer = ({ target: { value } }) => {
        if (!hasResult(value) || value.getUint8(1) !== bytes[0]) return;
        const result = value.getUint8(2);
        end(result === 1 ? null : Object.assign(new Error(`command ${bytes[0]} refused (${result})`), { refused: true }));
      };
      const timer = setTimeout(() => end(new Error(`no answer to command ${bytes[0]}`)), ANSWER);
      control.addEventListener('characteristicvaluechanged', answer); // the answer may come before the writing is over
      this.sent(bytes);
      control.writeValueWithResponse(bytes).catch(end);
    });
  }

  /** Takes control and sets a flat road, in case another app left a hill behind. */
  async start() {
    await this.command(new Uint8Array([0x00]));
    await this.command(new Uint8Array([0x07]));
    await this.command(slopeCommand(0));
  }

  /** Follows wanted() -> slope in percent, by `rate` percent per second at most. through(slope) -> { slope, air } gives what to send.
   *  Ends when closed, or throws if the trainer refuses or stops answering. */
  async follow(wanted, through, rate) {
    let last = { slope: 0, air: undefined }, at = performance.now(), missed = 0;
    while (!this.closed) {
      const now = performance.now(), most = (rate * Math.min(1000, now - at)) / 1000, away = wanted() - this.slope;
      at = now;
      this.slope += Math.max(-most, Math.min(most, away));
      const next = through(this.slope), arrived = Math.abs(wanted() - this.slope) < 1e-6;
      if (Math.abs(next.slope - last.slope) >= 0.1 || next.air !== last.air || (arrived && Math.abs(next.slope - last.slope) >= 0.01)) {
        try { await this.command(slopeCommand(next.slope, { air: next.air })); last = next; missed = 0; } catch (error) {
          if (this.closed) return;
          if (error.refused || ++missed >= TOO_MANY) throw error;
        }
      }
      if (this.closed) return;
      await new Promise((resolve) => { const timer = setTimeout(resolve, arrived ? IDLE : MOVING); this.wake = () => { clearTimeout(timer); resolve(); }; });
    }
  }

  /** Back to a flat road, then no more commands. */
  async release() {
    if (this.closed) return;
    this.close();
    await this.command(slopeCommand(0)).catch(() => {});
  }
  close() { this.closed = true; this.wake(); }
}
