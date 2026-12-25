// Remembers what one device last said. Used live and to read captures back, so that a replay tests the real thing.
import { CHANNEL, short, readBike, readPower, cadenceBetween, readHeart, readGear, readKickrButtons, readPad } from './signals.js';

const CRANK_STOPPED = 3000; // ms without a crank turn: the legs are at rest
const id = Object.fromEntries(Object.entries(CHANNEL).map(([name, uuid]) => [name, short(uuid)]));

export class Reader {
  constructor() { this.reset(); }

  reset() {
    this.watts = this.cadence = this.speed = this.gear = undefined; // undefined: never sent
    this.heartRate = null;
    this.paddles = { L: 0, R: 0 };
    this.down = new Set(); // buttons, such as 'kickr.1' or 'play.L.up'
    this.pedalledAt = this.beatAt = this.turnedAt = -Infinity;
    this.crank = null;
  }

  /** Takes in one message received at `now` (ms). Returns what it was about, or null. */
  read(channel, view, now) {
    try { return this.take(short(channel), view, now); } catch (error) { if (error instanceof RangeError) return null; throw error; } // cut short
  }

  take(channel, view, now) {
    switch (channel) {
      case id.bikeData:
        Object.assign(this, readBike(view)); this.pedalledAt = now;
        return 'trainer';
      case id.power: {
        const { watts, crank } = readPower(view);
        this.watts = watts; this.pedalledAt = now;
        if (crank) this.turn(crank, now);
        return 'power';
      }
      case id.heart:
        this.heartRate = readHeart(view); this.beatAt = now;
        return 'heart';
      case id.wahooGears:
        this.gear = readGear(view) ?? this.gear;
        return 'gear';
      case id.wahooButtons:
        for (const [bit, on] of readKickrButtons(view)) this.down[on ? 'add' : 'delete'](`kickr.${bit}`);
        return 'buttons';
      case id.zwiftButtons: case id.zwiftAnswers: {
        const pad = readPad(view);
        if (!pad) return null;
        this.down = new Set([...pad.down].map((name) => `play.${name}`));
        this.paddles = { L: pad.L, R: pad.R };
        return 'buttons';
      }
      default: return null;
    }
  }

  turn(crank, now) {
    this.cadence ??= 0;
    if (this.crank && crank.turns !== this.crank.turns) {
      const cadence = cadenceBetween(this.crank, crank);
      this.cadence = now - this.turnedAt < CRANK_STOPPED && cadence < 250 ? cadence : 0; // the first turn after a stop has the stop in it
      this.turnedAt = now;
    } else if (now - this.turnedAt > CRANK_STOPPED) this.cadence = 0;
    this.crank = crank;
  }
}
