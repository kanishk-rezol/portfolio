import { useEffect, useRef, useState } from 'react'
import { PetRenderer, drawSmoke } from '../minime/canvas'
import { DesktopBridge, PetEngine } from '../minime/pet'
import { Perch, Point, clamp } from '../minime/types'

interface MiniMeOverlayProps {
  visible: boolean
  theme: 'light' | 'dark'
  reducedMotion: boolean
  engineRef: React.MutableRefObject<PetEngine | null>
}

interface OverlayHud {
  left: number
  top: number
  petW: number
  petH: number
  hitLeft: number
  hitTop: number
  hitW: number
  hitH: number
  bubble: string
  bubbleX: number
  bubbleY: number
  dragging: boolean
}

function getScaleForViewport(width: number): number {
  if (width < 640) return 4.2
  if (width < 900) return 4.8
  return 5.5
}

function getNavSafeTop(vh: number): number {
  if (vh < 460) return 0
  const toolbar = document.querySelector<HTMLElement>('.m3-toolbar')
  if (toolbar) {
    const rect = toolbar.getBoundingClientRect()
    if (rect.height > 0 && rect.bottom < vh * 0.4) {
      return Math.ceil(rect.bottom + 4)
    }
  }
  return window.innerWidth <= 900 ? 74 : 84
}

export default function MiniMeOverlay({
  visible,
  theme,
  reducedMotion,
  engineRef,
}: MiniMeOverlayProps) {
  const petCanvasRef = useRef<HTMLCanvasElement>(null)
  const smokeCanvasRef = useRef<HTMLCanvasElement>(null)
  const hitRef = useRef<HTMLButtonElement>(null)
  const rendererRef = useRef<PetRenderer | null>(null)
  const pointerPosRef = useRef<{ x: number; y: number; hasMoved: boolean }>({
    x: 0,
    y: 0,
    hasMoved: false,
  })
  const activePointerId = useRef<number | null>(null)
  const wasVisibleRef = useRef(false)
  const themeRef = useRef(theme)
  themeRef.current = theme

  const [hud, setHud] = useState<OverlayHud>({
    left: 0,
    top: 0,
    petW: 247.5,
    petH: 198,
    hitLeft: 0,
    hitTop: 0,
    hitW: 80,
    hitH: 80,
    bubble: '',
    bubbleX: 0,
    bubbleY: 0,
    dragging: false,
  })

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      pointerPosRef.current = { x: e.clientX, y: e.clientY, hasMoved: true }
    }
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    return () => window.removeEventListener('pointermove', onPointerMove)
  }, [])

  useEffect(() => {
    if (!visible) {
      wasVisibleRef.current = false
      const smokeCanvas = smokeCanvasRef.current
      if (smokeCanvas) {
        const sctx = smokeCanvas.getContext('2d')
        sctx?.clearRect(0, 0, smokeCanvas.width, smokeCanvas.height)
      }
      return
    }

    const bridge: DesktopBridge = {
      mouse: (): Point => {
        const vh = window.innerHeight
        if (!pointerPosRef.current.hasMoved) {
          return { x: window.innerWidth * 0.5, y: 20 }
        }
        return {
          x: pointerPosRef.current.x,
          y: vh - pointerPosRef.current.y,
        }
      },
      perches: (): Perch[] => {
        const vh = window.innerHeight
        const vw = window.innerWidth
        const elements = document.querySelectorAll<HTMLElement>('[data-minime-perch]')
        const out: Perch[] = []
        elements.forEach((el) => {
          const id = el.dataset.minimePerch
          if (!id) return
          const r = el.getBoundingClientRect()
          if (r.width < 180 || r.height < 140) return
          if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) return
          out.push({
            id,
            frame: {
              x: r.left,
              y: vh - r.bottom,
              w: r.width,
              h: r.height,
            },
          })
        })
        return out
      },
      screens: () => {
        const vw = window.innerWidth
        const vh = window.innerHeight
        const navTop = getNavSafeTop(vh)
        return {
          screens: [
            {
              frame: { x: 0, y: 0, w: vw, h: vh },
              visible: { x: 0, y: 0, w: vw, h: Math.max(220, vh - navTop) },
            },
          ],
          mainIndex: 0,
        }
      },
    }

    let engine = engineRef.current
    if (!engine) {
      engine = new PetEngine(bridge, getScaleForViewport(window.innerWidth))
      engine.mouseTick = -300
      engineRef.current = engine
    }
    if (!rendererRef.current) {
      rendererRef.current = new PetRenderer()
    }
    const renderer = rendererRef.current

    if (!wasVisibleRef.current) {
      wasVisibleRef.current = true
      engine.setScale(getScaleForViewport(window.innerWidth))
      if (reducedMotion) {
        engine.goHome()
        engine.say(['hey! drag or click me'], 140)
      } else {
        engine.launchEntrance('rocket')
      }
    }

    const syncCanvases = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const vw = window.innerWidth
      const vh = window.innerHeight
      engine!.setScale(getScaleForViewport(vw))

      const petCanvas = petCanvasRef.current
      if (petCanvas) {
        const pw = Math.round(engine!.m.petW * dpr)
        const ph = Math.round(engine!.m.petH * dpr)
        if (petCanvas.width !== pw || petCanvas.height !== ph) {
          petCanvas.width = pw
          petCanvas.height = ph
        }
      }

      const smokeCanvas = smokeCanvasRef.current
      if (smokeCanvas) {
        const sw = Math.round(vw * dpr)
        const sh = Math.round(vh * dpr)
        if (smokeCanvas.width !== sw || smokeCanvas.height !== sh) {
          smokeCanvas.width = sw
          smokeCanvas.height = sh
        }
      }
      engine!.needsPetRedraw = true
      engine!.needsSmokeRedraw = true
    }

    syncCanvases()
    window.addEventListener('resize', syncCanvases)

    let rafId = 0
    let lastTime = performance.now()
    let accumulator = 0
    const stepMs = 1000 / 60
    let prevHudKey = ''

    const loop = (now: number) => {
      const elapsed = Math.min(now - lastTime, 100)
      lastTime = now
      accumulator += elapsed

      let steps = 0
      while (accumulator >= stepMs && steps < 4) {
        engine!.step()
        accumulator -= stepMs
        steps++
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const vw = window.innerWidth
      const vh = window.innerHeight

      const petCanvas = petCanvasRef.current
      if (petCanvas && engine!.needsPetRedraw) {
        const ctx = petCanvas.getContext('2d')
        if (ctx) {
          renderer.drawView(ctx, dpr, engine!.view, engine!.m, {
            drawBubble: false,
          })
          engine!.needsPetRedraw = false
        }
      }

      const smokeCanvas = smokeCanvasRef.current
      if (smokeCanvas && engine!.needsSmokeRedraw) {
        const sctx = smokeCanvas.getContext('2d')
        if (sctx) {
          drawSmoke(sctx, dpr, engine!.smoke, engine!.m, themeRef.current)
          engine!.needsSmokeRedraw = false
        }
      }

      const left = Math.round(engine!.origin.x * 10) / 10
      const top = Math.round((vh - engine!.origin.y - engine!.m.petH) * 10) / 10
      const localHit = engine!.getLocalHitRect()
      const hitLeft = left + localHit.x
      const hitTop = top + localHit.y
      const bubble = engine!.view.bubble
      const navTop = getNavSafeTop(vh)

      const isCeiling =
        engine!.side === 'ceiling' &&
        engine!.state === 'walking' &&
        engine!.leap.frame === 0
      const rawBubbleY = isCeiling
        ? top + engine!.m.petBox.y + 10 * engine!.m.S
        : top + engine!.view.bubbleY
      const bubbleX = clamp(left + engine!.m.petW / 2, 104, Math.max(104, vw - 104))
      const bubbleY = clamp(rawBubbleY, navTop + 6, Math.max(navTop + 6, vh - 38))

      const isDragging = engine!.state === 'dragging'
      const hudKey = `${left}|${top}|${hitLeft.toFixed(0)}|${hitTop.toFixed(0)}|${localHit.w.toFixed(0)}|${localHit.h.toFixed(0)}|${bubble}|${bubbleX.toFixed(0)}|${bubbleY.toFixed(0)}|${isDragging}`

      if (hudKey !== prevHudKey) {
        prevHudKey = hudKey
        setHud({
          left,
          top,
          petW: engine!.m.petW,
          petH: engine!.m.petH,
          hitLeft,
          hitTop,
          hitW: localHit.w,
          hitH: localHit.h,
          bubble,
          bubbleX,
          bubbleY,
          dragging: isDragging,
        })
      }

      rafId = requestAnimationFrame(loop)
    }

    rafId = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', syncCanvases)
    }
  }, [visible, reducedMotion, engineRef])

  // Redraw smoke immediately when theme flips so puff contrast updates cleanly.
  useEffect(() => {
    if (!visible || !engineRef.current) return
    engineRef.current.needsSmokeRedraw = true
    engineRef.current.needsPetRedraw = true
  }, [theme, visible, engineRef])

  if (!visible) return null

  const simPointFromEvent = (e: React.PointerEvent): Point => ({
    x: e.clientX,
    y: window.innerHeight - e.clientY,
  })

  return (
    <>
      <canvas
        ref={smokeCanvasRef}
        className="minime-smoke-canvas"
        aria-hidden="true"
      />
      <canvas
        ref={petCanvasRef}
        className="minime-pet-canvas"
        style={{
          width: `${hud.petW}px`,
          height: `${hud.petH}px`,
          transform: `translate3d(${hud.left}px, ${hud.top}px, 0)`,
        }}
        aria-hidden="true"
      />
      {hud.bubble && (
        <div
          className="minime-bubble"
          style={{
            left: `${hud.bubbleX}px`,
            top: `${hud.bubbleY}px`,
          }}
          aria-live="off"
        >
          {hud.bubble}
        </div>
      )}
      <button
        ref={hitRef}
        type="button"
        className={`minime-hitbox ${hud.dragging ? 'is-dragging' : ''}`}
        style={{
          width: `${hud.hitW}px`,
          height: `${hud.hitH}px`,
          transform: `translate3d(${hud.hitLeft}px, ${hud.hitTop}px, 0)`,
        }}
        aria-label="Mini Me interactive desktop pet. Click to make him dance, or drag and throw him."
        title="Click to dance · Drag by his hair & throw!"
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return
          const engine = engineRef.current
          if (!engine) return
          e.preventDefault()
          e.stopPropagation()
          activePointerId.current = e.pointerId
          e.currentTarget.setPointerCapture(e.pointerId)
          const pt = simPointFromEvent(e)
          pointerPosRef.current = { x: e.clientX, y: e.clientY, hasMoved: true }
          engine.grab(pt)
        }}
        onPointerMove={(e) => {
          if (activePointerId.current !== e.pointerId) return
          const engine = engineRef.current
          if (!engine) return
          pointerPosRef.current = { x: e.clientX, y: e.clientY, hasMoved: true }
          engine.drag(simPointFromEvent(e))
        }}
        onPointerUp={(e) => {
          if (activePointerId.current !== e.pointerId) return
          activePointerId.current = null
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
          engineRef.current?.release()
        }}
        onPointerCancel={(e) => {
          if (activePointerId.current !== e.pointerId) return
          activePointerId.current = null
          engineRef.current?.release()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            engineRef.current?.triggerCommand('dance')
          }
        }}
      />
    </>
  )
}
