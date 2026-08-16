import { useEffect, useRef, useState } from 'react'
import particleImage from '../../image.png'

type Dot = { x: number; y: number; baseX: number; baseY: number; size: number; vx: number; vy: number; accent: boolean }

const noise = (x: number, y: number, time: number) => {
  const value = Math.sin(x * .26 + y * 1.57 + time) * 43758.5453
  return value - Math.floor(value)
}

export default function ParticlePortrait() {
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [dotSize, setDotSize] = useState(4)
  const radius = 220
  const strength = .7
  const accent = '#f5f5f5'
  const [resizeKey, setResizeKey] = useState(0)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointer = useRef({ x: -1000, y: -1000, active: false })

  const loadImage = (src: string) => {
    const nextImage = new Image()
    nextImage.onload = () => setImage(nextImage)
    nextImage.src = src
  }

  useEffect(() => loadImage(particleImage), [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver(() => setResizeKey((key) => key + 1))
    if (canvas.parentElement) observer.observe(canvas.parentElement)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !image) return
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return

    const availableWidth = Math.min(canvas.parentElement?.clientWidth ?? 720, 1100)
    const displayWidth = availableWidth
    const desktopLayout = window.innerWidth > 768
    const displayHeight = desktopLayout ? 1080 : Math.min(displayWidth / .95, 780)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = displayWidth * dpr
    canvas.height = displayHeight * dpr
    canvas.style.width = `${displayWidth}px`
    canvas.style.height = `${displayHeight}px`
    context.setTransform(dpr, 0, 0, dpr, 0, 0)
    const targetAspect = displayWidth / displayHeight
    const sourceAspect = image.width / image.height
    let sourceX = 0
    let sourceY = 0
    let sourceWidth = image.width
    let sourceHeight = image.height
    if (sourceAspect > targetAspect) {
      sourceWidth = image.height * targetAspect
      sourceX = (image.width - sourceWidth) / 2
    } else {
      sourceHeight = image.width / targetAspect
      sourceY = Math.max(0, Math.min(image.height - sourceHeight, image.height * .055))
    }
    context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, displayWidth, displayHeight)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    const dots: Dot[] = []
    const particleBudget = desktopLayout ? 52000 : 32000
    const samplingStep = Math.max(dotSize, Math.sqrt((displayWidth * displayHeight) / particleBudget))
    const visualScale = .48 + Math.min(1, dotSize / samplingStep) * .52

    for (let y = 0; y < displayHeight; y += samplingStep) {
      const rowOffset = (Math.floor(y / samplingStep) % 2) * samplingStep * .5
      for (let x = rowOffset; x < displayWidth; x += samplingStep) {
        const pixelIndex = (Math.floor(y * dpr) * canvas.width + Math.floor(x * dpr)) * 4
        const brightness = (pixels[pixelIndex] + pixels[pixelIndex + 1] + pixels[pixelIndex + 2]) / 765
        const darkness = 1 - brightness
        const size = Math.pow(darkness, .72) * samplingStep * .9 * visualScale
        if (size > .45) dots.push({
          x, y, baseX: x, baseY: y, size, vx: 0, vy: 0,
          accent: Math.random() < .055 && darkness > .48,
        })
      }
    }

    const cellSize = Math.max(radius, 50)
    const spatialGrid = new Map<string, Dot[]>()
    for (const dot of dots) {
      const key = `${Math.floor(dot.baseX / cellSize)},${Math.floor(dot.baseY / cellSize)}`
      const cell = spatialGrid.get(key)
      if (cell) cell.push(dot)
      else spatialGrid.set(key, [dot])
    }
    const movingDots = new Set<Dot>()
    let frame = 0
    let smoothPointerX = pointer.current.x
    let smoothPointerY = pointer.current.y
    const animate = () => {
      context.fillStyle = '#080b10'
      context.fillRect(0, 0, displayWidth, displayHeight)
      const time = performance.now() * .001
      smoothPointerX += (pointer.current.x - smoothPointerX) * .22
      smoothPointerY += (pointer.current.y - smoothPointerY) * .22
      if (pointer.current.active) {
        const centerCellX = Math.floor(smoothPointerX / cellSize)
        const centerCellY = Math.floor(smoothPointerY / cellSize)
        for (let cellY = centerCellY - 2; cellY <= centerCellY + 2; cellY += 1) {
          for (let cellX = centerCellX - 2; cellX <= centerCellX + 2; cellX += 1) {
            const nearbyDots = spatialGrid.get(`${cellX},${cellY}`)
            if (!nearbyDots) continue
            for (const dot of nearbyDots) {
              const dx = dot.x - smoothPointerX
              const dy = dot.y - smoothPointerY
              if (Math.abs(dx) >= radius * 1.2 || Math.abs(dy) >= radius * 1.2) continue
              const distanceSquared = dx * dx + dy * dy
              const irregularRadius = radius * (.82 + noise(dot.baseX, dot.baseY, time) * .28)
              if (distanceSquared < irregularRadius * irregularRadius && distanceSquared > .01) {
                const distance = Math.sqrt(distanceSquared)
                const force = (1 - distance / irregularRadius) ** 2 * strength
                dot.vx += (dx / distance) * force
                dot.vy += (dy / distance) * force
                movingDots.add(dot)
              }
            }
          }
        }
      }

      for (const dot of movingDots) {
        dot.vx += (dot.baseX - dot.x) * .028
        dot.vy += (dot.baseY - dot.y) * .028
        dot.vx *= .87
        dot.vy *= .87
        dot.x += dot.vx
        dot.y += dot.vy
        if (Math.abs(dot.x - dot.baseX) < .03 && Math.abs(dot.y - dot.baseY) < .03 && Math.abs(dot.vx) < .02 && Math.abs(dot.vy) < .02) {
          dot.x = dot.baseX
          dot.y = dot.baseY
          dot.vx = 0
          dot.vy = 0
          movingDots.delete(dot)
        }
      }

      context.fillStyle = '#f1f5f7'
      for (const dot of dots) {
        if (dot.accent) continue
        const renderedSize = Math.max(.7, dot.size)
        context.fillRect(dot.x - renderedSize / 2, dot.y - renderedSize / 2, renderedSize, renderedSize)
      }
      context.fillStyle = accent
      for (const dot of dots) {
        if (!dot.accent) continue
        const renderedSize = Math.max(.7, dot.size)
        context.fillRect(dot.x - renderedSize / 2, dot.y - renderedSize / 2, renderedSize, renderedSize)
      }
      frame = requestAnimationFrame(animate)
    }
    animate()
    return () => cancelAnimationFrame(frame)
  }, [image, dotSize, radius, strength, accent, resizeKey])

  const updatePointer = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    pointer.current = { x: clientX - rect.left, y: clientY - rect.top, active: true }
  }

  return (
    <section id="particles" className="particle-section" aria-labelledby="particle-title">
      <div className="section-wrap">
        <div className="particle-heading reveal">
          <div><p className="eyebrow"><span />Interactive experiment</p><h2 id="particle-title">Image, rebuilt as particles.</h2></div>
          <p>Move across the canvas to disturb the image. The particles use brightness sampling, organic noise, repulsion physics, and spring-based return motion.</p>
        </div>
        <div className="particle-studio reveal">
          <div className="particle-canvas-wrap">
            <canvas
              ref={canvasRef}
              onPointerEnter={(event) => updatePointer(event.clientX, event.clientY)}
              onPointerMove={(event) => updatePointer(event.clientX, event.clientY)}
              onPointerLeave={() => { pointer.current.active = false }}
              aria-label="Interactive particle portrait; move your pointer to repel the particles"
            />
            {!image && <span className="particle-loading">Preparing particles…</span>}
          </div>
          <aside className="particle-controls" aria-label="Particle effect controls">
            <div className="particle-control"><label htmlFor="particle-size">Dot size <output>{dotSize}px</output></label><input id="particle-size" type="range" min="2" max="8" value={dotSize} onChange={(event) => setDotSize(Number(event.target.value))} /></div>
          </aside>
        </div>
      </div>
    </section>
  )
}
