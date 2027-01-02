import { useEffect, useRef, useState } from 'react'
import { RotateCw } from 'lucide-react'
import { flatten, toJpeg, type Pt } from '../lib/scan'
import { imageCanvas } from '../lib/pdf'
import { useT } from '../lib/i18n'
import { Sheet, Spinner, Toggle } from './kit'

const START: Pt[] = [{ x: 0.06, y: 0.06 }, { x: 0.94, y: 0.06 }, { x: 0.94, y: 0.94 }, { x: 0.06, y: 0.94 }]

/** Drag the corners onto the page. The result is straightened and, if wanted, cleaned up. */
export function Cropper({ blob, onDone, onClose }: { blob: Blob; onDone: (b: Blob) => void; onClose: () => void }) {
  const { t } = useT(), host = useRef<HTMLDivElement>(null)
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null), [q, setQ] = useState(START), [clean, setClean] = useState(true), [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; void imageCanvas(blob).then((c) => on && setSrc(c)); return () => { on = false } }, [blob])
  useEffect(() => { if (!src || !host.current) return; src.style.cssText = 'display:block;width:100%;height:auto'; host.current.replaceChildren(src) }, [src])
  const move = (i: number, x: number, y: number) => setQ((o) => o.map((p, k) => (k === i ? { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } : p)))
  const names = ['tl', 'tr', 'br', 'bl']
  return (
    <Sheet open onClose={onClose} title={t('scan.title')} footer={<button className="btn btn-primary flex-1" disabled={!src || busy} onClick={() => { setBusy(true); setTimeout(() => void toJpeg(flatten(src!, q.map((p) => ({ x: p.x * src!.width, y: p.y * src!.height })), clean)).then(onDone), 20) }}>{busy ? t('ui.working') : t('scan.use')}</button>}>
      <p className="mb-3 text-mute">{t('scan.help')}</p>
      {!src ? <Spinner label={t('ui.loading')} /> : (
        <div className="relative mx-auto w-fit max-w-full touch-none select-none" style={{ width: `min(100%, ${(52 * src.width) / src.height}dvh)` }}>
          <div ref={host} />
          <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1 1" preserveAspectRatio="none"><path d={`M0 0H1V1H0Z M${q.map((p) => `${p.x} ${p.y}`).join('L')}Z`} fillRule="evenodd" fill="#1820267a" /><path d={`M${q.map((p) => `${p.x} ${p.y}`).join('L')}Z`} fill="none" stroke="#f6f1e8" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
          {q.map((p, i) => <button key={i} type="button" aria-label={t(`scan.${names[i]}` as never)} className="absolute grid size-11 -translate-1/2 touch-none place-items-center" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={(e) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const r = e.currentTarget.parentElement!.getBoundingClientRect(); move(i, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) }}
            onKeyDown={(e) => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (s) { e.preventDefault(); move(i, p.x + s[0] * 0.01, p.y + s[1] * 0.01) } }}><span className="size-5 rounded-full border-2 border-burgundy bg-ivory shadow" /></button>)}
        </div>
      )}
      <div className="mt-3 flex items-center gap-4"><div className="flex-1"><Toggle on={clean} onChange={setClean} label={t('scan.clean')} /></div><button type="button" className="icon-btn" aria-label={t('scan.rotate')} onClick={() => { if (!src) return; const c = document.createElement('canvas'); c.width = src.height; c.height = src.width; const g = c.getContext('2d')!; g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0); setSrc(c); setQ(START) }}><RotateCw size={20} /></button></div>
    </Sheet>
  )
}
