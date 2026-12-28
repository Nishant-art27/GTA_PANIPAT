// Haggling over one thing. Pure code without the page (tests: data/work/team/dukaan/tests/bhaav.mjs).
// The shopkeeper names a price far above the fair one and knows for himself how low he goes. Every offer below that costs patience; a shameless one costs more. Who walks off is sometimes called back, once.
import { tidy } from './jhola_goods.js';
const { max, min } = Math;
export class Bhaav {
  /** fair = the honest price, mood = -1 .. 1 what he thinks of the customer, rnd = 0..1 */
  constructor(fair, mood = 0, rnd = Math.random) { this.rnd = rnd; this.fair = fair; this.quote = tidy(fair * (1.28 + 0.32 * rnd())); this.low = min(this.quote, tidy(fair * (0.84 + 0.18 * rnd() - 0.05 * mood))); this.price = this.quote; this.patience = 3; this.called = false; this.done = false; }
  /** up to three offers the customer can make now, the politest first */
  get offers() { if (this.done || this.patience <= 0) return []; const L = []; for (const k of [0.88, 0.74, 0.58]) { const v = tidy(this.price * k); if (v > 0 && v < this.price && !L.includes(v)) L.push(v); } return L; }
  /** -> 'maan' he agrees (price = the offer), 'beech' he comes down a little, 'bas' that was his last word, 'naraaz' he does not sell this today */
  offer(x) {
    if (this.done) return 'naraaz'; if (x >= this.low) { this.price = min(this.price, x); this.done = true; return 'maan'; } const rude = x < this.low * 0.7; this.patience -= rude ? 2 : 1; if (this.patience <= 0 && rude) { this.done = true; return 'naraaz'; }
    this.price = max(this.low, tidy((this.price + max(x, this.low)) / 2)); if (this.patience <= 0 || this.price === this.low) { this.patience = 0; return 'bas'; } return 'beech';
  }
  /** he turns to go -> 'bulaya' and a better price, or 'jaa' */
  leave() { if (this.called || this.done || this.price <= this.low || this.rnd() > 0.6) return 'jaa'; this.called = true; this.price = this.low; this.patience = 0; return 'bulaya'; }
}
