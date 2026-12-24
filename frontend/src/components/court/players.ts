import { BufferAttribute, BufferGeometry, CircleGeometry, Color, Group, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, type IUniform, type PerspectiveCamera } from 'three'
import { createFigure, J, type Figure, type Look, type V3 } from './figure'
import {
  body, CONTACT, mix, mix3, mixUpper, pulse, READY, recordedServe, SERVE_END, SERVE_START, smooth, strokeAt, TOSS,
  type Foot, type Stroke, type Upper,
} from './motion'
import type { CourtState, PointEvent, Side } from './state'

/**
 * The players act out the match. What the scoreboard says is exact: who serves, from which side and who wins each
 * point. The strokes in between are a recreation, and no rally ends before the scoreboard has moved.
 */
const CLOTHES: [Look, Look] = [
  { skin: '#C68A62', shirt: '#F1F4F6', shorts: '#2B3440', shoe: '#F4F6F8', hair: '#2A1E17', frame: '#1C2126', strings: '#F5F7E8', sock: '#F1F4F6' },
  { skin: '#B97C55', shirt: '#4FA0E0', shorts: '#F1EFEA', shoe: '#F4F6F8', hair: '#3B2A1D', frame: '#1C2126', strings: '#F5F7E8', sock: '#F1F4F6' },
]

const BASELINE = 23.77 / 2
const SINGLES = 8.23 / 2
const G = 9.8
const LONGEST_RALLY = 40

interface Path { t0: number; t1: number; x0: number; z0: number; vx: number; vz: number; x1: number; z1: number }
interface FootState { x: number; z: number; yaw: number; lift: number; moving: boolean; k: number; dur: number; from: [number, number, number]; to: [number, number, number] }
interface Player {
  side: Side
  k: 1 | -1 // facing: 1 looks to +x
  net: boolean // the partner at the net in doubles
  figure: Figure
  x: number; z: number; vx: number; vz: number
  heading: number // degrees to the left of the net
  path: Path
  feet: { R: FootState; L: FootState }
  stroke: { kind: Stroke; at: number; ball: V3 } | null
  mood: { kind: 'win' | 'lose' | 'big'; at: number; until: number } | null
  split: number
  release: { pose: V3[]; at: number } | null // the last recorded pose, while it dissolves
  world: V3[]
  last: { key: string; u: Upper | null; from: Upper | null; at: number } // eases from one pose to the next
}
interface Flight { t0: number; t1: number; t2: number; a: V3; b: V3; c: V3; from: Player; to: Player; end: 'hit' | 'winner' | 'net' | 'catch' }

export interface PlayersOptions {
  light: string
  lights: Record<string, IUniform>
  output: string
  /** A phone: bigger players and ball, or they would not be seen. */
  small?: boolean
  camera: PerspectiveCamera
  /** The rally that belonged to the last score has ended: now the court can show it. */
  onPoint: () => void
}

export function createPlayers(options: PlayersOptions) {
  const S = options.small ? 1.8 : 1.5 // bigger than life, and still off the painted numbers
  const group = new Group()
  let time = 0
  let seed = 7
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

  // --- who is on court ---
  let players: Player[] = []
  function create(side: Side, net: boolean): Player {
    const k = side === 1 ? 1 : -1
    const figure = createFigure(options.light, options.lights, options.output, S)
    figure.dress(CLOTHES[side - 1])
    group.add(...figure.meshes)
    const x = net ? -k * 3 : -k * (BASELINE + 1.1)
    const z = net ? k * 2 : 0
    const foot = (s: number): FootState => ({ x, z: z + k * s * 0.2 * S, yaw: 0, lift: 0, moving: false, k: 0, dur: 0.3, from: [0, 0, 0], to: [0, 0, 0] })
    return {
      side, k, net, figure, x, z, vx: 0, vz: 0, heading: 0, path: { t0: 0, t1: 0.01, x0: x, z0: z, vx: 0, vz: 0, x1: x, z1: z },
      feet: { R: foot(1), L: foot(-1) }, stroke: null, mood: null, split: -9, release: null, world: [], last: { key: '', u: null, from: null, at: -9 },
    }
  }
  const main = (side: Side) => players.find((p) => p.side === side && !p.net)!
  const other = (p: Player) => main(p.side === 1 ? 2 : 1)

  // --- frames of reference: [forward, up, right] of the player ↔ the court ---
  const toWorld = (p: Player, v: V3, heading = p.heading): V3 => {
    const a = (heading * Math.PI) / 180
    const f = v[0] * Math.cos(a) + v[2] * Math.sin(a)
    const r = -v[0] * Math.sin(a) + v[2] * Math.cos(a)
    return [p.x + p.k * S * f, S * v[1], p.z + p.k * S * r]
  }
  const toLocal = (p: Player, w: V3): V3 => {
    const a = (p.heading * Math.PI) / 180
    const f = (p.k * (w[0] - p.x)) / S
    const r = (p.k * (w[2] - p.z)) / S
    return [f * Math.cos(a) - r * Math.sin(a), w[1] / S, f * Math.sin(a) + r * Math.cos(a)]
  }

  // --- moving around ---
  function at(path: Path, t: number): [number, number] {
    const T = path.t1 - path.t0
    const s = Math.min(1, Math.max(0, (t - path.t0) / T))
    const h = s * s * (3 - 2 * s)
    const g = (s ** 3 - 2 * s * s + s) * T
    return [path.x0 + (path.x1 - path.x0) * h + path.vx * g, path.z0 + (path.z1 - path.z0) * h + path.vz * g]
  }
  function go(p: Player, x: number, z: number, arrive: number) {
    p.path = { t0: time, t1: Math.max(time + 0.05, arrive), x0: p.x, z0: p.z, vx: p.vx, vz: p.vz, x1: x, z1: z }
  }
  const START = recordedServe(SERVE_START)
  /** Where the server stands: the front foot just behind the baseline. */
  function servePlace(p: Player, z: number): [number, number] {
    const toe = START[J.toL]
    return [-p.k * (BASELINE + 0.12 + S * toe[0]), z - p.k * S * toe[2]]
  }

  function move(p: Player, dt: number) {
    const [x, z] = at(p.path, time)
    p.vx = (x - p.x) / dt
    p.vz = (z - p.z) / dt
    p.x = x
    p.z = z
    const speed = Math.hypot(p.vx, p.vz) / S
    const walking = phase === 'walk' && speed > 0.45
    const wanted = walking ? (-Math.atan2(p.k * p.vz, p.k * p.vx) * 180) / Math.PI : 0
    const turn = ((wanted - p.heading + 540) % 360) - 180
    p.heading += turn * Math.min(1, dt * 7)

    const atLine = p === server && (phase === 'dribble' || phase === 'serve')
    const stance = p.stroke ? strokeAt(p.stroke.kind, time - p.stroke.at).hips * 0.6 : 0
    const wide = p.stroke || phase === 'rally' || phase === 'serve' ? 0.24 : walking ? 0.09 : 0.16
    const place = (s: 'R' | 'L', ahead: number): [number, number, number] => {
      const [cx, cz] = at(p.path, time + ahead)
      if (atLine || (p === server && phase === 'walk' && speed < 0.45)) {
        const [ankle, toe] = s === 'R' ? [START[J.anR], START[J.toR]] : [START[J.anL], START[J.toL]]
        const q = toWorld({ ...p, x: p.path.x1, z: p.path.z1 }, ankle, 0)
        return [q[0], q[2], (-Math.atan2(toe[2] - ankle[2], toe[0] - ankle[0]) * 180) / Math.PI]
      }
      const deg = p.heading + stance
      const a = (deg * Math.PI) / 180
      const w = (s === 'R' ? wide : -wide) * S
      return [cx + p.k * w * Math.sin(a) + p.vx * ahead * 0.5, cz + p.k * w * Math.cos(a) + p.vz * ahead * 0.5, deg + (s === 'R' ? -14 : 14)]
    }
    const dur = Math.min(0.4, Math.max(0.17, 0.4 - speed * 0.065))
    const error = (s: 'R' | 'L') => {
      const f = p.feet[s]
      const t = place(s, 0)
      return Math.hypot(t[0] - f.x, t[1] - f.z) / S + Math.abs(((t[2] - f.yaw + 540) % 360) - 180) / 220
    }
    for (const s of ['R', 'L'] as const) {
      const f = p.feet[s]
      if (!f.moving) continue
      f.k = Math.min(1, f.k + dt / f.dur)
      if (f.k < 0.6) f.to = place(s, (1 - f.k) * f.dur)
      const e = smooth(f.k)
      const [bx, bz] = [f.x, f.z]
      f.x = mix(f.from[0], f.to[0], e)
      f.z = mix(f.from[1], f.to[1], e)
      f.yaw = f.from[2] + (((f.to[2] - f.from[2] + 540) % 360) - 180) * e
      f.lift = Math.sin(Math.PI * f.k) * Math.min(0.2, 0.05 + 0.035 * speed + 0.1 * Math.hypot(f.x - bx, f.z - bz))
      if (f.k === 1) { f.moving = false; f.lift = 0 }
    }
    const free = !(p === server && phase === 'serve' && time - serveAt > SERVE_START)
    if (free && time > (p.release ? p.release.at + 0.1 : 0)) {
      const [r, l] = [error('R'), error('L')]
      const s = r > l ? 'R' : 'L'
      const o = p.feet[s === 'R' ? 'L' : 'R']
      const f = p.feet[s]
      const limit = speed > 0.3 ? 0.13 : 0.08
      if (!f.moving && Math.max(r, l) > limit && (!o.moving || (speed > 2.2 && o.k > 0.75))) {
        Object.assign(f, { moving: true, k: 0, dur, from: [f.x, f.z, f.yaw], to: place(s, dur) })
      }
    }
  }

  function footOf(p: Player, s: 'R' | 'L'): Foot {
    const f = p.feet[s]
    const a = (f.yaw * Math.PI) / 180
    const dir: [number, number] = [p.k * Math.cos(a), -p.k * Math.sin(a)]
    // The heel comes up while the body goes past the foot; the toes stay where they are.
    const past = f.moving ? 0 : Math.max(0, ((p.x - f.x) * dir[0] + (p.z - f.z) * dir[1]) / S - 0.24)
    const heel = f.moving ? f.lift * (1 - f.k) * 0.8 : Math.min(0.13, past * 0.55)
    const L = 0.2
    const flat = Math.sqrt(L * L - Math.min(L * 0.8, heel) ** 2)
    const toe: V3 = [f.x + dir[0] * L * S, (0.03 + f.lift) * S, f.z + dir[1] * L * S]
    return { at: toLocal(p, [toe[0] - dir[0] * flat * S, (0.085 + heel + f.lift) * S, toe[2] - dir[1] * flat * S]), toe: toLocal(p, toe) }
  }

  // --- the pose of this instant ---
  function posed(p: Player) {
    const speed = Math.hypot(p.vx, p.vz) / S
    const feet = { R: footOf(p, 'R'), L: footOf(p, 'L') }
    const breathing = Math.sin(time * 2.1 + p.side * 2)
    const alert = phase === 'rally' || phase === 'serve'
    let u: Upper = { ...READY, crouch: (alert ? READY.crouch : 0.04) + breathing * 0.006 + (alert && speed < 0.4 ? Math.sin(time * 9 + p.side) * 0.01 : 0), lean: alert ? READY.lean : 7 }
    if (!alert || speed > 0.5) {
      // Walking or running without the ball: the arms go against the legs.
      const swing = Math.max(-0.35, Math.min(0.35, feet.L.at[0] - feet.R.at[0]))
      const easy: Upper = { hand: [0.16 + swing * 0.6, 0.86, 0.27], racket: [0.8, -0.35 + swing * 0.5, -0.25], free: [0.1 - swing * 0.7, 0.86 + Math.abs(swing) * 0.2, -0.27], chest: swing * 22, hips: -swing * 10, crouch: 0.02 + speed * 0.012, lean: 4 + speed * 2.5 }
      u = mixUpper(u, easy, alert ? Math.min(0.55, (speed - 0.5) * 0.4) : 1)
    }
    if (p === server && (phase === 'dribble' || phase === 'walk' || phase === 'serve') && speed < 0.6) {
      const wait: Upper = { hand: [-0.02, 0.92, 0.3], racket: [0.75, 0.1, 0.3], free: [0.36, 0.84 + 0.13 * dribble().up, 0], chest: -58, hips: -62, crouch: 0.07, lean: 20 }
      u = mixUpper(u, wait, smooth((time - dribbleAt) / 0.4 + (phase === 'walk' ? 0.5 : 0)))
    }
    if (p.stroke) {
      const t = time - p.stroke.at
      const s = strokeAt(p.stroke.kind, t)
      // The strings go exactly to the ball at the contact.
      const ball = toLocal(p, p.stroke.ball)
      const n = Math.hypot(...s.racket)
      const near = Math.exp(-((t / 0.09) ** 2))
      const miss: V3 = [0, 1, 2].map((i) => (ball[i] - s.hand[i] - (s.racket[i] / n) * 0.5) * near) as V3
      s.hand = [s.hand[0] + miss[0], s.hand[1] + miss[1], s.hand[2] + miss[2]]
      if (p.stroke.kind === 'backhand') s.free = [s.free[0] + miss[0], s.free[1] + miss[1], s.free[2] + miss[2]]
      u = mixUpper(u, s, pulse(t, -0.85, -0.6, 0.35, 0.75))
      if (t > 0.9) p.stroke = null
    }
    if (p.mood) {
      const t = time - p.mood.at
      const w = pulse(t, 0, 0.28, p.mood.until - 0.35, p.mood.until)
      const beat = Math.sin(t * 15) * Math.exp(-t * 1.6)
      const act: Record<NonNullable<Player['mood']>['kind'], Upper> = {
        win: { hand: [0.14, 0.8, 0.28], racket: [0.6, -0.5, 0.1], free: [0.26, 1.6 + beat * 0.2, -0.24], chest: 14, hips: 4, crouch: 0.06 - beat * 0.04, lean: 2 },
        big: { hand: [0.06, 1.86 + beat * 0.05, 0.36], racket: [0.1, 1, 0.25], free: [0.06, 1.86 + beat * 0.05, -0.36], chest: 0, hips: 0, crouch: 0.02 - Math.max(0, beat) * 0.08, lean: -8 },
        lose: { hand: [0.12, 0.76, 0.26], racket: [0.45, -0.88, 0.05], free: [0.08, 0.78, -0.24], chest: 0, hips: 0, crouch: 0.04, lean: 26 },
      }
      u = mixUpper(u, act[p.mood.kind], w)
      if (t > p.mood.until) p.mood = null
    }
    // A new situation never cuts from one pose to another.
    const key = `${alert}|${p.stroke?.at}|${p.mood?.at}|${p === server && phase !== 'rally' && phase !== 'over'}`
    if (key !== p.last.key) Object.assign(p.last, { key, from: p.last.u, at: time })
    if (p.last.from) u = mixUpper(p.last.from, u, smooth((time - p.last.at) / 0.25))
    p.last.u = { ...u }
    const split = time - p.split
    const hop = split > 0 && split < 0.34 ? Math.sin((split / 0.34) * Math.PI) * 0.055 : 0
    u.crouch += split > 0.3 && split < 0.7 ? Math.sin(((split - 0.3) / 0.4) * Math.PI) * 0.05 : 0
    if (hop) for (const f of [feet.R, feet.L]) { f.at[1] += hop; f.toe[1] += hop * 0.8 }

    let world = body(u, feet, hop).map((v) => toWorld(p, v))
    if (p === server && (phase === 'dribble' || phase === 'serve' || serving === p)) {
      const t = time - serveAt
      if (t > SERVE_START - 0.4) {
        const pose = recordedServe(t).map((v) => toWorld(p, v, 0))
        world = world.map((v, i) => mix3(v, pose[i], smooth((t - SERVE_START + 0.4) / 0.4)))
      }
    }
    if (p.release) {
      const t = (time - p.release.at) / 0.4
      if (t >= 1) p.release = null
      else world = world.map((v, i) => mix3(p.release!.pose[i], v, smooth(t)))
    }
    p.world = world
    // Eyes on the ball, as far as the neck turns.
    const head = world[J.head]
    const ahead: V3 = toWorld({ ...p, x: 0, z: 0 }, [1, 0, 0])
    const eye: V3 = ball.shown ? [ball.at[0] - head[0], ball.at[1] - head[1], ball.at[2] - head[2]] : ahead
    const l = Math.hypot(...eye) || 1
    const look = mix3([ahead[0] / S, p.mood?.kind === 'lose' ? -0.7 : -0.1, ahead[2] / S], [eye[0] / l, Math.max(-0.5, eye[1] / l), eye[2] / l], p.mood || phase === 'walk' ? 0.15 : 0.75)
    p.figure.pose(world, look, [p.k, 0.25, 0.1])
  }

  // --- the ball ---
  const ball = { at: [0, 0, 0] as V3, shown: false, size: 0 }
  const R = options.small ? 0.2 : 0.17
  const ballMesh = new Mesh(new SphereGeometry(1, 16, 12), new ShaderMaterial({
    uniforms: { uColor: { value: new Color('#D4FF5F') } },
    vertexShader: `varying vec3 vN; void main() { vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; varying vec3 vN; void main() { float l = 0.6 + 0.4 * clamp(dot(vN, normalize(vec3(-0.3, 0.9, 0.5))), 0.0, 1.0); gl_FragColor = vec4(uColor * l, 1.0); ${options.output} }`,
  }))
  ballMesh.renderOrder = 4
  const ballShadow = new Mesh(new CircleGeometry(1, 20).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, uniforms: { uO: { value: 0.5 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform float uO; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uO * (1.0 - smoothstep(0.2, 1.0, length(vUv - 0.5) * 2.0))); }`,
  }))
  const TRAIL = 14
  const trail: V3[] = []
  const trailGeometry = new BufferGeometry()
  const trailPosition = new BufferAttribute(new Float32Array(TRAIL * 6), 3)
  const trailFade = new BufferAttribute(Float32Array.from({ length: TRAIL * 2 }, (_, i) => 1 - (i >> 1) / (TRAIL - 1)), 1)
  trailGeometry.setAttribute('position', trailPosition)
  trailGeometry.setAttribute('fade', trailFade)
  trailGeometry.setIndex(Array.from({ length: TRAIL - 1 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3]).flat())
  const trailMesh = new Mesh(trailGeometry, new ShaderMaterial({
    transparent: true, depthWrite: false, side: 2, uniforms: { uColor: { value: new Color('#D4FF5F') } },
    vertexShader: `attribute float fade; varying float vF; void main() { vF = fade; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; varying float vF; void main() { gl_FragColor = vec4(uColor, 0.5 * vF * vF); ${options.output} }`,
  }))
  trailMesh.frustumCulled = false
  trailMesh.renderOrder = 3
  const ring = new Mesh(new PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, uniforms: { uO: { value: 0 }, uColor: { value: new Color('#D4FF5F') } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; uniform float uO; uniform vec3 uColor; void main() { float r = length(vUv - 0.5) * 2.0; float a = smoothstep(0.72, 0.78, r) * (1.0 - smoothstep(0.9, 0.96, r)) + 0.16 * (1.0 - smoothstep(0.7, 0.8, r)); gl_FragColor = vec4(uColor, uO * a); ${options.output} }`,
  }))
  ring.position.y = 0.02
  ring.scale.setScalar(S * 0.62)
  group.add(ballMesh, ballShadow, trailMesh, ring)

  function drawBall() {
    const size = ball.shown ? 1 : 0
    ball.size += (size - ball.size) * 0.3
    const [x, y, z] = ball.at
    ballMesh.visible = ballShadow.visible = ball.size > 0.05
    ballMesh.position.set(x, Math.max(R, y), z)
    ballMesh.scale.setScalar(R * ball.size * (phase === 'dribble' || phase === 'serve' ? 0.8 : 1))
    ballShadow.position.set(x, 0.028, z)
    ballShadow.scale.setScalar((R * 1.5 + y * 0.05) * ball.size)
    const flying = flight && phase !== 'walk'
    if (flying && ball.shown) trail.unshift([...ball.at])
    else trail.pop()
    if (trail.length > TRAIL) trail.length = TRAIL
    trailMesh.visible = trail.length > 2
    if (!trailMesh.visible) return
    const c = options.camera.position
    for (let i = 0; i < TRAIL; i++) {
      const q = trail[Math.min(i, trail.length - 1)]
      const n = trail[Math.min(i + 1, trail.length - 1)]
      const m = trail[Math.max(0, Math.min(i - 1, trail.length - 1))]
      const d = [m[0] - n[0], m[1] - n[1], m[2] - n[2]]
      const e = [c.x - q[0], c.y - q[1], c.z - q[2]]
      const s = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]]
      const l = Math.hypot(...s) || 1
      const w = (R * 0.8 * (1 - i / TRAIL)) / l
      trailPosition.setXYZ(i * 2, q[0] + s[0] * w, q[1] + s[1] * w, q[2] + s[2] * w)
      trailPosition.setXYZ(i * 2 + 1, q[0] - s[0] * w, q[1] - s[1] * w, q[2] - s[2] * w)
    }
    trailPosition.needsUpdate = true
  }

  function arc(a: V3, b: V3, T: number, t: number): V3 {
    const s = t / T
    const vy = (b[1] - a[1]) / T + (G * T) / 2
    return [mix(a[0], b[0], s), a[1] + vy * t - (G * t * t) / 2, mix(a[2], b[2], s)]
  }
  function flightAt(f: Flight, t: number): V3 {
    if (t <= f.t1) return arc(f.a, f.b, f.t1 - f.t0, Math.max(0, t - f.t0))
    if (f.end === 'net') {
      // It drops at the foot of the net.
      const s = t - f.t1
      return [f.b[0] - f.from.k * Math.min(0.7, s * 0.9), Math.max(R, f.b[1] - (G * s * s) / 2), f.b[2]]
    }
    const T = f.t2 - f.t1
    const s = t - f.t1
    if (s <= T || f.end !== 'winner') return arc(f.b, f.c, T, Math.min(s, T))
    const after = s - T
    const fall = arc(f.c, [f.c[0], f.c[1] - 0.01, f.c[2]], T, 0)
    const vy = (f.c[1] - f.b[1]) / T - (G * T) / 2
    return [f.c[0] + ((f.c[0] - f.b[0]) / T) * after, Math.max(R, fall[1] + vy * after - (G * after * after) / 2), f.c[2] + ((f.c[2] - f.b[2]) / T) * after]
  }

  // --- the point ---
  type Phase = 'idle' | 'walk' | 'dribble' | 'serve' | 'rally' | 'over'
  let phase: Phase = 'idle'
  let since = 0
  let goal: CourtState | null = null
  let server: Player | null = null
  let serveAt = Infinity
  let contact: V3 = [0, 0, 0] // where the serve meets the ball
  let dribbleAt = 0
  let rallyAt = 0
  let flight: Flight | null = null
  let pending: { winner: Side; event: PointEvent } | null = null
  const enter = (next: Phase) => { phase = next; since = time }

  const dribble = () => {
    const t = ((time - dribbleAt) / 0.6) % 1
    return { up: Math.abs(1 - 2 * t), y: 1 - 4 * t * (1 - t) }
  }

  /** Everybody to the place the score asks for. */
  function positions() {
    if (!goal?.server || !goal.box) { server = null; return enter('idle') }
    server = main(goal.server)
    const z = (goal.box === 'deuce' ? 1 : -1) * server.k * 1.25
    const receiver = other(server)
    const [sx, sz] = servePlace(server, z)
    const soon = (p: Player, x: number, zz: number) => go(p, x, zz, time + Math.max(0.5, Math.min(2.5, Math.hypot(x - p.x, zz - p.z) / (1.5 * S)) + 0.25))
    soon(server, sx, sz)
    soon(receiver, -receiver.k * (BASELINE + 1.3), -z * 2.35)
    for (const p of players) if (p.net) soon(p, -p.k * (p.side === server.side ? 2.8 : 6), (p.side === server.side ? -1 : 1) * Math.sign(z) * 2.3)
    for (const p of players) p.stroke = null
    dribbleAt = time + 99
    serveAt = Infinity
    enter('walk')
  }

  function serveNow() {
    serveAt = time - SERVE_START + 0.4
    contact = toWorld(server!, recordedServe(0)[J.racket], 0)
    enter('serve')
  }

  /** A shot from the ball's place. With the score already in, it is the last one. */
  function shoot(from: Player, isServe = false) {
    const to = other(from)
    const a = [...ball.at] as V3
    let end: Flight['end'] = 'hit'
    if (pending) end = pending.winner === from.side ? 'winner' : 'net'
    else if (time - rallyAt > LONGEST_RALLY) end = 'catch'
    if (end === 'net') {
      const T = 0.5
      const b: V3 = [-from.k * 0.12, 0.62, a[2] * 0.35]
      flight = { t0: time, t1: time + T, t2: time + T, a, b, c: b, from, to, end }
      return recover(from, 0)
    }
    // Where the other player will meet it: away from them when it is the winning shot.
    const wide = end === 'winner' ? (to.z > 0 ? -1 : 1) * (SINGLES - 0.5) : isServe ? to.z * 0.96 : (random() * 2 - 1) * 2.7 + (random() < 0.35 ? -a[2] * 0.3 : 0)
    const option = (kind: 'forehand' | 'backhand') => {
      const c = CONTACT[kind]
      const x = to.k * -1 * (BASELINE + (isServe ? 1.1 : 0.4 + random() * 0.9)) + to.k * S * c[0]
      return { kind, c, x, root: wide - to.k * S * c[2] }
    }
    const [fore, back] = [option('forehand'), option('backhand')]
    const pick = Math.abs(fore.root - to.z) <= Math.abs(back.root - to.z) + 0.9 ? fore : back
    const c: V3 = [pick.x, S * pick.c[1], wide]
    const depth = isServe ? 5.2 + random() * 0.8 : end === 'winner' ? 8.6 : 7.4 + random() * 2.4
    const bx = to.k * -1 * depth
    const share = (bx - a[0]) / (c[0] - a[0])
    const b: V3 = [bx, R, mix(a[2], c[2], share)]
    let v = isServe ? 33 : end === 'winner' ? 27 : 20 + random() * 3
    const far = Math.hypot(b[0] - a[0], b[2] - a[2])
    for (let i = 0; i < 12; i++) { // slower and higher until it clears the net
      const T = far / v
      if (arc(a, b, T, (T * Math.abs(a[0])) / Math.abs(b[0] - a[0]))[1] > 1.25) break
      v *= 0.93
    }
    const t1 = time + far / v
    const t2 = t1 + Math.hypot(c[0] - b[0], c[2] - b[2]) / (v * 0.62)
    flight = { t0: time, t1, t2, a, b, c, from, to, end }
    if (end === 'winner') return chase(to, wide), recover(from, 0)
    to.stroke = end === 'catch' ? null : { kind: pick.kind, at: t2, ball: c }
    to.split = time - 0.05
    go(to, pick.x - to.k * S * pick.c[0], pick.root, t2 - 0.04)
    if (!isServe) recover(from, -wide * 0.2)
    for (const p of players) if (p.net) { p.split = time - 0.05; go(p, p.path.x1, Math.sign(p.path.z1) * 2.1 + wide * 0.2, time + 0.8) }
  }
  let recovering: { p: Player; at: number; z: number }[] = []
  /** Back to the middle once the stroke is over. */
  function recover(p: Player, z: number) {
    recovering.push({ p, at: time + 0.3, z })
  }
  /** Too late for this one: runs for it and stops short. */
  function chase(p: Player, z: number) {
    p.stroke = null
    p.split = time - 0.05
    go(p, p.x + p.k * 0.4, p.z + Math.max(-2.2, Math.min(2.2, (z - p.z) * 0.5)), time + 0.95)
  }

  function finish() {
    const { winner, event } = pending!
    pending = null
    const long = { point: 1.1, game: 1.7, set: 2.6, match: 4 }[event]
    for (const p of players) p.mood = { kind: p.side !== winner ? 'lose' : event === 'point' || event === 'game' ? 'win' : 'big', at: time, until: long }
    options.onPoint()
    enter('over')
    overFor = long
  }
  let overFor = 1

  function step(dt: number) {
    time += dt
    if (flight && time >= flight.t2 && flight.end === 'hit' && phase === 'rally') {
      ball.at = [...flight.c]
      shoot(flight.to)
    }
    recovering = recovering.filter(({ p, at: when, z }) => {
      if (time < when) return true
      if (phase === 'rally') go(p, -p.k * (BASELINE + 1.1), z, time + 0.95)
      return false
    })
    if (phase === 'walk' && time - since > 0.3) {
      if (players.every((p) => time >= p.path.t1 - 0.02)) { dribbleAt = time; enter('dribble') }
      ball.shown = false
    } else if (phase === 'dribble') {
      if (goal?.points && time - since > 1.15) serveNow()
    } else if (phase === 'serve' && time >= serveAt) {
      ball.at = [...contact]
      rallyAt = time
      enter('rally')
      shoot(server!, true)
      serving = server
    } else if (phase === 'rally' && flight) {
      if (pending && (flight.end === 'winner' || flight.end === 'net') && time > flight.t1 + 0.12) finish()
      else if (flight.end === 'catch' && time >= flight.t2) { flight = null; ball.shown = false; positions(); holding = true }
    } else if (phase === 'over' && time - since > overFor) {
      flight = null
      ball.shown = false
      positions()
    }
    if (holding && phase === 'dribble') since = time // nobody has scored for a long time: wait for the scoreboard
    // The recorded serve goes on a little after the contact, then the feet take over from where they are.
    if (serving && time - serveAt >= SERVE_END) {
      const p = serving
      serving = null
      const pose = recordedServe(SERVE_END).map((v) => toWorld(p, v, 0))
      p.release = { pose, at: time }
      for (const s of ['R', 'L'] as const) {
        const [an, to] = [pose[J[`an${s}`]], pose[J[`to${s}`]]]
        Object.assign(p.feet[s], { x: an[0], z: an[2], yaw: (-Math.atan2(p.k * (to[2] - an[2]), p.k * (to[0] - an[0])) * 180) / Math.PI, lift: 0, moving: false })
      }
      p.x = pose[J.pelvis][0]
      p.z = pose[J.pelvis][2]
      p.vx = p.k * 1.2
      p.vz = 0
      p.stroke = null
      if (phase === 'rally') go(p, -p.k * (BASELINE + 0.9), 0, time + 0.9)
      else go(p, p.x + p.k * 0.3, p.z, time + 0.6)
    }
    for (const p of players) move(p, dt)

    // The ball: in the hand, on its way up, or flying.
    if (server && (phase === 'dribble' || phase === 'serve')) {
      ball.shown = true
      const t = time - serveAt
      const hand = server.world[J.haL]
      if (phase === 'serve' && t > TOSS) {
        const from = toWorld(server, recordedServe(TOSS)[J.haL], 0)
        ball.at = arc([from[0], from[1] + 0.1 * S, from[2]], contact, -TOSS, t - TOSS)
      } else if (phase === 'serve' && t > SERVE_START - 0.3 && hand) ball.at = [hand[0], hand[1] + 0.06 * S, hand[2]]
      else if (hand) ball.at = [hand[0], mix(R, hand[1] - 0.05, dribble().y), hand[2]]
    } else if (flight) {
      ball.at = flightAt(flight, time)
      // Past the edge of the model there is no floor to fly over.
      ball.shown = Math.abs(ball.at[0]) < 15.6 && (phase === 'rally' || (phase === 'over' && time - since < 0.8))
    }
    const marked = server && phase !== 'idle' && phase !== 'over'
    const u = ring.material.uniforms.uO
    u.value += ((marked ? 1 : 0) - u.value) * Math.min(1, dt * 6)
    if (server) {
      const c = server.world[J.pelvis]
      if (c) ring.position.set(c[0], 0.02, c[2])
    }
  }
  let holding = false
  let serving: Player | null = null

  let rest = 0
  return {
    group,
    /** Puts them on court, already in place. */
    enter(state: CourtState, doubles: boolean) {
      this.leave()
      if (!state.matchId) return
      players = ([1, 2] as const).flatMap((side) => (doubles ? [create(side, false), create(side, true)] : [create(side, false)]))
      goal = state
      positions()
      for (const p of players) { // no walk on from the door
        const [x, z] = [p.path.x1, p.path.z1]
        Object.assign(p, { x, z, vx: 0, vz: 0, path: { ...p.path, x0: x, z0: z, vx: 0, vz: 0, t1: time + 0.02 } })
        for (const s of ['R', 'L'] as const) Object.assign(p.feet[s], { x, z: z + p.k * (s === 'R' ? 0.2 : -0.2) * S })
      }
      this.update(1 / 60)
    },
    leave() {
      for (const p of players) group.remove(...p.figure.meshes)
      players = []
      server = null
      flight = null
      pending = null
      serving = null
      recovering = []
      goal = null
      ball.shown = false
      ball.size = 0
      ring.material.uniforms.uO.value = 0
      trail.length = 0
      enter('idle')
    },
    fade(value: number) { for (const p of players) p.figure.fade(value) },
    /** The scoreboard moved. `winner` is null when it does not say who won the point. */
    next(state: CourtState, winner: Side | null, event: PointEvent) {
      goal = state
      holding = false
      if (!winner) { options.onPoint(); if (phase !== 'rally' && phase !== 'serve') positions(); return }
      pending = { winner, event }
      if (phase !== 'serve' && phase !== 'rally') return finish()
      // The ball already on its way to the loser, with time to see it: it goes past them.
      if (flight && flight.end === 'hit' && flight.from.side === winner && time < flight.t1 - 0.05) {
        flight.end = 'winner'
        chase(flight.to, flight.c[2])
      }
    },
    /** Advances the show and draws the pose. */
    update(dt: number) {
      if (!players.length) return
      rest += Math.min(dt, 0.1)
      while (rest >= 1 / 120) { step(Math.min(rest, 1 / 60)); rest -= 1 / 60; if (rest < 1 / 120) break }
      rest = Math.max(0, rest)
      for (const p of players) posed(p)
      drawBall()
    },
    /** What is going on, for the tests. */
    read: () => ({
      phase, server: server?.side ?? null, serverZ: server ? server.path.z1 * server.k : null, players: players.length, pending: !!pending,
      moods: players.filter((p) => p.mood).map((p) => ({ side: p.side, kind: p.mood!.kind })),
    }),
  }
}
export type Players = ReturnType<typeof createPlayers>
