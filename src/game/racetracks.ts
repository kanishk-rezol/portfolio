import * as THREE from 'three'
import { seeded } from './art'

export type TrackId = 'coastal' | 'neon' | 'canyon'

export interface TrackMeta {
  id: TrackId
  name: string
  subtitle: string
  laps: number
  difficultyTag: string
  accent: string
  sky: number
  fog: number
  fogDensity: number
  ambientSky: number
  ambientGround: number
  sunColor: number
  halfWidth: number
  barrierOffset: number
}

export const TRACKS: Record<TrackId, TrackMeta> = {
  coastal: {
    id: 'coastal',
    name: 'Coastal Harbor GP',
    subtitle: 'Pine-lined waterfront straights into a tight industrial hairpin.',
    laps: 3,
    difficultyTag: 'Balanced · Banked Sweeper',
    accent: '#edac64',
    sky: 0x5d7f96,
    fog: 0x738fa1,
    fogDensity: 0.002,
    ambientSky: 0xc2dbf2,
    ambientGround: 0x455249,
    sunColor: 0xffe4c2,
    halfWidth: 9.0,
    barrierOffset: 12.0,
  },
  neon: {
    id: 'neon',
    name: 'Midnight Neon Expressway',
    subtitle: 'Elevated wet expressway viaducts, glass towers, and fast S-curves.',
    laps: 3,
    difficultyTag: 'High Speed · Overpass',
    accent: '#67eadb',
    sky: 0x060b16,
    fog: 0x081120,
    fogDensity: 0.0024,
    ambientSky: 0x3b5d90,
    ambientGround: 0x101826,
    sunColor: 0x9cdbff,
    halfWidth: 9.4,
    barrierOffset: 12.4,
  },
  canyon: {
    id: 'canyon',
    name: 'Redrock Canyon Switchback',
    subtitle: 'Sandstone cliffside climbs, blind apexes, and desert switchbacks.',
    laps: 3,
    difficultyTag: 'Technical · Elevation',
    accent: '#ff7d52',
    sky: 0xd98b5c,
    fog: 0xcc7f53,
    fogDensity: 0.0021,
    ambientSky: 0xffd7b5,
    ambientGround: 0x6a412d,
    sunColor: 0xffcd8f,
    halfWidth: 8.3,
    barrierOffset: 11.3,
  },
}

const TRACK_POINTS: Record<TrackId, [number, number, number][]> = {
  coastal: [
    [-125, 0, 115],
    [-125, 0, 0],
    [-125, 0, -115],
    [-105, 0, -182],
    [-30, 0, -196],
    [38, 0, -158],
    [76, 0, -104],
    [142, 0, -118],
    [172, 0, -48],
    [156, 0, 72],
    [108, 0, 146],
    [34, 0, 156],
    [-8, 0, 96],
    [-64, 0, 126],
    [-114, 0, 166],
  ],
  neon: [
    [-142, 0, 108],
    [-142, 0, -10],
    [-142, 0, -125],
    [-108, 0, -192],
    [-14, 0, -214],
    [94, 0, -182],
    [164, 4.2, -108],
    [186, 8.2, 0],
    [156, 4.5, 108],
    [96, 0, 174],
    [24, 0, 146],
    [-26, 0, 198],
    [-104, 0, 174],
  ],
  canyon: [
    [-130, 0, 98],
    [-130, 0, -82],
    [-96, 3.2, -162],
    [0, 7.0, -194],
    [96, 8.6, -154],
    [162, 6.8, -74],
    [148, 3.8, 26],
    [84, 1.8, 66],
    [134, 0.8, 142],
    [64, 0, 194],
    [-14, 0, 148],
    [-84, 0, 184],
  ],
}

export interface TrackSample {
  pos: THREE.Vector3
  tangent: THREE.Vector3
  right: THREE.Vector3
  up: THREE.Vector3
  dist: number
  curvature: number
}

export interface TrackProjection {
  index: number
  s: number
  lateral: number
  groundY: number
  pos: THREE.Vector3
  tangent: THREE.Vector3
  right: THREE.Vector3
  up: THREE.Vector3
  curvature: number
}

export interface BuiltTrack {
  meta: TrackMeta
  samples: TrackSample[]
  totalLength: number
  skyTexture: THREE.Texture
  minimapPath: string
  projectToMinimap: (x: number, z: number) => { x: number; y: number }
  project: (x: number, z: number, hintIndex?: number) => TrackProjection
  sampleAtDistance: (s: number) => TrackProjection
  dispose: () => void
}

const UP = new THREE.Vector3(0, 1, 0)

function createSkyPanorama(id: TrackId): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 512
  const ctx = c.getContext('2d')!
  const rand = seeded(id === 'neon' ? 111 : id === 'canyon' ? 222 : 333)

  const grad = ctx.createLinearGradient(0, 0, 0, 512)
  if (id === 'neon') {
    grad.addColorStop(0, '#03060f')
    grad.addColorStop(0.42, '#081226')
    grad.addColorStop(0.54, '#133146')
    grad.addColorStop(0.65, '#0b1322')
    grad.addColorStop(1, '#05080f')
  } else if (id === 'canyon') {
    grad.addColorStop(0, '#3e5375')
    grad.addColorStop(0.32, '#9a6b63')
    grad.addColorStop(0.5, '#f4ac6f')
    grad.addColorStop(0.56, '#df8a54')
    grad.addColorStop(1, '#543322')
  } else {
    grad.addColorStop(0, '#274762')
    grad.addColorStop(0.34, '#56809c')
    grad.addColorStop(0.51, '#c3d6e2')
    grad.addColorStop(0.58, '#6e8997')
    grad.addColorStop(1, '#263942')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 1024, 512)

  const sunX = id === 'canyon' ? 760 : id === 'coastal' ? 240 : 620
  const sunY = id === 'neon' ? 140 : 212
  const sunRad = id === 'canyon' ? 140 : 112
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, sunRad)
  if (id === 'neon') {
    sunGrad.addColorStop(0, 'rgba(180, 235, 255, 0.9)')
    sunGrad.addColorStop(0.25, 'rgba(80, 175, 235, 0.35)')
    sunGrad.addColorStop(1, 'rgba(10, 25, 45, 0)')
  } else {
    sunGrad.addColorStop(0, 'rgba(255, 248, 226, 0.98)')
    sunGrad.addColorStop(0.2, 'rgba(255, 214, 150, 0.55)')
    sunGrad.addColorStop(1, 'rgba(255, 190, 120, 0)')
  }
  ctx.fillStyle = sunGrad
  ctx.fillRect(sunX - sunRad, sunY - sunRad, sunRad * 2, sunRad * 2)

  if (id === 'neon') {
    ctx.fillStyle = 'rgba(220, 245, 255, 0.68)'
    for (let i = 0; i < 240; i++) {
      ctx.fillRect(rand() * 1024, rand() * 220, 1.5, 1.5)
    }
    ctx.fillStyle = 'rgba(55, 215, 200, 0.14)'
    for (let i = 0; i < 42; i++) {
      const w = 12 + rand() * 28
      const h = 14 + rand() * 48
      ctx.fillRect(rand() * 1024, 260 - h, w, h)
    }
  } else {
    for (let i = 0; i < 48; i++) {
      const cx = rand() * 1024
      const cy = 65 + rand() * 145
      const rx = 45 + rand() * 105
      const ry = 10 + rand() * 22
      const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx)
      cg.addColorStop(0, id === 'canyon' ? 'rgba(255, 224, 192, 0.25)' : 'rgba(245, 250, 255, 0.3)')
      cg.addColorStop(1, 'rgba(255, 255, 255, 0)')
      ctx.fillStyle = cg
      ctx.save()
      ctx.translate(cx, cy)
      ctx.scale(1, ry / rx)
      ctx.beginPath()
      ctx.arc(0, 0, rx, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.mapping = THREE.EquirectangularReflectionMapping
  return tex
}

function createAsphaltMaps(id: TrackId) {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const ctx = c.getContext('2d')!

  const rCanvas = document.createElement('canvas')
  rCanvas.width = 512
  rCanvas.height = 512
  const rCtx = rCanvas.getContext('2d')!

  const rand = seeded(id === 'neon' ? 911 : id === 'canyon' ? 404 : 707)

  ctx.fillStyle = id === 'neon' ? '#131923' : id === 'canyon' ? '#2c2724' : '#252b31'
  ctx.fillRect(0, 0, 512, 512)

  rCtx.fillStyle = id === 'neon' ? '#464646' : '#c0c0c0'
  rCtx.fillRect(0, 0, 512, 512)

  const img = ctx.getImageData(0, 0, 512, 512)
  const rImg = rCtx.getImageData(0, 0, 512, 512)
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const idx = (y * 512 + x) * 4
      const fine = (rand() - 0.5) * 32
      const coarse = Math.sin(x * 0.055 + Math.cos(y * 0.045) * 1.8) * 7
      const delta = fine + coarse
      img.data[idx] = THREE.MathUtils.clamp(img.data[idx] + delta, 0, 255)
      img.data[idx + 1] = THREE.MathUtils.clamp(img.data[idx + 1] + delta, 0, 255)
      img.data[idx + 2] = THREE.MathUtils.clamp(img.data[idx + 2] + delta, 0, 255)

      const rVal = THREE.MathUtils.clamp(rImg.data[idx] + fine * 1.6 - coarse * 2, 26, 242)
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rVal
    }
  }
  ctx.putImageData(img, 0, 0)
  rCtx.putImageData(rImg, 0, 0)

  // Realistic rubbered tire grooves along both racing lanes
  const leftLane = ctx.createLinearGradient(72, 0, 212, 0)
  leftLane.addColorStop(0, 'rgba(8, 10, 14, 0)')
  leftLane.addColorStop(0.5, id === 'neon' ? 'rgba(3, 6, 12, 0.52)' : 'rgba(8, 10, 13, 0.34)')
  leftLane.addColorStop(1, 'rgba(8, 10, 14, 0)')
  ctx.fillStyle = leftLane
  ctx.fillRect(72, 0, 140, 512)

  const rightLane = ctx.createLinearGradient(300, 0, 440, 0)
  rightLane.addColorStop(0, 'rgba(8, 10, 14, 0)')
  rightLane.addColorStop(0.5, id === 'neon' ? 'rgba(3, 6, 12, 0.52)' : 'rgba(8, 10, 13, 0.34)')
  rightLane.addColorStop(1, 'rgba(8, 10, 14, 0)')
  ctx.fillStyle = rightLane
  ctx.fillRect(300, 0, 140, 512)

  // Lower roughness inside worn tire grooves
  rCtx.fillStyle = id === 'neon' ? 'rgba(22, 22, 22, 0.72)' : 'rgba(92, 92, 92, 0.58)'
  rCtx.fillRect(108, 0, 68, 512)
  rCtx.fillRect(336, 0, 68, 512)

  // Crisp double-coated white / neon shoulder lines
  ctx.fillStyle = id === 'neon' ? '#4cf2df' : '#eff3f5'
  ctx.fillRect(14, 0, 11, 512)
  ctx.fillRect(487, 0, 11, 512)

  // Center highway / circuit dashed markings (clean proportions per 8m tile)
  ctx.fillStyle = id === 'neon' ? 'rgba(103, 234, 219, 0.65)' : 'rgba(244, 226, 166, 0.7)'
  for (let y = 24; y < 512; y += 128) {
    ctx.fillRect(252, y, 8, 68)
  }

  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.anisotropy = 8

  const roughnessMap = new THREE.CanvasTexture(rCanvas)
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping
  roughnessMap.anisotropy = 8

  return { map, roughnessMap }
}

function createShoulderTexture(id: TrackId): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  const rand = seeded(id === 'neon' ? 501 : id === 'canyon' ? 502 : 503)
  ctx.fillStyle = id === 'neon' ? '#121c2c' : id === 'canyon' ? '#9e5c3b' : '#4a5753'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 4000; i++) {
    const shade = Math.floor((rand() - 0.5) * 32)
    ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade * 0.004})` : `rgba(0,0,0,${-shade * 0.004})`
    ctx.fillRect(rand() * 256, rand() * 256, 2, 2)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  return tex
}

function createBarrierTexture(id: TrackId): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const ctx = c.getContext('2d')!

  // Galvanized corrugated W-beam steel base
  const g = ctx.createLinearGradient(0, 0, 0, 128)
  if (id === 'neon') {
    g.addColorStop(0, '#2b425c')
    g.addColorStop(0.28, '#1a2a3f')
    g.addColorStop(0.5, '#3b5675')
    g.addColorStop(0.75, '#172536')
    g.addColorStop(1, '#101925')
  } else if (id === 'canyon') {
    g.addColorStop(0, '#a4a09a')
    g.addColorStop(0.3, '#6e6862')
    g.addColorStop(0.52, '#bbb6af')
    g.addColorStop(0.76, '#655f59')
    g.addColorStop(1, '#453e38')
  } else {
    g.addColorStop(0, '#b5c0c8')
    g.addColorStop(0.3, '#7b8790')
    g.addColorStop(0.52, '#ccd6dd')
    g.addColorStop(0.76, '#6e7982')
    g.addColorStop(1, '#4c545b')
  }
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 128)

  // Horizontal steel W-beam ribs
  ctx.fillStyle = 'rgba(0,0,0,0.28)'
  ctx.fillRect(0, 44, 256, 6)
  ctx.fillRect(0, 82, 256, 6)

  // Safety chevron reflector strip along the upper rail
  const stripeA = id === 'neon' ? '#67eadb' : id === 'canyon' ? '#ff7d52' : '#e64234'
  const stripeB = id === 'neon' ? '#0e1826' : '#f2f5f6'
  for (let x = 0; x < 256; x += 64) {
    ctx.fillStyle = x % 128 === 0 ? stripeA : stripeB
    ctx.fillRect(x, 12, 64, 18)
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  return tex
}

function createCheckeredTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 64
  const ctx = c.getContext('2d')!
  const cols = 16
  const rows = 4
  const cw = c.width / cols
  const ch = c.height / rows
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#f4f7f6' : '#15191d'
      ctx.fillRect(col * cw, r * ch, cw, ch)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function createKerbTexture(id: TrackId): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const ctx = c.getContext('2d')!
  const colorA = id === 'neon' ? '#0d1a24' : id === 'canyon' ? '#f2a44c' : '#d84539'
  const colorB = id === 'neon' ? '#67eadb' : '#f1f3f0'
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB
    ctx.fillRect(0, i * 64, 64, 64)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

function createBuildingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  const ctx = c.getContext('2d')!
  const rand = seeded(777)
  ctx.fillStyle = '#08101c'
  ctx.fillRect(0, 0, 256, 512)

  // Architectural vertical mullion lines
  ctx.fillStyle = '#0d1829'
  for (let x = 0; x < 256; x += 20) {
    ctx.fillRect(x, 0, 3, 512)
  }

  for (let y = 14; y < 498; y += 16) {
    for (let x = 8; x < 246; x += 20) {
      if (rand() > 0.34) {
        ctx.fillStyle =
          rand() > 0.84
            ? 'rgba(103, 234, 219, 0.9)'
            : rand() > 0.48
              ? 'rgba(255, 206, 130, 0.78)'
              : 'rgba(130, 195, 255, 0.65)'
        ctx.fillRect(x, y, 11, 9)
      }
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createRockStrataTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const ctx = c.getContext('2d')!
  const rand = seeded(616)
  const tones = ['#8b4128', '#a65336', '#72331f', '#bd6b46', '#94482d']
  let y = 0
  while (y < 256) {
    const h = 8 + Math.floor(rand() * 20)
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)]
    ctx.fillRect(0, y, 128, h)
    ctx.fillStyle = 'rgba(28, 12, 6, 0.18)'
    ctx.fillRect(0, y, 128, 2)
    y += h
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

function createDistanceSignTexture(label: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 64
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#151c22'
  ctx.fillRect(0, 0, 128, 64)
  ctx.strokeStyle = accent
  ctx.lineWidth = 4
  ctx.strokeRect(3, 3, 122, 58)
  ctx.fillStyle = '#f5f8f8'
  ctx.font = 'bold 34px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, 64, 34)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function createChevronTexture(pointRight: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 64
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#171a1e'
  ctx.fillRect(0, 0, 128, 64)
  ctx.strokeStyle = '#fbbf24'
  ctx.lineWidth = 10
  ctx.lineCap = 'square'
  for (const cx of [38, 74, 108]) {
    ctx.beginPath()
    if (pointRight) {
      ctx.moveTo(cx - 18, 12)
      ctx.lineTo(cx, 32)
      ctx.lineTo(cx - 18, 52)
    } else {
      ctx.moveTo(cx + 2, 12)
      ctx.lineTo(cx - 16, 32)
      ctx.lineTo(cx + 2, 52)
    }
    ctx.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function buildRibbonGeometry(
  samples: TrackSample[],
  offsetLeft: number,
  offsetRight: number,
  yOffset: number,
  uRepeatPerMeter: number,
): THREE.BufferGeometry {
  const count = samples.length
  const positions = new Float32Array((count + 1) * 2 * 3)
  const normals = new Float32Array((count + 1) * 2 * 3)
  const uvs = new Float32Array((count + 1) * 2 * 2)
  const indices: number[] = []
  const totalLen = samples[count - 1].dist + samples[count - 1].pos.distanceTo(samples[0].pos)

  for (let i = 0; i <= count; i++) {
    const s = samples[i % count]
    const d = i === count ? totalLen : s.dist
    const pL = s.pos.clone().addScaledVector(s.right, offsetLeft).addScaledVector(s.up, yOffset)
    const pR = s.pos.clone().addScaledVector(s.right, offsetRight).addScaledVector(s.up, yOffset)

    const vi = i * 2
    positions[vi * 3] = pL.x
    positions[vi * 3 + 1] = pL.y
    positions[vi * 3 + 2] = pL.z
    positions[(vi + 1) * 3] = pR.x
    positions[(vi + 1) * 3 + 1] = pR.y
    positions[(vi + 1) * 3 + 2] = pR.z

    normals[vi * 3] = s.up.x
    normals[vi * 3 + 1] = s.up.y
    normals[vi * 3 + 2] = s.up.z
    normals[(vi + 1) * 3] = s.up.x
    normals[(vi + 1) * 3 + 1] = s.up.y
    normals[(vi + 1) * 3 + 2] = s.up.z

    uvs[vi * 2] = 0
    uvs[vi * 2 + 1] = d * uRepeatPerMeter
    uvs[(vi + 1) * 2] = 1
    uvs[(vi + 1) * 2 + 1] = d * uRepeatPerMeter

    if (i < count) {
      const a = vi
      const b = vi + 1
      const c = vi + 2
      const e = vi + 3
      indices.push(a, b, c, b, e, c)
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function buildRoadbedSkirtGeometry(
  samples: TrackSample[],
  offsetLeft: number,
  offsetRight: number,
  floorY: number,
): THREE.BufferGeometry {
  const count = samples.length
  const positions: number[] = []
  const indices: number[] = []

  // Embankment side skirts + underside deck on both outer edges so elevated tracks never float
  for (let side = 0; side < 2; side++) {
    const edgeOffset = side === 0 ? offsetLeft : offsetRight
    const slopeOut = side === 0 ? -1.4 : 1.4
    const baseVertex = positions.length / 3

    for (let i = 0; i <= count; i++) {
      const s = samples[i % count]
      const top = s.pos.clone().addScaledVector(s.right, edgeOffset)
      const bottom = s.pos.clone().addScaledVector(s.right, edgeOffset + slopeOut)
      bottom.y = Math.min(floorY, top.y - 1.0)
      positions.push(top.x, top.y, top.z, bottom.x, bottom.y, bottom.z)

      if (i < count) {
        const a = baseVertex + i * 2
        const b = a + 1
        const c = a + 2
        const d = a + 3
        if (side === 0) indices.push(a, b, c, b, d, c)
        else indices.push(a, c, b, b, c, d)
      }
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function buildBarrierGeometry(
  samples: TrackSample[],
  offset: number,
  height: number,
  thickness: number,
): THREE.BufferGeometry {
  const count = samples.length
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const inner = offset - Math.sign(offset) * (thickness * 0.5)
  const outer = offset + Math.sign(offset) * (thickness * 0.5)
  const totalLen = samples[count - 1].dist + samples[count - 1].pos.distanceTo(samples[0].pos)

  for (let i = 0; i <= count; i++) {
    const s = samples[i % count]
    const d = i === count ? totalLen : s.dist
    const u = d * 0.18
    const pInB = s.pos.clone().addScaledVector(s.right, inner)
    const pInT = pInB.clone().addScaledVector(s.up, height)
    const pOutT = s.pos.clone().addScaledVector(s.right, outer).addScaledVector(s.up, height)
    const pOutB = s.pos.clone().addScaledVector(s.right, outer)
    positions.push(
      pInB.x, pInB.y, pInB.z,
      pInT.x, pInT.y, pInT.z,
      pOutT.x, pOutT.y, pOutT.z,
      pOutB.x, pOutB.y, pOutB.z,
    )
    uvs.push(u, 0, u, 1, u, 0.9, u, 0)

    if (i < count) {
      const base = i * 4
      const next = (i + 1) * 4
      for (let face = 0; face < 3; face++) {
        const a = base + face
        const b = base + face + 1
        const c = next + face
        const dIdx = next + face + 1
        indices.push(a, b, c, b, dIdx, c)
      }
    }
  }

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function makeRockyGeometry(seedVal: number): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1, 1)
  const pos = geo.attributes.position
  const rand = seeded(seedVal)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const scaleXZ = (y < 0 ? 1.25 : 0.72) * (0.82 + rand() * 0.36)
    const scaleY = 0.85 + rand() * 0.35
    pos.setXYZ(i, x * scaleXZ, y * scaleY, z * scaleXZ)
  }
  geo.computeVertexNormals()
  return geo
}

export function buildTrack(id: TrackId, scene: THREE.Scene): BuiltTrack {
  const meta = TRACKS[id]
  const controlPoints = TRACK_POINTS[id].map(([x, y, z]) => new THREE.Vector3(x, y, z))
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'centripetal', 0.45)

  const N = 540
  const rawPoints = curve.getSpacedPoints(N)
  rawPoints.pop()

  // Pass 1: positions, flat frames, signed curvature
  const rawCurvatures: number[] = []
  const rawDistances: number[] = []
  let dist = 0
  for (let i = 0; i < N; i++) {
    const pos = rawPoints[i]
    const prev = rawPoints[(i - 1 + N) % N]
    const next = rawPoints[(i + 1) % N]
    if (i > 0) dist += pos.distanceTo(prev)
    rawDistances.push(dist)

    const tPrev = pos.clone().sub(prev).setY(0).normalize()
    const tNext = next.clone().sub(pos).setY(0).normalize()
    const crossY = tPrev.x * tNext.z - tPrev.z * tNext.x
    const dot = THREE.MathUtils.clamp(tPrev.dot(tNext), -1, 1)
    const dAngle = Math.atan2(crossY, dot)
    const segLen = Math.max(0.5, next.distanceTo(prev) * 0.5)
    rawCurvatures.push(dAngle / segLen)
  }
  const totalLength = dist + rawPoints[N - 1].distanceTo(rawPoints[0])

  // Pass 2: smooth curvature & compute subtle corner banking
  const samples: TrackSample[] = []
  for (let i = 0; i < N; i++) {
    const pos = rawPoints[i]
    const prev = rawPoints[(i - 1 + N) % N]
    const next = rawPoints[(i + 1) % N]

    let smoothCurv = 0
    for (let k = -5; k <= 5; k++) {
      smoothCurv += rawCurvatures[(i + k + N) % N]
    }
    smoothCurv /= 11

    const tangent = next.clone().sub(prev).normalize()
    const flatRight = new THREE.Vector3().crossVectors(tangent, UP).normalize()
    const flatUp = new THREE.Vector3().crossVectors(flatRight, tangent).normalize()

    const bankAngle = THREE.MathUtils.clamp(smoothCurv * 2.8, -0.115, 0.115)
    const right = flatRight.clone().applyAxisAngle(tangent, bankAngle).normalize()
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize()

    samples.push({
      pos,
      tangent,
      right,
      up: flatUp.clone().lerp(up, 1).normalize(),
      dist: rawDistances[i],
      curvature: rawCurvatures[i],
    })
  }

  const disposables: { dispose: () => void }[] = []
  const group = new THREE.Group()
  scene.add(group)

  const skyTexture = createSkyPanorama(id)
  disposables.push(skyTexture)

  // Ground plane
  const groundMat = new THREE.MeshStandardMaterial({
    color: id === 'neon' ? 0x070d18 : id === 'canyon' ? 0x9b5739 : 0x354d3b,
    roughness: id === 'neon' ? 0.48 : 0.95,
    metalness: id === 'neon' ? 0.35 : 0.04,
  })
  const groundGeo = new THREE.PlaneGeometry(1400, 1400)
  const ground = new THREE.Mesh(groundGeo, groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.2
  ground.receiveShadow = true
  group.add(ground)
  disposables.push(groundGeo, groundMat)

  if (id === 'coastal') {
    const waterGeo = new THREE.PlaneGeometry(1600, 1600)
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x1b4d63,
      roughness: 0.15,
      metalness: 0.72,
    })
    const water = new THREE.Mesh(waterGeo, waterMat)
    water.rotation.x = -Math.PI / 2
    water.position.set(-939, -0.08, 0)
    group.add(water)
    disposables.push(waterGeo, waterMat)
  }

  // Track shoulder apron + solid roadbed embankment skirts
  const shoulderTex = createShoulderTexture(id)
  const shoulderGeo = buildRibbonGeometry(samples, -meta.barrierOffset, meta.barrierOffset, 0.01, 0.12)
  const shoulderMat = new THREE.MeshStandardMaterial({
    map: shoulderTex,
    roughness: 0.92,
  })
  const shoulder = new THREE.Mesh(shoulderGeo, shoulderMat)
  shoulder.receiveShadow = true
  group.add(shoulder)
  disposables.push(shoulderTex, shoulderGeo, shoulderMat)

  const skirtGeo = buildRoadbedSkirtGeometry(samples, -meta.barrierOffset, meta.barrierOffset, -0.25)
  const skirtMat = new THREE.MeshStandardMaterial({
    color: id === 'neon' ? 0x1b2636 : id === 'canyon' ? 0x86472f : 0x3b4840,
    roughness: id === 'neon' ? 0.65 : 0.9,
    metalness: id === 'neon' ? 0.25 : 0.05,
  })
  group.add(new THREE.Mesh(skirtGeo, skirtMat))
  disposables.push(skirtGeo, skirtMat)

  // Support piers beneath elevated sections of neon & canyon
  if (id !== 'coastal') {
    const pierTransforms: THREE.Matrix4[] = []
    const dummy = new THREE.Object3D()
    for (let i = 0; i < N; i += 10) {
      const s = samples[i]
      if (s.pos.y < 0.75) continue
      const h = s.pos.y + 0.4
      for (const offset of [-meta.halfWidth + 1.2, meta.halfWidth - 1.2]) {
        const p = s.pos.clone().addScaledVector(s.right, offset)
        dummy.position.set(p.x, h * 0.5 - 0.35, p.z)
        dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0)
        dummy.scale.set(1.2, h, 1.8)
        dummy.updateMatrix()
        pierTransforms.push(dummy.matrix.clone())
      }
    }
    if (pierTransforms.length > 0) {
      const pierGeo = new THREE.BoxGeometry(1, 1, 1)
      const pierMat = new THREE.MeshStandardMaterial({
        color: id === 'neon' ? 0x1f2d40 : 0x764532,
        roughness: 0.78,
      })
      const inst = new THREE.InstancedMesh(pierGeo, pierMat, pierTransforms.length)
      pierTransforms.forEach((m, idx) => inst.setMatrixAt(idx, m))
      inst.instanceMatrix.needsUpdate = true
      group.add(inst)
      disposables.push(pierGeo, pierMat)
    }
  }

  // Main PBR asphalt ribbon (8m repeating crisp scale)
  const asphaltMaps = createAsphaltMaps(id)
  const roadGeo = buildRibbonGeometry(samples, -meta.halfWidth, meta.halfWidth, 0.04, 0.125)
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltMaps.map,
    roughnessMap: asphaltMaps.roughnessMap,
    bumpMap: asphaltMaps.roughnessMap,
    bumpScale: 0.03,
    roughness: id === 'neon' ? 0.52 : 0.86,
    metalness: id === 'neon' ? 0.35 : 0.1,
  })
  const road = new THREE.Mesh(roadGeo, roadMat)
  road.receiveShadow = true
  group.add(road)
  disposables.push(asphaltMaps.map, asphaltMaps.roughnessMap, roadGeo, roadMat)

  // Rumble kerbs
  const kerbTex = createKerbTexture(id)
  const kerbMat = new THREE.MeshStandardMaterial({
    map: kerbTex,
    roughness: 0.7,
    emissive: id === 'neon' ? new THREE.Color(0x165a54) : new THREE.Color(0x000000),
  })
  const leftKerbGeo = buildRibbonGeometry(samples, -meta.halfWidth - 1.15, -meta.halfWidth, 0.06, 0.25)
  const rightKerbGeo = buildRibbonGeometry(samples, meta.halfWidth, meta.halfWidth + 1.15, 0.06, 0.25)
  const leftKerb = new THREE.Mesh(leftKerbGeo, kerbMat)
  const rightKerb = new THREE.Mesh(rightKerbGeo, kerbMat)
  leftKerb.receiveShadow = true
  rightKerb.receiveShadow = true
  group.add(leftKerb, rightKerb)
  disposables.push(kerbTex, leftKerbGeo, rightKerbGeo, kerbMat)

  // Textured Armco metallic guardrails + instanced vertical steel I-posts
  const barrierTex = createBarrierTexture(id)
  const wallMat = new THREE.MeshStandardMaterial({
    map: barrierTex,
    roughness: 0.42,
    metalness: 0.65,
  })
  const leftWallGeo = buildBarrierGeometry(samples, -meta.barrierOffset, 0.96, 0.42)
  const rightWallGeo = buildBarrierGeometry(samples, meta.barrierOffset, 0.96, 0.42)
  group.add(new THREE.Mesh(leftWallGeo, wallMat), new THREE.Mesh(rightWallGeo, wallMat))
  disposables.push(barrierTex, leftWallGeo, rightWallGeo, wallMat)

  const postMatrices: THREE.Matrix4[] = []
  const postDummy = new THREE.Object3D()
  for (let i = 0; i < N; i += 3) {
    const s = samples[i]
    for (const side of [-1, 1]) {
      const p = s.pos.clone().addScaledVector(s.right, side * (meta.barrierOffset + 0.26))
      postDummy.position.copy(p).addScaledVector(s.up, 0.52)
      postDummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0)
      postDummy.updateMatrix()
      postMatrices.push(postDummy.matrix.clone())
    }
  }
  const guardrailPostGeo = new THREE.BoxGeometry(0.14, 1.1, 0.14)
  const guardrailPostMat = new THREE.MeshStandardMaterial({
    color: id === 'neon' ? 0x26384d : 0x566068,
    metalness: 0.72,
    roughness: 0.35,
  })
  const postInst = new THREE.InstancedMesh(guardrailPostGeo, guardrailPostMat, postMatrices.length)
  postMatrices.forEach((m, idx) => postInst.setMatrixAt(idx, m))
  postInst.instanceMatrix.needsUpdate = true
  group.add(postInst)
  disposables.push(guardrailPostGeo, guardrailPostMat)

  // Start / Finish line, 6-car starting grid brackets & overhead gantry arch
  const start = samples[0]
  const checkerTex = createCheckeredTexture()
  const checkerGeo = new THREE.PlaneGeometry(meta.halfWidth * 2, 3.8)
  const checkerMat = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.68 })
  const checker = new THREE.Mesh(checkerGeo, checkerMat)
  checker.position.copy(start.pos).addScaledVector(start.up, 0.06)
  const basis = new THREE.Matrix4().makeBasis(start.right, start.up, start.tangent.clone().negate())
  checker.quaternion.setFromRotationMatrix(basis)
  checker.rotateX(-Math.PI / 2)
  group.add(checker)
  disposables.push(checkerTex, checkerGeo, checkerMat)

  // Painted starting grid brackets
  const gridLineMat = new THREE.MeshBasicMaterial({ color: 0xf4f7f8, transparent: true, opacity: 0.85 })
  const barGeo = new THREE.PlaneGeometry(2.4, 0.22)
  const sideGeo = new THREE.PlaneGeometry(0.22, 1.5)
  disposables.push(gridLineMat, barGeo, sideGeo)
  const gridFlip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)
  for (let slot = 0; slot < 6; slot++) {
    const backIdx = Math.max(0, Math.round(N - ((8 + slot * 5.2) / totalLength) * N)) % N
    const s = samples[backIdx]
    const lat = slot % 2 === 0 ? -3.1 : 3.1
    const boxPos = s.pos.clone().addScaledVector(s.right, lat).addScaledVector(s.up, 0.055)
    const bMat = new THREE.Matrix4().makeBasis(s.right, s.up, s.tangent.clone().negate())
    const flatQuat = new THREE.Quaternion().setFromRotationMatrix(bMat).multiply(gridFlip)
    const frontBar = new THREE.Mesh(barGeo, gridLineMat)
    frontBar.position.copy(boxPos).addScaledVector(s.tangent, 1.9)
    frontBar.quaternion.copy(flatQuat)
    const leftBar = new THREE.Mesh(sideGeo, gridLineMat)
    leftBar.position.copy(boxPos).addScaledVector(s.right, -1.1).addScaledVector(s.tangent, 1.2)
    leftBar.quaternion.copy(flatQuat)
    const rightBar = new THREE.Mesh(sideGeo, gridLineMat)
    rightBar.position.copy(boxPos).addScaledVector(s.right, 1.1).addScaledVector(s.tangent, 1.2)
    rightBar.quaternion.copy(flatQuat)
    group.add(frontBar, leftBar, rightBar)
  }

  const gantryGroup = new THREE.Group()
  gantryGroup.position.copy(start.pos)
  gantryGroup.quaternion.setFromRotationMatrix(basis)
  const pillarGeo = new THREE.BoxGeometry(0.95, 8.2, 1.2)
  const beamGeo = new THREE.BoxGeometry(meta.halfWidth * 2 + 4.6, 1.5, 1.4)
  const gantryMat = new THREE.MeshStandardMaterial({ color: 0x1c252b, metalness: 0.72, roughness: 0.35 })
  const bannerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(meta.accent),
    emissive: new THREE.Color(meta.accent),
    emissiveIntensity: 1.4,
  })
  const leftPillar = new THREE.Mesh(pillarGeo, gantryMat)
  leftPillar.position.set(-meta.halfWidth - 1.6, 4.1, 0)
  const rightPillar = new THREE.Mesh(pillarGeo, gantryMat)
  rightPillar.position.set(meta.halfWidth + 1.6, 4.1, 0)
  const topBeam = new THREE.Mesh(beamGeo, gantryMat)
  topBeam.position.set(0, 7.6, 0)
  const lightStripGeo = new THREE.BoxGeometry(meta.halfWidth * 1.82, 0.38, 1.5)
  const lightStrip = new THREE.Mesh(lightStripGeo, bannerMat)
  lightStrip.position.set(0, 7.6, 0)
  gantryGroup.add(leftPillar, rightPillar, topBeam, lightStrip)
  group.add(gantryGroup)
  disposables.push(pillarGeo, beamGeo, gantryMat, bannerMat, lightStripGeo)

  // Spectator Grandstand along Start/Finish straight (inland east side)
  const standS = samples[Math.round(N * 0.96)]
  const standBasePos = standS.pos.clone().addScaledVector(standS.right, meta.barrierOffset + 10.5)
  const standGroup = new THREE.Group()
  standGroup.position.copy(standBasePos)
  standGroup.rotation.y = Math.atan2(-standS.tangent.x, -standS.tangent.z)
  const standMat = new THREE.MeshStandardMaterial({ color: 0x222c34, roughness: 0.7, metalness: 0.35 })
  const canopyMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(meta.accent), roughness: 0.45 })
  const tierGeo = new THREE.BoxGeometry(2.6, 1.2, 34)
  const roofGeo = new THREE.BoxGeometry(7.2, 0.35, 35)
  const standColGeo = new THREE.BoxGeometry(0.45, 7.2, 0.45)
  disposables.push(standMat, canopyMat, tierGeo, roofGeo, standColGeo)
  for (let t = 0; t < 3; t++) {
    const tier = new THREE.Mesh(tierGeo, standMat)
    tier.position.set(t * 2.1, 0.6 + t * 1.2, 0)
    tier.castShadow = true
    standGroup.add(tier)
  }
  const canopy = new THREE.Mesh(roofGeo, canopyMat)
  canopy.position.set(2.2, 7.2, 0)
  canopy.rotation.z = -0.14
  standGroup.add(canopy)
  for (const zOff of [-15, 0, 15]) {
    const col = new THREE.Mesh(standColGeo, gantryMat)
    col.position.set(5.2, 3.6, zOff)
    standGroup.add(col)
  }
  group.add(standGroup)

  // Braking distance boards ("100m" / "50m") & corner chevron signs
  const signGeo = new THREE.PlaneGeometry(2.6, 1.3)
  const chevronGeo = new THREE.PlaneGeometry(2.2, 1.1)
  const postGeo = new THREE.BoxGeometry(0.14, 2.2, 0.14)
  const tex100 = createDistanceSignTexture('100m', meta.accent)
  const tex50 = createDistanceSignTexture('50m', '#ff5338')
  const texChevRight = createChevronTexture(true)
  const texChevLeft = createChevronTexture(false)
  const mat100 = new THREE.MeshStandardMaterial({ map: tex100, roughness: 0.6 })
  const mat50 = new THREE.MeshStandardMaterial({ map: tex50, roughness: 0.6 })
  const matChevRight = new THREE.MeshStandardMaterial({
    map: texChevRight,
    emissiveMap: texChevRight,
    emissive: 0xffffff,
    emissiveIntensity: 0.45,
  })
  const matChevLeft = new THREE.MeshStandardMaterial({
    map: texChevLeft,
    emissiveMap: texChevLeft,
    emissive: 0xffffff,
    emissiveIntensity: 0.45,
  })
  disposables.push(
    signGeo,
    chevronGeo,
    postGeo,
    tex100,
    tex50,
    texChevRight,
    texChevLeft,
    mat100,
    mat50,
    matChevRight,
    matChevLeft,
  )

  let lastCornerIdx = -40
  for (let i = 30; i < N - 10; i++) {
    if (i - lastCornerIdx < 46) continue
    if (Math.abs(samples[i].curvature) > 0.024) {
      lastCornerIdx = i
      const turnDir = Math.sign(samples[i].curvature)
      const boardSide = -turnDir
      for (const [stepsBack, mat] of [[24, mat100], [12, mat50]] as const) {
        const idx = (i - stepsBack + N) % N
        const s = samples[idx]
        const boardPos = s.pos.clone().addScaledVector(s.right, boardSide * (meta.barrierOffset + 1.0))
        const pole = new THREE.Mesh(postGeo, gantryMat)
        pole.position.copy(boardPos).addScaledVector(s.up, 1.1)
        const board = new THREE.Mesh(signGeo, mat)
        board.position.copy(boardPos).addScaledVector(s.up, 2.1)
        const bMat = new THREE.Matrix4().makeBasis(s.right, s.up, s.tangent.clone().negate())
        board.quaternion.setFromRotationMatrix(bMat)
        group.add(pole, board)
      }

      // Mount reflective turn chevron boards along outside apex
      for (const chevOff of [-4, 0, 4]) {
        const idx = (i + chevOff + N) % N
        const s = samples[idx]
        const pos = s.pos.clone().addScaledVector(s.right, boardSide * (meta.barrierOffset + 0.9))
        const pole = new THREE.Mesh(postGeo, gantryMat)
        pole.position.copy(pos).addScaledVector(s.up, 1.0)
        const chev = new THREE.Mesh(chevronGeo, turnDir > 0 ? matChevRight : matChevLeft)
        chev.position.copy(pos).addScaledVector(s.up, 1.9)
        const bMat = new THREE.Matrix4().makeBasis(s.right, s.up, s.tangent.clone().negate())
        chev.quaternion.setFromRotationMatrix(bMat)
        group.add(pole, chev)
      }
    }
  }

  // Trackside overhead streetlamps (Coastal & Neon) / Floodlights (Canyon)
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x26313a, metalness: 0.7, roughness: 0.4 })
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: id === 'neon' ? 0x67eadb : 0xffe4b8,
    emissive: id === 'neon' ? 0x67eadb : 0xffcf88,
    emissiveIntensity: id === 'neon' ? 2.4 : 1.5,
  })
  const poleBodyGeo = new THREE.CylinderGeometry(0.09, 0.14, 6.2, 6)
  const armGeo = new THREE.BoxGeometry(2.2, 0.12, 0.14)
  const bulbGeo = new THREE.BoxGeometry(0.95, 0.16, 0.42)
  disposables.push(lampPoleMat, lampBulbMat, poleBodyGeo, armGeo, bulbGeo)

  const lampMatrices: { pole: THREE.Matrix4; arm: THREE.Matrix4; bulb: THREE.Matrix4 }[] = []
  const lampDummy = new THREE.Object3D()
  const lampStep = id === 'neon' ? 14 : id === 'coastal' ? 22 : 34
  for (let i = 6; i < N; i += lampStep) {
    const s = samples[i]
    for (const side of [-1, 1]) {
      const yaw = Math.atan2(s.tangent.x, s.tangent.z)
      const basePos = s.pos.clone().addScaledVector(s.right, side * (meta.barrierOffset + 0.9))

      lampDummy.position.copy(basePos).add(new THREE.Vector3(0, 3.1, 0))
      lampDummy.rotation.set(0, yaw, 0)
      lampDummy.scale.set(1, 1, 1)
      lampDummy.updateMatrix()
      const poleM = lampDummy.matrix.clone()

      const inward = s.right.clone().multiplyScalar(-side * 0.95)
      lampDummy.position.copy(basePos).add(new THREE.Vector3(0, 6.15, 0)).add(inward)
      lampDummy.rotation.set(0, Math.atan2(s.right.x, s.right.z) + Math.PI / 2, 0)
      lampDummy.updateMatrix()
      const armM = lampDummy.matrix.clone()

      const bulbInward = s.right.clone().multiplyScalar(-side * 1.75)
      lampDummy.position.copy(basePos).add(new THREE.Vector3(0, 6.06, 0)).add(bulbInward)
      lampDummy.updateMatrix()
      const bulbM = lampDummy.matrix.clone()

      lampMatrices.push({ pole: poleM, arm: armM, bulb: bulbM })
    }
  }
  if (lampMatrices.length > 0) {
    const poles = new THREE.InstancedMesh(poleBodyGeo, lampPoleMat, lampMatrices.length)
    const arms = new THREE.InstancedMesh(armGeo, lampPoleMat, lampMatrices.length)
    const bulbs = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lampMatrices.length)
    lampMatrices.forEach((m, idx) => {
      poles.setMatrixAt(idx, m.pole)
      arms.setMatrixAt(idx, m.arm)
      bulbs.setMatrixAt(idx, m.bulb)
    })
    poles.instanceMatrix.needsUpdate = true
    arms.instanceMatrix.needsUpdate = true
    bulbs.instanceMatrix.needsUpdate = true
    group.add(poles, arms, bulbs)
  }

  // Trackside realistic scenery (InstancedMesh trees, cacti, sculpted boulders, towers — zero plain boxes)
  const rand = seeded(id === 'coastal' ? 101 : id === 'neon' ? 202 : 303)
  const propDummy = new THREE.Object3D()

  const safeOffTrackPos = (s: TrackSample, side: number, minDistOut: number, maxDistOut: number) => {
    const distOut = minDistOut + rand() * (maxDistOut - minDistOut)
    const p = s.pos.clone().addScaledVector(s.right, side * distOut)
    for (let j = 0; j < N; j += 7) {
      const dx = p.x - samples[j].pos.x
      const dz = p.z - samples[j].pos.z
      if (dx * dx + dz * dz < (meta.barrierOffset + 4.8) ** 2) return null
    }
    return p
  }

  if (id === 'coastal') {
    // Pine trees + palm/broadleaf trees + harbor lighthouse & cranes by the sea
    const trunkMats: THREE.Matrix4[] = []
    const crownLowerMats: THREE.Matrix4[] = []
    const crownMidMats: THREE.Matrix4[] = []
    const crownTopMats: THREE.Matrix4[] = []
    const shrubMats: THREE.Matrix4[] = []
    const boulderMats: THREE.Matrix4[] = []

    for (let i = 4; i < N; i += 5) {
      const s = samples[i]
      for (const side of [-1, 1]) {
        const worldPos = safeOffTrackPos(s, side, meta.barrierOffset + 5.2, meta.barrierOffset + 34)
        if (!worldPos || worldPos.x < -136) continue

        const sc = 0.85 + rand() * 0.85
        const yaw = rand() * Math.PI * 2

        if (rand() < 0.72) {
          // Tiered Pine Tree
          propDummy.rotation.set((rand() - 0.5) * 0.06, yaw, (rand() - 0.5) * 0.06)
          propDummy.position.set(worldPos.x, 1.3 * sc, worldPos.z)
          propDummy.scale.set(sc, sc, sc)
          propDummy.updateMatrix()
          trunkMats.push(propDummy.matrix.clone())

          propDummy.position.set(worldPos.x, 3.2 * sc, worldPos.z)
          propDummy.scale.set(1.18 * sc, sc, 1.18 * sc)
          propDummy.updateMatrix()
          crownLowerMats.push(propDummy.matrix.clone())

          propDummy.position.set(worldPos.x, 4.9 * sc, worldPos.z)
          propDummy.scale.set(0.9 * sc, 0.9 * sc, 0.9 * sc)
          propDummy.updateMatrix()
          crownMidMats.push(propDummy.matrix.clone())

          propDummy.position.set(worldPos.x, 6.4 * sc, worldPos.z)
          propDummy.scale.set(0.62 * sc, 0.78 * sc, 0.62 * sc)
          propDummy.updateMatrix()
          crownTopMats.push(propDummy.matrix.clone())
        } else if (rand() < 0.65) {
          // Dense lush broadleaf cluster / bush
          propDummy.rotation.set(0, yaw, 0)
          propDummy.position.set(worldPos.x, 1.1 * sc, worldPos.z)
          propDummy.scale.set(1.4 * sc, 0.95 * sc, 1.4 * sc)
          propDummy.updateMatrix()
          shrubMats.push(propDummy.matrix.clone())
        } else {
          // Coastal rocky outcrop
          propDummy.rotation.set(rand() * 0.5, yaw, rand() * 0.5)
          propDummy.position.set(worldPos.x, 0.7 * sc, worldPos.z)
          propDummy.scale.set(1.8 * sc, 1.1 * sc, 1.6 * sc)
          propDummy.updateMatrix()
          boulderMats.push(propDummy.matrix.clone())
        }
      }
    }

    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 3.0, 7)
    const coneGeo = new THREE.ConeGeometry(2.1, 3.4, 8)
    const shrubGeo = new THREE.IcosahedronGeometry(1.3, 1)
    const rockGeo = makeRockyGeometry(121)

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.92 })
    const leafDarkMat = new THREE.MeshStandardMaterial({ color: 0x1e4a2f, roughness: 0.85 })
    const leafMidMat = new THREE.MeshStandardMaterial({ color: 0x2a613c, roughness: 0.84 })
    const leafBrightMat = new THREE.MeshStandardMaterial({ color: 0x367647, roughness: 0.82 })
    const coastRockMat = new THREE.MeshStandardMaterial({ color: 0x5d676b, roughness: 0.9 })
    disposables.push(
      trunkGeo,
      coneGeo,
      shrubGeo,
      rockGeo,
      trunkMat,
      leafDarkMat,
      leafMidMat,
      leafBrightMat,
      coastRockMat,
    )

    const addInst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], shadow = false) => {
      if (list.length === 0) return
      const mesh = new THREE.InstancedMesh(geo, mat, list.length)
      list.forEach((m, idx) => mesh.setMatrixAt(idx, m))
      mesh.instanceMatrix.needsUpdate = true
      if (shadow) mesh.castShadow = true
      group.add(mesh)
    }

    addInst(trunkGeo, trunkMat, trunkMats, true)
    addInst(coneGeo, leafDarkMat, crownLowerMats, true)
    addInst(coneGeo, leafMidMat, crownMidMats, true)
    addInst(coneGeo, leafBrightMat, crownTopMats, false)
    addInst(shrubGeo, leafMidMat, shrubMats, true)
    addInst(rockGeo, coastRockMat, boulderMats, false)

    // Distant coastal harbor lighthouse & cranes on water horizon
    const lhGeo = new THREE.CylinderGeometry(2.4, 3.8, 28, 12)
    const lhMat = new THREE.MeshStandardMaterial({ color: 0xeaf0f2, roughness: 0.55 })
    const lhCapGeo = new THREE.SphereGeometry(2.6, 12, 8)
    const lhGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffd280,
      emissive: 0xffbe55,
      emissiveIntensity: 2.2,
    })
    const lh = new THREE.Mesh(lhGeo, lhMat)
    lh.position.set(-225, 13.5, -165)
    const lhLantern = new THREE.Mesh(lhCapGeo, lhGlowMat)
    lhLantern.position.set(-225, 28.2, -165)
    group.add(lh, lhLantern)
    disposables.push(lhGeo, lhMat, lhCapGeo, lhGlowMat)
  } else if (id === 'canyon') {
    const strataTex = createRockStrataTexture()
    const butteGeo = makeRockyGeometry(404)
    const butteMat = new THREE.MeshStandardMaterial({ map: strataTex, roughness: 0.94 })
    const cactusGeo = new THREE.CylinderGeometry(0.32, 0.38, 4.2, 7)
    const cactusArmGeo = new THREE.CylinderGeometry(0.22, 0.25, 1.8, 6)
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3f6e40, roughness: 0.85 })
    const scrubGeo = new THREE.DodecahedronGeometry(0.95, 0)
    const scrubMat = new THREE.MeshStandardMaterial({ color: 0x6f6e43, roughness: 0.92 })
    disposables.push(strataTex, butteGeo, butteMat, cactusGeo, cactusArmGeo, cactusMat, scrubGeo, scrubMat)

    const butteMats: THREE.Matrix4[] = []
    const cactusMats: THREE.Matrix4[] = []
    const cactusArmMats: THREE.Matrix4[] = []
    const scrubMats: THREE.Matrix4[] = []

    for (let i = 6; i < N; i += 6) {
      const s = samples[i]
      for (const side of [-1, 1]) {
        const worldPos = safeOffTrackPos(s, side, meta.barrierOffset + 6.5, meta.barrierOffset + 38)
        if (!worldPos) continue
        const r = rand()
        if (r < 0.45) {
          const sx = 4.2 + rand() * 8.5
          const sy = 5.5 + rand() * 19
          propDummy.position.set(worldPos.x, sy * 0.46 - 0.3, worldPos.z)
          propDummy.rotation.set(0, rand() * Math.PI * 2, 0)
          propDummy.scale.set(sx, sy, sx * (0.75 + rand() * 0.45))
          propDummy.updateMatrix()
          butteMats.push(propDummy.matrix.clone())
        } else if (r < 0.78) {
          const h = 0.8 + rand() * 0.7
          propDummy.position.set(worldPos.x, 2.0 * h, worldPos.z)
          propDummy.rotation.set(0, rand() * Math.PI * 2, 0)
          propDummy.scale.set(h, h, h)
          propDummy.updateMatrix()
          cactusMats.push(propDummy.matrix.clone())

          propDummy.position.set(worldPos.x + 0.65 * h, 2.3 * h, worldPos.z)
          propDummy.rotation.set(0, 0, -0.45)
          propDummy.scale.set(h, h, h)
          propDummy.updateMatrix()
          cactusArmMats.push(propDummy.matrix.clone())
        } else {
          const sc = 0.8 + rand() * 1.1
          propDummy.position.set(worldPos.x, 0.55 * sc, worldPos.z)
          propDummy.rotation.set(0, rand() * Math.PI, 0)
          propDummy.scale.set(sc * 1.3, sc * 0.8, sc * 1.2)
          propDummy.updateMatrix()
          scrubMats.push(propDummy.matrix.clone())
        }
      }
    }

    const addInst = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[]) => {
      if (list.length === 0) return
      const mesh = new THREE.InstancedMesh(geo, mat, list.length)
      list.forEach((m, idx) => mesh.setMatrixAt(idx, m))
      mesh.instanceMatrix.needsUpdate = true
      group.add(mesh)
    }
    addInst(butteGeo, butteMat, butteMats)
    addInst(cactusGeo, cactusMat, cactusMats)
    addInst(cactusArmGeo, cactusMat, cactusArmMats)
    addInst(scrubGeo, scrubMat, scrubMats)
  } else {
    // Midnight Neon Expressway: multi-tier lit glass towers, rooftop accents & light arches
    const buildingTex = createBuildingTexture()
    const buildingMat = new THREE.MeshStandardMaterial({
      map: buildingTex,
      emissiveMap: buildingTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.78,
      roughness: 0.36,
      metalness: 0.62,
    })
    const glowMat = new THREE.MeshStandardMaterial({
      color: meta.accent,
      emissive: meta.accent,
      emissiveIntensity: 2.5,
    })
    const spireMat = new THREE.MeshStandardMaterial({
      color: 0x1a283c,
      roughness: 0.4,
      metalness: 0.75,
    })
    const propGeo = new THREE.BoxGeometry(1, 1, 1)
    const spireGeo = new THREE.CylinderGeometry(0.1, 0.25, 1, 6)
    disposables.push(buildingTex, buildingMat, glowMat, spireMat, propGeo, spireGeo)

    const towerMats: THREE.Matrix4[] = []
    const crownMats: THREE.Matrix4[] = []
    const spireMats: THREE.Matrix4[] = []

    for (let i = 8; i < N; i += 10) {
      const s = samples[i]
      for (const side of [-1, 1]) {
        const worldPos = safeOffTrackPos(s, side, meta.barrierOffset + 7.5, meta.barrierOffset + 34)
        if (!worldPos) continue
        const h = 22 + rand() * 48
        const w = 8 + rand() * 10

        propDummy.position.set(worldPos.x, h / 2 - 0.2, worldPos.z)
        propDummy.rotation.set(0, rand() * Math.PI * 0.5, 0)
        propDummy.scale.set(w, h, w * (0.8 + rand() * 0.4))
        propDummy.updateMatrix()
        towerMats.push(propDummy.matrix.clone())

        propDummy.position.set(worldPos.x, h - 0.3, worldPos.z)
        propDummy.scale.set(w + 0.3, 0.65, w + 0.3)
        propDummy.updateMatrix()
        crownMats.push(propDummy.matrix.clone())

        if (rand() > 0.45) {
          const sh = 6 + rand() * 9
          propDummy.position.set(worldPos.x, h + sh / 2, worldPos.z)
          propDummy.scale.set(1, sh, 1)
          propDummy.updateMatrix()
          spireMats.push(propDummy.matrix.clone())
        }
      }
    }

    if (towerMats.length > 0) {
      const tMesh = new THREE.InstancedMesh(propGeo, buildingMat, towerMats.length)
      towerMats.forEach((m, idx) => tMesh.setMatrixAt(idx, m))
      tMesh.instanceMatrix.needsUpdate = true
      group.add(tMesh)

      const cMesh = new THREE.InstancedMesh(propGeo, glowMat, crownMats.length)
      crownMats.forEach((m, idx) => cMesh.setMatrixAt(idx, m))
      cMesh.instanceMatrix.needsUpdate = true
      group.add(cMesh)
    }
    if (spireMats.length > 0) {
      const sMesh = new THREE.InstancedMesh(spireGeo, spireMat, spireMats.length)
      spireMats.forEach((m, idx) => sMesh.setMatrixAt(idx, m))
      sMesh.instanceMatrix.needsUpdate = true
      group.add(sMesh)
    }

    const archGeo = new THREE.TorusGeometry(meta.halfWidth + 2.4, 0.24, 8, 24, Math.PI)
    disposables.push(archGeo)
    for (let i = 18; i < N; i += 42) {
      const s = samples[i]
      const arch = new THREE.Mesh(archGeo, glowMat)
      const b = new THREE.Matrix4().makeBasis(s.right, s.up, s.tangent.clone().negate())
      arch.position.copy(s.pos)
      arch.quaternion.setFromRotationMatrix(b)
      group.add(arch)
    }
  }

  // Minimap projection helpers
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity
  for (const s of samples) {
    if (s.pos.x < minX) minX = s.pos.x
    if (s.pos.x > maxX) maxX = s.pos.x
    if (s.pos.z < minZ) minZ = s.pos.z
    if (s.pos.z > maxZ) maxZ = s.pos.z
  }
  const span = Math.max(maxX - minX, maxZ - minZ, 1)
  const padX = (span - (maxX - minX)) * 0.5
  const padZ = (span - (maxZ - minZ)) * 0.5
  const projectToMinimap = (x: number, z: number) => ({
    x: 10 + ((x - minX + padX) / span) * 80,
    y: 10 + ((z - minZ + padZ) / span) * 80,
  })
  const minimapPath =
    samples
      .filter((_, idx) => idx % 4 === 0)
      .map((s, idx) => {
        const pt = projectToMinimap(s.pos.x, s.pos.z)
        return `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`
      })
      .join(' ') + ' Z'

  function project(x: number, z: number, hintIndex?: number): TrackProjection {
    let bestIdx = 0
    let bestDistSq = Infinity

    if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < N) {
      for (let offset = -24; offset <= 24; offset++) {
        const idx = (hintIndex + offset + N) % N
        const p = samples[idx].pos
        const dSq = (x - p.x) ** 2 + (z - p.z) ** 2
        if (dSq < bestDistSq) {
          bestDistSq = dSq
          bestIdx = idx
        }
      }
    }

    if (bestDistSq > 900) {
      bestDistSq = Infinity
      for (let idx = 0; idx < N; idx++) {
        const p = samples[idx].pos
        const dSq = (x - p.x) ** 2 + (z - p.z) ** 2
        if (dSq < bestDistSq) {
          bestDistSq = dSq
          bestIdx = idx
        }
      }
    }

    const prevIdx = (bestIdx - 1 + N) % N
    const nextIdx = (bestIdx + 1) % N
    const sCur = samples[bestIdx]
    const sNext = samples[nextIdx]
    const sPrev = samples[prevIdx]

    const segForward = sNext.pos.clone().sub(sCur.pos)
    const segBackward = sCur.pos.clone().sub(sPrev.pos)
    const toPtFromCur = new THREE.Vector3(x - sCur.pos.x, 0, z - sCur.pos.z)

    let aIdx = bestIdx
    let bIdx = nextIdx
    let t = 0
    if (toPtFromCur.dot(segForward.clone().setY(0)) >= 0) {
      const lenSq = Math.max(0.001, segForward.x ** 2 + segForward.z ** 2)
      t = THREE.MathUtils.clamp((toPtFromCur.x * segForward.x + toPtFromCur.z * segForward.z) / lenSq, 0, 1)
    } else {
      aIdx = prevIdx
      bIdx = bestIdx
      const fromPrev = new THREE.Vector3(x - sPrev.pos.x, 0, z - sPrev.pos.z)
      const lenSq = Math.max(0.001, segBackward.x ** 2 + segBackward.z ** 2)
      t = THREE.MathUtils.clamp((fromPrev.x * segBackward.x + fromPrev.z * segBackward.z) / lenSq, 0, 1)
    }

    const sa = samples[aIdx]
    const sb = samples[bIdx]
    const pos = sa.pos.clone().lerp(sb.pos, t)
    const tangent = sa.tangent.clone().lerp(sb.tangent, t).normalize()
    const right = sa.right.clone().lerp(sb.right, t).normalize()
    const up = sa.up.clone().lerp(sb.up, t).normalize()
    const segDist = sa.pos.distanceTo(sb.pos)
    const s = (sa.dist + segDist * t) % totalLength
    const lateral = (x - pos.x) * right.x + (z - pos.z) * right.z
    const curvature = THREE.MathUtils.lerp(sa.curvature, sb.curvature, t)

    return {
      index: aIdx,
      s,
      lateral,
      groundY: pos.y + lateral * (right.y / Math.max(0.2, Math.hypot(right.x, right.z))),
      pos,
      tangent,
      right,
      up,
      curvature,
    }
  }

  function sampleAtDistance(sDist: number): TrackProjection {
    let target = sDist % totalLength
    if (target < 0) target += totalLength
    let lo = 0
    let hi = N - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (samples[mid].dist <= target) lo = mid
      else hi = mid - 1
    }
    const nextIdx = (lo + 1) % N
    const sa = samples[lo]
    const sb = samples[nextIdx]
    const spanDist = Math.max(0.001, sa.pos.distanceTo(sb.pos))
    const t = THREE.MathUtils.clamp((target - sa.dist) / spanDist, 0, 1)
    const pos = sa.pos.clone().lerp(sb.pos, t)
    const tangent = sa.tangent.clone().lerp(sb.tangent, t).normalize()
    const right = sa.right.clone().lerp(sb.right, t).normalize()
    const up = sa.up.clone().lerp(sb.up, t).normalize()
    return {
      index: lo,
      s: target,
      lateral: 0,
      groundY: pos.y,
      pos,
      tangent,
      right,
      up,
      curvature: THREE.MathUtils.lerp(sa.curvature, sb.curvature, t),
    }
  }

  return {
    meta,
    samples,
    totalLength,
    skyTexture,
    minimapPath,
    projectToMinimap,
    project,
    sampleAtDistance,
    dispose() {
      scene.remove(group)
      disposables.forEach((d) => d.dispose())
    },
  }
}
