import * as THREE from 'three'
import { batchArchitecture, batchRig, type Art } from './art'

export function createRifle(art: Art) {
  const { m, mesh } = art
  const root = new THREE.Group()
  const frame = new THREE.Group()
  root.add(frame)
  function box(material: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number, rounded = true) {
    return mesh(frame, rounded ? 'armor' : 'box', material, x, y, z, w, h, d)
  }
  function barrel(material: THREE.Material, z: number, diameter: number, length: number, y = .03) {
    const part = mesh(frame, 'cylinder', material, 0, y, z, diameter, length, diameter)
    part.rotation.x = Math.PI / 2
    return part
  }
  // Original C-07 coil rifle: milled receiver, radiator shroud, optic, and exposed magnetic rails.
  box(m.dark, 0, 0, -.07, .18, .18, .68)
  box(m.olive, 0, .035, -.07, .21, .12, .41)
  box(m.steel, 0, -.045, -.075, .20, .09, .45)
  box(m.rubber, 0, -.10, .26, .13, .18, .16)
  box(m.dark, 0, -.06, .19, .15, .09, .23)
  box(m.steel, 0, .045, -.43, .19, .13, .29)
  barrel(m.chrome, -.58, .061, .3)
  barrel(m.dark, -.74, .095, .13)
  barrel(m.steel, -.79, .105, .045)
  barrel(m.black, -.816, .068, .013)
  for (const s of [-1, 1]) {
    box(m.dark, s * .105, .03, -.46, .045, .14, .29)
    box(m.blue, s * .13, .055, -.45, .012, .023, .21)
    for (let z = -.53; z < -.31; z += .035) {
      box(m.black, s * .132, -.005, z, .008, .047, .018, false)
    }
    for (const z of [.06, -.19, -.29]) {
      const screw = mesh(frame, 'hex', m.chrome, s * .11, .051, z, .021, .008, .021)
      screw.rotation.z = Math.PI / 2
    }
    box(m.rust, s * .109, -.035, .045, .015, .035, .14)
    box(m.black, s * .092, -.066, -.16, .032, .05, .09)
  }
  box(m.dark, 0, .112, -.16, .105, .025, .62)
  for (let z = -.45; z < .13; z += .048) box(m.steel, 0, .13, z, .119, .016, .019, false)
  box(m.black, 0, .165, -.11, .105, .07, .17)
  box(m.dark, 0, .21, -.11, .124, .07, .16)
  const lens = mesh(frame, 'ring', m.chrome, 0, .23, -.018, .12, .12, .13)
  lens.rotation.y = Math.PI
  const lensMaterial = new THREE.MeshStandardMaterial({ color: 0x639faa, metalness: .25, roughness: .13, transparent: true, opacity: .22, depthWrite: false })
  const glass = mesh(frame, 'sphere', lensMaterial, 0, .23, -.026, .081, .081, .012)
  glass.castShadow = false
  box(m.red, 0, .232, -.006, .003, .003, .003)
  box(m.dark, 0, .197, -.197, .135, .145, .06)
  box(m.black, 0, -.113, .056, .11, .06, .15)
  const grip = box(m.rubber, 0, -.18, .10, .10, .24, .11)
  grip.rotation.x = -.24
  box(m.steel, 0, -.127, -.07, .13, .032, .21)
  const mag = new THREE.Group()
  root.add(mag)
  mag.position.set(0, -.13, -.16)
  mesh(mag, 'armor', m.dark, 0, -.09, .015, .115, .23, .15).rotation.x = -.16
  for (let i = 0; i < 5; i++) mesh(mag, 'box', m.steel, 0, -.045 - i * .032, .092 + i * .005, .088, .014, .018)
  mesh(mag, 'armor', m.steel, 0, -.22, .04, .135, .032, .17)
  // Armored gloves, articulated finger plates and forearm fabric.
  const hands = new THREE.Group()
  root.add(hands)
  const support = new THREE.Group()
  support.position.set(-.127, -.10, -.38)
  hands.add(support)
  mesh(support, 'armor', m.rubber, 0, 0, 0, .13, .12, .19)
  mesh(support, 'armor', m.olive, -.065, -.015, .013, .065, .12, .12)
  for (let i = 0; i < 4; i++) mesh(support, 'armor', m.dark, .025, .043, -.069 + i * .039, .123, .039, .035)
  const sleeve1 = mesh(support, 'armor', m.rubber, -.116, -.12, .22, .14, .15, .52)
  sleeve1.rotation.set(-.36, -.42, .1)
  mesh(support, 'armor', m.olive, -.1, -.088, .18, .15, .105, .19).rotation.y = -.42
  mesh(hands, 'armor', m.rubber, .045, -.177, .105, .13, .16, .13)
  for (let i = 0; i < 4; i++) mesh(hands, 'armor', m.dark, -.003, -.122 - i * .028, .047, .089, .023, .055)
  const sleeve2 = mesh(hands, 'armor', m.rubber, .135, -.27, .35, .17, .18, .52)
  sleeve2.rotation.set(-.24, .22, -.16)
  mesh(hands, 'armor', m.olive, .116, -.205, .27, .16, .115, .2).rotation.y = .22
  batchArchitecture(frame)
  batchArchitecture(mag)
  const muzzle = new THREE.Object3D()
  muzzle.position.set(0, .03, -.83)
  root.add(muzzle)
  const flash = new THREE.Group()
  muzzle.add(flash)
  const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.5, 2.0, .65), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
  const flare = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, .65, .10), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
  mesh(flash, 'sphere', core, 0, 0, -.06, .13, .13, .28)
  for (let i = 0; i < 4; i++) {
    const streak = mesh(flash, 'taper', flare, 0, 0, -.09, .045, .45, .045)
    streak.rotation.set(Math.PI / 2 + Math.cos(i * 1.57) * .62, 0, Math.sin(i * 1.57) * .62)
  }
  flash.visible = false
  const light = new THREE.PointLight(0xffb263, 0, 3)
  muzzle.add(light)
  return { root, mag, support, muzzle, flash, light, dispose() {
    core.dispose(); flare.dispose(); lensMaterial.dispose()
    root.traverse(child => { if (child instanceof THREE.InstancedMesh) child.dispose() })
  } }
}

export function createPistol(art: Art) {
  const { m, mesh } = art
  const root = new THREE.Group()
  const frame = new THREE.Group()
  root.add(frame)
  mesh(frame, 'armor', m.dark, 0, .035, -.12, .125, .105, .39)
  mesh(frame, 'armor', m.steel, 0, .105, -.13, .129, .093, .39)
  mesh(frame, 'armor', m.black, 0, .035, -.283, .12, .085, .11)
  const barrel = mesh(frame, 'cylinder', m.chrome, 0, .098, -.325, .055, .065, .055)
  barrel.rotation.x = Math.PI / 2
  mesh(frame, 'cylinder', m.black, 0, .098, -.36, .035, .012, .035).rotation.x = Math.PI / 2
  for (const side of [-1,1]) {
    for(let i=0;i<7;i++) {
      mesh(frame,'box',m.black,side*.066,.105,-.02-i*.018,.012,.065,.008).rotation.x = -.15
    }
    mesh(frame,'box',m.rust,side*.065,.073,-.235,.008,.022,.075)
  }
  const grip = mesh(frame, 'armor', m.rubber, 0, -.073, .005, .11, .22, .125)
  grip.rotation.x = -.22
  for (let i=0;i<5;i++) mesh(frame,'box',m.dark,0,-.03-i*.026,.074+i*.004,.097,.012,.013)
  mesh(frame,'armor',m.dark,0,-.026,-.095,.105,.03,.16)
  mesh(frame,'box',m.dark,0,.151,-.301,.028,.016,.028)
  mesh(frame,'box',m.blue,0,.160,-.301,.012,.007,.014)
  mesh(frame,'box',m.dark,-.040,.154,.018,.018,.016,.022)
  mesh(frame,'box',m.dark,.040,.154,.018,.018,.016,.022)
  // Micro reflex optic mounted on the slide, aligned at (0, 0.183, -0.035) when aiming.
  mesh(frame,'box',m.dark,0,.156,-.035,.088,.012,.082)
  mesh(frame,'box',m.dark,-.040,.183,-.035,.008,.044,.026)
  mesh(frame,'box',m.dark,.040,.183,-.035,.008,.044,.026)
  mesh(frame,'box',m.dark,0,.203,-.035,.088,.008,.026)
  const reflexLens = new THREE.MeshStandardMaterial({ color: 0x62a8b8, metalness: .2, roughness: .12, transparent: true, opacity: .16, depthWrite: false })
  const reflexGlass = mesh(frame,'box',reflexLens,0,.183,-.035,.072,.036,.004)
  reflexGlass.castShadow = false
  mesh(frame,'sphere',m.red,0,.183,-.032,.0042,.0042,.0042)
  const mag = new THREE.Group(); mag.position.set(0,-.17,.037); root.add(mag)
  mesh(mag,'armor',m.chrome,0,-.035,0,.082,.15,.085)
  mesh(mag,'armor',m.black,0,-.112,.012,.11,.025,.11)
  const support = new THREE.Group()
  support.position.set(-.07,-.08,-.02); root.add(support)
  mesh(support,'armor',m.rubber,0,0,0,.11,.14,.15)
  for(let i=0;i<4;i++)mesh(support,'armor',m.dark,.033,.041-i*.028,-.075,.09,.023,.065)
  mesh(support,'armor',m.olive,-.09,-.10,.15,.13,.14,.37).rotation.set(-.35,-.36,.15)
  mesh(root,'armor',m.rubber,.032,-.1,.04,.13,.17,.12)
  mesh(root,'armor',m.olive,.115,-.22,.24,.15,.17,.42).rotation.set(-.35,.28,-.12)
  batchArchitecture(frame); batchArchitecture(mag)
  const muzzle = new THREE.Object3D(); muzzle.position.set(0,.10,-.365); root.add(muzzle)
  const flash = new THREE.Group(); muzzle.add(flash)
  const flare = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.8, 1.9, .36), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
  mesh(flash,'sphere',flare,0,0,-.035,.12,.12,.24)
  mesh(flash,'sphere',flare,0,0,-.09,.06,.06,.35)
  flash.visible = false
  const light = new THREE.PointLight(0xffb263,0,3); muzzle.add(light)
  return {root,mag,support,muzzle,flash,light, dispose() {
    flare.dispose()
    reflexLens.dispose()
    root.traverse(child=>{if(child instanceof THREE.InstancedMesh)child.dispose()})
  }}
}

export type InfectedRig = { model: THREE.Group; animate(time: number, stride: number, attacking: boolean): void; scale: number; dispose(): void }
export function createZombie(art: Art, variant: number, form: 'normal' | 'splitter' | 'spitter' | 'runner' | 'offspring' = 'normal'): InfectedRig {
  const { m, mesh } = art
  const model = new THREE.Group()
  const torso = new THREE.Group(); torso.position.y=1.15; model.add(torso)
  const splitter = form === 'splitter'
  const spitter = form === 'spitter'
  const runner = form === 'runner'
  const clothing = spitter ? m.clothDark : splitter || runner || variant % 2 ? m.clothRust : m.cloth
  mesh(torso,'sphere',clothing,0,.18,0,.57,.67,.32)
  mesh(torso,'sphere',clothing,0,-.07,.014,.43,.38,.30)
  mesh(torso,'sphere',m.skin,0,.49,.012,.23,.22,.23)
  mesh(torso,'sphere',m.skinShade,-.22,.26,.03,.18,.35,.25)
  // Ragged worker clothing, frayed hems and layered equipment remnants.
  for(const side of [-1,1]) {
    mesh(torso,'armor',clothing,side*.19,.23,.066,.26,.46,.19).rotation.z=side*.10
    mesh(torso,'armor',m.clothDark,side*.18,.02,.155,.16,.11,.053).rotation.z=side*.2
    mesh(torso,'box',m.clothDark,side*.17,-.20,.14,.14,.085,.036).rotation.z=side*.3
    mesh(torso,'sphere',m.skinShade,side*.11,.01,.174,.105,.093,.045)
  }
  mesh(torso,'box',m.clothDark,0,.03,.18,.055,.53,.031).rotation.z=-.15
  mesh(torso,'box',m.rust,-.14,.31,.19,.104,.082,.027)
  mesh(torso,'armor',m.clothDark,0,-.20,.012,.49,.13,.35)
  mesh(torso,'armor',m.steel,.018,-.20,.192,.092,.078,.035)
  if (splitter || spitter) {
    // Bright green throat sacs distinguish the ranged Spitter from the bulky amber Splitter.
    const growth = spitter ? m.growth : m.mutation
    const accent = spitter ? m.acid : m.skinShade
    for (const side of [-1, 1]) {
      mesh(torso, 'sphere', growth, side * .27, .28, -.09, .39, .47, .32)
      mesh(torso, 'sphere', growth, side * .18, .18, .17, .27, .32, .18)
      mesh(torso, 'sphere', accent, side * .19, .23, .26, .09, .12, .035)
    }
    mesh(torso, 'sphere', growth, 0, .39, .18, .24, .34, .19)
    mesh(torso, 'sphere', accent, 0, .43, .282, .094, .13, .045)
  }
  const head = new THREE.Group(); head.position.set(0,.64,.047);torso.add(head)
  mesh(head,'sphere',m.skin,0,.02,0,.27,.36,.25)
  mesh(head,'sphere',m.skinShade,0,-.085,.055,.225,.23,.23)
  mesh(head,'sphere',m.clothDark,.012,.140,-.02,.265,.13,.235)
  mesh(head,'sphere',m.skin,0,-.004,.128,.068,.095,.094).rotation.x=.1
  for(const side of [-1,1]){
    mesh(head,'sphere',m.skinShade,side*.066,.046,.111,.092,.076,.047)
    mesh(head,'sphere',m.black,side*.062,.046,.131,.066,.043,.028)
    mesh(head,'sphere',m.eye,side*.062,.045,.148,.034,.027,.023)
    mesh(head,'sphere',m.skin,side*.137,.012,-.012,.055,.11,.058)
    mesh(head,'sphere',m.skinShade,side*.086,-.044,.10,.088,.067,.059)
  }
  mesh(head,'sphere',spitter ? m.acid : m.black,0,-.075,.134,spitter ? .16 : .116,.065,.029)
  for(let i=-2;i<=2;i++)mesh(head,'box',m.teeth,i*.020,-.058,.152,.014,.019,.015)
  mesh(head,'sphere',m.skinShade,0,-.12,.085,.18,.083,.15)
  const hips = new THREE.Group(); hips.position.y=.91;model.add(hips)
  mesh(hips,'sphere',m.clothDark,0,.015,0,.44,.22,.31)
  const legs = [-1,1].map(side=>{
    const thigh=new THREE.Group();thigh.position.x=side*.135;hips.add(thigh)
    mesh(thigh,'sphere',m.clothDark,0,-.18,0,.24,.47,.26)
    mesh(thigh,'sphere',m.cloth,0,-.33,.045,.19,.22,.17)
    const shin=new THREE.Group();shin.position.y=-.43;thigh.add(shin)
    mesh(shin,'sphere',variant%3===0?m.skinShade:m.clothDark,0,-.16,0,.17,.40,.19)
    mesh(shin,'armor',m.rubber,0,-.347,.015,.18,.18,.22)
    mesh(shin,'armor',m.rubber,0,-.41,.09,.20,.11,.36)
    return {thigh,shin}
  })
  const arms=[-1,1].map(side=>{
    const arm = new THREE.Group();arm.position.set(side*.29,.34,0);torso.add(arm)
    mesh(arm,'sphere',clothing,0,0,0,.23,.23,.23)
    mesh(arm,'sphere',variant%2===0?m.skinShade:clothing,side*.014,-.16,0,.18,.36,.18)
    const elbow=new THREE.Group();elbow.position.y=-.32;arm.add(elbow)
    mesh(elbow,'sphere',m.skin,0,0,0,.18,.18,.18)
    mesh(elbow,'sphere',m.skinShade,0,-.16,0,.135,.34,.14)
    mesh(elbow,'sphere',m.skin,0,-.34,.012,.14,.17,.095)
    for(let i=0;i<4;i++){
      mesh(elbow,'sphere',m.skinShade,-.047+i*.032,-.42,.019,.027,.10,.035).rotation.x=-.38
      mesh(elbow,'box',m.teeth,-.047+i*.032,-.452,.037,.019,.026,.012)
    }
    mesh(elbow,'sphere',m.skin,side*.069,-.32,.044,.043,.105,.049).rotation.z=side*.45
    return {arm,elbow}
  })
  const scale = splitter ? 1.22 : spitter ? 1.04 : runner ? .97 : form === 'offspring' ? .61 : .94 + (variant % 4) * .045
  model.scale.setScalar(scale)
  function animate(time:number,stride:number,attacking:boolean){
    const gait = time * (runner ? 9.5 : 5.5)
    torso.position.y = 1.15 + Math.sin(gait) * (runner ? .055 : .035) * stride
    torso.rotation.set(attacking ? .20 : runner ? .32 : .09, Math.sin(time * 2) * .06, Math.sin(gait) * .06 * stride)
    head.rotation.set(attacking?-.15:.12,Math.sin(time*1.7)*.10,Math.sin(time*1.4)*.12)
    hips.position.y=.91+Math.abs(Math.sin(gait)) * .025 * stride
    legs.forEach(({thigh,shin},i)=>{
      const step=Math.sin(gait + i * Math.PI) * (runner ? .75 : .48) * stride
      thigh.rotation.x=step;shin.rotation.x=Math.max(0,-step)*.55
    })
    arms.forEach(({arm,elbow},i)=>{
      arm.rotation.x = attacking ? -1.65 - Math.sin(time * 9 + i) * .26 : runner ? -.2 - Math.sin(gait + i * Math.PI) * .85 * stride : -.84 + Math.sin(gait + i * Math.PI) * .30 * stride
      arm.rotation.z=(i===0?1:-1)*.13
      elbow.rotation.x = attacking ? -.12 : runner ? -.92 : -.48 + Math.sin(time * 3.5 + i) * .12
    })
  }
  return {model,scale,animate,dispose:batchRig(model)}
}

export function createZombieDog(art: Art, variant: number): InfectedRig {
  const { m, mesh } = art
  const model=new THREE.Group()
  const body=new THREE.Group();body.position.y=.63;model.add(body)
  mesh(body,'sphere',m.fur,0,0,-.02,.46,.49,1.05)
  mesh(body,'sphere',m.skinShade,0,-.045,.28,.39,.44,.47)
  mesh(body,'sphere',m.fur,0,-.02,-.43,.39,.44,.46)
  // Visible ribs beneath a weathered coat, asymmetric torn ears and articulated muzzle.
  for(const side of [-1,1]) for(let i=0;i<5;i++){
    mesh(body,'sphere',m.skinShade,side*.198,-.027,.15-i*.115,.06,.25,.065).rotation.z=side*.18
  }
  const head=new THREE.Group();head.position.set(0,.23,.48);body.add(head)
  mesh(head,'sphere',m.fur,0,.105,-.065,.36,.35,.43)
  mesh(head,'sphere',m.skinShade,0,.055,.17,.27,.21,.34)
  mesh(head,'sphere',m.black,0,.065,.325,.16,.115,.09)
  for(const side of [-1,1]){
    const ear=mesh(head,'taper',m.fur,side*.13,.32,-.015,.14,.29,.105)
    ear.rotation.z=side*.35;ear.rotation.x=side<0?.35:-.2
    mesh(head,'sphere',m.black,side*.116,.14,.104,.075,.057,.05)
    mesh(head,'sphere',m.eye,side*.119,.14,.132,.038,.036,.03)
  }
  const jaw=new THREE.Group();jaw.position.set(0,-.015,.045);head.add(jaw)
  mesh(jaw,'sphere',m.black,0,-.03,.13,.23,.09,.32)
  mesh(jaw,'sphere',m.skinShade,0,-.075,.14,.24,.083,.32)
  for(const side of [-1,1])for(let i=0;i<4;i++)mesh(jaw,'taper',m.teeth,side*.08,-.013,.06+i*.064,.026,.045,.026)
  const tail=new THREE.Group();tail.position.set(0,.08,-.53);body.add(tail)
  mesh(tail,'taper',m.fur,0,-.035,-.22,.115,.47,.115).rotation.x=Math.PI/2+.28
  const legs=[[-1,1],[1,1],[-1,-1],[1,-1]].map(([side,front])=>{
    const leg=new THREE.Group();leg.position.set(side*.166,.56,front*.31);model.add(leg)
    mesh(leg,'sphere',front>0?m.skinShade:m.fur,0,-.14,0,.17,.34,.18)
    const paw=new THREE.Group();paw.position.y=-.29;leg.add(paw)
    mesh(paw,'sphere',m.skinShade,0,-.12,0,.105,.28,.11)
    mesh(paw,'sphere',m.fur,0,-.245,.055,.14,.13,.21)
    for(let i=0;i<3;i++)mesh(paw,'box',m.teeth,-.042+i*.042,-.25,.145,.025,.027,.05)
    return {leg,paw}
  })
  const scale=.92+variant%3*.10;model.scale.setScalar(scale)
  function animate(time:number,stride:number,attacking:boolean){
    const gait=time*10
    body.position.y=.63+Math.abs(Math.sin(gait))*.065*stride+(attacking?.11:0)
    body.rotation.x=attacking?-.23:Math.sin(gait)*.07*stride
    head.rotation.x=attacking?-.22:.065
    head.rotation.y=Math.sin(time*3)*.08
    jaw.rotation.x=attacking?.32+Math.sin(time*14)*.12:.08
    tail.rotation.y=Math.sin(time*7)*.22
    legs.forEach(({leg,paw},i)=>{
      const swing=Math.sin(gait+(i===0||i===3?0:Math.PI))*.74*stride
      leg.rotation.x=swing;paw.rotation.x=Math.max(0,-swing)*.55
    })
  }
  return {model,scale,animate,dispose:batchRig(model)}
}
