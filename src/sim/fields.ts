import type { FloorModel } from "./model.ts";
import { CELL_M } from "./model.ts";

const STEP = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

export class MinHeap {
  #keys = new Float64Array(1024);
  #vals = new Int32Array(1024);
  size = 0;
  clear(): void { this.size = 0; }
  push(key: number, val: number): void {
    if (this.size === this.#keys.length) {
      const k = new Float64Array(this.size * 2); k.set(this.#keys); this.#keys = k;
      const v = new Int32Array(this.size * 2); v.set(this.#vals); this.#vals = v;
    }
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if ((this.#keys[p] as number) <= key) break;
      this.#keys[i] = this.#keys[p] as number; this.#vals[i] = this.#vals[p] as number; i = p;
    }
    this.#keys[i] = key; this.#vals[i] = val;
  }
  topKey(): number { return this.#keys[0] as number; }
  pop(): number {
    const top = this.#vals[0] as number;
    const k = this.#keys[--this.size] as number, v = this.#vals[this.size] as number;
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= this.size) break;
      if (c + 1 < this.size && (this.#keys[c + 1] as number) < (this.#keys[c] as number)) c++;
      if ((this.#keys[c] as number) >= k) break;
      this.#keys[i] = this.#keys[c] as number; this.#vals[i] = this.#vals[c] as number; i = c;
    }
    this.#keys[i] = k; this.#vals[i] = v;
    return top;
  }
}

export interface FieldCosts {
  extraCost?: Float32Array | null;
  blocked?: Uint8Array | null;
  closedPortal?: Uint8Array | null;
}

interface Links { start: Int32Array; to: Int32Array; portal: Int32Array; step: Float64Array }
const linkCache = new WeakMap<FloorModel, Links>();

function linksOf(fm: FloorModel): Links {
  let l = linkCache.get(fm);
  if (l) return l;
  const start = new Int32Array(fm.n + 1), to: number[] = [], portal: number[] = [], step: number[] = [];
  for (let i = 0; i < fm.n; i++) {
    for (let d = 0; d < 8; d++) if (fm.nbr[i * 8 + d]! >= 0) { to.push(fm.nbr[i * 8 + d]!); portal.push(fm.nbrPortal[i * 8 + d]!); step.push(STEP[d]! * CELL_M); }
    start[i + 1] = to.length;
  }
  l = { start, to: Int32Array.from(to), portal: Int32Array.from(portal), step: Float64Array.from(step) };
  linkCache.set(fm, l);
  return l;
}

const PER_BUCKET = 1 / CELL_M;
let heads = new Int32Array(1024).fill(-1), cells = new Int32Array(1 << 15), nexts = new Int32Array(1 << 15);
const grown = (a: Int32Array<ArrayBuffer>, size: number, fill = 0): Int32Array<ArrayBuffer> => { const b = new Int32Array(Math.max(size, a.length * 2)).fill(fill); b.set(a); return b; };

export function distanceField(fm: FloorModel, sources: ArrayLike<number>, out: Float32Array, costs: FieldCosts = {}): Float32Array {
  out.fill(Infinity);
  const { extraCost, blocked, closedPortal } = costs, { start, to, portal, step } = linksOf(fm);
  let used = 0, last = 0;
  if (sources.length > cells.length) { cells = grown(cells, sources.length); nexts = grown(nexts, sources.length); }
  for (let k = 0; k < sources.length; k++) {
    const s = sources[k]!;
    if (blocked?.[s]) continue;
    out[s] = 0;
    cells[used] = s; nexts[used] = heads[0]!; heads[0] = used++;
  }
  for (let b = 0; b <= last; b++) for (let e = heads[b]!; e >= 0; e = heads[b]!) {
    heads[b] = nexts[e]!;
    const i = cells[e]!, d = out[i]!;
    if (((d * PER_BUCKET) | 0) !== b) continue;
    if (used + 8 > cells.length) { cells = grown(cells, 0); nexts = grown(nexts, 0); }
    for (let k = start[i]!, end = start[i + 1]!; k < end; k++) {
      const j = to[k]!;
      const nd = Math.fround(d + step[k]! + (extraCost ? extraCost[j]! : 0));
      if (nd >= out[j]! || blocked?.[j]) continue;
      if (closedPortal && portal[k]! >= 0 && closedPortal[portal[k]!]) continue;
      out[j] = nd;
      const q = (nd * PER_BUCKET) | 0;
      if (q > last) { last = q; if (q >= heads.length) heads = grown(heads, q + 1, -1); }
      cells[used] = j; nexts[used] = heads[q]!; heads[q] = used++;
    }
  }
  return out;
}
