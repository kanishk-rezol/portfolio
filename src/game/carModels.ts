import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export interface CarRig {
  root: THREE.Group
  body: THREE.Group
  frontPivots: THREE.Group[]
  wheels: THREE.Mesh[]
  brakeLights: THREE.MeshStandardMaterial
  brakeDiscs: THREE.MeshStandardMaterial
  nitroFlames: THREE.Mesh[]
  nitroLight: THREE.PointLight
  dispose: () => void
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const ctx = c.getContext('2d')!
  const grad = ctx.createRadialGradient(64, 128, 12, 64, 128, 64)
  grad.addColorStop(0, 'rgba(4, 6, 9, 0.85)')
  grad.addColorStop(0.55, 'rgba(4, 6, 9, 0.45)')
  grad.addColorStop(1, 'rgba(4, 6, 9, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 256)
  const tex = new THREE.CanvasTexture(c)
  return tex
}

function createHeadlightBeamTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 256
  const ctx = c.getContext('2d')!
  const grad = ctx.createLinearGradient(0, 256, 0, 0)
  grad.addColorStop(0, 'rgba(210, 245, 255, 0.45)')
  grad.addColorStop(0.45, 'rgba(185, 232, 255, 0.14)')
  grad.addColorStop(1, 'rgba(185, 232, 255, 0)')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.moveTo(46, 256)
  ctx.lineTo(82, 256)
  ctx.lineTo(126, 0)
  ctx.lineTo(2, 0)
  ctx.closePath()
  ctx.fill()
  const tex = new THREE.CanvasTexture(c)
  return tex
}

export function createRaceCar(
  primaryColor: number,
  accentColor = 0x10171d,
  withHeadlightBeam = false,
): CarRig {
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)

  const geometries: THREE.BufferGeometry[] = []
  const materials: THREE.Material[] = []
  const textures: THREE.Texture[] = []
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g)
    return g
  }
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m)
    return m
  }

  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: primaryColor,
      metalness: 0.72,
      roughness: 0.18,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
    }),
  )
  const carbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentColor,
      metalness: 0.5,
      roughness: 0.42,
    }),
  )
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x09131d,
      metalness: 0.9,
      roughness: 0.08,
      clearcoat: 1.0,
    }),
  )
  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x16191c,
      roughness: 0.88,
    }),
  )
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8d4d9,
      metalness: 0.92,
      roughness: 0.2,
    }),
  )
  const brakeDiscs = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x626b70,
      metalness: 0.85,
      roughness: 0.35,
      emissive: 0xff4010,
      emissiveIntensity: 0,
    }),
  )
  const headMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xebfcff,
      emissive: 0xcff8ff,
      emissiveIntensity: 3.1,
    }),
  )
  const brakeLights = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff281b,
      emissive: 0xff1f14,
      emissiveIntensity: 1.0,
    }),
  )
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.45, 2.2, 3.2),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )

  // Ground contact shadow
  const shadowTex = createContactShadowTexture()
  textures.push(shadowTex)
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    }),
  )
  const shadowPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.65, 5.1)), shadowMat)
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.set(0, 0.055, 0)
  root.add(shadowPlane)

  if (withHeadlightBeam) {
    const beamTex = createHeadlightBeamTexture()
    textures.push(beamTex)
    const beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: beamTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: 0.48,
      }),
    )
    const beamGeo = trackGeo(new THREE.PlaneGeometry(4.4, 13))
    const beam = new THREE.Mesh(beamGeo, beamMat)
    beam.rotation.x = -Math.PI / 2
    beam.position.set(0, 0.08, -8.7)
    root.add(beam)
  }

  // Sculpted lower tub & wide fenders
  const chassisGeo = trackGeo(new RoundedBoxGeometry(1.94, 0.42, 4.38, 3, 0.11))
  const chassis = new THREE.Mesh(chassisGeo, paintMat)
  chassis.position.set(0, 0.4, 0)
  chassis.castShadow = true
  chassis.receiveShadow = true
  body.add(chassis)

  const splitterGeo = trackGeo(new RoundedBoxGeometry(2.06, 0.09, 4.54, 2, 0.03))
  const splitter = new THREE.Mesh(splitterGeo, carbonMat)
  splitter.position.set(0, 0.18, 0.02)
  splitter.castShadow = true
  body.add(splitter)

  // Wheel arch fenders
  const fenderGeo = trackGeo(new RoundedBoxGeometry(0.46, 0.34, 1.06, 2, 0.09))
  for (const [fx, fz] of [
    [-0.82, -1.36],
    [0.82, -1.36],
    [-0.84, 1.36],
    [0.84, 1.36],
  ]) {
    const fender = new THREE.Mesh(fenderGeo, paintMat)
    fender.position.set(fx, 0.46, fz)
    fender.castShadow = true
    body.add(fender)
  }

  // Low tapered nose & front grille intake
  const noseGeo = trackGeo(new RoundedBoxGeometry(1.56, 0.24, 1.5, 3, 0.09))
  const nose = new THREE.Mesh(noseGeo, paintMat)
  nose.position.set(0, 0.48, -1.32)
  nose.rotation.x = 0.1
  nose.castShadow = true
  body.add(nose)

  const grilleGeo = trackGeo(new THREE.BoxGeometry(1.16, 0.14, 0.12))
  const grille = new THREE.Mesh(grilleGeo, carbonMat)
  grille.position.set(0, 0.27, -2.19)
  body.add(grille)

  // Teardrop glass cabin & roof scoop
  const cabinGeo = trackGeo(new RoundedBoxGeometry(1.32, 0.42, 1.9, 3, 0.16))
  const cabin = new THREE.Mesh(cabinGeo, glassMat)
  cabin.position.set(0, 0.75, 0.1)
  cabin.castShadow = true
  body.add(cabin)

  const roofGeo = trackGeo(new RoundedBoxGeometry(1.14, 0.13, 1.14, 2, 0.06))
  const roof = new THREE.Mesh(roofGeo, paintMat)
  roof.position.set(0, 0.93, 0.16)
  body.add(roof)

  const scoopGeo = trackGeo(new RoundedBoxGeometry(0.32, 0.12, 0.56, 2, 0.04))
  const scoop = new THREE.Mesh(scoopGeo, carbonMat)
  scoop.position.set(0, 1.01, 0.45)
  body.add(scoop)

  // Side aero mirrors & side skirts
  const mirrorGeo = trackGeo(new RoundedBoxGeometry(0.22, 0.09, 0.14, 2, 0.03))
  const skirtGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.24, 1.55))
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(mirrorGeo, carbonMat)
    mirror.position.set(side * 0.88, 0.67, -0.52)
    body.add(mirror)

    const skirt = new THREE.Mesh(skirtGeo, carbonMat)
    skirt.position.set(side * 1.0, 0.32, 0.02)
    body.add(skirt)
  }

  // Rear diffuser fins & GT swan-neck rear wing
  const finGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.22, 0.45))
  for (const fx of [-0.55, -0.2, 0.2, 0.55]) {
    const fin = new THREE.Mesh(finGeo, carbonMat)
    fin.position.set(fx, 0.22, 2.15)
    body.add(fin)
  }

  const wingGeo = trackGeo(new RoundedBoxGeometry(2.1, 0.07, 0.44, 2, 0.02))
  const wing = new THREE.Mesh(wingGeo, carbonMat)
  wing.position.set(0, 1.04, 2.0)
  wing.rotation.x = 0.13
  wing.castShadow = true
  body.add(wing)

  const wingEndGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.26, 0.48))
  for (const sx of [-1.05, 1.05]) {
    const endPlate = new THREE.Mesh(wingEndGeo, paintMat)
    endPlate.position.set(sx, 1.02, 2.0)
    body.add(endPlate)
  }

  const strutGeo = trackGeo(new THREE.BoxGeometry(0.07, 0.46, 0.28))
  for (const sx of [-0.54, 0.54]) {
    const strut = new THREE.Mesh(strutGeo, carbonMat)
    strut.position.set(sx, 0.8, 1.96)
    body.add(strut)
  }

  // Headlights & Taillights
  const lightBarGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.08, 0.08))
  for (const sx of [-0.66, 0.66]) {
    const head = new THREE.Mesh(lightBarGeo, headMat)
    head.position.set(sx, 0.45, -2.18)
    body.add(head)

    const tail = new THREE.Mesh(lightBarGeo, brakeLights)
    tail.position.set(sx, 0.52, 2.18)
    body.add(tail)
  }

  // Dual exhaust & Nitro flames
  const pipeGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.1, 0.22, 12))
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.95, 10))
  const nitroFlames: THREE.Mesh[] = []
  for (const sx of [-0.42, 0.42]) {
    const pipe = new THREE.Mesh(pipeGeo, rimMat)
    pipe.rotation.x = Math.PI / 2
    pipe.position.set(sx, 0.25, 2.24)
    body.add(pipe)

    const flame = new THREE.Mesh(flameGeo, flameMat)
    flame.rotation.x = Math.PI / 2
    flame.position.set(sx, 0.25, 2.78)
    flame.visible = false
    body.add(flame)
    nitroFlames.push(flame)
  }

  const nitroLight = new THREE.PointLight(0x5aeaff, 0, 7)
  nitroLight.position.set(0, 0.4, 2.7)
  body.add(nitroLight)

  // Wheels + glowing brake rotors
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.34, 22))
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 12))
  const discGeo = trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.37, 14))
  const frontPivots: THREE.Group[] = []
  const wheels: THREE.Mesh[] = []

  const wheelSpots: [number, number, boolean][] = [
    [-0.96, -1.36, true],
    [0.96, -1.36, true],
    [-0.99, 1.38, false],
    [0.99, 1.38, false],
  ]

  for (const [wx, wz, isFront] of wheelSpots) {
    const pivot = new THREE.Group()
    pivot.position.set(wx, 0.36, wz)
    root.add(pivot)
    if (isFront) frontPivots.push(pivot)

    const tire = new THREE.Mesh(wheelGeo, tireMat)
    tire.rotation.z = Math.PI / 2
    tire.castShadow = true
    const hub = new THREE.Mesh(hubGeo, rimMat)
    const disc = new THREE.Mesh(discGeo, brakeDiscs)
    tire.add(hub, disc)
    pivot.add(tire)
    wheels.push(tire)
  }

  return {
    root,
    body,
    frontPivots,
    wheels,
    brakeLights,
    brakeDiscs,
    nitroFlames,
    nitroLight,
    dispose() {
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
      textures.forEach((t) => t.dispose())
    },
  }
}
