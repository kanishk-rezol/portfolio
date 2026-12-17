import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { batchArchitecture, seeded, type Art } from './art'

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
export type Arena = ReturnType<typeof createArena>

export function createArena(scene: THREE.Scene, art: Art) {
  const { m, mesh, pipe, sign } = art
  const structure = new THREE.Group()
  scene.add(structure)
  const obstacles: THREE.Box3[] = []
  const random = seeded(1738)
  function solid(material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    obstacles.push(new THREE.Box3(v(x - w / 2, y - h / 2, z - d / 2), v(x + w / 2, y + h / 2, z + d / 2)))
    return mesh(structure, 'box', material, x, y, z, w, h, d)
  }
  function panel(material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) {
    return mesh(structure, 'box', material, x, y, z, w, h, d)
  }
  function hazard(x: number, z: number, width: number, depth: number) {
    panel(m.black, x, .015, z, width, .018, depth)
    for (let i = -width / 2 + .4; i < width / 2; i += .8) {
      const stripe = panel(m.marking, x + i, .03, z, .35, .012, depth * .88)
      stripe.rotation.y = -.3
      stripe.castShadow = false
    }
  }
  function lamp(x: number, y: number, z: number, rotation: number, warm = true) {
    const group = new THREE.Group()
    group.position.set(x, y, z); group.rotation.y = rotation
    structure.add(group)
    mesh(group, 'armor', m.dark, 0, 0, 0, .85, .34, .28)
    mesh(group, 'box', warm ? m.amber : m.blue, 0, 0, .152, .65, .17, .028)
    for (const side of [-1, 1]) mesh(group, 'box', m.black, side * .33, 0, .175, .035, .23, .065)
  }
  function container(x: number, z: number, color: THREE.Material, length = 7.5) {
    solid(color, x, 1.55, z, 3.5, 3.1, length)
    for (const s of [-1, 1]) {
      for (let i = -length / 2 + .28; i < length / 2; i += .43) {
        panel(m.dark, x + s * 1.79, 1.55, z + i, .13, 2.63, .10)
      }
      for (const y of [.19, 2.96]) panel(m.steel, x + s * 1.8, y, z, .18, .18, length + .1)
      panel(m.steel, x, 1.55, z + s * (length / 2 + .04), 3.41, 2.86, .09)
      for (const xx of [-1.45, 0, 1.45]) panel(m.dark, x + xx, 1.55, z + s * (length / 2 + .12), .10, 2.8, .15)
      for (const xx of [-.9, .9]) {
        pipe(structure, m.chrome, v(x + xx, .4, z + s * (length / 2 + .2)), v(x + xx, 2.7, z + s * (length / 2 + .2)), .075)
        panel(m.gold, x + xx + .16, 1.17, z + s * (length / 2 + .25), .38, .09, .13)
      }
    }
    sign(structure, 'IO / 07', 'SEALED CARGO', x, 2.28, z + length / 2 + .25, 1.15, .43)
  }
  function barricade(x: number, z: number, width: number) {
    solid(m.concrete, x, .65, z, width, 1.3, 1.6)
    panel(m.dark, x, 1.27, z, width + .12, .13, 1.58)
    panel(m.steel, x, .28, z, width + .14, .45, 1.67)
    for (let i = -.5 * width + .28; i < .5 * width; i += .64) {
      const stripe = panel(m.rust, x + i, .87, z + .811, .26, .55, .04)
      stripe.rotation.z = -.32
    }
    lamp(x, 1.42, z + .72, 0, false)
  }
  function building(x: number, z: number, width: number, depth: number, height: number, title: string) {
    solid(m.concrete, x, height / 2, z, width, height, depth)
    const face = z + depth / 2
    panel(m.dark, x, height - .25, z, width + .6, .45, depth + .4)
    panel(m.steel, x, .35, z, width + .25, .7, depth + .2)
    for (let xx = x - width / 2 + .5; xx < x + width / 2; xx += 1.7) {
      panel(m.dark, xx, height / 2, face + .08, .11, height - .7, .18)
      panel(m.steel, xx, height - 1.1, face + .17, 1.28, .6, .18)
      panel(m.glass, xx, height - 1.1, face + .28, 1.08, .43, .05)
    }
    panel(m.dark, x, 1.5, face + .14, 3.5, 3, .25)
    for (let yy = .25; yy < 2.9; yy += .3) panel(m.steel, x, yy, face + .29, 3.22, .06, .08)
    panel(m.rust, x - 1.8, 1.65, face + .19, .17, 3.3, .2)
    panel(m.rust, x + 1.8, 1.65, face + .19, .17, 3.3, .2)
    sign(structure, title, 'RESTRICTED ACCESS', x, 3.65, face + .21, 3.6, 1.05)
    lamp(x, 3.05, face + .44, 0)
    // Vent stacks, exposed electrical conduit, foundations and inset fan housings.
    for (const s of [-1, 1]) {
      const edge = x + s * (width / 2 - .72)
      pipe(structure, m.rust, v(edge,.68,face+.30), v(edge,height-.3,face+.30), .24)
      for (let yy = 1.1; yy < height - .3; yy += 1.6) panel(m.chrome, edge, yy, face+.30, .35, .12, .34)
      const fanY = Math.min(height - 1.8, 5.4)
      panel(m.dark, x+s*(width*.27), fanY, face+.12, 1.8, 1.8, .32)
      const fan = mesh(structure,'ring',m.chrome,x+s*(width*.27),fanY,face+.34,1.65,1.65,.55)
      fan.rotation.z = .3
      mesh(structure,'sphere',m.dark,x+s*(width*.27),fanY,face+.38,.30,.30,.20)
      for(let blade=0;blade<7;blade++) {
        const a=blade*Math.PI*2/7
        const l=panel(m.steel,x+s*(width*.27)+Math.cos(a)*.36,fanY+Math.sin(a)*.36,face+.36,.61,.15,.08)
        l.rotation.z=a+.28
      }
      for(let j=-3;j<=3;j++) panel(m.dark,x+s*(width*.27)+j*.21,fanY,face+.46,.025,1.55,.055)
      panel(m.dark, x+s*(width*.31),height+.46,z,3.05,.8,2.7)
      panel(m.steel, x+s*(width*.31),height+.91,z,3.12,.14,2.78)
      for(let j=-5;j<=5;j++) panel(m.chrome,x+s*(width*.31)+j*.24,height+.5,z+1.37,.055,.56,.042)
      mesh(structure,'cylinder',m.dark,x+s*(width*.34),height+1.6,z-1.8,.69,2.36,.69)
      mesh(structure,'cylinder',m.steel,x+s*(width*.34),height+2.81,z-1.8,.93,.24,.93)
      for (let zz = z - depth / 2 + 1; zz < z + depth / 2; zz += 2.5) {
        panel(m.steel, x + s * (width / 2 + .09), height / 2, zz, .22, height, .23)
        panel(m.dark, x + s * (width / 2 + .2), height * .65, zz, .17, 1.0, 1.3)
      }
    }
  }
  function tower(x: number, z: number, height: number) {
    solid(m.dark, x, 1, z, 5.5, 2, 5.5)
    mesh(structure, 'cylinder', m.steel, x, height / 2 + 1, z, 4.8, height, 4.8)
    mesh(structure, 'sphere', m.steel, x, height + 1, z, 4.75, 2.5, 4.75)
    for (let yy = 2; yy < height + 2; yy += 2.2) {
      mesh(structure, 'cylinder', m.dark, x, yy, z, 5.02, .18, 5.02)
    }
    for (const s of [-1, 1]) {
      pipe(structure, m.rust, v(x + s * 2.64, 1, z), v(x + s * 2.64, height + .6, z), .54)
      panel(m.steel, x + s * 2.5, height + 1.4, z, .16, 1.8, 4)
      for (let yy = 2.3; yy < height; yy += 1.4) panel(m.chrome, x + s * 2.65, yy, z, .65, .1, .77)
    }
    mesh(structure, 'cylinder', m.dark, x, height + 2.1, z, .8, 2.4, .8)
    mesh(structure, 'sphere', m.red, x, height + 3.4, z, .36, .36, .36)
  }

  // Rain-slick concrete apron, lane markings and perimeter sea wall.
  panel(m.ground, 0, -.32, 0, 110, .64, 126)
  for (let z = -54; z <= 54; z += 5.5) {
    panel(m.marking, 0, .016, z, .17, .014, 2.2).castShadow = false
    for (const s of [-1, 1]) {
      panel(m.marking, s * 8.4, .015, z, .12, .014, 4.8).castShadow = false
      panel(m.dark, s * 18.7, .021, z, .51, .025, 2.6)
      for (let j = -1; j <= 1; j++) panel(m.chrome, s * 18.7, .035, z + j * .62, .47, .018, .055)
    }
  }
  for (const s of [-1, 1]) {
    solid(m.concrete, s * 53.7, 2.8, 0, 1.6, 5.6, 123)
    solid(m.concrete, 0, 2.8, s * 61, 108, 5.6, 1.6)
    for (let j = -50; j <= 50; j += 7.2) {
      panel(m.steel, s * 52.9, 3.1, j, .9, 6.2, .84)
      panel(m.steel, j, 3.1, s * 60.2, .84, 6.2, .9)
      panel(m.dark, s * 53, 5.7, j, .8, .18, 7.2)
      panel(m.dark, j, 5.7, s * 60.2, 7.2, .18, .8)
      lamp(s * 52.1, 4.4, j, -s * Math.PI / 2)
      lamp(j, 4.4, s * 59.6, s === 1 ? Math.PI : 0)
    }
  }
  building(-26, -17, 15, 13, 8.7, 'HAB / 03')
  building(26, 11, 15, 15, 9.8, 'CONTROL')
  building(-25, 24, 16, 11, 7.5, 'MAINTENANCE')
  building(26, -27, 14, 9, 7, 'PUMP / 02')
  // Additional loading yards and service passages outside the original reactor apron.
  building(-43, -38, 13, 13, 7.3, 'BIO LAB')
  building(42, 38, 13, 12, 9.0, 'QUARANTINE')
  building(-39, 43, 14, 11, 6.6, 'MEDICAL')
  building(40, -47, 13, 10, 8, 'MAINT / 04')
  container(-39, -5, m.olive, 8.5)
  container(41, -9, m.rust, 8.5)
  container(-19, 44, m.pale, 9.5)
  container(17, 47, m.dark, 9.5)
  container(-18, -49, m.dark, 7)
  container(17, -49, m.rust, 7)
  barricade(-38, 17, 5.5)
  barricade(40, 17, 5.5)
  barricade(0, 47, 6)
  barricade(0, -49, 5)
  tower(-39, -19, 11)
  tower(44, 16, 12)
  container(-13, 8, m.olive)
  container(13, -3, m.rust)
  container(-15, -8, m.pale, 6.5)
  container(16, 24, m.dark, 6)
  // Power distribution racks make the main approach a recognisable playable space.
  for (const side of [-1, 1]) {
    const x = side * 12, z = 30
    solid(m.dark, x, 1.12, z, 3.2, 2.24, 2.8)
    for (let xx = -1.15; xx <= 1.2; xx += .57) {
      panel(m.steel,x+xx,1.1,z-1.43,.48,1.82,.12)
      for(let j=0;j<7;j++) panel(m.black,x+xx,.48+j*.17,z-1.51,.36,.054,.055)
    }
    panel(m.rust,x,2.21,z,3.35,.21,2.95)
    panel(m.blue,x,1.99,z-1.53,2.36,.08,.055)
    for (let j=0;j<3;j++) {
      const xx=x+side*(.2+j*.5)
      pipe(structure,m.chrome,v(xx,2.24,z),v(xx,3.6+j*.19,z),.17)
      pipe(structure,m.rust,v(xx,3.6+j*.19,z),v(xx,3.6+j*.19,z+3),.17)
    }
  }
  barricade(-6.6, 17, 4.0)
  barricade(6.9, 11, 4.0)
  barricade(-6.5, -7, 3.8)
  barricade(7.4, -17, 3.8)
  barricade(-20.5, 10, 3.5)
  barricade(20, -9, 3.8)
  // Distinct landmark: the reactor stack at the far end of the main road.
  solid(m.concrete, 0, .7, -31, 13, 1.4, 11)
  mesh(structure, 'cylinder', m.dark, 0, 4.3, -31, 9.8, 6, 9.8)
  mesh(structure, 'cylinder', m.pale, 0, 8, -31, 7.9, 2.5, 7.9)
  mesh(structure, 'cylinder', m.blue, 0, 9.35, -31, 7.45, .3, 7.45)
  mesh(structure, 'taper', m.dark, 0, 10.7, -31, 7.6, 2.45, 7.6)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    const x = Math.cos(a) * 5.1, z = -31 + Math.sin(a) * 5.1
    const rib = mesh(structure, 'armor', m.rust, x, 4.4, z, .64, 5.5, .8)
    rib.rotation.y = -a
    mesh(structure, 'cylinder', m.steel, x, 7.2, z, .8, .22, .8)
  }
  solid(m.dark, 0, 2.2, -25, 4.7, 4.4, 1.4)
  sign(structure, 'REACTOR 07', 'CONTAINMENT LOCKED', 0, 3.2, -24.25, 3.8, 1.25)
  hazard(0, -23.1, 5.6, .72)
  tower(-15, -34, 13)
  tower(15, -34, 18)
  tower(28, -7, 15)
  // Elevated pipe gantry frames the playable corridor while keeping the road open.
  for (const s of [-1, 1]) {
    solid(m.dark, s * 10.8, 3.3, -13, 1.2, 6.6, 1.2)
    panel(m.rust, s * 10.8, .8, -13, 1.45, 1.6, 1.45)
    panel(m.blue, s * 10.8, 3.5, -12.34, .18, 1.8, .08)
  }
  panel(m.steel, 0, 6.7, -13, 23.1, .45, 2.7)
  for (const y of [7.2, 8.0]) {
    pipe(structure, m.rust, v(-13, y, -13.45), v(13, y, -13.45), .65)
    pipe(structure, m.steel, v(-13, y, -12.45), v(13, y, -12.45), .45)
  }
  for (let x = -10; x <= 10; x += 2) {
    panel(m.dark, x, 7.48, -13, .1, 1.8, 2.45)
    panel(m.steel, x, 7.82, -11.6, .1, 1.3, .1)
  }
  panel(m.steel, 0, 8.45, -11.6, 22, .1, .1)
  sign(structure, 'SECTOR 07', 'CONTAINMENT FACILITY', 0, 6.55, -11.53, 4.7, 1.5)
  // Machinery, cables, crates and industrial details in recesses and around walls.
  for (const [x,z] of [[-31,-3],[31,26],[-30,-33],[30,-38],[-7,-36],[8,34],[-23,34]]) {
    solid(m.dark, x, .75, z, 2.1, 1.5, 2.0)
    for (const s of [-1, 1]) {
      mesh(structure, 'armor', m.rust, x + s * .8, .78, z, .26, 1.35, 2.1)
      mesh(structure, 'cylinder', m.chrome, x + s * .65, 1.65, z, .32, .3, .32)
    }
    panel(m.blue, x, .93, z + 1.025, .7, .15, .04)
    for (let i = -2; i <= 2; i++) panel(m.rubber, x + i * .25, .42, z + 1.035, .1, .3, .04)
  }
  for (let i = 0; i < 85; i++) {
    const x = (random() - .5) * 103, z = (random() - .5) * 119
    if (Math.abs(x) < 8 || obstacles.some(box => box.containsPoint(v(x,.3,z)))) continue
    const debris = mesh(structure, 'rock', i % 4 ? m.concrete : m.rust, x, .08, z, .16 + random() * .45, .12, .2 + random() * .4)
    debris.rotation.set(random(), random() * 6, random())
  }
  batchArchitecture(structure)
  // A single low-resolution planar reflection gives cinematic mode real moving puddle reflections.
  const puddleGeometry = new THREE.PlaneGeometry(107, 121)
  const puddles = new Reflector(puddleGeometry, {
    textureWidth: 768, textureHeight: 512, multisample: 0, clipBias: .002,
    shader: {
      uniforms: { color: { value: new THREE.Color() }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 projected; varying vec2 ground;
        varying vec3 worldPosition;
        void main(){ projected=textureMatrix*vec4(position,1.0);ground=position.xy;worldPosition=(modelMatrix*vec4(position,1.0)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float time; varying vec4 projected; varying vec2 ground; varying vec3 worldPosition;
        float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
        void main(){
          float wet=noise(ground*.31)*.65+noise(ground*1.3)*.25+noise(ground*4.1)*.10;
          float mask=smoothstep(.5,.68,wet);
          if(mask<.025) discard;
          vec2 suv=projected.xy/projected.w;
          suv+=vec2(sin(ground.x*21.0+ground.y*9.0+time*3.4),cos(ground.y*18.0-time*4.1))*.00095;
          vec3 reflected=texture2D(tDiffuse,suv).rgb;
          float fresnel=pow(1.0-max(0.0,normalize(cameraPosition-worldPosition).y),2.0);
          gl_FragColor=vec4(reflected*vec3(.73,.83,.88),mask*(.15+fresnel*.61));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  })
  puddles.rotation.x = -Math.PI / 2
  puddles.position.y = .01
  const puddleMaterial = puddles.material as THREE.ShaderMaterial
  puddleMaterial.transparent = true
  puddleMaterial.depthWrite = false
  const reflect = puddles.onBeforeRender
  puddles.onBeforeRender = function (renderer, world, camera, geometry, material, group) {
    if (!world.overrideMaterial) reflect.call(this, renderer, world, camera, geometry, material, group)
  }
  scene.add(puddles)
  const lights: THREE.PointLight[] = []
  function fill(x: number, y: number, z: number, color: number, intensity: number, distance: number) {
    const light = new THREE.PointLight(color, intensity, distance, 2)
    light.position.set(x, y, z)
    scene.add(light); lights.push(light)
  }
  fill(0, 7.7, -26, 0x43efe0, 150, 22)
  fill(-17, 4, -8, 0xff8d48, 85, 14)
  fill(17, 4, 11, 0xff985a, 90, 15)
  fill(0, 6, -11, 0x9adfff, 70, 13)
  fill(-13, 3, 23, 0x65d7ff, 60, 15)
  fill(0, 4, 39, 0xff9c65, 90, 18)
  fill(-39, 4, 31, 0x65d7ff, 100, 23)
  fill(39, 5, -15, 0xff985a, 105, 23)

  const rainCount = 1300
  const rainData = new Float32Array(rainCount * 6)
  for (let i = 0; i < rainCount; i++) {
    rainData[i * 6] = (random() - .5) * 108
    rainData[i * 6 + 1] = random() * 22
    rainData[i * 6 + 2] = (random() - .5) * 122
  }
  const rainGeo = new THREE.BufferGeometry()
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainData, 3).setUsage(THREE.DynamicDrawUsage))
  const rainMaterial = new THREE.LineBasicMaterial({ color: 0x9abacb, transparent: true, opacity: .2, depthWrite: false })
  const rain = new THREE.LineSegments(rainGeo, rainMaterial)
  rain.frustumCulled = false
  scene.add(rain)
  let reflectionTime = 0
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const intersection = new THREE.Vector3()
  function trace(ray: THREE.Ray, range: number) {
    let closest = range
    for (const box of obstacles) {
      if (ray.intersectBox(box, intersection)) closest = Math.min(closest, intersection.distanceTo(ray.origin))
    }
    if (ray.intersectPlane(floor, intersection)) closest = Math.min(closest, intersection.distanceTo(ray.origin))
    return closest
  }
  function blocked(x: number, z: number, radius = .4, feet = 0) {
    return Math.abs(x) > 52.5 - radius || Math.abs(z) > 59.5 - radius || obstacles.some(b => feet < b.max.y && x > b.min.x - radius && x < b.max.x + radius && z > b.min.z - radius && z < b.max.z + radius)
  }
  return {
    obstacles, trace, blocked,
    animate(dt: number, cinematic: boolean) {
      reflectionTime += dt
      puddleMaterial.uniforms.time.value = reflectionTime
      rain.visible = cinematic
      if (!cinematic) return
      for (let i = 0; i < rainCount * 6; i += 6) {
        rainData[i] += dt * 2.1
        rainData[i + 1] -= dt * 22
        if (rainData[i + 1] < 0) { rainData[i + 1] = 22; rainData[i] = (random() - .5) * 108; rainData[i + 2] = (random() - .5) * 122 }
        rainData[i + 3] = rainData[i] - .045
        rainData[i + 4] = rainData[i + 1] + .44
        rainData[i + 5] = rainData[i + 2]
      }
      rainGeo.attributes.position.needsUpdate = true
    },
    detail(enabled: boolean, reflections: boolean) { rain.visible = enabled; puddles.visible = reflections; lights.forEach((light, i) => { light.visible = enabled || i < 3 }) },
    dispose() { puddles.dispose(); puddleGeometry.dispose(); rainGeo.dispose(); rainMaterial.dispose(); structure.children.forEach(child => { if (child instanceof THREE.InstancedMesh) child.dispose() }) },
  }
}
