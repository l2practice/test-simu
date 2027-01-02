import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Bed, Building2, Bus, Check as Tick, ChevronDown, ChevronLeft, ChevronRight, Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, ExternalLink, Footprints, Landmark, MapPin, Plane, ShoppingBag, Snowflake, Sun, TrainFront, Utensils, X, type LucideIcon } from 'lucide-react'
import type { ActivityType } from '../lib/types'
import { sky } from '../lib/weather'
import { useT } from '../lib/i18n'
import { useNow, useStore, useTrip } from '../lib/store'
import { fmtRange } from '../lib/time'

export const ACT_ICON: Record<ActivityType, LucideIcon> = { sight: Landmark, food: Utensils, flight: Plane, train: TrainFront, transfer: Bus, hotel: Bed, museum: Building2, shopping: ShoppingBag, walk: Footprints, other: MapPin }

const SKY = { sun: Sun, partly: CloudSun, cloud: Cloud, fog: CloudFog, drizzle: CloudDrizzle, rain: CloudRain, snow: Snowflake, storm: CloudLightning }
const SKY_TINT = { sun: '#b07d1f', partly: '#a07a35', cloud: '#5d6b78', fog: '#5d6b78', drizzle: '#3d7196', rain: '#2f6690', snow: '#4b7f9e', storm: '#56497a' }
export function SkyIcon({ code, size = 22 }: { code: number; size?: number }) { const k = sky(code), I = SKY[k]; return <I size={size} strokeWidth={1.5} color={SKY_TINT[k]} aria-hidden /> }

export function Star({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><path d="M12 0l1.5 10.5L24 12l-10.5 1.5L12 24l-1.5-10.5L0 12l10.5-1.5z" fill="var(--color-gold)" /><path d="M12 6l1 3.9 3.2-2.1-2.1 3.2L18 12l-3.9 1 2.1 3.2-3.2-2.1L12 18l-1-3.9-3.2 2.1 2.1-3.2L6 12l3.9-1-2.1-3.2 3.2 2.1z" fill="var(--color-burgundy)" opacity=".55" /></svg>
}
export const Logo = ({ light = false }: { light?: boolean }) => <span className={`inline-flex items-center gap-2 font-serif text-[1.6rem] leading-none tracking-[0.1em] ${light ? 'text-white' : 'text-slate'}`}><Star />VIA</span>

/** Page frame: brand row on top-level screens, back arrow on inner ones. */
export function Screen({ title, sub, back, right, children, hero, wide = false }: { title?: ReactNode; sub?: ReactNode; back?: boolean | string; right?: ReactNode; children: ReactNode; hero?: ReactNode; wide?: boolean }) {
  const nav = useNavigate(), { t } = useT()
  return (
    <div className={`mx-auto w-full ${wide ? 'max-w-[1120px]' : 'max-w-[760px]'}`}>
      <header className="flex h-14 items-center justify-between gap-2 px-2 lg:hidden">
        <div className="w-28">{back && <button className="icon-btn" aria-label={t('ui.back')} onClick={() => (typeof back === 'string' ? nav(back) : history.length > 1 ? nav(-1) : nav('/'))}><ChevronLeft /></button>}</div>
        <Link to="/" aria-label="VIA"><Logo /></Link>
        <div className="flex w-28 justify-end">{right}</div>
      </header>
      <div className="hidden h-16 items-center justify-between px-5 lg:flex">
        {back ? <button className="btn -ml-3 text-slate" onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}><ChevronLeft size={20} />{t('ui.back')}</button> : <span />}
        {right}
      </div>
      {hero}
      {title && <div className="px-5 pt-3 pb-4"><h1 className="text-[2rem] leading-[1.1]">{title}</h1>{sub && <p className="mt-1.5 text-mute">{sub}</p>}</div>}
      <div className="px-5 pb-10">{children}</div>
    </div>
  )
}

export function TripSwitch() {
  const trip = useTrip(), { lang } = useT()
  if (!trip) return null
  return <Link to="/trips" className="flex items-center justify-between gap-3 border-y rule py-2.5"><span className="truncate"><em className="font-serif text-[1.1rem] text-burgundy">{trip.title}</em><span className="mx-2.5 text-line">|</span><span>{fmtRange(trip.startDate, trip.endDate, lang, false)}</span></span><ChevronDown size={18} className="flex-none text-slate" /></Link>
}

export const Label = ({ children, right, id }: { children: ReactNode; right?: ReactNode; id?: string }) => <div className="mb-1 flex items-baseline justify-between gap-3"><h2 id={id} className="eyebrow !font-sans !tracking-[0.15em] text-slate">{children}</h2>{right}</div>
export const More = ({ to, children }: { to: string; children: ReactNode }) => <Link to={to} className="-my-2 inline-flex items-center gap-1 py-2 text-burgundy">{children}<ChevronRight size={16} /></Link>

export function Bar({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(100, value))
  return <div role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 w-full overflow-hidden rounded-full bg-[#ddd3c3]"><div className="h-full rounded-full bg-burgundy transition-[width] duration-700 ease-via" style={{ width: `${v}%` }} /></div>
}
export function Ring({ value, caption }: { value: number; caption: string }) {
  const c = 2 * Math.PI * 44
  return (
    <div className="relative size-32 flex-none" role="img" aria-label={`${value}% ${caption}`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90"><circle cx="50" cy="50" r="44" fill="none" stroke="#ddd3c3" strokeWidth="7" /><circle cx="50" cy="50" r="44" fill="none" stroke="var(--color-burgundy)" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} style={{ transition: 'stroke-dashoffset .8s var(--ease-via)' }} /></svg>
      <div className="absolute inset-0 grid place-content-center text-center"><b className="font-serif text-[1.9rem] leading-none font-medium text-slate">{value}%</b><span className="eyebrow mt-1.5 !text-[0.68rem] text-mute">{caption}</span></div>
    </div>
  )
}

export function Check({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="checkbox" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="-ml-2.5 grid size-11 flex-none place-items-center">
      <span className={`grid size-[22px] place-items-center rounded-[4px] border transition-colors ${on ? 'border-burgundy bg-burgundy text-ivory' : 'border-slate/70'}`}>{on && <Tick size={15} strokeWidth={2.6} />}</span>
    </button>
  )
}

export function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex overflow-hidden rounded-[9px] border border-[#b9ad99]">
      {options.map(([k, text]) => <button key={k} role="tab" aria-selected={k === value} onClick={() => onChange(k)} className={`min-h-[44px] min-w-0 flex-1 px-1.5 leading-tight transition-colors ${k === value ? 'bg-burgundy text-ivory' : 'text-slate hover:bg-sand/60'}`}>{text}</button>)}
    </div>
  )
}
export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div role="group" aria-label={label} className="no-bar -mx-5 flex gap-2 overflow-x-auto px-5 py-1">{options.map(([k, text]) => <button key={k} aria-pressed={k === value} onClick={() => onChange(k)} className={`min-h-[40px] flex-none rounded-full border px-3.5 transition-colors ${k === value ? 'border-burgundy bg-burgundy text-ivory' : 'border-[#b9ad99] text-slate'}`}>{text}</button>)}</div>
}

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId(), { t } = useT()
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close() }, [open])
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onClose={onClose} onCancel={onClose} onClick={(e) => { if (e.target === ref.current) onClose() }}>
      {open && <>
        <div className="flex flex-none items-center justify-between border-b rule py-2 pr-2 pl-5"><h2 id={id} className="text-[1.35rem] leading-tight">{title}</h2><button className="icon-btn" aria-label={t('ui.close')} onClick={onClose}><X size={21} /></button></div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-none gap-2.5 border-t rule px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
      </>}
    </dialog>
  )
}

export function Empty({ icon: I, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: ReactNode }) {
  return <div className="flex flex-col items-center px-4 py-12 text-center"><I size={30} strokeWidth={1.3} className="text-gold-ink" /><h3 className="mt-3 text-[1.3rem]">{title}</h3>{text && <p className="mt-1 max-w-[34ch] text-mute">{text}</p>}{children && <div className="mt-5 flex flex-wrap justify-center gap-2.5">{children}</div>}</div>
}

/** Photo with a quiet fallback when a remote image is missing or offline. */
export function Photo({ src, alt = '', className = '' }: { src: string | null | undefined; alt?: string; className?: string }) {
  const [bad, setBad] = useState(false)
  useEffect(() => setBad(false), [src])
  return src && !bad ? <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} className={`object-cover ${className}`} /> : <div className={`grid grid-rows-[1fr_2fr] place-items-center bg-gradient-to-br from-[#3c5266] to-slate ${className}`} role={alt ? 'img' : undefined} aria-label={alt || undefined}><Star size={28} /></div>
}

export const Out = ({ href, children, className = '' }: { href: string; children: ReactNode; className?: string }) => <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>
export const Ext = () => <ExternalLink size={14} className="inline flex-none" aria-hidden />

export function Notice({ icon: I, title, children, to, tone = 'blush' }: { icon: LucideIcon; title: string; children?: ReactNode; to?: string; tone?: 'blush' | 'sand' }) {
  const body = <><I size={25} strokeWidth={1.5} className="mt-0.5 flex-none text-burgundy" /><span className="min-w-0 flex-1"><b className="block font-serif text-[1.08rem] leading-snug font-semibold text-burgundy">{title}</b>{children && <span className="block leading-snug">{children}</span>}</span>{to && <ChevronRight size={20} className="flex-none self-center text-slate" />}</>
  const cls = `flex gap-3 rounded-[10px] p-3.5 ${tone === 'blush' ? 'bg-blush' : 'bg-sand'}`
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>
}

export const Spinner = ({ label }: { label: string }) => <div role="status" className="flex items-center justify-center gap-3 py-10 text-mute"><span className="animate-spin [animation-duration:2.4s]"><Star size={20} /></span>{label}</div>

/* ---- schema-driven form: one implementation for every record type ---- */
export interface FieldDef {
  name: string
  label: string
  type?: 'text' | 'textarea' | 'date' | 'time' | 'number' | 'select' | 'switch' | 'tags' | 'url' | 'password'
  options?: [string, string][]
  required?: boolean
  half?: boolean
  hint?: string
  show?: (v: Record<string, any>) => boolean
  min?: number
  render?: (v: Record<string, any>, set: (patch: Record<string, any>) => void) => ReactNode
}
export function Form({ fields, initial, onSubmit, id, validate }: { fields: FieldDef[]; initial: Record<string, any>; onSubmit: (v: Record<string, any>) => void; id: string; validate?: (v: Record<string, any>) => Record<string, string> }) {
  const { t } = useT()
  const [v, setV] = useState(initial), [errs, setErrs] = useState<Record<string, string>>({})
  const set = (p: Record<string, any>) => setV((o) => ({ ...o, ...p }))
  return (
    <form id={id} noValidate className="grid grid-cols-2 gap-x-3 gap-y-3.5" onSubmit={(e) => {
      e.preventDefault()
      const bad: Record<string, string> = {}
      for (const f of fields) if (f.required && (!f.show || f.show(v)) && (v[f.name] === null || v[f.name] === undefined || String(v[f.name]).trim() === '')) bad[f.name] = t('ui.required')
      Object.assign(bad, validate?.(v) ?? {})
      setErrs(bad)
      const first = Object.keys(bad)[0]
      if (first) return document.getElementById(`${id}-${first}`)?.focus()
      const out: Record<string, any> = {}
      for (const f of fields) {
        const x = v[f.name]
        out[f.name] = f.type === 'number' ? (x === '' || x === null || x === undefined ? null : Number(x)) : f.type === 'switch' ? !!x : f.type === 'tags' ? (Array.isArray(x) ? x : String(x ?? '').split(',').map((s) => s.trim()).filter(Boolean)) : typeof x === 'string' ? x.trim() || null : x ?? null
      }
      onSubmit(out)
    }}>
      {fields.map((f) => {
        if (f.show && !f.show(v)) return null
        const fid = `${id}-${f.name}`, val = v[f.name] ?? '', err = errs[f.name]
        const common = { id: fid, 'aria-invalid': !!err, 'aria-describedby': err || f.hint ? `${fid}-h` : undefined, className: 'field' }
        return (
          <div key={f.name} className={f.half ? 'col-span-1 min-w-0' : 'col-span-2 min-w-0'}>
            {f.render ? <><label className="mb-1 block font-medium text-slate" htmlFor={fid}>{f.label}</label>{f.render(v, set)}</>
              : f.type === 'switch' ? <Toggle on={!!v[f.name]} onChange={(x) => set({ [f.name]: x })} label={f.label} />
              : <>
                <label className="mb-1 block font-medium text-slate" htmlFor={fid}>{f.label}{f.required && <span className="text-burgundy"> *</span>}</label>
                {f.type === 'textarea' ? <textarea {...common} rows={3} value={val} onChange={(e) => set({ [f.name]: e.target.value })} />
                  : f.type === 'select' ? <select {...common} value={val} onChange={(e) => set({ [f.name]: e.target.value })}>{f.options!.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  : <input {...common} type={f.type === 'tags' ? 'text' : f.type ?? 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} step={f.type === 'number' ? 'any' : undefined} min={f.min} value={Array.isArray(val) ? val.join(', ') : val} onChange={(e) => set({ [f.name]: e.target.value })} />}
              </>}
            {(err || f.hint) && <p id={`${fid}-h`} className={`mt-1 text-[0.9rem] leading-snug ${err ? 'font-medium text-burgundy' : 'text-mute'}`}>{err || f.hint}</p>}
          </div>
        )
      })}
    </form>
  )
}
export function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-[46px] w-full items-center justify-between gap-4 py-1.5 text-left">
      <span><span className="block leading-snug font-medium text-slate">{label}</span>{hint && <span className="block text-[0.92rem] leading-snug text-mute">{hint}</span>}</span>
      <span className={`relative h-7 w-12 flex-none rounded-full transition-colors ${on ? 'bg-burgundy' : 'bg-[#b9ad99]'}`}><span className={`absolute top-1 size-5 rounded-full bg-white transition-[left] ${on ? 'left-6' : 'left-1'}`} /></span>
    </button>
  )
}

/** Opens a record form in a sheet. */
export function FormSheet({ open, onClose, title, fields, initial, onSubmit, extra, validate }: { open: boolean; onClose: () => void; title: string; fields: FieldDef[]; initial: Record<string, any>; onSubmit: (v: Record<string, any>) => void; extra?: ReactNode; validate?: (v: Record<string, any>) => Record<string, string> }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, ''), { t } = useT()
  return <Sheet open={open} onClose={onClose} title={title} footer={<>{extra}<button form={id} className="btn btn-primary flex-1">{t('ui.save')}</button></>}><Form id={id} fields={fields} initial={initial} validate={validate} onSubmit={(v) => { onSubmit(v); onClose() }} /></Sheet>
}

export function SampleTag({ provider }: { provider: string }) { const { t } = useT(); return provider === 'demo' ? <span className="inline-block rounded border border-gold/70 px-1.5 text-[0.82rem] leading-snug text-gold-ink">{t('wx.sample')}</span> : null }
export const useClock = () => ({ now: useNow(), online: useStore((s) => s.online) })
