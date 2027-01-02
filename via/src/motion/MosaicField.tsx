import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { useT } from '../lib/i18n'

const COLS = 9, ROWS = 6, TILE = 670, STEP = 26

/** Tap to assemble the next photograph in a diagonal tile cascade. The arrow reverses the direction. */
export function MosaicField({ photos, alt, children, className = '' }: { photos: string[]; alt: string; children?: ReactNode; className?: string }) {
  const { t } = useT()
  const [at, setAt] = useState(0)
  const [next, setNext] = useState<number | null>(null)
  const [dir, setDir] = useState<1 | -1>(1)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const n = photos.length
  useEffect(() => () => clearTimeout(timer.current), [])
  const go = (d: 1 | -1) => {
    if (n < 2 || next !== null) return
    const to = (at + d + n) % n
    const img = new Image()
    const run = () => {
      setNext(to)
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches
      timer.current = setTimeout(() => { setAt(to); setNext(null) }, still ? 30 : TILE + STEP * (COLS + ROWS - 2) + 40)
    }
    img.onload = run; img.onerror = run
    img.src = photos[to]
  }
  const shown = photos[Math.min(at, n - 1)]
  return (
    <div className={`mosaic ${className}`}>
      {shown && <img src={shown} alt={alt} />}
      {next !== null && (
        <div className="tiles" aria-hidden>
          {Array.from({ length: COLS * ROWS }, (_, i) => {
            const c = i % COLS, r = Math.floor(i / COLS), d = c + r
            return <i key={i} style={{ animationDelay: `${(dir > 0 ? d : COLS + ROWS - 2 - d) * STEP}ms`, ['--dx' as never]: `${dir * 14}px` }}><img src={photos[next]} alt="" style={{ width: `${COLS * 100}%`, height: `${ROWS * 100}%`, left: `${-c * 100}%`, top: `${-r * 100}%` }} /></i>
          })}
        </div>
      )}
      {n > 1 && <button type="button" className="hit" onClick={() => go(dir)} aria-label={t('motion.next', { n: at + 1, total: n })} />}
      {children}
      {n > 1 && (
        <div className="ctl">
          <span>{at + 1} / {n}</span>
          <button type="button" aria-label={t('motion.reverse')} aria-pressed={dir < 0} onClick={() => { const d = dir > 0 ? -1 : 1; setDir(d); go(d) }}><ArrowRight style={{ rotate: dir > 0 ? '0deg' : '180deg' }} /></button>
        </div>
      )}
      <style>{`
.mosaic{position:relative;overflow:hidden;min-height:180px;background:#26201788;isolation:isolate}
.mosaic>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.mosaic .tiles{position:absolute;inset:0;display:grid;grid-template:repeat(${ROWS},1fr)/repeat(${COLS},1fr)}
.mosaic .tiles i{position:relative;overflow:hidden;min-width:0;margin:-.3px;animation:tileIn ${TILE}ms cubic-bezier(.18,.9,.33,1) both}
.mosaic .tiles img{position:absolute;max-width:none;object-fit:cover}
.mosaic .hit{position:absolute;inset:0;z-index:1}
.mosaic .ctl{position:absolute;z-index:3;right:12px;top:12px;display:flex;align-items:center;gap:.5em;padding-left:12px;border-radius:99px;color:#fff;background:#19253599;backdrop-filter:blur(8px);font-size:13px}
.mosaic .ctl button{display:grid;place-items:center;width:44px;height:44px}
.mosaic .ctl svg{width:1.35em;height:1.35em;transition:rotate 280ms cubic-bezier(.18,.9,.33,1)}
@keyframes tileIn{from{opacity:0;transform:translate(var(--dx),var(--dx)) scale(.55)}35%{opacity:1}}
`}</style>
    </div>
  )
}
