import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function createArt() {
  const random = seeded(727)
  const geometries = {
    box: new THREE.BoxGeometry(1, 1, 1),
    armor: new RoundedBoxGeometry(1, 1, 1, 2, .09),
    cylinder: new THREE.CylinderGeometry(.5, .5, 1, 24),
    taper: new THREE.CylinderGeometry(.33, .5, 1, 16),
    sphere: new THREE.SphereGeometry(.5, 24, 16),
    hex: new THREE.CylinderGeometry(.5, .5, 1, 6),
    ring: new THREE.TorusGeometry(.4, .075, 10, 32),
    plane: new THREE.PlaneGeometry(1, 1),
    rock: new THREE.IcosahedronGeometry(.5, 1),
  }
  const textures: THREE.Texture[] = []
  const materials: THREE.Material[] = []
  function texture(canvas: HTMLCanvasElement, color = true, repeat = 1) {
    const map = new THREE.CanvasTexture(canvas)
    if (color) map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.setScalar(repeat)
    map.anisotropy = 8
    textures.push(map)
    return map
  }
  // Surface maps are generated together so that worn paint and roughness follow the same weathering.
  function surface(color: string, kind: 'steel' | 'concrete' | 'ground' | 'rubber', repeat = 1) {
    const size = 512
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')!
    const rough = document.createElement('canvas')
    rough.width = rough.height = size
    const rc = rough.getContext('2d')!
    const base = new THREE.Color(color).getRGB(new THREE.Color(), THREE.SRGBColorSpace)
    const pixels = ctx.createImageData(size, size)
    const roughPixels = rc.createImageData(size, size)
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const cloud = Math.sin(x * .031 + Math.sin(y * .027) * 2) * Math.cos(y * .037) * 17
      const grain = (random() - .5) * (kind === 'concrete' ? 55 : 30)
      const stain = Math.sin(x * .12 + Math.sin(y * .08) * 5) * 8
      const v = cloud + grain + stain
      pixels.data[i] = base.r * 255 + v
      pixels.data[i + 1] = base.g * 255 + v
      pixels.data[i + 2] = base.b * 255 + v
      pixels.data[i + 3] = 255
      const r = (kind === 'ground' ? 130 : kind === 'steel' ? 147 : 219) + cloud * 2 + grain
      roughPixels.data[i] = roughPixels.data[i + 1] = roughPixels.data[i + 2] = r
      roughPixels.data[i + 3] = 255
    }
    ctx.putImageData(pixels, 0, 0)
    rc.putImageData(roughPixels, 0, 0)
    for (let n = 0; n < 1100; n++) {
      const x = random() * size, y = random() * size
      ctx.strokeStyle = n % 3 ? 'rgba(12,16,18,.18)' : 'rgba(230,226,210,.17)'
      ctx.lineWidth = random() * 1.7 + .25
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + (kind === 'steel' ? random() * 65 : random() * 9), y + random() * 4)
      ctx.stroke()
    }
    if (kind === 'steel') {
      ctx.fillStyle = 'rgba(20,14,10,.18)'
      for (let i = 0; i < 50; i++) ctx.fillRect(random() * size, 0, random() * 3, random() * size)
      ctx.strokeStyle = 'rgba(12,15,18,.55)'
      ctx.lineWidth = 3
      ctx.strokeRect(2, 2, size - 4, size - 4)
      ctx.strokeStyle = 'rgba(235,229,214,.25)'
      ctx.strokeRect(6, 6, size - 12, size - 12)
      for (const x of [14, size - 14]) for (const y of [14, size - 14]) {
        ctx.fillStyle = '#20272a'; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = '#949b9a'; ctx.fillRect(x - 2, y - 1, 4, 2)
      }
    }
    if (kind === 'ground') {
      ctx.strokeStyle = '#263033'; ctx.lineWidth = 3
      ctx.strokeRect(1, 1, size - 2, size - 2)
      for (let i = 0; i < 15; i++) {
        const x = random() * size, y = random() * size
        ctx.strokeStyle = '#4a4c49'; ctx.lineWidth = 1
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 17, y + 22); ctx.lineTo(x + 34, y + 27); ctx.stroke()
      }
    }
    const map = texture(canvas, true, repeat)
    const roughnessMap = texture(rough, false, repeat)
    return { map, roughnessMap, bumpMap: roughnessMap, bumpScale: kind === 'steel' ? .025 : .055 }
  }
  function mat(params: THREE.MeshStandardMaterialParameters) {
    const value = new THREE.MeshStandardMaterial(params)
    materials.push(value)
    return value
  }
  const steelMaps = surface('#89908d', 'steel')
  const concreteMaps = surface('#797d79', 'concrete', 2)
  const groundMaps = surface('#5a6261', 'ground', 12)
  const rubberMaps = surface('#555a58', 'rubber')
  const skinMaps = surface('#a8a58e', 'concrete')
  const clothMaps = surface('#77756a', 'rubber')
  const m = {
    steel: mat({ ...steelMaps, color: 0x77868b, metalness: .72, roughness: .78 }),
    pale: mat({ ...steelMaps, color: 0xc2c8b9, metalness: .5, roughness: .82 }),
    dark: mat({ ...steelMaps, color: 0x38464d, metalness: .65, roughness: .8 }),
    rust: mat({ ...steelMaps, color: 0xb07241, metalness: .5, roughness: .95 }),
    olive: mat({ ...steelMaps, color: 0x777e59, metalness: .55, roughness: .86 }),
    concrete: mat({ ...concreteMaps, color: 0xb0b5ac, metalness: .04, roughness: 1 }),
    ground: mat({ ...groundMaps, color: 0xa1a9a6, metalness: .38, roughness: .68 }),
    rubber: mat({ ...rubberMaps, color: 0x333a3e, roughness: .98 }),
    chrome: mat({ color: 0x9ba9ae, metalness: .95, roughness: .23 }),
    black: mat({ color: 0x161e25, metalness: .35, roughness: .65 }),
    gold: mat({ color: 0xc18b45, metalness: .75, roughness: .47 }),
    amber: mat({ color: 0xff9c45, emissive: 0xff650d, emissiveIntensity: 3 }),
    blue: mat({ color: 0x92ffea, emissive: 0x1faeae, emissiveIntensity: 2.9 }),
    red: mat({ color: 0xff5338, emissive: 0xff2707, emissiveIntensity: 3.5 }),
    white: mat({ color: 0xf1ead9, emissive: 0xaab5b2, emissiveIntensity: 1.4 }),
    glass: mat({ color: 0x173743, metalness: .8, roughness: .14 }),
    skin: mat({ ...skinMaps, color: 0xb5bd98, metalness: 0, roughness: .93, bumpScale: .012 }),
    skinShade: mat({ ...skinMaps, color: 0x74806a, metalness: 0, roughness: .95, bumpScale: .009 }),
    cloth: mat({ ...clothMaps, color: 0x717d70, metalness: 0, roughness: .98, bumpScale: .025 }),
    clothDark: mat({ ...clothMaps, color: 0x484f50, metalness: 0, roughness: .98, bumpScale: .025 }),
    clothRust: mat({ ...clothMaps, color: 0x826c5a, metalness: 0, roughness: .95, bumpScale: .02 }),
    teeth: mat({ color: 0xbdb294, roughness: .8 }),
    acid: mat({ color: 0x9eff48, emissive: 0x4bdf0e, emissiveIntensity: 2.6, metalness: .12, roughness: .34 }),
    mutation: mat({ ...skinMaps, color: 0x977d57, roughness: .88, bumpScale: .025 }),
    growth: mat({ ...skinMaps, color: 0x739b45, roughness: .72, bumpScale: .02 }),
    eye: mat({ color: 0xb7bb92, emissive: 0x778341, emissiveIntensity: .65, roughness: .35 }),
    fur: mat({ ...clothMaps, color: 0x56504a, roughness: .95, bumpScale: .038 }),
    marking: mat({ color: 0xbba366, roughness: .87, polygonOffset: true, polygonOffsetFactor: -1 }),
  }
  let disposed = false
  new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'assets/iron-outpost/concrete-diffuse.png', map => {
    if (disposed) { map.dispose(); return }
    map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(16, 18)
    map.anisotropy = 8
    textures.push(map)
    m.ground.map = map
    m.ground.needsUpdate = true
  }, undefined, () => { /* retain the procedural material */ })
  function mesh(parent: THREE.Object3D, shape: keyof typeof geometries, material: THREE.Material, x: number, y: number, z: number, w = 1, h = 1, d = 1) {
    const object = new THREE.Mesh(geometries[shape], material)
    object.position.set(x, y, z)
    object.scale.set(w, h, d)
    object.castShadow = true
    object.receiveShadow = true
    parent.add(object)
    return object
  }
  function sign(parent: THREE.Object3D, text: string, subtitle: string, x: number, y: number, z: number, width: number, height: number, rotation = 0) {
    const c = document.createElement('canvas')
    c.width = 512; c.height = 192
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#263638'; ctx.fillRect(0, 0, 512, 192)
    ctx.strokeStyle = '#a7a58d'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, 496, 176)
    ctx.fillStyle = '#d6d3bd'; ctx.font = 'bold 66px sans-serif'; ctx.fillText(text, 24, 83, 464)
    ctx.fillStyle = '#d19a57'; ctx.font = 'bold 30px monospace'; ctx.fillText(subtitle, 27, 145, 455)
    const material = mat({ map: texture(c), color: 0xffffff, roughness: .9, emissive: 0x5b6967, emissiveIntensity: .17 })
    const result = mesh(parent, 'plane', material, x, y, z, width, height)
    result.rotation.y = rotation
    result.castShadow = false
    return result
  }
  function pipe(parent: THREE.Object3D, material: THREE.Material, from: THREE.Vector3, to: THREE.Vector3, diameter: number) {
    const delta = to.clone().sub(from)
    const center = from.clone().addScaledVector(delta, .5)
    const body = mesh(parent, 'cylinder', material, center.x, center.y, center.z, diameter, delta.length(), diameter)
    body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize())
    return body
  }
  return { m, mesh, pipe, sign, geometries, dispose() {
    disposed = true
    Object.values(geometries).forEach(g => g.dispose())
    textures.forEach(t => t.dispose())
    materials.forEach(material => material.dispose())
  } }
}

export type Art = ReturnType<typeof createArt>

// Instancing static architectural pieces prevents the detailed environment from requiring one draw call per bolt.
export function batchArchitecture(root: THREE.Group) {
  root.updateMatrixWorld(true)
  const batches = new Map<string, THREE.Mesh[]>()
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    const key = object.geometry.uuid + ':' + object.material.uuid + ':' + object.castShadow
    const list = batches.get(key) ?? []
    list.push(object)
    batches.set(key, list)
  })
  root.clear()
  const inverse = root.matrixWorld.clone().invert()
  for (const list of batches.values()) {
    const first = list[0]
    const batch = new THREE.InstancedMesh(first.geometry, first.material, list.length)
    list.forEach((object, i) => batch.setMatrixAt(i, inverse.clone().multiply(object.matrixWorld)))
    batch.castShadow = first.castShadow
    batch.receiveShadow = true
    batch.computeBoundingSphere()
    root.add(batch)
  }
}

// Batch each rigid joint independently so animated limbs retain their original transforms.
export function batchRig(root: THREE.Group) {
  const groups: THREE.Group[] = []
  root.traverse(object => { if (object instanceof THREE.Group) groups.push(object) })
  for (const group of groups) {
    const batches = new Map<string, THREE.Mesh[]>()
    for (const child of group.children) {
      if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh) continue
      const key = child.geometry.uuid + ':' + child.material.uuid
      const list = batches.get(key) ?? []
      list.push(child); batches.set(key, list)
    }
    for (const list of batches.values()) {
      if (list.length < 2) continue
      const first = list[0]
      const instance = new THREE.InstancedMesh(first.geometry, first.material, list.length)
      list.forEach((mesh, index) => { mesh.updateMatrix(); instance.setMatrixAt(index, mesh.matrix); group.remove(mesh) })
      instance.castShadow = first.castShadow; instance.receiveShadow = first.receiveShadow
      instance.computeBoundingSphere(); group.add(instance)
    }
  }
  return () => root.traverse(object => { if (object instanceof THREE.InstancedMesh) object.dispose() })
}
