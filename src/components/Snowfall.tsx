import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../hooks/reducedMotion'

const FLAKES_PER_PIXEL = 1 / 14000
const MAX_FLAKES = 160

interface Flake {
  x: number
  y: number
  r: number
  speed: number
  drift: number
  phase: number
}

const makeFlake = (w: number, h: number, anywhere: boolean): Flake => ({
  x: Math.random() * w,
  y: anywhere ? Math.random() * h : -10,
  r: 0.8 + Math.random() * 2.4,
  speed: 0.25 + Math.random() * 0.7,
  drift: 0.3 + Math.random() * 0.8,
  phase: Math.random() * Math.PI * 2,
})

/** Quiet background snowfall. Static when the viewer prefers reduced motion. */
export function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return undefined

    let flakes: Flake[] = []
    let frame = 0
    const still = prefersReducedMotion()

    const resize = () => {
      const ratio = window.devicePixelRatio || 1
      canvas.width = window.innerWidth * ratio
      canvas.height = window.innerHeight * ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      const count = Math.min(MAX_FLAKES, Math.round(window.innerWidth * window.innerHeight * FLAKES_PER_PIXEL))
      flakes = Array.from({ length: count }, () => makeFlake(window.innerWidth, window.innerHeight, true))
    }

    const draw = (t: number) => {
      const w = window.innerWidth
      const h = window.innerHeight
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(251, 250, 247, 0.75)'
      flakes = flakes.map((f) => {
        const moved = still
          ? f
          : { ...f, y: f.y + f.speed, x: f.x + Math.sin(t / 1600 + f.phase) * f.drift * 0.3 }
        const next = moved.y > h + 10 ? makeFlake(w, h, false) : moved
        ctx.beginPath()
        ctx.arc(next.x, next.y, next.r, 0, Math.PI * 2)
        ctx.fill()
        return next
      })
      if (!still) frame = requestAnimationFrame(draw)
    }

    resize()
    frame = requestAnimationFrame(draw)
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return <canvas ref={canvasRef} className="snowfall" aria-hidden="true" />
}
