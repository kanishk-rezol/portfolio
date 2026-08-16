import createGlobe, { type COBEOptions } from 'cobe'
import { useEffect, useRef } from 'react'

type GlobeProps = { className?: string; config?: Partial<COBEOptions>; theme?: 'light' | 'dark' }
const defaultConfig: Partial<COBEOptions> = {}

export function Globe({ className = '', config = defaultConfig, theme = 'light' }: GlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointerRef = useRef<number | null>(null)
  const dragStartRef = useRef(0)
  const dragOffsetRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let phi = 0
    let width = canvas.parentElement?.clientWidth ?? 600
    let animationFrame = 0
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dpr = Math.min(window.devicePixelRatio, 2)
    const isDark = theme === 'dark'
    const globe = createGlobe(canvas, {
      width: width * dpr, height: width * dpr, phi: 0, theta: 0.18,
      mapSamples: 16000, mapBrightness: isDark ? 5 : 1.8,
      baseColor: isDark ? [0.08, 0.06, 0.18] : [0.82, 0.88, 0.96],
      markerColor: isDark ? [0.48, 0.82, 1] : [0.08, 0.32, 0.82],
      glowColor: isDark ? [0.18, 0.12, 0.38] : [0.78, 0.86, 1],
      diffuse: 1.15, dark: isDark ? 1 : 0,
      opacity: 0.95, scale: 1.02, devicePixelRatio: dpr,
      markers: [
        { location: [11.0168, 76.9558], size: 0.1 },
        { location: [12.9716, 77.5946], size: 0.07 },
        { location: [25.2048, 55.2708], size: 0.055 },
        { location: [51.5072, -0.1276], size: 0.045 },
        { location: [40.7128, -74.006], size: 0.045 },
      ],
      ...config,
    })

    const resizeObserver = new ResizeObserver(() => {
      width = canvas.parentElement?.clientWidth ?? width
      globe.update({ width: width * dpr, height: width * dpr })
    })
    if (canvas.parentElement) resizeObserver.observe(canvas.parentElement)

    const render = () => {
      if (!reduceMotion && pointerRef.current === null) phi += 0.0028
      globe.update({ phi: phi + dragOffsetRef.current })
      animationFrame = requestAnimationFrame(render)
    }
    render()

    return () => {
      cancelAnimationFrame(animationFrame)
      resizeObserver.disconnect()
      globe.destroy()
    }
  }, [config, theme])

  return (
    <canvas
      ref={canvasRef}
      className={`portfolio-globe ${className}`.trim()}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        pointerRef.current = event.pointerId
        dragStartRef.current = event.clientX - dragOffsetRef.current * 180
      }}
      onPointerMove={(event) => {
        if (pointerRef.current !== null) dragOffsetRef.current = (event.clientX - dragStartRef.current) / 180
      }}
      onPointerUp={() => { pointerRef.current = null }}
      onPointerCancel={() => { pointerRef.current = null }}
      aria-label="Interactive globe showing Kanishk's global technology connections"
      role="img"
    />
  )
}
