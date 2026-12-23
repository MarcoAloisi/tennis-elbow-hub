// Turns what court.py leaves in out/ into the files the site loads:  node tools/court/pack.mjs
// Needs ffmpeg with libwebp. Skips whatever is not in out/.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const OUT = fileURLToPath(new URL('./out/', import.meta.url))
const ASSETS = fileURLToPath(new URL('../../frontend/src/components/court/assets/', import.meta.url))

// name: [width, quality], and a half-size `-s` version for phones where given
const TEXTURES = {
  hard: [2048, 75, 1024, 75],
  'hard-base': [2048, 75, 1024, 75],
  clay: [2048, 75, 1024, 75],
  indoor: [2048, 75, 1024, 75],
  grass: [1536, 31, 1024, 40], // fine blades cost a lot at higher quality and do not show from this distance
  gravel: [512, 60],
  asphalt: [512, 85],
}
for (const [name, [width, quality, smallWidth, smallQuality]] of Object.entries(TEXTURES)) {
  const source = `${OUT}${name}.png`
  if (!existsSync(source)) continue
  const encode = (file, w, q) =>
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', source, '-vf', `scale=${w}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', q, '-compression_level', '6', `${ASSETS}textures/${file}.webp`])
  encode(name, width, quality)
  if (smallWidth) encode(`${name}-s`, smallWidth, smallQuality)
  console.log(name)
}

// props.glb -> props.bin: int16 positions and uint8 colours, half the size of the glb and no GLTFLoader on the page.
if (existsSync(`${OUT}props.glb`)) {
  const glb = readFileSync(`${OUT}props.glb`)
  const jsonSize = glb.readUInt32LE(12)
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonSize))
  const binary = glb.subarray(28 + jsonSize)
  const read = (index) => {
    const accessor = gltf.accessors[index]
    const view = gltf.bufferViews[accessor.bufferView]
    const Type = { 5123: Uint16Array, 5126: Float32Array }[accessor.componentType]
    const length = accessor.count * { SCALAR: 1, VEC3: 3, VEC4: 4 }[accessor.type]
    const start = binary.byteOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
    return new Type(binary.buffer.slice(start, start + length * Type.BYTES_PER_ELEMENT))
  }
  const srgb = (x) => Math.round(255 * Math.min(1, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055))
  const header = []
  const chunks = []
  let size = 0
  const append = (array) => {
    const start = size
    const chunk = Buffer.alloc(Math.ceil(array.byteLength / 4) * 4)
    Buffer.from(array.buffer).copy(chunk)
    chunks.push(chunk)
    size += chunk.length
    return start
  }
  for (const node of gltf.nodes) {
    const { attributes, indices } = gltf.meshes[node.mesh].primitives[0]
    const offset = node.translation ?? [0, 0, 0]
    const position = Int16Array.from(read(attributes.POSITION), (x, i) => Math.round((x + offset[i % 3]) * 1500))
    const rgba = read(attributes.COLOR_0)
    const color = Uint8Array.from({ length: (rgba.length / 4) * 3 }, (_, i) => srgb(rgba[Math.floor(i / 3) * 4 + (i % 3)] * 0.5))
    const index = read(indices)
    header.push({
      name: node.name, vertices: position.length / 3, indices: index.length,
      position: append(position), color: append(color), index: append(index),
    })
  }
  const json = Buffer.from(JSON.stringify(header))
  const paddedJson = Buffer.alloc(Math.ceil(json.length / 4) * 4, ' ')
  json.copy(paddedJson)
  const headerSize = Buffer.alloc(4)
  headerSize.writeUInt32LE(paddedJson.length)
  writeFileSync(`${ASSETS}props.bin`, Buffer.concat([headerSize, paddedJson, ...chunks]))
  console.log('props.bin', header.map((part) => part.name).join())
}
