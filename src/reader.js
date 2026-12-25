// Remembers what one device last said. Used live and to read captures back, so that a replay tests the real thing.
import { CHANNEL, short, readBike, readPower, readCsc, cadenceBetween, readHeart, readGear, readKickrButtons, readStagesButtons, readSquareButtons, readAngle, readTacxButtons, readTacxGear, readCycplusButtons, readOpenButtons, readPad } from './signals.js';
import { layoutOf } from './bikes.js';

const CRANK_STOPPED = 3000; // ms without a crank turn: the legs are at rest
const id = Object.fromEntries(Object.entries(CHANNEL).map(([name, uuid]) => [name, short(uuid)]));

// OpenBikeControl sends a few things that are not on or off
const OPEN_BRAKE = 0x1a, OPEN_ANGLE = 0x1b, FULL_TURN = 30; // degrees that count as steering all the way: a choice, not in the standard
const STRAIGHT = 2; // degrees around the middle where a plate under the wheel does not steer: a choice too
const share = (n) => Math.max(-1, Math.min(1, n));

export class Reader {
  /** bike: one of BIKES, or null. The same bytes do not mean the same buttons on every bike. */
  constructor(bike = null) { this.bike = bike; this.reset(); }

  reset() {
    this.watts = this.cadence = this.speed = this.gear = undefined; // undefined: never sent
    this.teeth = {}; // the gear of a bike that says it in teeth, maybe one wheel only
    this.heartRate = null;
    this.paddles = { L: 0, R: 0 };
    this.steer = 0; this.brake = 0; // sent as an amount, on top of the paddles and buttons
    this.down = new Set(); // buttons, such as 'kickr.1' or 'play.L.up'
    this.layout = null; // whose buttons these are, once one was pressed
    this.pedalledAt = this.beatAt = this.turnedAt = -Infinity;
    this.crank = null;
  }

  pedalling(now) { return now - this.pedalledAt < 4000; }
  pulse(now) { return now - this.beatAt < 5000 ? this.heartRate : null; }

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
      case id.csc: {
        const crank = readCsc(view);
        if (!crank) return null;
        this.turn(crank, now); this.pedalledAt = now;
        return 'cadence';
      }
      case id.heart:
        this.heartRate = readHeart(view); this.beatAt = now;
        return 'heart';
      case id.wahooGears:
        this.gear = readGear(view) ?? this.gear;
        return 'gear';
      case id.tacxGears:
        this.teeth = { ...this.teeth, ...readTacxGear(view) }; // a shift only says the wheel that changed
        if (this.teeth.frontTeeth && this.teeth.rearTeeth) this.gear = this.teeth;
        return 'gear';
      case id.wahooButtons:
        return this.change('wahoo', readKickrButtons(view));
      case id.tacxButtons: return this.change('tacx', readTacxButtons(view));
      case id.stagesButtons: return this.hold('stages', readStagesButtons(view));
      case id.eliteButtons: return this.hold('elite', readSquareButtons(view));
      case id.eliteAngle: {
        const angle = readAngle(view);
        if (angle === null) return null;
        this.steer = share((Math.sign(angle) * Math.max(0, Math.abs(angle) - STRAIGHT)) / (FULL_TURN - STRAIGHT));
        return 'steering';
      }
      case id.serial: {
        const pressed = readCycplusButtons(view);
        return pressed && this.hold('serial', pressed.bits.map((bit) => `${pressed.side}.${bit}`));
      }
      case id.openButtons: {
        const buttons = readOpenButtons(view);
        if (!buttons) return null;
        for (const [button, value] of buttons) {
          if (button === OPEN_BRAKE) this.brake = value > 1 ? share((value - 1) / 100) : value;
          if (button === OPEN_ANGLE && value !== 1 && value !== 255) this.steer = value ? share((value - 128) / 2 / FULL_TURN) : 0;
        }
        return this.change('open', buttons.filter(([button]) => button !== OPEN_ANGLE).map(([button, value]) => [button, value > 0]));
      }
      case id.zwiftButtons: case id.zwiftAnswers: {
        const pad = readPad(view);
        if (!pad) return null;
        if (!this.hold('zwift', [...pad.down], pad.L || pad.R)) return null;
        this.paddles = { L: pad.L, R: pad.R };
        return 'buttons';
      }
      default: return null;
    }
  }

  /** Some bikes say each press twice, in two languages. The first one heard is the one listened to. */
  owns(layout, pressed) {
    if (this.layout && this.layout !== layout) return false;
    if (pressed) this.layout = layout;
    return true;
  }
  /** Every button held, for a device that always says them all */
  hold(service, buttons, more = false) {
    const layout = layoutOf(service, this.bike);
    if (!this.owns(layout, buttons.length || more)) return null;
    this.down = new Set(buttons.map((button) => `${layout}.${button}`));
    return 'buttons';
  }
  /** [[button, pressed]], for a device that only says what changed */
  change(service, buttons) {
    const layout = layoutOf(service, this.bike);
    if (!this.owns(layout, buttons.some(([, on]) => on))) return null;
    for (const [button, on] of buttons) this.down[on ? 'add' : 'delete'](`${layout}.${button}`);
    return 'buttons';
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
