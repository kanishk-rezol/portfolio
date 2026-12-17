import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

export type GraphicsQuality = 'performance' | 'balanced' | 'cinematic'

export function createPresentation(host: HTMLElement, scene: THREE.Scene, camera: THREE.PerspectiveCamera, weaponScene: THREE.Scene, weaponCamera: THREE.PerspectiveCamera, initial: GraphicsQuality) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.18
  host.appendChild(renderer.domElement)
  const sun = new THREE.DirectionalLight(0xffd4ad, 2.55)
  sun.position.set(-25, 34, 17)
  Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 64, bottom: -64, near: .5, far: 160 })
  sun.shadow.normalBias = .035
  sun.shadow.bias = -.00013
  scene.add(sun, new THREE.HemisphereLight(0xafcced, 0x665749, 1.65))
  weaponScene.add(new THREE.HemisphereLight(0xc4deff, 0x746451, 2.2))
  const key = new THREE.DirectionalLight(0xffe0bf, 3.3)
  key.position.set(-3, 5, -1)
  const rim = new THREE.DirectionalLight(0x79bfe0, 1.55)
  rim.position.set(3, 2, 2)
  weaponScene.add(key, rim)

  scene.background = new THREE.Color(0x536977)
  scene.fog = new THREE.FogExp2(0x657784, .012)
  let disposed = false
  let sky: THREE.Texture | undefined
  let environment: THREE.WebGLRenderTarget | undefined
  const skyUrl = import.meta.env.BASE_URL + 'assets/iron-outpost/storm-panorama.png'
  new THREE.TextureLoader().load(skyUrl, texture => {
    if (disposed) { texture.dispose(); return }
    sky = texture
    sky.colorSpace = THREE.SRGBColorSpace
    sky.mapping = THREE.EquirectangularReflectionMapping
    scene.background = sky
    scene.backgroundIntensity = 1.06
    scene.backgroundRotation.y = -.8
    const pmrem = new THREE.PMREMGenerator(renderer)
    environment = pmrem.fromEquirectangular(sky)
    pmrem.dispose()
    scene.environment = environment.texture
    scene.environmentIntensity = 1.0
    weaponScene.environment = environment.texture
    weaponScene.environmentIntensity = 1.1
  }, undefined, () => { /* the fog-color sky and direct lights remain available */ })

  const composer = new EffectComposer(renderer)
  const worldPass = new RenderPass(scene, camera)
  const ambientOcclusion = new GTAOPass(scene, camera, 512, 512)
  ambientOcclusion.updateGtaoMaterial({ radius: 2.4, thickness: 1.25, samples: 12, distanceFallOff: .9 })
  ambientOcclusion.updatePdMaterial({ samples: 12, radius: 7 })
  ambientOcclusion.blendIntensity = .72
  const weaponPass = new RenderPass(weaponScene, weaponCamera)
  weaponPass.clear = false
  weaponPass.clearDepth = true
  const bloom = new UnrealBloomPass(new THREE.Vector2(1,1), .58, .35, 1.0)
  const grading = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, time: { value: 0 }, intensity: { value: .3 } },
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D tDiffuse;
      uniform float time;
      uniform float intensity;
      float noise(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec3 c=texture2D(tDiffuse,vUv).rgb;
        float v=smoothstep(.22,.82,length((vUv-.5)*vec2(1.08,1.0)));
        c*=1.0-v*intensity;
        float grain=(noise(gl_FragCoord.xy+floor(time*24.0))-0.5)*.018;
        c+=grain*intensity;
        gl_FragColor=vec4(max(c,0.0),1.0);
      }
    `,
  })
  const output = new OutputPass()
  for (const pass of [worldPass, ambientOcclusion, weaponPass, bloom, grading, output]) composer.addPass(pass)
  let quality = initial
  function resize() {
    const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight)
    const maximumPixels = quality === 'cinematic' ? 2560 * 1440 : quality === 'balanced' ? 1920 * 1080 : 1280 * 720
    const scale = Math.min(quality === 'cinematic' ? 1.65 : quality === 'balanced' ? 1.2 : 1, devicePixelRatio, Math.sqrt(maximumPixels / (width * height)))
    renderer.setPixelRatio(scale)
    renderer.setSize(width, height)
    composer.setPixelRatio(scale)
    composer.setSize(width, height)
    camera.aspect = weaponCamera.aspect = width / height
    camera.updateProjectionMatrix(); weaponCamera.updateProjectionMatrix()
  }
  function setQuality(value: GraphicsQuality) {
    quality = value
    const shadows = value !== 'performance'
    renderer.shadowMap.enabled = shadows
    sun.castShadow = shadows
    const size = value === 'cinematic' ? 2048 : 1024
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.map?.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.set(size, size)
    }
    ambientOcclusion.enabled = value === 'cinematic'
    bloom.enabled = value !== 'performance'
    grading.enabled = value !== 'performance'
    resize()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  setQuality(initial)
  return {
    setQuality,
    draw(time: number, dt: number) {
      grading.uniforms.time.value = time
      if (quality === 'performance') {
        renderer.autoClear = true
        renderer.render(scene, camera)
        renderer.autoClear = false
        renderer.clearDepth()
        renderer.render(weaponScene, weaponCamera)
        renderer.autoClear = true
      } else composer.render(dt)
    },
    dispose() {
      disposed = true; observer.disconnect()
      composer.passes.forEach(pass => pass.dispose())
      composer.dispose()
      sun.shadow.dispose()
      sky?.dispose()
      environment?.dispose()
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove()
    }
  }
}
