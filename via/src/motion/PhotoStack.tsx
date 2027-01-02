import { useRef, useState } from 'react'
import { useT } from '../lib/i18n'

/** Three white prints, 188 × 154. Hover fans them out; tap, swipe or arrow keys bring the next one forward. */
export function PhotoStack({ photos, label, onOpen }: { photos: string[]; label: string; onOpen?: (i: number) => void }) {
  const { t } = useT()
  const [at, setAt] = useState(0)
  const down = useRef<number | null>(null)
  const n = photos.length
  if (!n) return null
  const go = (d: number) => setAt((a) => (a + d + n) % n)
  const shown = Array.from({ length: Math.min(3, n) }, (_, k) => (at + k) % n)
  return (
    <div className="photo-stack">
      <button
        type="button" aria-label={`${label}. ${t('motion.photo', { n: at + 1, total: n })}`}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); go(1) } if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); go(-1) } }}
        onPointerDown={(e) => { down.current = e.clientX }}
        onClick={(e) => {
          const dx = down.current === null ? 0 : e.clientX - down.current
          down.current = null
          if (Math.abs(dx) > 24) go(dx < 0 ? 1 : -1)
          else if (n === 1) onOpen?.(0)
          else go(1)
        }}
      >
        {photos.map((src, i) => {
          const k = shown.indexOf(i)
          return <span key={src + i} data-k={k < 0 ? 'off' : k}><img src={src} alt="" draggable={false} loading="lazy" /></span>
        })}
      </button>
      <style>{`
.photo-stack{width:188px;height:154px;flex:none;margin:14px 34px 18px}
.photo-stack button{position:relative;width:100%;height:100%;padding:0;touch-action:pan-y;border-radius:15px}
.photo-stack span{position:absolute;inset:0;padding:6px;background:#fff;border-radius:3px;box-shadow:0 8px 20px #38281936,0 1px 2px #38281936;transition:transform 500ms cubic-bezier(.2,.85,.24,1.2),opacity 300ms}
.photo-stack img{width:100%;height:100%;object-fit:cover;border-radius:1px;pointer-events:none}
.photo-stack [data-k="0"]{z-index:3;transform:rotate(-2deg)}
.photo-stack [data-k="1"]{z-index:2;transform:translate(7px,4px) rotate(4deg)}
.photo-stack [data-k="2"]{z-index:1;transform:translate(-7px,6px) rotate(-7deg)}
.photo-stack [data-k="off"]{z-index:0;opacity:0;transform:scale(.9)}
.photo-stack button:active [data-k="0"]{transform:rotate(-1deg) scale(.97)}
@media(hover:hover){
.photo-stack button:hover [data-k="0"]{transform:translateY(-6px) rotate(0)}
.photo-stack button:hover [data-k="1"]{transform:translate(38px,4px) rotate(10deg)}
.photo-stack button:hover [data-k="2"]{transform:translate(-38px,6px) rotate(-11deg)}}
.photo-stack button:focus-visible [data-k="1"]{transform:translate(38px,4px) rotate(10deg)}
.photo-stack button:focus-visible [data-k="2"]{transform:translate(-38px,6px) rotate(-11deg)}
`}</style>
    </div>
  )
}
