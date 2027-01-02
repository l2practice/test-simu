/*
MIT License

Copyright (c) 2026 Fragma UI contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Adapted for VIA: vistas come from props, the title can be opened, type and colours follow VIA's tokens.
*/
import { useState } from 'react'
import { PanelLeft, type LucideIcon } from 'lucide-react'
import { useT } from '../lib/i18n'

export interface Vista { id: string; label: string; title: string; icon: LucideIcon; photo: string }

export function VistaRail({ vistas, name, eyebrow, start = 0, onOpen }: { vistas: Vista[]; name: string; eyebrow: string; start?: number; onOpen?: (v: Vista) => void }) {
  const { t, lang } = useT()
  const [current, select] = useState(start)
  const [open, expand] = useState(false)
  const v = vistas[Math.min(current, vistas.length - 1)]
  if (!v) return null
  return (
    <div className="fg-vistarail" lang={lang} data-open={open}>
      {vistas.map((x, i) => <img src={x.photo} key={x.id} alt="" data-active={vistas.indexOf(v) === i} />)}
      <nav aria-label={name}>
        <button type="button" aria-expanded={open} aria-label={open ? t('motion.fold') : t('motion.expand')} onClick={() => expand(!open)}>
          <PanelLeft size={19} /><span>{name}</span>
        </button>
        {vistas.map(({ id, icon: Icon, label }, i) => (
          <button type="button" key={id} aria-pressed={vistas.indexOf(v) === i} aria-label={label} onClick={() => select(i)}><Icon size={21} /><span>{label}</span></button>
        ))}
      </nav>
      <div aria-live="polite" key={v.id}>
        <small>{eyebrow} &nbsp;/&nbsp; {String(vistas.indexOf(v) + 1).padStart(2, '0')}</small>
        {onOpen ? <button type="button" className="t" onClick={() => onOpen(v)}><strong>{v.title}</strong></button> : <strong>{v.title}</strong>}
      </div>
      <style>{`
.fg-vistarail{
  display:flex;isolation:isolate;overflow:hidden;align-items:center;position:relative;container-type:size;width:100%;height:100%;min-height:190px;color:white;background:#1c2927;font:500 15px/1.5 var(--font-sans);
  & *{box-sizing:border-box}
  & img,&:before{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}
  & img{opacity:0;transition:opacity calc(.68s / var(--fg-rate,1)),scale calc(1.8s / var(--fg-rate,1));scale:1.12}
  & img[data-active=true]{opacity:1;scale:1}
  &:before{content:"";background:linear-gradient(170deg,#11172508 15%,#14242342 55%,#0c1716aa);z-index:-1}
  & nav{display:grid;width:56px;flex:none;margin-left:5cqw;padding:6px;overflow:hidden;position:relative;z-index:1;border-radius:28px;background:linear-gradient(120deg,#172a2ac2,#19211f85);backdrop-filter:blur(var(--fg-frost,16px)) saturate(1.35);box-shadow:inset 1px 1px 1px #ffffffa8,inset -1px -1px 1px #fff5,0 10px 22px #09161370;transition:width calc(.4s / var(--fg-rate,1)) var(--fg-curve,cubic-bezier(.25,1.14,.4,1))}
  &[data-open=true] nav{width:168px}
  & nav button{display:flex;align-items:center;gap:12px;width:100%;min-width:0;overflow:hidden;padding:0 0 0 12px;height:clamp(44px,18cqh,50px);border:0;border-radius:21px;background:none;color:white;font:inherit;cursor:pointer;transition:background .22s;white-space:nowrap}
  & svg{flex:none}
  & nav button span{opacity:0;transition:opacity .25s}
  &[data-open=true] nav button span{opacity:1}
  & nav button:hover{background:#fff2}
  & nav button[aria-pressed=true]{background:#fbf8f2ef;color:var(--color-burgundy);box-shadow:0 3px 10px #08272257,inset 0 1px 1px white}
  & button:focus-visible{outline:2px solid white;outline-offset:-3px}
  & div{position:absolute;right:6%;bottom:9%;left:calc(5cqw + 72px);text-align:right;text-shadow:0 1px 15px #05120ec9;animation:vistaEnter calc(.6s / var(--fg-rate,1)) ease-out;transition:opacity .25s}
  & .t{text-align:inherit;text-shadow:inherit;font:inherit;color:inherit}
  & strong{display:block;font:italic 400 clamp(26px,min(10cqw,17cqh),84px)/1.1 var(--font-serif);letter-spacing:-.03em;text-wrap:balance}
  & small{font-size:clamp(11px,2.4cqw,13px);letter-spacing:.18em;font-weight:700;text-transform:uppercase}
  @container(max-width:440px){&[data-open=true] div{opacity:0}}
}
@keyframes vistaEnter{from{opacity:0;transform:translateY(12px)}}
@media(prefers-reduced-motion:reduce){.fg-vistarail *{transition:none!important;animation:none!important}}
`}</style>
    </div>
  )
}
