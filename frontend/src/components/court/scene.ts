import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, DoubleSide, Group,
  InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicMaterial, NoColorSpace, PerspectiveCamera, PlaneGeometry,
  RepeatWrapping, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, Texture, TextureLoader, Vector2, Vector3, WebGLRenderer,
} from 'three'
import type { Surface } from '@/utils/surface'
import type { CourtState, PointEvent, Side } from './state'
import type { Players } from './players'
import propsUrl from './assets/props.bin?url'

const TEXTURES = import.meta.glob<string>('./assets/textures/*.webp', { eager: true, query: '?url', import: 'default' })

// Metres, ITF measures. Player 1 on the left (x < 0), player 2 on the right, z towards the viewer.
const SLAB_L = 32
const SLAB_W = 16
const BASELINE = 23.77 / 2
const SERVICE = 6.4
const SINGLES = 8.23 / 2
const DOUBLES = 10.97 / 2
const NET_POST = DOUBLES + 0.914
const TILE = 2
const THICKNESS = 0.4

const LIME = new Color('#D4FF5F')
const AMBER = new Color('#FFB02E')
const WHITE = new Color('#FFFFFF')
const GREY_TINT = 'vec3(0.92, 1.0, 0.98)'

const LIGHT = /* glsl */ `
uniform vec2 uLight; uniform vec3 uTintL, uTintR;
vec3 lit(vec3 c, vec3 w) {
  float side = smoothstep(-1.0, 1.0, w.x);
  float r = length(w.xz * vec2(1.0 / 17.5, 1.0 / 10.5));
  return c * mix(uTintL * uLight.x, uTintR * uLight.y, side) * mix(1.12, 0.34, smoothstep(0.45, 1.12, r));
}
vec3 greyed(vec3 c, float g) { return mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * ${GREY_TINT}, g); }`
// On its own line: three only expands an #include that starts one.
const OUTPUT = /* glsl */ `\n#include <colorspace_fragment>\n`
const FLAT_VERTEX = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`

export interface SceneOptions {
  /** Half-size textures and fewer pixels, for phones. */
  light?: boolean
  /** Build the court piece by piece with `assemble(0..1)`. */
  assembly?: boolean
  /** Two players act out the match. Called when they are on court. */
  onPlayers?: () => void
  onFail: () => void
}

const easeOut = (t: number) => 1 - (1 - t) ** 4
const easeInOut = (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2)
const linear = (t: number) => t
const span = (p: number, from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)))

export async function createScene(canvas: HTMLCanvasElement, options: SceneOptions) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: true, powerPreference: 'low-power' })
  renderer.setClearColor(0, 0)
  const scene = new Scene()
  const camera = new PerspectiveCamera(22, 1, 5, 400)
  const light = { uLight: { value: new Vector2(0, 0) }, uTintL: { value: WHITE.clone() }, uTintR: { value: WHITE.clone() } }
  let destroyed = false

  // --- textures: loaded once, and only for the surfaces that come up ---
  const loader = new TextureLoader()
  const suffix = options.light ? '-s' : ''
  const textures = new Map<string, Promise<Texture>>()
  function texture(name: string, repeat = false) {
    if (!textures.has(name)) {
      textures.set(name, loader.loadAsync(TEXTURES[`./assets/textures/${name}.webp`]).then((t) => {
        t.colorSpace = SRGBColorSpace
        t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
        if (repeat) t.wrapS = t.wrapT = RepeatWrapping
        if (!destroyed) renderer.initTexture(t)
        return t
      }))
    }
    return textures.get(name)!
  }
  // An unknown surface is the indoor court in grey, never a hard court.
  const surfaceTexture = (surface: Surface) => texture((surface === 'unknown' ? 'indoor' : surface) + suffix)
  const [props, gravel, asphalt, bare] = await Promise.all([
    loadProps(),
    texture('gravel', true),
    texture('asphalt', true),
    options.assembly ? texture('hard-base' + suffix) : null,
  ])

  // --- slab ---
  const groundMaterial = (map: Texture | null) => new ShaderMaterial({
    uniforms: { ...light, uMap: { value: map }, uGrey: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${LIGHT} uniform sampler2D uMap; uniform float uGrey; varying vec2 vUv; varying vec3 vW;
      void main() { gl_FragColor = vec4(lit(greyed(texture2D(uMap, vUv).rgb, uGrey), vW), 1.0); ${OUTPUT} }`,
  })
  const floor = new Mesh(new PlaneGeometry(SLAB_L, SLAB_W).rotateX(-Math.PI / 2), groundMaterial(null))
  function layer(map: Texture, height: number, top: number) {
    const geometry = new BoxGeometry(SLAB_L, height, SLAB_W)
    const uv = geometry.attributes.uv
    const faces = [[SLAB_W, height], [SLAB_W, height], [SLAB_L, SLAB_W], [SLAB_L, SLAB_W], [SLAB_L, height], [SLAB_L, height]] // +x -x +y -y +z -z
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = faces[i >> 2]
      uv.setXY(i, (uv.getX(i) * u) / 8, (uv.getY(i) * v) / 4)
    }
    const mesh = new Mesh(geometry, groundMaterial(map))
    mesh.position.y = top - height / 2
    return mesh
  }
  const edge = new Mesh(new BoxGeometry(SLAB_L, THICKNESS, SLAB_W), groundMaterial(null))
  edge.position.y = -THICKNESS / 2 - 0.01
  ;(edge.geometry.attributes.uv.array as Float32Array).fill(0.004) // the colour of the border, not the whole court squeezed in
  const asphaltLayer = layer(asphalt, 0.55, -THICKNESS)
  const gravelLayer = layer(gravel, 1.1, -THICKNESS - 0.55)
  scene.add(floor, edge, asphaltLayer, gravelLayer)

  // --- tiles that flip when the match changes (and that fall into place during the assembly) ---
  const columns = SLAB_L / TILE
  const rows = SLAB_W / TILE
  const cells = new Float32Array(columns * rows * 2)
  const random = new Float32Array(columns * rows)
  for (let i = 0; i < columns * rows; i++) {
    cells[i * 2] = ((i % columns) + 0.5) * TILE - SLAB_L / 2
    cells[i * 2 + 1] = (Math.floor(i / columns) + 0.5) * TILE - SLAB_W / 2
    random[i] = Math.abs(Math.sin(i * 127.1) * 43758.5) % 1
  }
  const box = new BoxGeometry(1, 1, 1)
  const tileGeometry = new InstancedBufferGeometry()
  tileGeometry.index = box.index
  tileGeometry.setAttribute('position', box.attributes.position)
  tileGeometry.setAttribute('normal', box.attributes.normal)
  tileGeometry.setAttribute('aCell', new InstancedBufferAttribute(cells, 2))
  tileGeometry.setAttribute('aRandom', new InstancedBufferAttribute(random, 1))
  tileGeometry.instanceCount = columns * rows
  const tileMaterial = new ShaderMaterial({
    uniforms: { ...light, uA: { value: null }, uB: { value: null }, uGreyA: { value: 0 }, uGreyB: { value: 0 }, uFlip: { value: 0 }, uPlace: { value: 1 } },
    vertexShader: `attribute vec2 aCell; attribute float aRandom; uniform float uFlip, uPlace; varying vec2 vA, vB; varying float vFace, vShade; varying vec3 vW;
      void main() {
        float t = clamp(uFlip * 1.7 - (abs(aCell.x) / 16.0 * 0.5 + aRandom * 0.2), 0.0, 1.0); t = t * t * (3.0 - 2.0 * t);
        float m = clamp(uPlace * 1.8 - ((aCell.x + 16.0) / 32.0 * 0.6 + aRandom * 0.2), 0.0, 1.0); m = 1.0 - pow(1.0 - m, 3.0);
        float a = t * 3.14159265 + (1.0 - m) * (aRandom - 0.5) * 1.1, s = sin(a), c = cos(a);
        vec3 p = position * vec3(${TILE}.0, ${THICKNESS}, ${TILE}.0) * mix(1.0, 0.9, max(abs(sin(t * 3.14159265)), 1.0 - m)), n = normal;
        p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z);
        p.y += ${-THICKNESS / 2} + sin(t * 3.14159265) * (1.3 + aRandom * 1.5) + (1.0 - m) * (3.2 + aRandom * 2.6);
        vec3 w = p + vec3(aCell.x, 0.0, aCell.y) * vec3(1.0 + (1.0 - m) * 0.10, 1.0, 1.0 + (1.0 - m) * 0.10);
        vec2 q = position.xz * ${TILE}.0;
        vA = vec2((aCell.x + q.x) / ${SLAB_L}.0 + 0.5, 0.5 - (aCell.y + q.y) / ${SLAB_W}.0); vB = vec2(vA.x, 0.5 - (aCell.y - q.y) / ${SLAB_W}.0);
        vFace = normal.y; vShade = 0.45 + 0.55 * clamp(n.y, 0.0, 1.0); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `${LIGHT} uniform sampler2D uA, uB; uniform float uGreyA, uGreyB; varying vec2 vA, vB; varying float vFace, vShade; varying vec3 vW;
      void main() {
        vec3 a = greyed(texture2D(uA, vA).rgb, uGreyA), b = greyed(texture2D(uB, vB).rgb, uGreyB);
        vec3 c = vFace > 0.5 ? a : vFace < -0.5 ? b : a * 0.5; gl_FragColor = vec4(lit(c * vShade, vW), 1.0); ${OUTPUT} }`,
  })
  const tiles = new Mesh(tileGeometry, tileMaterial)
  tiles.frustumCulled = false
  tiles.visible = false
  scene.add(tiles)

  // --- net, umpire chair, benches and floodlights (modelled in Blender) ---
  const propMaterial = new ShaderMaterial({
    vertexColors: true,
    side: DoubleSide,
    uniforms: { ...light },
    vertexShader: `varying vec3 vC, vW; void main() { vC = pow(color, vec3(2.2)); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${LIGHT} varying vec3 vC, vW; void main() { gl_FragColor = vec4(lit(vC, vW * vec3(1.0, 1.0, 0.6)), 1.0); ${OUTPUT} }`,
  })
  const prop = (name: PropName) => new Mesh(props[name], propMaterial)
  const lampMaterial = new MeshBasicMaterial({ color: 0x3a423e })
  const netting = new Mesh(
    new PlaneGeometry(2 * NET_POST, 0.96).rotateY(Math.PI / 2),
    new MeshBasicMaterial({ map: netTexture(), transparent: true, side: DoubleSide, depthWrite: false }),
  )
  netting.position.y = 0.48
  const net = new Group().add(prop('posts'), prop('band'), netting)
  const furniture = new Group().add(prop('chair'), prop('benches'))
  const floodlights = new Group().add(prop('masts'), new Mesh(props.lamps, lampMaterial))
  if (!options.assembly) floodlights.position.y = -5 // the strip on /live is low: shorter masts keep the lamps in view
  scene.add(net, furniture, floodlights)
  const beams = [-1, 1].map((side) => {
    const beam = new Mesh(new PlaneGeometry(17, 10), new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      uniforms: { uOpacity: { value: 0 }, uColor: { value: WHITE.clone() } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; vec3 p = position; p.x *= mix(1.0, 0.17, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv; void main() { float x = abs(vUv.x - 0.5) * 2.0; gl_FragColor = vec4(uColor, uOpacity * pow(vUv.y, 1.6) * (1.0 - smoothstep(0.2, 1.0, x))); }`,
    }))
    beam.position.set(side * 12.2, 4.6 + floodlights.position.y, -6.6)
    beam.rotation.z = side * -0.3
    scene.add(beam)
    return beam
  })

  // --- points painted on the floor ---
  const digits = ([1, 2] as const).map((side) => {
    const digit = new Mesh(new PlaneGeometry(5.1, 8.4).rotateX(-Math.PI / 2), new ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      uniforms: { uOld: { value: textTexture('') }, uNew: { value: textTexture('') }, uWipe: { value: 1 }, uColor: { value: WHITE.clone() } },
      vertexShader: FLAT_VERTEX,
      fragmentShader: `uniform sampler2D uOld, uNew; uniform float uWipe; uniform vec3 uColor; varying vec2 vUv;
        void main() { float f = uWipe * 1.3 - 0.15; gl_FragColor = vec4(uColor, mix(texture2D(uNew, vUv).r, texture2D(uOld, vUv).r, smoothstep(f - 0.15, f + 0.15, vUv.x))); ${OUTPUT} }`,
    }))
    digit.position.set((side === 1 ? -1 : 1) * 9.14, 0.03, 0)
    digit.userData.text = ''
    scene.add(digit)
    return digit
  })

  // --- who serves: a ball in the server's place and the box it has to land in ---
  const ball = new Mesh(new SphereGeometry(0.42, 24, 16), new ShaderMaterial({
    uniforms: { uColor: { value: LIME } },
    vertexShader: `varying vec3 vN; void main() { vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; varying vec3 vN; void main() { float l = 0.42 + 0.58 * clamp(dot(vN, normalize(vec3(-0.3, 0.9, 0.5))), 0.0, 1.0); gl_FragColor = vec4(uColor * l, 1.0); ${OUTPUT} }`,
  }))
  ball.position.y = 0.42
  const shadow = new Mesh(new CircleGeometry(1, 24).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    vertexShader: FLAT_VERTEX,
    fragmentShader: `varying vec2 vUv; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.6 * (1.0 - smoothstep(0.1, 1.0, length(vUv - 0.5) * 2.0))); }`,
  }))
  const serve = new Group().add(ball, shadow)
  serve.scale.setScalar(0)
  const serviceBox = new Mesh(new PlaneGeometry(SERVICE - 0.1, SINGLES - 0.1).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    uniforms: { uColor: { value: LIME }, uOpacity: { value: 0 } },
    vertexShader: FLAT_VERTEX,
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
      void main() { vec2 m = min(vUv, 1.0 - vUv) * vec2(${(SERVICE - 0.1).toFixed(2)}, ${(SINGLES - 0.1).toFixed(2)}); float line = 1.0 - smoothstep(0.10, 0.18, min(m.x, m.y)); gl_FragColor = vec4(uColor, uOpacity * max(line, 0.20)); ${OUTPUT} }`,
  }))
  serviceBox.position.y = 0.02
  scene.add(serve, serviceBox)

  // --- loose lines, only for the assembly ---
  const lines = new Group()
  if (options.assembly) {
    const material = new MeshBasicMaterial({ color: 0xdfe3da })
    const line = (x: number, z: number, width: number, depth: number) => {
      const m = new Mesh(new BoxGeometry(width, 0.05, depth), material)
      m.position.set(x, 0.03, z)
      lines.add(m)
    }
    for (const s of [-1, 1]) {
      line(s * (BASELINE - 0.05), 0, 0.1, DOUBLES * 2)
      line(0, s * DOUBLES, BASELINE * 2, 0.07)
      line(0, s * SINGLES, BASELINE * 2, 0.07)
      line(s * SERVICE, 0, 0.07, SINGLES * 2)
    }
    line(0, 0, SERVICE * 2, 0.07)
    lines.visible = false
    scene.add(lines)
  }

  // --- players: they come after the court, in their own file ---
  let actors: Players | null = null
  let paused = false
  let lastFrame = 0
  if (options.onPlayers) {
    import('./players').then(({ createPlayers }) => {
      if (destroyed) return
      actors = createPlayers({
        light: LIGHT, lights: light, output: OUTPUT, camera, small: options.light,
        onPoint: () => { if (state) showScore(state) },
      })
      scene.add(actors.group)
      serve.visible = false // the server has the ball now
      options.onPlayers!()
      if (state?.matchId && state.readable && !flipping) {
        actors.enter(state, doubles)
        fadeIn()
      }
    }).catch((e) => console.error('Court players:', e)) // the scoreboard court works without them
  }
  let doubles = false
  const fadeIn = () => animate('players', 450, (t) => actors?.fade(t))
  const acting = () => !!actors && !paused && !!state?.matchId && !flipping

  // --- drawing on demand: nothing moves, nothing is drawn ---
  interface Tween { id: string; start: number; ms: number; step: (t: number) => void; ease: (t: number) => number; done?: () => void }
  let tweens: Tween[] = []
  let raf = 0
  let onScreen = true
  let frames = 0
  const visible = () => onScreen && !document.hidden
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  // Test builds only: the checks run the animations faster.
  const speed = () => (import.meta.env.VITE_COURT_DEBUG ? (window as any).__courtSpeed ?? 1 : 1)

  function animate(id: string, ms: number, step: (t: number) => void, ease = easeOut, done?: () => void) {
    tweens = tweens.filter((w) => w.id !== id)
    if (reducedMotion.matches || !visible()) {
      step(1)
      done?.()
    } else {
      tweens.push({ id, start: performance.now(), ms: ms * speed(), step, ease, done })
    }
    requestDraw()
  }
  function requestDraw() {
    if (!raf && !destroyed && visible()) raf = requestAnimationFrame(draw)
  }
  function draw(now: number) {
    raf = 0
    // The players do not need every picture the screen can show.
    if (acting()) {
      const wait = 1000 / (tweens.length ? 60 : options.light ? 30 : 60) // more is not seen, and costs battery
      if (now - lastFrame < wait - 3) { raf = requestAnimationFrame(draw); return }
      actors!.update(((now - lastFrame) / 1000) * (1 / speed()))
    }
    lastFrame = now
    for (const tween of [...tweens]) {
      const t = Math.min(1, Math.max(0, (now - tween.start) / tween.ms))
      tween.step(tween.ease(t))
      if (t === 1) {
        tweens = tweens.filter((x) => x !== tween)
        tween.done?.()
      }
    }
    if (!look.equals(lookTarget)) {
      look.lerp(lookTarget, 0.09)
      if (look.distanceTo(lookTarget) < 0.002) look.copy(lookTarget)
      placeCamera()
    }
    renderer.render(scene, camera)
    frames++
    if (tweens.length || !look.equals(lookTarget) || acting()) requestDraw()
  }

  // --- camera: the slab always fits whole ---
  const LABELS_PX = options.light ? 24 : 38 // left free at the bottom for the names, one line on phones
  const look = new Vector2()
  const lookTarget = new Vector2()
  const target = new Vector3()
  let exploded = 0
  let height = 1
  let distance = 60
  let targetY = 0
  function corners() {
    const bottom = -2 - exploded * 8.5
    const top = (options.assembly ? 8.2 : 5) + exploded * 8
    const spread = 1 + exploded * 0.06
    return [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [bottom, z < 0 ? top : 0.2 + exploded * 5].map((y) => new Vector3((x * SLAB_L) / 2 * spread, y, (z * SLAB_W) / 2 * spread))))
  }
  function pose(d: number, y: number) {
    const azimuth = ((-10 + look.x * 5) * Math.PI) / 180
    const elevation = (((options.assembly ? 27 : 31) - look.y * 3) * Math.PI) / 180
    target.set(0, y, 0)
    camera.position.set(Math.sin(azimuth) * Math.cos(elevation) * d, y + Math.sin(elevation) * d, Math.cos(azimuth) * Math.cos(elevation) * d)
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }
  const placeCamera = () => pose(distance, targetY)
  function frameCourt() {
    const points = corners()
    const gap = LABELS_PX / height
    let y = -0.3
    for (let pass = 0; pass < 3; pass++) {
      let near = 20
      let far = 220
      for (let i = 0; i < 18; i++) {
        const d = (near + far) / 2
        pose(d, y)
        const reach = Math.max(...points.map((p) => {
          const q = p.clone().project(camera)
          return Math.max(Math.abs(q.x), Math.abs(q.y - gap) / (1 - gap))
        }))
        if (reach > 0.97) near = d
        else far = d
      }
      distance = far
      pose(far, y)
      const ys = points.map((p) => p.clone().project(camera).y)
      const middle = (Math.max(...ys) + Math.min(...ys)) / 2 - gap
      y += (middle * far * Math.tan((camera.fov * Math.PI) / 360)) / Math.cos(0.5)
    }
    targetY = y
  }
  function resize() {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    height = rect.height
    renderer.setPixelRatio(Math.min(devicePixelRatio, options.light ? 1.5 : 2))
    renderer.setSize(rect.width, rect.height, false)
    camera.aspect = rect.width / rect.height
    camera.updateProjectionMatrix()
    look.set(0, 0)
    frameCourt()
    placeCamera()
    requestDraw()
  }

  // --- what the score changes ---
  let state: CourtState | null = null
  let flipping = false
  let pending: CourtState | null = null
  let shownSurface: Surface | '' = ''
  const goal = { left: 1, right: 1, tintL: WHITE, tintR: WHITE, beams: [0.05, 0.05], beamColor: WHITE }

  /** The half of the player with the break, set or match point lights up; the other one dims. */
  function setLights(ms: number, next: CourtState | null) {
    const pressure = next?.pressure
    const off = !next?.readable
    let [left, right] = off ? [0.6, 0.6] : [1, 1]
    let tint = WHITE
    let beam = off ? 0.02 : 0.06
    if (pressure) {
      const { high, low, color } = {
        BP: { high: 1.22, low: 0.5, color: '#FFE3B8' },
        SP: { high: 1.35, low: 0.34, color: '#FFE3B8' },
        MP: { high: 1.35, low: 0.16, color: '#FFD79A' },
      }[pressure.type]
      ;[left, right] = pressure.side === 1 ? [high, low] : [low, high]
      tint = new Color(color)
      beam = 0.16
    }
    Object.assign(goal, {
      left, right,
      tintL: pressure?.side === 1 ? tint : WHITE,
      tintR: pressure?.side === 2 ? tint : WHITE,
      beams: pressure ? (pressure.side === 1 ? [beam, 0] : [0, beam]) : [beam, beam],
      beamColor: tint,
    })
    const fromLight = light.uLight.value.clone()
    const fromL = light.uTintL.value.clone()
    const fromR = light.uTintR.value.clone()
    const fromBeams = beams.map((b) => b.material.uniforms.uOpacity.value)
    const fromLamp = lampMaterial.color.clone()
    const lamp = new Color(off ? 0x59625d : 0xfffbe8)
    animate('light', ms, (t) => {
      light.uLight.value.set(fromLight.x + (goal.left - fromLight.x) * t, fromLight.y + (goal.right - fromLight.y) * t)
      light.uTintL.value.lerpColors(fromL, goal.tintL, t)
      light.uTintR.value.lerpColors(fromR, goal.tintR, t)
      beams.forEach((b, i) => {
        b.material.uniforms.uOpacity.value = fromBeams[i] + (goal.beams[i] - fromBeams[i]) * t
        b.material.uniforms.uColor.value.copy(goal.beamColor)
      })
      lampMaterial.color.lerpColors(fromLamp, lamp, t)
    })
  }

  function setPoints(next: CourtState | null, ms = 420) {
    digits.forEach((digit, i) => {
      const u = digit.material.uniforms
      const text = next?.points?.[i] ?? ''
      if (text !== digit.userData.text) {
        u.uOld.value.dispose()
        u.uOld.value = u.uNew.value
        u.uNew.value = textTexture(text)
        digit.userData.text = text
        u.uWipe.value = 0
        animate(`points${i}`, ms, (t) => { u.uWipe.value = t })
      }
      const color = next?.pressure?.side === i + 1 ? AMBER : WHITE
      const from = u.uColor.value.clone()
      if (!from.equals(color)) animate(`color${i}`, 300, (t) => u.uColor.value.lerpColors(from, color, t))
    })
  }

  let servePlace = ''
  function setServe(next: CourtState | null) {
    const place = next?.server && next.box ? next.server + next.box : ''
    if (place === servePlace) return
    const before = servePlace
    servePlace = place
    const opacity = serviceBox.material.uniforms.uOpacity
    const show = () => {
      if (!place) return
      const facing = next!.server === 1 ? 1 : -1
      const z = (next!.box === 'deuce' ? 1 : -1) * facing
      serve.position.set(-facing * (BASELINE + 0.95), 0, z * 1.7)
      serviceBox.position.set((facing * SERVICE) / 2, 0.02, (-z * SINGLES) / 2)
      animate('serve', 320, (t) => {
        serve.scale.setScalar(t)
        opacity.value = t
      })
    }
    if (!before) return show()
    // It shrinks and comes back in the new place: a ball that flies would look like a shot, and the feed says nothing about shots.
    const from = opacity.value
    animate('serve', 140, (t) => {
      serve.scale.setScalar(1 - t)
      opacity.value = from * (1 - t)
    }, linear, show)
  }

  function setGround(surface: Surface, map: Texture) {
    shownSurface = surface
    for (const { material } of [floor, edge]) {
      material.uniforms.uMap.value = map
      material.uniforms.uGrey.value = surface === 'unknown' ? 1 : 0
    }
  }

  let changes = 0
  async function changeCourt(next: CourtState) {
    flipping = true
    const change = ++changes
    const map = await surfaceTexture(next.surface).catch(() => null)
    if (destroyed || change !== changes) return
    if (!map) return options.onFail()
    const settle = (ms: number) => {
      flipping = false
      // Whatever arrived meanwhile wins over what was being built.
      const last = pending ?? next
      pending = null
      state = last
      if (last.matchId !== next.matchId || last.surface !== next.surface) return void changeCourt(last)
      setLights(ms, last)
      setPoints(last)
      setServe(last)
      if (actors && last.matchId && last.readable) {
        actors.enter(last, doubles)
        fadeIn()
      }
    }
    if (!floor.material.uniforms.uMap.value) {
      setGround(next.surface, map)
      return settle(700)
    }
    const u = tileMaterial.uniforms
    u.uA.value = floor.material.uniforms.uMap.value
    u.uGreyA.value = floor.material.uniforms.uGrey.value
    u.uB.value = map
    u.uGreyB.value = next.surface === 'unknown' ? 1 : 0
    animate('players', 200, (t) => actors?.fade(1 - t), linear, () => actors?.leave())
    setPoints(null, 90)
    setServe(null)
    setLights(300, null)
    animate('flip', 1500, (t) => {
      const flip = span(t, 0.1, 0.92)
      const inAir = flip > 0 && flip < 1
      u.uFlip.value = flip
      tiles.visible = inAir
      floor.visible = edge.visible = !inAir
      const netHeight = 1 - span(t, 0, 0.14) + span(t, 0.84, 1)
      net.scale.y = Math.max(0.001, netHeight)
      net.visible = netHeight > 0.01
      furniture.position.y = Math.sin(span(t, 0.08, 0.95) * Math.PI) * 3.4
      if (flip === 1) setGround(next.surface, map)
    }, linear, () => settle(450))
  }

  /** At once, without the animations: scrolling back up takes the court apart again. */
  function clearScore() {
    tweens = []
    changes++
    state = pending = null
    flipping = false
    servePlace = ''
    serve.scale.setScalar(0)
    serviceBox.material.uniforms.uOpacity.value = 0
    for (const digit of digits) {
      const u = digit.material.uniforms
      u.uWipe.value = 1
      u.uColor.value.copy(WHITE)
      if (!digit.userData.text) continue
      digit.userData.text = ''
      u.uNew.value.dispose()
      u.uNew.value = textTexture('')
    }
  }

  // --- the home page assembly ---
  let progress = -1
  /** Returns true once the court is complete and can show a match. */
  function assemble(p: number) {
    if (p === progress) return p >= 0.94
    progress = p
    const complete = p >= 0.94
    exploded = 1 - easeInOut(span(p, 0.05, 0.92))
    frameCourt()
    placeCamera()
    asphaltLayer.position.y = -THICKNESS - 0.275 - (1 - easeInOut(span(p, 0.06, 0.26))) * 3.6
    gravelLayer.position.y = -THICKNESS - 1.1 - (1 - easeInOut(span(p, 0, 0.2))) * 7

    const u = tileMaterial.uniforms
    u.uA.value = u.uB.value = bare
    u.uGreyA.value = u.uFlip.value = 0
    u.uPlace.value = span(p, 0.18, 0.5)
    const placed = u.uPlace.value === 1
    tiles.visible = !placed
    floor.visible = edge.visible = placed
    lines.visible = !complete
    lines.children.forEach((line, i) => {
      line.position.y = 0.03 + (1 - easeInOut(span(p, 0.4 + i * 0.012, 0.6 + i * 0.012))) * (5.2 + (i % 3) * 0.5)
    })
    net.position.y = (1 - easeInOut(span(p, 0.55, 0.74))) * 7.2
    furniture.position.y = (1 - easeInOut(span(p, 0.64, 0.82))) * 8.6
    const lamps = easeInOut(span(p, 0.72, 0.9))
    floodlights.position.y = (1 - lamps) * 5

    if (!complete) {
      setGround('hard', bare!)
      shownSurface = ''
      clearScore()
      light.uLight.value.setScalar(0.8)
      light.uTintL.value.copy(WHITE)
      light.uTintR.value.copy(WHITE)
      beams.forEach((b) => { b.material.uniforms.uOpacity.value = 0.05 * lamps })
      lampMaterial.color.set(lamps > 0.95 ? 0xfffbe8 : 0x3a423e)
      net.scale.y = 1
      net.visible = true
    }
    requestDraw()
    return complete
  }

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  const viewObserver = new IntersectionObserver((entries) => {
    onScreen = entries.at(-1)!.isIntersecting // a scroll while loading delivers two at once
    requestDraw()
  })
  viewObserver.observe(canvas)
  const onLost = (event: Event) => {
    event.preventDefault()
    options.onFail()
  }
  canvas.addEventListener('webglcontextlost', onLost)
  document.addEventListener('visibilitychange', requestDraw)
  resize()

  function showScore(next: CourtState) {
    setLights(next.pressure ? 500 : 350, next)
    setPoints(next)
    setServe(next)
  }
  // The painted score follows the ball, but never for longer than this.
  let late: ReturnType<typeof setTimeout> | undefined

  return {
    assemble,
    /** Stops the players where they are. */
    pause(value: boolean) {
      paused = value
      lastFrame = performance.now()
      if (value && state) showScore(state)
      requestDraw()
    },
    show(next: CourtState, point: { winner: Side | null; event: PointEvent } | null = null, isDoubles = false) {
      const before = state
      doubles = isDoubles
      state = next
      if (flipping) {
        pending = next
        return
      }
      if (!before || before.matchId !== next.matchId || before.surface !== next.surface) return void changeCourt(next)
      const readable = next.readable && !!next.matchId
      if (actors && !paused && visible() && readable && before.readable) {
        if (!point) return JSON.stringify(before) === JSON.stringify(next) ? undefined : (actors.next(next, null, 'point'), showScore(next))
        clearTimeout(late)
        late = setTimeout(() => state && !flipping && showScore(state), 1600 * speed())
        return actors.next(next, point.winner, point.event)
      }
      showScore(next)
      if (actors && !readable) actors.leave()
      else if (actors && (point || !before.readable)) { actors.enter(next, doubles); actors.fade(1) }
    },
    /** A game or a set won: the winner's half brightens for a moment. */
    celebrate(side: Side, isSet: boolean) {
      if (flipping) return
      const axis = side === 1 ? 'x' : 'y'
      const peak = isSet ? 1.1 : 0.6
      animate('win', isSet ? 1300 : 800, (t) => {
        light.uLight.value[axis] = goal[side === 1 ? 'left' : 'right'] + peak * Math.sin(t * Math.PI)
      }, linear)
    },
    /** Pointer position over the court, from -1 to 1. */
    lookAt(x: number, y: number) {
      if (reducedMotion.matches) return
      lookTarget.set(x, y)
      requestDraw()
    },
    /** What is drawn right now, read from the scene, to check it against the feed. */
    read() {
      const serving = serve.scale.x > 0.5
      const left = serve.position.x < 0
      return {
        surface: shownSurface,
        points: digits.map((d) => d.userData.text),
        server: serving ? (left ? 1 : 2) : null,
        box: serving ? (serve.position.z > 0 === left ? 'deuce' : 'ad') : null,
        busy: flipping || tweens.length > 0,
        frames,
      }
    },
    /** The current picture. The stills for browsers without WebGL are made with it. */
    snapshot() {
      renderer.render(scene, camera)
      return canvas.toDataURL('image/webp', 0.86)
    },
    actors: () => actors, // for debugging
    destroy() {
      destroyed = true
      clearTimeout(late)
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      viewObserver.disconnect()
      document.removeEventListener('visibilitychange', requestDraw)
      canvas.removeEventListener('webglcontextlost', onLost)
      renderer.dispose()
      renderer.forceContextLoss() // frees every texture and geometry at once
    },
  }
}
export type CourtScene = Awaited<ReturnType<typeof createScene>>

type PropName = 'posts' | 'band' | 'chair' | 'benches' | 'masts' | 'lamps'

/** props.bin: a JSON header, then the meshes as integers (position / 1500, sRGB colour). Written by tools/court/pack.mjs. */
async function loadProps() {
  const response = await fetch(propsUrl)
  if (!response.ok) throw new Error(`props.bin: HTTP ${response.status}`)
  const buffer = await response.arrayBuffer()
  const headerSize = new DataView(buffer).getUint32(0, true)
  const start = 4 + headerSize
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerSize))) as {
    name: PropName; vertices: number; indices: number; position: number; color: number; index: number
  }[]
  return Object.fromEntries(header.map((part) => {
    const geometry = new BufferGeometry()
    const position = Float32Array.from(new Int16Array(buffer, start + part.position, part.vertices * 3), (x) => x / 1500)
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('color', new BufferAttribute(new Uint8Array(buffer, start + part.color, part.vertices * 3), 3, true))
    geometry.setIndex(new BufferAttribute(new Uint16Array(buffer, start + part.index, part.indices), 1))
    return [part.name, geometry]
  })) as unknown as Record<PropName, BufferGeometry>
}

function canvasTexture(size: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d')!)
  return new CanvasTexture(canvas)
}

function textTexture(text: string) {
  const texture = canvasTexture(320, (c) => {
    c.fillStyle = '#000'
    c.fillRect(0, 0, 320, 320)
    if (!text) return
    c.fillStyle = '#fff'
    c.textAlign = 'center'
    let size = 248
    do {
      size -= 8
      c.font = `700 ${size}px Inter, system-ui, sans-serif`
    } while (c.measureText(text).width > 304)
    c.fillText(text, 160, 160 + size * 0.36)
  })
  texture.colorSpace = NoColorSpace
  texture.anisotropy = 4
  return texture
}

function netTexture() {
  const texture = canvasTexture(64, (c) => {
    c.fillStyle = 'rgba(8,14,12,.28)'
    c.fillRect(0, 0, 64, 64)
    c.strokeStyle = 'rgba(6,10,9,.95)'
    c.lineWidth = 9
    c.strokeRect(0, 0, 64, 64)
  })
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(64, 5)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
