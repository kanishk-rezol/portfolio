import * as THREE from 'three'
import { createArt } from './art'
import { createArena, type Arena } from './arena'
import { createRifle, createPistol, createZombie, createZombieDog, type InfectedRig } from './models'
import { createAudio } from './audio'
import { createPresentation, type GraphicsQuality } from './presentation'
export type { GraphicsQuality } from './presentation'

export type Weapon = 'rifle' | 'pistol'
export type GameInput = { weapon: Weapon | 'swap' | null; grenade: boolean; firePressed: boolean; keys: Set<string>; moveX: number; moveY: number; firing: boolean; aiming: boolean; lookX: number; lookY: number; gyroYaw: number; gyroPitch: number; reload: boolean; jump: boolean }
export type GameHud = {
  weapon: Weapon; capacity: number; grenades: number; health: number; ammo: number; reserve: number; wave: number; kills: number; remaining: number; status: string
  hit: number; damage: number; aiming: boolean; fps: number
}

type InfectedKind = 'walker' | 'hound' | 'splitter' | 'spitter' | 'runner' | 'offspring'
type Enemy = {
  rig: InfectedRig; health: number; cooldown: number; charge: number; kind: InfectedKind; attack: 'melee' | 'spit'; phase: number; stride: number
}
type Particle = { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number; spin: number }
type Grenade = { mesh: THREE.Group; velocity: THREE.Vector3; life: number }
type Blast = { mesh: THREE.Mesh; light: THREE.PointLight; life: number }
type AcidGlob = { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number }
type AcidPool = { mesh: THREE.Group; life: number; cooldown: number }
type Pickup = { mesh: THREE.Group; phase: number }

const GRID = 52
const CELL = 2.5
const HALF = GRID * CELL / 2
const UP = new THREE.Vector3(0, 1, 0)
function gridCell(x: number, z: number) {
  const cx = THREE.MathUtils.clamp(Math.floor((x + HALF) / CELL), 0, GRID - 1)
  const cz = THREE.MathUtils.clamp(Math.floor((z + HALF) / CELL), 0, GRID - 1)
  return cz * GRID + cx
}
function cellPosition(cell: number, out: THREE.Vector3) {
  return out.set((cell % GRID + .5) * CELL - HALF, 0, (Math.floor(cell / GRID) + .5) * CELL - HALF)
}
function createNavigation(arena: Arena) {
  const walkable = new Uint8Array(GRID * GRID)
  const distances = new Int16Array(GRID * GRID)
  const queue = new Int16Array(GRID * GRID)
  const point = new THREE.Vector3()
  const target = new THREE.Vector3()
  for (let i = 0; i < walkable.length; i++) {
    cellPosition(i, point)
    walkable[i] = Number(!arena.blocked(point.x, point.z, 1.05))
  }
  const neighbors = (index: number) => [
    index % GRID > 0 ? index - 1 : -1, index % GRID < GRID - 1 ? index + 1 : -1,
    index >= GRID ? index - GRID : -1, index < GRID * (GRID - 1) ? index + GRID : -1,
  ]
  return {
    update(player: THREE.Vector3) {
      distances.fill(-1)
      let start = gridCell(player.x, player.z)
      if (!walkable[start]) {
        let closest = Infinity
        for (let i = 0; i < walkable.length; i++) if (walkable[i]) {
          cellPosition(i, point)
          const d = (point.x - player.x) ** 2 + (point.z - player.z) ** 2
          if (d < closest) { closest = d; start = i }
        }
      }
      distances[start] = 0; queue[0] = start
      let head = 0, tail = 1
      while (head < tail) {
        const current = queue[head++]
        for (const next of neighbors(current)) {
          if (next < 0 || !walkable[next] || distances[next] >= 0) continue
          distances[next] = distances[current] + 1
          queue[tail++] = next
        }
      }
    },
    direction(position: THREE.Vector3, player: THREE.Vector3, out: THREE.Vector3) {
      const current = gridCell(position.x, position.z)
      let best = current
      let distance = distances[current] < 0 ? Infinity : distances[current]
      for (const next of neighbors(current)) {
        if (next >= 0 && distances[next] >= 0 && distances[next] < distance) {
          best = next; distance = distances[next]
        }
      }
      if (best === current) return out.set(player.x - position.x, 0, player.z - position.z).normalize()
      cellPosition(best, target)
      return out.set(target.x - position.x, 0, target.z - position.z).normalize()
    }
  }
}

export function createShooter(host: HTMLElement, input: GameInput, mobile: boolean, update: (hud: GameHud) => void, initialQuality: GraphicsQuality) {
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(71, 1, .045, 200)
  camera.rotation.order = 'YXZ'
  const weaponScene = new THREE.Scene()
  const weaponCamera = new THREE.PerspectiveCamera(67, 1, .025, 10)
  const art = createArt()
  const arena = createArena(scene, art)
  const weapons = {
    rifle: { rig: createRifle(art), capacity: 30, ammo: 30, reserve: 150, rate: .105, reload: 1.65 },
    pistol: { rig: createPistol(art), capacity: 12, ammo: 12, reserve: 72, rate: .29, reload: 1.18 },
  }
  weaponScene.add(weapons.rifle.rig.root, weapons.pistol.rig.root)
  weapons.pistol.rig.root.visible = false
  const presentation = createPresentation(host, scene, camera, weaponScene, weaponCamera, initialQuality)
  const audio = createAudio()
  audio.resume()
  const navigation = createNavigation(arena)
  const enemies: Enemy[] = []
  const particles: Particle[] = []
  const grenades: Grenade[] = []
  const blasts: Blast[] = []
  const acidGlobs: AcidGlob[] = []
  const acidPools: AcidPool[] = []
  const pickups: Pickup[] = []
  const raycaster = new THREE.Raycaster()
  const ray = new THREE.Ray()
  const sphere = new THREE.Sphere()
  const temp = new THREE.Vector3()
  const target = new THREE.Vector3()
  const movement = new THREE.Vector3()
  const velocity = new THREE.Vector3()
  const direction = new THREE.Vector3()
  const toPlayer = new THREE.Vector3()
  const position = new THREE.Vector3(0, 1.73, 35)
  const sparkMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.3, 1.35, .25) })
  const blastMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(4,1.85,.40), transparent: true, opacity: .65, depthWrite: false, blending: THREE.AdditiveBlending })
  const shellMaterial = art.m.gold
  const tracerMaterial = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 2.15, .8), transparent: true, opacity: .88, depthWrite: false })
  const sparkGeometry = new THREE.BoxGeometry(.045, .045, .14)
  const trailGeometry = new THREE.CylinderGeometry(.022, .008, 1, 5)
  const tracers: { mesh: THREE.Mesh; life: number }[] = []
  let quality = initialQuality
  let currentWeapon: Weapon = 'rifle'
  let grenadeCount = 3
  let yaw = 0, pitch = -.025, health = 100, wave = 0, kills = 0
  let cooldown = 0, reload = 0, nextWave = 0, recoil = 0, vertical = 0, elapsed = 0, aim = 0, switching = 0
  let hit = 0, damage = 0, hudTimer = 0, navTimer = 0, footstep = 0, reloadClick = false
  let status = 'ELIMINATE THE INFECTED'
  let alert = ''
  let alertTimer = 0
  let stopped = false, paused = false, last = performance.now(), frame = 0, fps = 60
  const muzzleLight = new THREE.PointLight(0xffa05d, 0, 8)
  scene.add(muzzleLight)

  function setQuality(value: GraphicsQuality) {
    quality = value
    presentation.setQuality(value)
    arena.detail(value !== 'performance', value === 'cinematic')
  }
  arena.detail(quality !== 'performance', quality === 'cinematic')
  function updateHud() {
    const weapon = weapons[currentWeapon]
    update({ weapon: currentWeapon, capacity: weapon.capacity, grenades: grenadeCount, health, ammo: weapon.ammo, reserve: weapon.reserve, wave, kills,
      remaining: enemies.length, hit, damage, aiming: aim > .65, fps: Math.round(fps),
      status: health <= 0 ? 'MISSION FAILED' : reload > 0 ? 'RELOADING' : !weapon.ammo && !weapon.reserve ? 'SWITCH WEAPON / COLLECT SUPPLIES' : alertTimer > 0 ? alert : status })
  }
  function spawnEnemy(kind: InfectedKind, x: number, z: number, variant: number) {
    const rig = kind === 'hound'
      ? createZombieDog(art, variant)
      : createZombie(art, variant, kind === 'walker' ? 'normal' : kind)
    rig.model.name = kind
    rig.model.position.set(x, 0, z)
    rig.model.rotation.y = Math.atan2(position.x - x, position.z - z)
    scene.add(rig.model)
    const baseHealth = kind === 'splitter' ? 6 : kind === 'spitter' ? 4 : kind === 'hound' || kind === 'offspring' ? 2 : 3
    enemies.push({
      rig, health: baseHealth + Math.floor(wave / 4), cooldown: .38,
      charge: 0, kind, attack: 'melee', phase: Math.random() * 6, stride: 0,
    })
  }
  function spawnWave() {
    wave++
    status = wave % 3 === 0 ? 'INFECTED HORDE INBOUND' : 'ELIMINATE THE INFECTED'
    alert = 'RUNNERS / SPITTERS / SPLITTERS DETECTED'
    alertTimer = 3
    const locations = [[-4,10],[7,3],[-20,-4],[5,16],[0,8],[10,-20],[-20,16],[19,17],[-12,48],[10,51],[-46,-8],[46,1],[0,-22],[-45,23],[46,-39],[0,-51]]
    const count = Math.min(6 + wave * 2, 24)
    const firstWave: InfectedKind[] = ['walker', 'hound', 'splitter', 'runner', 'spitter', 'walker', 'hound', 'runner']
    const open = locations.filter(([x,z]) => !arena.blocked(x,z,1) && Math.hypot(x - position.x, z - position.z) > 15)
    const choices = open.length ? open : locations.filter(([x,z]) => !arena.blocked(x,z,1))
    for (let i = 0; i < count; i++) {
      const kind: InfectedKind = i < firstWave.length ? firstWave[i] : i % 4 === 0 ? 'spitter' : i % 4 === 1 ? 'runner' : i % 4 === 2 ? 'splitter' : 'hound'
      const [spawnX, z] = choices[i % choices.length]
      let x = spawnX
      if (i >= choices.length) {
        for (const offset of [-2, 2, -4, 4]) {
          if (!arena.blocked(x + offset, z, 1)) { x += offset; break }
        }
      }
      spawnEnemy(kind, x, z, i + wave)
    }
    navigation.update(position)
    updateHud()
  }
  function addParticle(at: THREE.Vector3, material: THREE.Material, vel: THREE.Vector3, life: number, shell = false) {
    if (particles.length > (quality === 'cinematic' ? 200 : 100)) return
    const mesh = new THREE.Mesh(shell ? art.geometries.cylinder : sparkGeometry, material)
    mesh.position.copy(at)
    if (shell) mesh.scale.set(.045, .11, .045)
    scene.add(mesh)
    particles.push({ mesh, velocity: vel, life, spin: Math.random() * 12 - 6 })
  }
  function sparks(at: THREE.Vector3, count: number) {
    for (let i = 0; i < count; i++) addParticle(at, sparkMaterial, new THREE.Vector3((Math.random() - .5) * 7, Math.random() * 5, (Math.random() - .5) * 7), .18 + Math.random() * .42)
  }
  function tracer(from: THREE.Vector3, to: THREE.Vector3) {
    const mesh = new THREE.Mesh(trailGeometry, tracerMaterial)
    const difference = to.clone().sub(from)
    mesh.position.copy(from).addScaledVector(difference, .5)
    mesh.scale.y = difference.length()
    mesh.quaternion.setFromUnitVectors(UP, difference.normalize())
    scene.add(mesh)
    tracers.push({ mesh, life: .045 })
  }
  function pickupAt(at: THREE.Vector3) {
    const group = new THREE.Group()
    art.mesh(group, 'armor', art.m.dark, 0, 0, 0, .53, .29, .34)
    art.mesh(group, 'box', art.m.blue, 0, .155, 0, .44, .035, .24)
    art.mesh(group, 'box', art.m.white, 0, 0, .18, .27, .07, .03)
    group.position.copy(at); group.position.y = .45
    scene.add(group); pickups.push({ mesh: group, phase: Math.random() * 6 })
  }
  function eliminate(enemy: Enemy) {
    kills++
    weapons.rifle.reserve = Math.min(240, weapons.rifle.reserve + (enemy.kind === 'offspring' ? 2 : 5))
    weapons.pistol.reserve = Math.min(96, weapons.pistol.reserve + 2)
    audio.kill()
    const at = enemy.rig.model.position.clone()
    if (kills % 3 === 0) pickupAt(at)
    scene.remove(enemy.rig.model)
    enemy.rig.dispose()
    enemies.splice(enemies.indexOf(enemy), 1)
    if (enemy.kind === 'splitter') {
      // A defeated splitter immediately releases two smaller, faster infected.
      for (const side of [-1, 1]) {
        let x = at.x + side * .85, z = at.z
        if (arena.blocked(x, z, .38)) {
          x = at.x; z = at.z + side * .85
        }
        if (arena.blocked(x, z, .38)) { x = at.x; z = at.z }
        spawnEnemy('offspring', x, z, kills + side + 2)
      }
      for (let i = 0; i < 18; i++) addParticle(at.clone().add(new THREE.Vector3(0, .8, 0)), art.m.acid,
        new THREE.Vector3((Math.random() - .5) * 5, Math.random() * 4, (Math.random() - .5) * 5), .25 + Math.random() * .55)
      alert = 'SPLITTER DEFEATED / TWO INFECTED RELEASED'
      alertTimer = 2.8
    }
  }
  function selectWeapon(value: Weapon) {
    if (currentWeapon === value) return
    weapons[currentWeapon].rig.root.visible = false
    currentWeapon = value
    weapons[currentWeapon].rig.root.visible = true
    reload = 0; cooldown = .25; switching = .32; recoil = 0
    audio.reload(); updateHud()
  }
  function shoot() {
    const weapon = weapons[currentWeapon], rig = weapon.rig
    if (reload || switching > 0 || cooldown > 0 || !weapon.ammo) return
    weapon.ammo--; cooldown = weapon.rate; recoil = Math.min(.22, recoil + (currentWeapon === 'rifle' ? .088 : .15))
    pitch = Math.min(1.35, pitch + (currentWeapon === 'rifle' ? .008 : .018))
    rig.flash.visible = true; rig.flash.rotation.z = Math.random() * Math.PI
    rig.light.intensity = 8; muzzleLight.intensity = 23
    audio.shot()
    const spread = aim > .65 ? .0012 : .006 + velocity.length() * .0005
    raycaster.setFromCamera(new THREE.Vector2((Math.random() - .5) * spread, (Math.random() - .5) * spread), camera)
    const shotRay = raycaster.ray
    let distance = arena.trace(shotRay, 120)
    let victim: Enemy | undefined
    let critical = false
    for (const enemy of enemies) {
      const p = enemy.rig.model.position, s = enemy.rig.scale
      const zones = enemy.kind === 'hound'
        ? [{y:.65,r:.48,z:0,critical:false},{y:.91,r:.26,z:.53,critical:true},{y:.59,r:.29,z:-.46,critical:false}]
        : [{y:1.35,r:.36,z:0,critical:false},{y:1.90,r:.21,z:.06,critical:true},{y:.65,r:.33,z:0,critical:false}]
      for (const zone of zones) {
        sphere.center.set(p.x+Math.sin(enemy.rig.model.rotation.y)*zone.z*s,p.y+zone.y*s,p.z+Math.cos(enemy.rig.model.rotation.y)*zone.z*s)
        sphere.radius=zone.r*s
        const intersect = shotRay.intersectSphere(sphere, temp)
        if(intersect && intersect.distanceTo(shotRay.origin)<distance){victim=enemy;critical=zone.critical;distance=intersect.distanceTo(shotRay.origin)}
      }
    }
    const end = shotRay.at(distance, new THREE.Vector3())
    const muzzle = rig.muzzle.getWorldPosition(new THREE.Vector3()).applyMatrix4(camera.matrixWorld)
    muzzleLight.position.copy(muzzle)
    tracer(muzzle, end)
    const shellPos = new THREE.Vector3(.31, -.22, -.6).applyMatrix4(camera.matrixWorld)
    addParticle(shellPos, shellMaterial, new THREE.Vector3(2.3, 2.5, .9).applyQuaternion(camera.quaternion), .65, true)
    if(victim) {
      victim.health -= critical ? 3 : currentWeapon === 'rifle' ? 1 : 2
      hit = victim.health <= 0 ? 1 : .65
      if(victim.health<=0) eliminate(victim)
      else audio.impact()
    } else if(distance < 118) sparks(end,4)
    updateHud()
  }
  function throwGrenade() {
    if (grenadeCount <= 0) return
    grenadeCount--
    const grenade = new THREE.Group()
    art.mesh(grenade,'sphere',art.m.olive,0,0,0,.19,.24,.19)
    for(let y=-.075;y<=.075;y+=.05)art.mesh(grenade,'cylinder',art.m.dark,0,y,0,.185,.014,.185)
    art.mesh(grenade,'armor',art.m.steel,0,.13,0,.12,.07,.10)
    art.mesh(grenade,'ring',art.m.chrome,.071,.14,0,.065,.065,.06)
    art.mesh(grenade,'sphere',art.m.red,0,.17,0,.035,.035,.035)
    grenade.position.copy(position).add(new THREE.Vector3(.24,-.22,-.65).applyQuaternion(camera.quaternion))
    const launch = new THREE.Vector3(0,.14,-1).applyQuaternion(camera.quaternion).multiplyScalar(12)
    launch.y += 4
    scene.add(grenade);grenades.push({mesh:grenade,velocity:launch,life:2.4})
    audio.reload();updateHud()
  }
  function explode(at: THREE.Vector3) {
    const blast = new THREE.Mesh(art.geometries.sphere,blastMaterial)
    blast.position.copy(at);blast.scale.setScalar(.12)
    const light = new THREE.PointLight(0xff9a3c,210,16);light.position.copy(at)
    scene.add(blast,light);blasts.push({mesh:blast,light,life:.38})
    audio.explosion()
    for(let i=0;i<48;i++) addParticle(at,sparkMaterial,new THREE.Vector3((Math.random()-.5)*18,Math.random()*11,(Math.random()-.5)*18),.25+Math.random()*.85)
    const canReach=(p:THREE.Vector3)=>{
      const d=p.distanceTo(at)
      if(d>7.5)return false
      ray.origin.copy(at);ray.direction.copy(p).sub(at).normalize()
      return arena.trace(ray,d+.05)>=d-.1
    }
    for(const enemy of [...enemies]){
      const p=enemy.rig.model.position.clone();p.y = enemy.kind === 'hound' ? .6 : enemy.rig.scale * 1.1
      if(canReach(p)){eliminate(enemy);hit=1}
    }
    if(canReach(position)&&position.distanceTo(at)<4){health=Math.max(0,health-24);damage=1}
    updateHud()
  }
  function spitAcid(enemy: Enemy) {
    const start = enemy.rig.model.position.clone().add(new THREE.Vector3(0, 1.9 * enemy.rig.scale, 0))
    const aimPoint = position.clone().addScaledVector(velocity, .18)
    aimPoint.y -= .55
    const launch = aimPoint.sub(start).normalize().multiplyScalar(15)
    launch.y += 1.8
    const glob = new THREE.Mesh(art.geometries.sphere, art.m.acid)
    glob.name = 'acid glob'
    glob.scale.set(.20, .20, .32)
    glob.position.copy(start)
    scene.add(glob)
    acidGlobs.push({ mesh: glob, velocity: launch, life: 2.6 })
    audio.acid()
  }
  function splashAcid(at: THREE.Vector3) {
    for (let i = 0; i < 12; i++) addParticle(at, art.m.acid,
      new THREE.Vector3((Math.random() - .5) * 6, Math.random() * 3, (Math.random() - .5) * 6), .27 + Math.random() * .4)
    if (arena.blocked(at.x, at.z, .12)) return
    if (acidPools.length >= 10) {
      scene.remove(acidPools[0].mesh)
      acidPools.shift()
    }
    const pool = new THREE.Group()
    pool.position.set(at.x, .046, at.z)
    art.mesh(pool, 'sphere', art.m.growth, 0, 0, 0, 2.5, .045, 2.25)
    art.mesh(pool, 'sphere', art.m.acid, -.3, .022, .10, .74, .027, .55)
    art.mesh(pool, 'sphere', art.m.acid, .4, .015, -.43, .5, .02, .3)
    scene.add(pool)
    acidPools.push({ mesh: pool, life: 5, cooldown: 0 })
  }
  function updateEnemies(dt: number) {
    navTimer -= dt
    if (navTimer <= 0) { navigation.update(position); navTimer = .48 }
    for (const enemy of enemies) {
      const model = enemy.rig.model, p = model.position
      const dog = enemy.kind === 'hound'
      const splitter = enemy.kind === 'splitter'
      const spitter = enemy.kind === 'spitter'
      const runner = enemy.kind === 'runner'
      const offspring = enemy.kind === 'offspring'
      toPlayer.set(position.x - p.x, 0, position.z - p.z)
      const distance = toPlayer.length()
      toPlayer.normalize()
      target.set(p.x, (dog ? .65 : 1.3) * enemy.rig.scale, p.z)
      ray.origin.copy(target)
      ray.direction.copy(position).sub(target).normalize()
      const visible = arena.trace(ray, distance + 2) >= target.distanceTo(position) - .25
      const range = dog ? 1.75 : offspring ? 1.15 : 1.52
      const desiredRange = spitter ? 9.5 : range * .8
      if (!visible) navigation.direction(p, position, direction)
      else if (distance > desiredRange) direction.copy(toPlayer)
      else if (spitter && distance > range + .5 && distance < 7) direction.copy(toPlayer).multiplyScalar(-.4)
      else direction.set(0, 0, 0)
      for (const other of enemies) {
        if (other === enemy) continue
        temp.copy(p).sub(other.rig.model.position)
        const spacing = temp.length()
        if (spacing > .01 && spacing < 1.0) direction.addScaledVector(temp, (1 - spacing) / spacing * .8)
      }
      if (direction.lengthSq() > 1) direction.normalize()
      const pace = (dog ? 5.5 : runner ? 4.9 : offspring ? 4.3 : splitter ? 2.2 : spitter ? 2.45 : 2.6) + Math.min(wave * .1, 1.25)
      const speed = pace * dt * (enemy.charge > 0 ? dog ? 1.18 : .22 : 1)
      const radius = dog ? .45 : offspring ? .3 : .44
      const dx = direction.x * speed, dz = direction.z * speed
      if (!arena.blocked(p.x + dx, p.z, radius)) p.x += dx
      if (!arena.blocked(p.x, p.z + dz, radius)) p.z += dz
      const desiredYaw = Math.atan2(visible ? toPlayer.x : direction.x, visible ? toPlayer.z : direction.z)
      const angle = Math.atan2(Math.sin(desiredYaw - model.rotation.y), Math.cos(desiredYaw - model.rotation.y))
      model.rotation.y += angle * Math.min(1, dt * 8)
      enemy.stride = THREE.MathUtils.lerp(enemy.stride, direction.length() * (enemy.charge > 0 ? .4 : 1), dt * 8)
      enemy.rig.animate(elapsed + enemy.phase, enemy.stride, enemy.charge > 0)
      enemy.cooldown -= dt
      if (enemy.charge > 0) {
        enemy.charge -= dt
        if (enemy.charge <= 0) {
          if (enemy.attack === 'spit') {
            if (visible && distance < 25) spitAcid(enemy)
            enemy.cooldown = 2.5
          } else {
            if (visible && distance < range + .38 && position.y < (dog || offspring ? 2.0 : 2.3)) {
              const amount = (dog ? 10 : runner ? 11 : offspring ? 7 : splitter ? 17 : 14) + Math.min(4, Math.floor(wave / 3))
              health = Math.max(0, health - amount)
              damage = 1; audio.damage(); updateHud()
            }
            enemy.cooldown = runner ? .68 : dog ? .85 : .95
          }
        }
      } else if (visible && distance < range && enemy.cooldown <= 0) {
        enemy.attack = 'melee'
        enemy.charge = dog || offspring || runner ? .23 : .42
        audio.infected(dog)
      } else if (spitter && visible && distance < 22 && enemy.cooldown <= 0) {
        enemy.attack = 'spit'
        enemy.charge = .8
        audio.infected(false)
      }
    }
  }
  function updateAcid(dt: number) {
    for (let i = acidGlobs.length - 1; i >= 0; i--) {
      const glob = acidGlobs[i]
      glob.life -= dt
      glob.velocity.y -= dt * 3
      const distance = glob.velocity.length() * dt
      ray.origin.copy(glob.mesh.position)
      ray.direction.copy(glob.velocity).normalize()
      const wall = arena.trace(ray, distance + .001)
      sphere.center.copy(position)
      sphere.center.y -= .5
      sphere.radius = .65
      const intersection = ray.intersectSphere(sphere, temp)
      const playerHit = intersection && intersection.distanceTo(ray.origin) <= Math.min(wall, distance)
      if (playerHit) {
        health = Math.max(0, health - 12)
        damage = 1; audio.damage(); updateHud()
      }
      if (playerHit || wall <= distance || glob.life <= 0) {
        splashAcid(ray.at(Math.min(wall, distance), new THREE.Vector3()))
        scene.remove(glob.mesh)
        acidGlobs.splice(i, 1)
      } else {
        glob.mesh.position.addScaledVector(glob.velocity, dt)
        glob.mesh.rotation.y += dt * 7
      }
    }
    for (let i = acidPools.length - 1; i >= 0; i--) {
      const pool = acidPools[i]
      pool.life -= dt; pool.cooldown -= dt
      if (pool.life <= 0) {
        scene.remove(pool.mesh)
        acidPools.splice(i, 1)
      } else {
        pool.mesh.scale.setScalar(Math.min(1, pool.life))
        if (pool.cooldown <= 0 && position.y < 1.9 && Math.hypot(position.x - pool.mesh.position.x, position.z - pool.mesh.position.z) < 1.2) {
          pool.cooldown = .65
          health = Math.max(0, health - 4)
          damage = .7; audio.damage(); updateHud()
        }
      }
    }
  }
  function updateEffects(dt: number) {
    for(let i=grenades.length-1;i>=0;i--){
      const g=grenades[i],p=g.mesh.position
      g.life-=dt;g.velocity.y-=dt*13
      const next=p.clone().addScaledVector(g.velocity,dt)
      if(arena.blocked(next.x,p.z,.12,Math.max(0,next.y-.12))){g.velocity.x*=-.48;next.x=p.x}
      if(arena.blocked(p.x,next.z,.12,Math.max(0,next.y-.12))){g.velocity.z*=-.48;next.z=p.z}
      if(next.y<.16){next.y=.16;g.velocity.y=Math.abs(g.velocity.y)*.43;g.velocity.x*=.72;g.velocity.z*=.72}
      p.copy(next);g.mesh.rotation.x+=dt*9;g.mesh.rotation.z+=dt*5
      if(g.life<=0){explode(p);scene.remove(g.mesh);grenades.splice(i,1)}
    }
    for(let i=blasts.length-1;i>=0;i--){
      const blast=blasts[i];blast.life-=dt
      blast.mesh.scale.setScalar(.25+(1-blast.life/.38)*9)
      blast.light.intensity=Math.max(0,blast.life/.38*210)
      if(blast.life<=0){scene.remove(blast.mesh,blast.light);blasts.splice(i,1)}
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.life -= dt; p.velocity.y -= dt * 11
      p.mesh.position.addScaledVector(p.velocity, dt)
      p.mesh.rotation.x += dt * p.spin; p.mesh.rotation.z += dt * p.spin * .6
      if (p.mesh.position.y < .04) { p.mesh.position.y = .04; p.velocity.y *= -.35; p.velocity.x *= .7; p.velocity.z *= .7 }
      if (p.life <= 0) { scene.remove(p.mesh); particles.splice(i, 1) }
    }
    for (let i = tracers.length - 1; i >= 0; i--) {
      tracers[i].life -= dt
      if (tracers[i].life <= 0) { scene.remove(tracers[i].mesh); tracers.splice(i, 1) }
    }
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pickup = pickups[i]
      pickup.mesh.position.y = .46 + Math.sin(elapsed * 3 + pickup.phase) * .13
      pickup.mesh.rotation.y += dt
      if (Math.hypot(pickup.mesh.position.x - position.x, pickup.mesh.position.z - position.z) < 1.4) {
        health = Math.min(100, health + 14); weapons.rifle.reserve=Math.min(240,weapons.rifle.reserve+30);weapons.pistol.reserve=Math.min(96,weapons.pistol.reserve+12)
        grenadeCount=Math.min(3,grenadeCount+1)
        scene.remove(pickup.mesh); pickups.splice(i, 1); audio.reload(); updateHud()
      }
    }
  }
  function tick(now: number) {
    if(stopped)return
    frame=requestAnimationFrame(tick)
    const delta=(now-last)/1000,dt=Math.min(delta,.055)
    last=now
    if(paused||health<=0)return
    if(delta>0)fps=THREE.MathUtils.lerp(fps,Math.min(160,1/delta),.05)
    elapsed+=dt
    if(input.weapon){selectWeapon(input.weapon==='swap'?(currentWeapon==='rifle'?'pistol':'rifle'):input.weapon);input.weapon=null}
    if(input.grenade){throwGrenade();input.grenade=false}
    const weapon=weapons[currentWeapon],rig=weapon.rig
    const sensitivity=mobile?.0035:.0025
    const zoomScale=1-aim*.55
    yaw-=input.lookX*sensitivity*zoomScale
    pitch=THREE.MathUtils.clamp(pitch-input.lookY*sensitivity*zoomScale,-1.35,1.35)
    if(mobile){
      yaw+=input.gyroYaw*zoomScale
      pitch=THREE.MathUtils.clamp(pitch+input.gyroPitch*zoomScale,-1.35,1.35)
    }
    input.lookX=0;input.lookY=0;input.gyroYaw=0;input.gyroPitch=0
    const x=Number(input.keys.has('KeyD'))-Number(input.keys.has('KeyA'))+input.moveX
    const z=Number(input.keys.has('KeyS'))-Number(input.keys.has('KeyW'))+input.moveY
    const sprint=input.keys.has('ShiftLeft')&&!input.aiming&&!input.firing
    aim=THREE.MathUtils.lerp(aim,input.aiming&&!reload&&!switching?1:0,Math.min(1,dt*12))
    movement.set(x,0,z)
    if(movement.lengthSq()>1)movement.normalize()
    movement.applyAxisAngle(UP,yaw).multiplyScalar(sprint?9:5.6-aim*2.3)
    velocity.lerp(movement,Math.min(1,dt*13))
    if(!arena.blocked(position.x+velocity.x*dt,position.z,.38))position.x+=velocity.x*dt
    if(!arena.blocked(position.x,position.z+velocity.z*dt,.38))position.z+=velocity.z*dt
    if((input.keys.has('Space')||input.jump)&&position.y<=1.731)vertical=5.5
    input.jump=false;vertical-=17*dt
    position.y=Math.max(1.73,position.y+vertical*dt)
    if(position.y<=1.73)vertical=0
    const stride=Math.min(velocity.length()/5.6,1.4),bob=elapsed*(sprint?13:10)
    camera.position.copy(position);camera.position.y+=Math.sin(bob)*stride*.034*(1-aim*.7)
    camera.rotation.set(pitch,yaw,Math.sin(bob*.5)*.004*stride)
    const baseFov=camera.aspect<1?83:71
    camera.fov=baseFov-aim*(currentWeapon==='rifle'?34:18)
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
    weaponCamera.fov=(weaponCamera.aspect<1?72:67)-aim*(currentWeapon==='rifle'?0:12)
    weaponCamera.updateProjectionMatrix()
    footstep-=dt
    if(stride>.15&&vertical===0&&footstep<=0){audio.step();footstep=sprint?.31:.46}
    recoil=Math.max(0,recoil-dt*1.05);cooldown=Math.max(0,cooldown-dt);switching=Math.max(0,switching-dt)
    if((input.reload||input.keys.has('KeyR')||weapon.ammo===0)&&reload<=0&&weapon.ammo<weapon.capacity&&weapon.reserve>0){
      reload=weapon.reload;reloadClick=false;audio.reload();updateHud()
    }
    input.reload=false
    if(reload>0){
      reload-=dt
      if(reload<weapon.reload*.44&&!reloadClick){reloadClick=true;audio.reload()}
      if(reload<=0){reload=0;const take=Math.min(weapon.capacity-weapon.ammo,weapon.reserve);weapon.ammo+=take;weapon.reserve-=take;updateHud()}
    }
    const loading=reload>0?Math.sin(reload/weapon.reload*Math.PI):0
    const portrait=camera.aspect<1
    const isRifle=currentWeapon==='rifle'
    // A rifle scope looks through the world camera; the pistol aligns its reflex dot to center screen.
    const aimingY=isRifle?-.17:.057
    rig.root.visible = !(isRifle && aim > .65)
    rig.root.position.set((portrait?.15:.255)*(1-aim)+Math.sin(bob*.5)*.012*stride*(1-aim*.75)+loading*.1,
      (isRifle?-.30:-.24)+aim*aimingY+Math.cos(bob)*.013*stride*(1-aim*.75)-loading*.19-switching*.45,
      (isRifle?-.55:-.41)+recoil*(1-aim*.55)-aim*(isRifle?.09:.05))
    rig.root.rotation.set(recoil*(.8-aim*.45)-loading*.32+stride*.025*(1-aim*.7),loading*-.3,-.025*(1-aim)-loading*.35)
    rig.mag.position.y=(isRifle?-.13:-.17)-Math.sin(loading*Math.PI*.5)*.34
    rig.mag.rotation.x=loading*-.6
    rig.support.position.y=(isRifle?-.10:-.08)-loading*.17
    rig.support.position.z=(isRifle?-.38:-.02)+loading*.18
    rig.root.updateMatrixWorld(true)
    rig.light.intensity=Math.max(0,rig.light.intensity-dt*160)
    muzzleLight.intensity=Math.max(0,muzzleLight.intensity-dt*400)
    rig.flash.visible=rig.light.intensity>0
    if (input.firing || input.firePressed) shoot()
    input.firePressed = false
    updateEnemies(dt); updateEffects(dt); updateAcid(dt)
    alertTimer = Math.max(0, alertTimer - dt)
    if(!enemies.length){
      status='SECTOR SECURED / RESUPPLYING';nextWave+=dt
      if(nextWave>3.2){
        nextWave=0;health=Math.min(100,health+23)
        for(const w of Object.values(weapons)){w.ammo=w.capacity;w.reserve=w===weapons.rifle?150:72}
        grenadeCount=Math.min(3,grenadeCount+2);spawnWave()
      }
    }
    hit=Math.max(0,hit-dt*5);damage=Math.max(0,damage-dt*1.8)
    arena.animate(dt,quality!=='performance')
    hudTimer+=dt
    if(hudTimer>=.085||health<=0){hudTimer=0;updateHud()}
    presentation.draw(elapsed,dt)
    if(health<=0){audio.pause(true);updateHud()}
  }
  camera.position.copy(position);camera.rotation.set(pitch,yaw,0)
  setQuality(initialQuality);spawnWave();frame=requestAnimationFrame(tick)
  return {
    setQuality,
    pause(value:boolean){paused=value;audio.pause(value);if(value)presentation.draw(elapsed,0)},
    resumeAudio:audio.resume,
    dispose(){
      stopped=true;cancelAnimationFrame(frame)
      enemies.forEach(enemy=>enemy.rig.dispose())
      Object.values(weapons).forEach(weapon=>weapon.rig.dispose());arena.dispose()
      sparkMaterial.dispose();blastMaterial.dispose();tracerMaterial.dispose()
      sparkGeometry.dispose();trailGeometry.dispose();art.dispose();audio.dispose();presentation.dispose()
    }
  }
}
