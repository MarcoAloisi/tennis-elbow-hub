import { J, type V3 } from './figure'
import serve from './serve.json'

/**
 * Poses in the player's own frame: [forward to the net, up, right], in metres, for a person of 1.85 m.
 * Strokes are keyed by the time to the contact with the ball, so the hit always lands on the ball.
 */
export type Stroke = 'forehand' | 'backhand'

export interface Upper {
  hand: V3 // the one that holds the racket
  racket: V3 // where the racket points
  free: V3
  chest: number // turn to the left, degrees
  hips: number
  crouch: number
  lean: number // forwards, degrees
}
type Key = [time: number, hand: V3, racket: V3, free: V3, chest: number, hips: number, crouch: number, lean: number]

export const READY: Upper = { hand: [0.4, 1.0, 0.1], racket: [0.55, 0.7, -0.45], free: [0.46, 1.1, -0.08], chest: 0, hips: 0, crouch: 0.12, lean: 16 }

const READY_KEY = (time: number): Key => [time, READY.hand, READY.racket, READY.free, 0, 0, READY.crouch, READY.lean]
const KEYS: Record<Stroke, Key[]> = {
  forehand: [
    READY_KEY(-0.8),
    [-0.45, [0.05, 1.24, 0.42], [-0.2, 0.95, 0.15], [0.3, 1.22, 0.3], -72, -45, 0.12, 8],
    [-0.22, [-0.34, 1.0, 0.5], [-0.8, 0.1, 0.45], [0.44, 1.18, 0.12], -88, -52, 0.17, 8],
    [-0.09, [-0.02, 0.8, 0.6], [-0.75, -0.45, 0.5], [0.4, 1.15, -0.1], -52, -20, 0.13, 9],
    [0, [0.4, 0.97, 0.5], [0.04, 0.02, 1], [0.22, 1.12, -0.28], -8, 5, 0.08, 10],
    [0.09, [0.6, 1.24, 0.12], [0.6, 0.35, 0.65], [0.1, 1.12, -0.36], 24, 18, 0.05, 9],
    [0.26, [0.3, 1.45, -0.24], [-0.55, 0.35, -0.75], [0.2, 1.3, -0.3], 58, 34, 0.05, 6],
    [0.42, [0.3, 1.25, -0.16], [-0.1, 0.7, -0.7], [0.3, 1.2, -0.24], 36, 20, 0.08, 10],
    READY_KEY(0.75),
  ],
  backhand: [
    READY_KEY(-0.8),
    [-0.45, [0.1, 1.12, -0.36], [-0.25, 0.9, -0.35], [0.04, 1.22, -0.4], 74, 44, 0.12, 8],
    [-0.22, [-0.22, 0.92, -0.46], [-0.85, 0, -0.5], [-0.3, 0.93, -0.5], 92, 54, 0.18, 9],
    [-0.09, [0.08, 0.76, -0.46], [-0.65, -0.5, -0.55], [0.02, 0.74, -0.52], 62, 30, 0.14, 10],
    [0, [0.44, 0.92, -0.34], [0.05, 0.02, -1], [0.44, 0.93, -0.44], 26, 10, 0.08, 10],
    [0.09, [0.6, 1.2, -0.04], [0.6, 0.4, -0.6], [0.62, 1.22, -0.12], -8, -5, 0.05, 8],
    [0.26, [0.26, 1.46, 0.26], [-0.5, 0.35, 0.78], [0.2, 1.46, 0.2], -44, -24, 0.05, 6],
    [0.42, [0.32, 1.25, 0.18], [0.0, 0.75, 0.5], [0.34, 1.25, 0.06], -26, -14, 0.08, 10],
    READY_KEY(0.75),
  ],
}

/** Where the centre of the strings meets the ball, from the feet. */
export const CONTACT: Record<Stroke, V3> = { forehand: [0.42, 0.98, 1.0], backhand: [0.465, 0.93, -0.84] }

const flat = (k: Key) => [...k[1], ...k[2], ...k[3], k[4], k[5], k[6], k[7]]
const FLAT = Object.fromEntries(Object.entries(KEYS).map(([name, keys]) => [name, { t: keys.map((k) => k[0]), v: keys.map(flat) }])) as Record<Stroke, { t: number[]; v: number[][] }>

/** A smooth curve through the keys (cubic, with the slope of the neighbours). */
function curve(t: number[], v: number[][], time: number): number[] {
  if (time <= t[0]) return v[0]
  const n = t.length - 1
  if (time >= t[n]) return v[n]
  let i = 0
  while (time > t[i + 1]) i++
  const h = t[i + 1] - t[i]
  const s = (time - t[i]) / h
  const slope = (k: number, c: number) => (k <= 0 || k >= n ? 0 : (v[k + 1][c] - v[k - 1][c]) / (t[k + 1] - t[k - 1]))
  const [a, b, c, d] = [2 * s ** 3 - 3 * s * s + 1, (s ** 3 - 2 * s * s + s) * h, -2 * s ** 3 + 3 * s * s, (s ** 3 - s * s) * h]
  return v[i].map((x, k) => a * x + b * slope(i, k) + c * v[i + 1][k] + d * slope(i + 1, k))
}
const toUpper = (x: number[]): Upper => ({ hand: [x[0], x[1], x[2]], racket: [x[3], x[4], x[5]], free: [x[6], x[7], x[8]], chest: x[9], hips: x[10], crouch: x[11], lean: x[12] })
export const strokeAt = (stroke: Stroke, time: number) => toUpper(curve(FLAT[stroke].t, FLAT[stroke].v, time))

/**
 * The serve is a real one, recorded with motion capture and reduced to joints by tools/court/serve.py. It needs this credit:
 * G. Durlind, U. Martinez-Hernandez and T. Assaf, University of Bath (2025), doi 10.15125/BATH-01454, CC BY 4.0.
 */
const RECORDED = { t: serve.t, v: serve.p.map((frame) => frame.map((x) => x / 100)) }
export const SERVE_START = RECORDED.t[0]
export const SERVE_END = RECORDED.t.at(-1)!
/** When the ball leaves the hand, before the contact. */
export const TOSS = -1.02
export function recordedServe(time: number): V3[] {
  const x = curve(RECORDED.t, RECORDED.v, time)
  return Array.from({ length: 18 }, (_, i) => [x[i * 3], x[i * 3 + 1], x[i * 3 + 2]] as V3)
}

export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const mix3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const mixUpper = (a: Upper, b: Upper, t: number): Upper => ({
  hand: mix3(a.hand, b.hand, t), racket: mix3(a.racket, b.racket, t), free: mix3(a.free, b.free, t),
  chest: mix(a.chest, b.chest, t), hips: mix(a.hips, b.hips, t), crouch: mix(a.crouch, b.crouch, t), lean: mix(a.lean, b.lean, t),
})
export const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x) }
/** 0 → 1 → 0 between a and d, flat between b and c. */
export const pulse = (t: number, a: number, b: number, c: number, d: number) => smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)))

const RAD = Math.PI / 180
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const sub = (a: V3, b: V3): V3 => add(a, b, -1)
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

/** Elbow or knee: two bones that reach from `a` to `b`, bent towards `pole`. Returns the joint and the end it really reaches. */
function reach(a: V3, b: V3, upper: number, lower: number, pole: V3): [V3, V3] {
  const d = sub(b, a)
  const l = Math.min(len(d), (upper + lower) * 0.998)
  const n = unit(d)
  const along = (upper * upper - lower * lower + l * l) / (2 * l)
  const out = Math.sqrt(Math.max(0, upper * upper - along * along))
  const side = unit(add(pole, n, -dot(pole, n)))
  return [add(add(a, n, along), side, out), add(a, n, l)]
}

const THIGH = 0.45
const SHANK = 0.43
const ARM = 0.33
const FOREARM = 0.3
export interface Foot { at: V3; toe: V3 }

/** The whole body from the hands, the turns and where the feet are. The feet win: the hips come down until both reach. */
export function body(u: Upper, feet: { R: Foot; L: Foot }, hop: number): V3[] {
  const turn = (deg: number): { f: V3; r: V3 } => { const a = deg * RAD; return { f: [Math.cos(a), 0, -Math.sin(a)], r: [Math.sin(a), 0, Math.cos(a)] } }
  const hips = turn(u.hips)
  const chest = turn(u.chest)
  const p = new Array<V3>(18)
  const middle: V3 = [(feet.R.at[0] + feet.L.at[0]) / 2, 0, (feet.R.at[2] + feet.L.at[2]) / 2]
  const lean = u.lean * RAD
  let height = 0.97 - u.crouch + hop
  const base: V3 = [middle[0] * 0.75 - Math.sin(lean) * 0.12, 0, middle[2] * 0.75]
  for (const s of ['R', 'L'] as const) {
    const hip = add(base, hips.r, s === 'R' ? 0.095 : -0.095)
    const flat2 = (feet[s].at[0] - hip[0]) ** 2 + (feet[s].at[2] - hip[2]) ** 2
    height = Math.min(height, feet[s].at[1] + Math.sqrt(Math.max(0.04, ((THIGH + SHANK) * 0.985) ** 2 - flat2)))
  }
  p[J.pelvis] = [base[0], height, base[2]]
  const trunk: V3 = [Math.sin(lean) * chest.f[0], Math.cos(lean), Math.sin(lean) * chest.f[2]]
  p[J.neck] = add(p[J.pelvis], trunk, 0.52)
  p[J.head] = add(p[J.neck], unit([trunk[0] * 0.5, 1, trunk[2] * 0.5]), 0.22)
  for (const s of ['R', 'L'] as const) {
    const k = s === 'R' ? 1 : -1
    p[J[`hi${s}`]] = add(p[J.pelvis], hips.r, 0.095 * k)
    const [knee, ankle] = reach(p[J[`hi${s}`]], feet[s].at, THIGH, SHANK, add(add(hips.f, hips.r, 0.25 * k), unit(sub(feet[s].toe, feet[s].at)), 0.6))
    p[J[`kn${s}`]] = knee
    p[J[`an${s}`]] = ankle
    p[J[`to${s}`]] = add(ankle, sub(feet[s].toe, feet[s].at))
    const hand = s === 'R' ? u.hand : u.free
    let shoulder = add(add(p[J.neck], trunk, -0.06), chest.r, 0.18 * k)
    // The shoulder goes with the hand when the arm is short of it.
    const missing = len(sub(hand, shoulder)) - (ARM + FOREARM) * 0.97
    if (missing > 0) shoulder = add(shoulder, unit(sub(hand, shoulder)), Math.min(0.12, missing))
    const high = smooth((hand[1] - 1.35) / 0.4)
    const pole = add(add(chest.r, [0, -1, 0], mix(1.3, -0.2, high)), chest.f, mix(-0.5, 0.1, high))
    const [elbow, wrist] = reach(shoulder, hand, ARM, FOREARM, k === 1 ? pole : add(pole, chest.r, -2))
    p[J[`sh${s}`]] = shoulder
    p[J[`el${s}`]] = elbow
    p[J[`ha${s}`]] = wrist
  }
  p[J.racket] = add(p[J.haR], unit(u.racket), 0.5)
  return p
}
