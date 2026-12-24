import {
  BufferAttribute, BufferGeometry, Color, Matrix4, Mesh, ShaderMaterial, Vector3, type IUniform,
  NotEqualStencilFunc, ReplaceStencilOp,
} from 'three'

/** Joints of a pose. The order is the one in serve.json. */
export const J = { pelvis: 0, neck: 1, head: 2, shR: 3, elR: 4, haR: 5, shL: 6, elL: 7, haL: 8, hiR: 9, knR: 10, anR: 11, toR: 12, hiL: 13, knL: 14, anL: 15, toL: 16, racket: 17 } as const
export type V3 = [number, number, number]

const BONE = { hips: 0, chest: 1, head: 2, uaR: 3, faR: 4, racket: 5, uaL: 6, faL: 7, thR: 8, shR: 9, ftR: 10, thL: 11, shL: 12, ftL: 13 } as const
type Bone = keyof typeof BONE
const PART = { skin: 0, shirt: 1, shorts: 2, shoe: 3, hair: 4, frame: 5, strings: 6, sock: 7 } as const
export type Look = Record<keyof typeof PART, string>

/** y (0..1 along the bone), half width, half depth, sideways and forward offset, and how much of it follows `next`. */
type Ring = [y: number, rx: number, rz: number, x?: number, z?: number, next?: number]

/** One body, shared by every player: rings of vertices around each bone, skinned to one or two bones. */
function bodyGeometry() {
  const position: number[] = []
  const skin: number[] = []
  const index: number[] = []
  const SEG = 12
  function tube(bone: Bone, part: keyof typeof PART, rings: Ring[], next: Bone = bone, length = 1) {
    const start = position.length / 3
    const all: Ring[] = [[rings[0][0], 0.0001, 0.0001, rings[0][3], rings[0][4], rings[0][5]], ...rings, [rings.at(-1)![0], 0.0001, 0.0001, rings.at(-1)![3], rings.at(-1)![4], rings.at(-1)![5]]]
    for (const [y, rx, rz, x = 0, z = 0, w = 0] of all) {
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2
        position.push(x + Math.cos(a) * rx, y * length, z + Math.sin(a) * rz)
        skin.push(BONE[bone], BONE[next], w, PART[part])
      }
    }
    for (let r = 0; r < all.length - 1; r++) {
      for (let i = 0; i < SEG; i++) {
        const a = start + r * SEG + i
        const b = start + r * SEG + ((i + 1) % SEG)
        index.push(a, a + SEG, b, b, a + SEG, b + SEG)
      }
    }
  }
  // Trunk: the hips follow the pelvis and the shoulders the chest, so the waist twists.
  tube('hips', 'shorts', [[-0.2, 0.165, 0.115], [-0.08, 0.182, 0.13], [0.06, 0.172, 0.12], [0.2, 0.15, 0.102, 0, 0, 0.1]], 'chest')
  tube('hips', 'shirt', [[0.1, 0.17, 0.12, 0, 0, 0], [0.24, 0.156, 0.108, 0, 0, 0.25], [0.45, 0.165, 0.115, 0, 0.005, 0.6], [0.68, 0.19, 0.128, 0, 0.012, 1], [0.86, 0.185, 0.115, 0, 0.005, 1], [0.96, 0.12, 0.085, 0, 0, 1], [1.02, 0.065, 0.062, 0, 0.005, 1]], 'chest')
  tube('head', 'skin', [[-0.12, 0.055, 0.058], [0.34, 0.054, 0.056]])
  tube('head', 'skin', [[0.28, 0.045, 0.055, 0, 0.025], [0.42, 0.07, 0.085, 0, 0.022], [0.62, 0.079, 0.099, 0, 0.012], [0.85, 0.08, 0.101, 0, 0.004], [1.05, 0.066, 0.084, 0, 0], [1.16, 0.036, 0.046, 0, -0.004]])
  tube('head', 'hair', [[0.5, 0.05, 0.05, 0, -0.055], [0.7, 0.084, 0.086, 0, -0.024], [0.88, 0.09, 0.108, 0, -0.004], [1.07, 0.076, 0.094, 0, -0.004], [1.2, 0.042, 0.052, 0, -0.008]])
  for (const s of ['R', 'L'] as const) {
    const [ua, fa, th, sh, ft] = [`ua${s}`, `fa${s}`, `th${s}`, `sh${s}`, `ft${s}`] as Bone[]
    tube(ua, 'shirt', [[-0.08, 0.04, 0.045], [0, 0.056, 0.06], [0.2, 0.06, 0.061], [0.5, 0.06, 0.06]])
    tube(ua, 'skin', [[0.3, 0.046, 0.046], [0.7, 0.041, 0.041], [1, 0.037, 0.037], [1.08, 0.022, 0.022]])
    tube(fa, 'skin', [[-0.06, 0.028, 0.028], [0.05, 0.038, 0.038], [0.28, 0.041, 0.04], [0.8, 0.028, 0.026], [0.9, 0.034, 0.03], [1.08, 0.036, 0.026], [1.18, 0.02, 0.018]])
    tube(th, 'shorts', [[-0.14, 0.06, 0.07], [0, 0.092, 0.105], [0.25, 0.1, 0.108], [0.55, 0.106, 0.11]])
    tube(th, 'skin', [[0.3, 0.08, 0.085], [0.65, 0.066, 0.07], [0.95, 0.053, 0.056], [1.04, 0.045, 0.05]])
    tube(sh, 'skin', [[-0.06, 0.036, 0.04], [0.03, 0.05, 0.054], [0.28, 0.054, 0.062, 0, -0.012], [0.6, 0.04, 0.045, 0, -0.006], [0.8, 0.033, 0.036]])
    tube(sh, 'sock', [[0.72, 0.038, 0.041], [0.98, 0.038, 0.042]])
    // The foot runs from the ankle (y = 0) to the toes; z is up.
    tube(ft, 'shoe', [[-0.42, 0.03, 0.03, 0, -0.045], [-0.34, 0.043, 0.05, 0, -0.03], [0, 0.046, 0.066, 0, -0.012], [0.45, 0.05, 0.047, 0, -0.03], [0.95, 0.051, 0.034, 0, -0.038], [1.22, 0.034, 0.022, 0, -0.045]])
  }
  // Racket: y runs from the hand to the centre of the head (0.5 m), x across the strings.
  tube('racket', 'frame', [[-0.2, 0.017, 0.017], [0.2, 0.015, 0.015], [0.62, 0.012, 0.012]])
  const ringStart = position.length / 3
  const RING = 20
  for (let i = 0; i < RING; i++) {
    const a = (i / RING) * Math.PI * 2
    for (const [r, z] of [[1, 0.014], [1.13, 0], [1, -0.014]]) {
      position.push(Math.sin(a) * 0.125 * r, 1 - Math.cos(a) * 0.17 * r * 2, z)
      skin.push(BONE.racket, BONE.racket, 0, PART.frame)
    }
  }
  for (let i = 0; i < RING; i++) {
    for (let k = 0; k < 3; k++) {
      const a = ringStart + i * 3 + k
      const b = ringStart + ((i + 1) % RING) * 3 + k
      const [c, d] = [ringStart + i * 3 + ((k + 1) % 3), ringStart + ((i + 1) % RING) * 3 + ((k + 1) % 3)]
      index.push(a, b, c, c, b, d)
    }
  }
  const hub = position.length / 3
  position.push(0, 1, 0)
  skin.push(BONE.racket, BONE.racket, 0, PART.strings)
  for (let i = 0; i < RING; i++) {
    const a = (i / RING) * Math.PI * 2
    position.push(Math.sin(a) * 0.125, 1 - Math.cos(a) * 0.34, 0)
    skin.push(BONE.racket, BONE.racket, 0, PART.strings)
  }
  for (let i = 0; i < RING; i++) index.push(hub, hub + 1 + i, hub + 1 + ((i + 1) % RING))

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(position), 3))
  geometry.setAttribute('skin', new BufferAttribute(new Float32Array(skin), 4))
  geometry.setIndex(index)
  // Normals in metres: y is stored as a fraction of the bone, so give it a typical length first.
  const real = geometry.clone()
  const LENGTH = [0.5, 0.5, 0.21, 0.33, 0.29, 0.5, 0.33, 0.29, 0.44, 0.42, 0.16, 0.44, 0.42, 0.16]
  const p = real.attributes.position as BufferAttribute
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * LENGTH[skin[i * 4]])
  real.computeVertexNormals()
  geometry.setAttribute('normal', real.attributes.normal)
  return geometry
}

const SKINNING = /* glsl */ `
attribute vec4 skin; uniform mat4 uBones[14];
vec4 posed(vec3 p) { return mix(uBones[int(skin.x)] * vec4(p, 1.0), uBones[int(skin.y)] * vec4(p, 1.0), skin.z); }
vec3 turned(vec3 n) { mat4 m = uBones[skin.z > 0.5 ? int(skin.y) : int(skin.x)]; return normalize(mat3(normalize(m[0].xyz), normalize(m[1].xyz), normalize(m[2].xyz)) * n); }`

let shared: BufferGeometry | null = null

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

/** A player on the court: a skinned body, its two shadows and the pose in world coordinates. */
export function createFigure(light: string, lights: Record<string, IUniform>, output: string, scale: number) {
  shared ??= bodyGeometry()
  const bones = Array.from({ length: 14 }, () => new Matrix4())
  const colors = Array.from({ length: 8 }, () => new Color())
  const uBones = { value: bones }
  const uFade = { value: 1 }
  const body = new Mesh(shared, new ShaderMaterial({
    transparent: true,
    side: 2,
    uniforms: { ...lights, uBones, uFade, uColors: { value: colors }, uRim: { value: 0.3 } },
    vertexShader: `${SKINNING} varying vec3 vN, vW, vV; varying float vPart;
      void main() { vec4 w = posed(position); vW = w.xyz; vN = turned(normal); vV = cameraPosition - w.xyz; vPart = skin.w; gl_Position = projectionMatrix * viewMatrix * w; }`,
    // Two floodlights behind, the sky in front and a bright edge that separates the figure from the court.
    fragmentShader: `${light} uniform vec3 uColors[8]; uniform float uFade, uRim; varying vec3 vN, vW, vV; varying float vPart;
      void main() {
        vec3 n = normalize(vN), v = normalize(vV); if (dot(n, v) < 0.0) n = -n;
        int part = int(vPart + 0.5);
        float key = max(0.0, dot(n, normalize(vec3(-0.75, 0.75, -0.35)))) + max(0.0, dot(n, normalize(vec3(0.75, 0.75, -0.35))));
        float fill = 0.5 + 0.5 * dot(n, normalize(vec3(-0.1, 0.8, 0.6)));
        float rim = pow(1.0 - max(0.0, dot(n, v)), 3.0) * (0.4 + 0.6 * max(0.0, n.y));
        vec3 c = uColors[part] * (0.22 + 0.62 * fill + 0.34 * key) + uRim * rim;
        gl_FragColor = vec4(lit(c, vW * vec3(0.7, 1.0, 0.6)), (part == 6 ? 0.38 : 1.0) * uFade); ${output} }`,
  }))
  body.frustumCulled = false
  // One shadow per floodlight. The stencil keeps an arm over the trunk from darkening twice.
  const shadows = [-1, 1].map((side, i) => {
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, side: 2, polygonOffset: true, polygonOffsetFactor: -4,
      stencilWrite: true, stencilRef: i + 1, stencilFunc: NotEqualStencilFunc, stencilZPass: ReplaceStencilOp,
      uniforms: { uBones, uFade, uSide: { value: side } },
      vertexShader: `${SKINNING} uniform float uSide; varying float vH;
        void main() { vec4 w = posed(position); float h = max(0.0, w.y); vH = h; vec2 away = vec2(uBones[0][3].x - uSide * 13.0, uBones[0][3].z + 9.0); away *= min(0.75, length(away) / 13.0) / max(0.01, length(away));
          w.xz += away * h; w.y = 0.025; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uFade; varying float vH; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.34 * uFade * (1.0 - smoothstep(0.0, 4.5, vH))); }`,
    })
    const mesh = new Mesh(shared!, material)
    mesh.frustumCulled = false
    mesh.renderOrder = 1
    return mesh
  })
  body.renderOrder = 2

  const x = new Vector3()
  const y = new Vector3()
  const z = new Vector3()
  const at = new Vector3()
  /** Bone from a to b. `side` is roughly its left-right axis; `length` fixes it, or it stretches from a to b. */
  function bone(name: Bone, a: V3, b: V3, side: V3, length?: number) {
    const d = sub(b, a)
    y.set(...d)
    const real = y.length() || 1
    y.multiplyScalar(1 / real)
    x.set(...side)
    x.addScaledVector(y, -x.dot(y)).normalize()
    z.crossVectors(x, y)
    bones[BONE[name]].makeBasis(x.multiplyScalar(scale), y.multiplyScalar(length ? length * scale : real), z.multiplyScalar(scale)).setPosition(at.set(...a))
  }
  function pose(p: V3[], looking: V3, racketFace: V3) {
    const hips = sub(p[J.hiR], p[J.hiL])
    const shoulders = sub(p[J.shR], p[J.shL])
    // x × y = z: with y up along the trunk and z out of the chest, x points to the player's left.
    const flip = (v: V3): V3 => [-v[0], -v[1], -v[2]]
    bone('hips', p[J.pelvis], p[J.neck], flip(hips))
    bone('chest', p[J.pelvis], p[J.neck], flip(shoulders))
    const up = unit(sub(p[J.head], p[J.neck]))
    const top: V3 = [p[J.neck][0] + up[0], p[J.neck][1] + up[1], p[J.neck][2] + up[2]]
    bone('head', p[J.neck], top, cross(up, looking), 0.255)
    const trunk = flip(shoulders)
    bone('uaR', p[J.shR], p[J.elR], trunk)
    bone('faR', p[J.elR], p[J.haR], trunk)
    bone('uaL', p[J.shL], p[J.elL], trunk)
    bone('faL', p[J.elL], p[J.haL], trunk)
    bone('racket', p[J.haR], p[J.racket], cross(sub(p[J.racket], p[J.haR]), racketFace), 0.5)
    for (const s of ['R', 'L'] as const) {
      const toes = sub(p[J[`to${s}`]], p[J[`an${s}`]])
      const across = cross(toes, [0, 1, 0]) // to the right, so z points forward on the legs and up on the feet
      bone(`th${s}`, p[J[`hi${s}`]], p[J[`kn${s}`]], across)
      bone(`sh${s}`, p[J[`kn${s}`]], p[J[`an${s}`]], across)
      bone(`ft${s}`, p[J[`an${s}`]], p[J[`to${s}`]], across, 0.17)
    }
  }
  return {
    meshes: [...shadows, body],
    pose,
    fade(value: number) {
      uFade.value = value
      for (const mesh of [...shadows, body]) mesh.visible = value > 0.01
    },
    dress(look: Look) {
      for (const [part, i] of Object.entries(PART)) colors[i].set(look[part as keyof typeof PART])
    },
  }
}
export type Figure = ReturnType<typeof createFigure>
