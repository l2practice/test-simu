import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { Calendar, Camera, CloudOff, CloudUpload, Crop, Download, FileText, FileUp, Folder, FolderOpen, HardDriveDownload, Link2, Lock, Pencil, Plus, ScanLine, Search, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react'
import type { Activity, DocCategory, TravelDoc, Trip } from '../lib/types'
import { DOC_CATEGORIES, SENSITIVE } from '../lib/types'
import { Empty, Form, FormSheet, Label, Notice, Photo, Screen, Sheet, Spinner, Toggle, TripSwitch } from '../ui/kit'
import { Offline, useUnlinked } from '../ui/blocks'
import { Cropper } from '../ui/Cropper'
import { dyn, useT } from '../lib/i18n'
import { commit, newRecord, opDel, opPatch, opSet, patch, toast, useColl, useSettings, useStore } from '../lib/store'
import { createFromDoc, deleteDoc, DocError, draft, flushUploads, forgetOffline, keepOffline, link, openDoc, refreshHeld, saveDraft, type Draft, type Result } from '../lib/docs'
import { activityFromDoc, extractFromText, fold, matchDocument } from '../lib/match'
import { drop, fromBase64, keep, NeedsPassphrase, WrongPassphrase } from '../lib/files'
import { findQr, imageCanvas, openPdf, renderPage } from '../lib/pdf'
import { api, GasError } from '../lib/gas'
import { orderFor } from '../lib/plan'
import { uid } from '../lib/make'
import { fmtDate } from '../lib/time'

const FOLDERS: [string, DocCategory[]][] = [['passportvisa', ['passport', 'visa']], ['flights', ['flight', 'boarding']], ['trains', ['train']], ['hotels', ['hotel']], ['restaurants', ['restaurant']], ['attractions', ['attraction']], ['insurance', ['insurance']], ['other', ['other']]]

export function useHeld() { const held = useStore((s) => s.offlineDocs); return (d: TravelDoc) => held.includes(d.id) || !!d.demoPath }

export function Vault({ trip }: { trip: Trip }) {
  const { t } = useT(), docs = useColl('documents'), unlinked = useUnlinked(), held = useHeld()
  const [q, setQ] = useState(''), [open, setOpen] = useState<string | null>(null), [drive, setDrive] = useState(false)
  const needsLink = unlinked.filter((d) => !['passport', 'visa', 'insurance', 'other'].includes(d.category))
  const f = FOLDERS.find((x) => x[0] === open)
  const list = q ? docs.filter((d) => fold([d.name, d.category, d.extracted?.venue, d.extracted?.bookingRef, d.extracted?.transportNo].join(' ')).includes(fold(q))) : f ? docs.filter((d) => f[1].includes(d.category)) : null
  const queued = docs.filter((d) => d.upload === 'queued' || d.upload === 'failed')
  return (
    <Screen title={t('vault.title')} sub={t('vault.sub')}>
      <div className="-mt-1 mb-4"><TripSwitch /></div>
      <div className="-mx-5 mb-4 h-28 overflow-hidden lg:mx-0 lg:h-40 lg:rounded-xl"><Photo src="/photos/panorama.webp" className="size-full" /></div>
      <label className="flex h-[48px] items-center gap-2.5 rounded-full border border-[#b9ad99] px-4"><Search size={18} className="text-slate" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('vault.search')} aria-label={t('vault.search')} className="min-w-0 flex-1 bg-transparent text-[max(16px,1rem)] outline-none placeholder:text-mute" /></label>
      {queued.length > 0 && <div className="mt-4"><Notice icon={CloudUpload} title={t('vault.queued', { n: queued.length })} tone="sand"><button className="min-h-[36px] text-burgundy" onClick={() => void flushUploads()}>{t('vault.retry')}</button></Notice></div>}
      {needsLink.length > 0 && !q && !f && <div className="mt-4"><Notice icon={Link2} title={t('vault.unlinked', { n: needsLink.length })} to={`/vault/review/${needsLink[0].id}`}>{t('vault.unlinkedBody', { name: needsLink[0].name })}</Notice></div>}
      {list ? <section className="mt-5"><Label right={f && <button className="min-h-[40px] text-burgundy" onClick={() => setOpen(null)}>{t('vault.folders')}</button>}>{f ? dyn(t, 'folder', f[0]) : t('vault.results')}</Label>{list.length ? <ul>{list.map((d) => <DocRow key={d.id} d={d} held={held(d)} />)}</ul> : <p className="py-4 text-mute">{q ? t('vault.noResults') : t('vault.folderEmpty')}</p>}</section>
        : <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">{FOLDERS.map(([k, cats]) => { const g = docs.filter((d) => cats.includes(d.category)), off = g.length > 0 && g.every(held); return (
          <button key={k} onClick={() => setOpen(k)} className="panel flex min-h-[74px] items-center gap-3 px-3 py-2 text-left transition-colors hover:border-slate/50"><Folder size={26} strokeWidth={1.4} className="flex-none text-burgundy" /><span className="min-w-0 leading-tight"><b className="block text-slate">{dyn(t, 'folder', k)}</b><span className="text-[0.9rem] text-mute">{t('ui.items', { n: g.length })}</span><span className="block text-[0.9rem]"><Offline on={off} /></span></span></button>) })}</div>}
      <Link to="/vault/add" className="btn btn-primary mt-5 w-full"><ScanLine size={20} />{t('vault.upload')}</Link>
      <button className="btn btn-line mt-2.5 w-full" onClick={() => setDrive(true)}><FolderOpen size={19} />{t('vault.fromDrive')}</button>
      <DriveImport open={drive} onClose={() => setDrive(false)} trip={trip} />
    </Screen>
  )
}

function DocRow({ d, held }: { d: TravelDoc; held: boolean }) {
  const { t, lang } = useT(), x = d.extracted
  return <li className="border-b rule"><Link to={`/doc/${d.id}`} className="flex min-h-[58px] items-center gap-3 py-2">{d.sensitive ? <Lock size={20} strokeWidth={1.5} className="flex-none text-burgundy" /> : <FileText size={20} strokeWidth={1.5} className="flex-none text-burgundy" />}<span className="min-w-0 flex-1 leading-snug"><b className="block truncate text-slate">{d.name}</b><span className="text-[0.94rem] text-mute">{[dyn(t, 'doc', d.category), x?.dates[0] && fmtDate(x.dates[0], lang), x?.times[0]].filter(Boolean).join(' · ')}</span></span>{d.upload === 'queued' ? <CloudOff size={17} className="text-mute" aria-label={t('vault.waiting')} /> : <Offline on={held} />}</Link></li>
}

function DriveImport({ open, onClose, trip }: { open: boolean; onClose: () => void; trip: Trip }) {
  const { t, lang } = useT(), mode = useStore((s) => s.mode), nav = useNavigate()
  const [q, setQ] = useState(''), [list, setList] = useState<Awaited<ReturnType<typeof api.driveSearch>> | null>(null), [busy, setBusy] = useState<string | null>(null), [err, setErr] = useState('')
  const run = async (f: () => Promise<void>, k: string) => { setBusy(k); setErr(''); try { await f() } catch (e) { setErr((e as Error).message) } finally { setBusy(null) } }
  return (
    <Sheet open={open} onClose={onClose} title={t('vault.fromDrive')}>
      {mode === 'demo' ? <p className="text-mute">{t('ui.liveOnly')}</p> : <>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(async () => setList(await api.driveSearch(q)), 'search') }}><input className="field" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('vault.drivePh')} aria-label={t('vault.drivePh')} /><button className="btn btn-primary" disabled={busy === 'search'}>{t('search.go')}</button></form>
        {err && <p role="alert" className="mt-3 text-burgundy">{err}</p>}
        {busy === 'search' && <Spinner label={t('ui.loading')} />}
        {list && !busy && !list.length && <p className="mt-3 text-mute">{t('vault.noResults')}</p>}
        <ul className="mt-3 divide-y divide-line">{list?.map((f) => <li key={f.id}><button className="flex min-h-[52px] w-full items-center gap-3 text-left" disabled={!!busy} onClick={() => void run(async () => {
          const id = uid(), r = await api.driveImport(f.id, trip.id, id), d = await draft(fromBase64(r.base64, r.mimeType), r.name)
          const s = await saveDraft({ ...d, id }, false)
          await commit([opPatch('documents', id, { driveFileId: r.fileId, upload: 'stored' })])
          onClose(); nav(s.outcome === 'review' || s.outcome === 'none' ? `/vault/review/${id}` : `/doc/${id}`)
        }, f.id)}><FileText size={19} className="text-burgundy" /><span className="min-w-0 flex-1 leading-snug"><b className="block truncate text-slate">{f.name}</b><span className="text-mute">{new Date(f.modified).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB')}</span></span>{busy === f.id ? t('ui.working') : <Plus size={18} className="text-burgundy" />}</button></li>)}</ul>
      </>}
    </Sheet>
  )
}

export function AddDocs() {
  const { t } = useT(), [sp] = useSearchParams(), settings = useSettings(), mode = useStore((s) => s.mode)
  const [list, setList] = useState<Draft[]>([]), [crop, setCrop] = useState<Draft | null>(null), [ai, setAi] = useState(settings.aiConsent && mode === 'live'), [busy, setBusy] = useState(false), [done, setDone] = useState<Result[] | null>(null), [reading, setReading] = useState(0), [over, setOver] = useState(false)
  const pickRef = useRef<HTMLInputElement>(null), camRef = useRef<HTMLInputElement>(null), want = sp.get('category') as DocCategory | null, forAct = sp.get('activity')
  const take = async (files: Iterable<File>, scan = false) => {
    for (const f of files) {
      setReading((n) => n + 1)
      try { const d = await draft(f, f.name); if (want && DOC_CATEGORIES.includes(want)) d.category = want; setList((l) => [...l, d]); if (scan) setCrop(d) } catch (e) { toast(`${f.name}: ${e instanceof DocError ? dyn(t, 'vaultErr', e.code) : (e as Error).message}`, { tone: 'error' }) } finally { setReading((n) => n - 1) }
    }
  }
  const save = async () => {
    setBusy(true)
    const out: Result[] = []
    for (const d of list) { const r = await saveDraft(d, ai); if (forAct) { const l = link(r.doc.id, 'activity', forAct, 'manual'); await commit([...r.links.filter((x) => x.targetType === 'activity').map((x) => opDel('documentLinks', x.id)), opSet('documentLinks', l)]); r.outcome = 'auto'; r.links = [l] } out.push(r) }
    setBusy(false); setDone(out); setList([])
  }
  if (done) return <Results list={done} again={() => setDone(null)} />
  return (
    <Screen back="/vault" title={t('vault.add')} sub={t('vault.addSub')}>
      <input ref={pickRef} hidden type="file" multiple accept="application/pdf,image/*" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = '' }} />
      <input ref={camRef} hidden type="file" accept="image/*" capture="environment" onChange={(e) => { void take([...(e.target.files ?? [])], true); e.target.value = '' }} />
      <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take([...e.dataTransfer.files]) }} className={`grid grid-cols-2 gap-2.5 rounded-xl ${over ? 'outline-2 outline-offset-4 outline-burgundy outline-dashed' : ''}`}>
        <button className="panel flex min-h-[112px] flex-col items-center justify-center gap-2 font-medium text-slate hover:border-slate/50" onClick={() => camRef.current!.click()}><Camera size={28} strokeWidth={1.4} className="text-burgundy" />{t('vault.camera')}</button>
        <button className="panel flex min-h-[112px] flex-col items-center justify-center gap-2 font-medium text-slate hover:border-slate/50" onClick={() => pickRef.current!.click()}><FileUp size={28} strokeWidth={1.4} className="text-burgundy" />{t('vault.files')}</button>
      </div>
      <p className="mt-2.5 text-[0.95rem] text-mute">{t('vault.limits')}</p>
      {reading > 0 && <Spinner label={t('vault.reading')} />}
      {list.length > 0 && <>
        <ul className="mt-5 space-y-3">{list.map((d) => <li key={d.id} className="panel p-3.5">
          <div className="flex items-start gap-3"><FileText size={22} strokeWidth={1.5} className="mt-1 flex-none text-burgundy" /><div className="min-w-0 flex-1"><b className="block truncate text-slate">{d.name}</b><span className="text-mute">{(d.blob.size / 1024).toFixed(0)} KB{d.text ? ` · ${t('vault.hasText')}` : ''}</span></div>{d.mimeType.startsWith('image/') && d.mimeType !== 'image/heic' && <button className="icon-btn -my-1" aria-label={t('scan.title')} onClick={() => setCrop(d)}><Crop size={19} /></button>}<button className="icon-btn -my-1 -mr-2" aria-label={`${t('ui.remove')} ${d.name}`} onClick={() => setList((l) => l.filter((x) => x.id !== d.id))}><X size={19} /></button></div>
          <label className="mt-2 block"><span className="mb-1 block text-[0.95rem] text-mute">{t('vault.whatIs')}</span><select className="field" value={d.category} onChange={(e) => setList((l) => l.map((x) => (x.id === d.id ? { ...x, category: e.target.value as DocCategory } : x)))}>{DOC_CATEGORIES.map((c) => <option key={c} value={c}>{dyn(t, 'docOne', c)}</option>)}</select></label>
          {SENSITIVE.includes(d.category) && <p className="mt-2 flex gap-2 text-[0.95rem] text-gold-ink"><Lock size={16} className="mt-0.5 flex-none" />{t('vault.sensitive')}</p>}
        </li>)}</ul>
        {mode === 'live' && <div className="mt-3"><Toggle on={ai} onChange={setAi} label={t('vault.useAi')} hint={t('vault.useAiHint')} /></div>}
        <button className="btn btn-primary mt-4 w-full" disabled={busy || reading > 0} onClick={() => void save()}>{busy ? t('vault.matching') : t('vault.saveN', { n: list.length })}</button>
      </>}
      {mode === 'demo' && !list.length && <p className="mt-6 rounded-[10px] bg-sand p-3.5">{t('vault.try')} <button className="font-medium text-burgundy underline underline-offset-4" onClick={async () => { const b = await (await fetch('/demo/museum.pdf')).blob(); await take([new File([b], 'Kyoto_Museum_Ticket.pdf', { type: b.type })]) }}>{t('vault.trySample')}</button></p>}
      {crop && <Cropper blob={crop.blob} onClose={() => setCrop(null)} onDone={(b) => { setList((l) => l.map((x) => (x.id === crop.id ? { ...x, blob: b, mimeType: 'image/jpeg', name: x.name.replace(/\.\w+$/, '') + '.jpg' } : x))); setCrop(null) }} />}
    </Screen>
  )
}

function Results({ list, again }: { list: Result[]; again: () => void }) {
  const { t, lang } = useT(), links = useColl('documentLinks'), acts = useColl('itineraryActivities')
  return (
    <Screen back="/vault" title={t('vault.saved', { n: list.length })}>
      <ul className="space-y-3">{list.map((r) => { const l = links.find((x) => x.documentId === r.doc.id && x.targetType === 'activity'), a = acts.find((x) => x.id === l?.targetId); return (
        <li key={r.doc.id} className="panel p-4"><p className="truncate text-mute">{r.doc.name}</p>
          {a ? <><p className="mt-1 font-serif text-[1.2rem] leading-snug text-slate">{t('vault.linkedTo', { title: a.title })}</p><p className="text-mute">{fmtDate(a.date, lang)}{a.startTime ? `, ${a.startTime}` : ''}{l?.score ? ` · ${t('vault.match', { p: Math.round(l.score * 100) })}` : ''}</p>
            <div className="mt-2 flex flex-wrap gap-x-5"><Link className="inline-flex min-h-[42px] items-center font-medium text-burgundy" to={`/activity/${a.id}`}>{t('vault.viewActivity')}</Link><button className="min-h-[42px] font-medium text-burgundy" onClick={() => void commit([opDel('documentLinks', l!.id)])}>{t('ui.undo')}</button><Link className="inline-flex min-h-[42px] items-center font-medium text-burgundy" to={`/vault/review/${r.doc.id}`}>{t('vault.change')}</Link></div></>
            : r.outcome === 'checklist' ? <p className="mt-1 font-serif text-[1.2rem] text-slate">{t('vault.onChecklist')}</p>
            : <><p className="mt-1 font-serif text-[1.2rem] leading-snug text-slate">{r.matches.length ? t('vault.needsYou') : t('vault.noMatch')}</p><Link to={`/vault/review/${r.doc.id}`} className="btn btn-primary mt-3 w-full">{t('vault.review')}</Link></>}
          {r.aiFailed && <p className="mt-2 text-[0.95rem] text-gold-ink">{t('vault.aiFailed')}</p>}
        </li>) })}</ul>
      <div className="mt-5 grid grid-cols-2 gap-2.5"><button className="btn btn-line" onClick={again}>{t('vault.addMore')}</button><Link to="/vault" className="btn btn-primary">{t('ui.doneBtn')}</Link></div>
    </Screen>
  )
}

/** Mockup 03: what VIA read, the best match, and the alternatives. Everything can be corrected. */
export function ReviewDoc({ trip }: { trip: Trip }) {
  const { id } = useParams(), { t, lang } = useT(), nav = useNavigate()
  const docs = useColl('documents'), acts = useColl('itineraryActivities'), links = useColl('documentLinks'), doc = docs.find((d) => d.id === id), rest = useUnlinked().filter((d) => d.id !== id && !['passport', 'visa', 'insurance', 'other'].includes(d.category))
  const [edit, setEdit] = useState(false), [all, setAll] = useState(false), [making, setMaking] = useState(false)
  if (!doc) return <Screen back="/vault"><Empty icon={FileText} title={t('vault.gone')} /></Screen>
  const x = doc.extracted ?? { ...extractFromText('', doc.name), docType: doc.category }, m = matchDocument({ ...x, docType: doc.category }, acts), linked = links.filter((l) => l.documentId === doc.id).map((l) => l.targetId)
  const toggle = async (a: Activity, score: number | null) => { const on = linked.includes(a.id), l = link(doc.id, 'activity', a.id, 'confirmed', score); await commit([on ? opDel('documentLinks', l.id) : opSet('documentLinks', l)]); toast(on ? t('vault.unlinkedToast') : t('vault.linkedTo', { title: a.title }), { undo: () => void commit([on ? opSet('documentLinks', l) : opDel('documentLinks', l.id)]) }); if (!on && !all) nav(rest[0] ? `/vault/review/${rest[0].id}` : `/activity/${a.id}`, { replace: true }) }
  const pct = (s: number) => (s >= 0.85 ? t('vault.high', { p: Math.round(s * 100) }) : t('vault.low', { p: Math.round(s * 100) }))
  const top = m[0], rows: [string, string | null][] = [[t('f.date'), x.dates.map((d) => fmtDate(d, lang, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })).join(', ') || null], [t('f.time'), x.times.join(', ') || null], [t('f.ref'), x.bookingRef], [t('f.place'), x.venue], [t('f.transport'), x.transportNo], [t('f.route'), x.from && x.to ? `${x.from} → ${x.to}` : null]]
  const draftAct = activityFromDoc({ ...x, docType: doc.category }, trip)
  return (
    <Screen back title={t('vault.linkTitle')} sub={m.length ? t('vault.linkSub') : t('vault.linkNone')}>
      <Link to={`/doc/${doc.id}`} className="panel flex items-center gap-4 p-3.5"><span className="relative grid h-20 w-16 flex-none place-items-center rounded border rule bg-white"><FileText size={26} strokeWidth={1.2} className="text-slate" /><span className="absolute -right-1.5 bottom-1.5 rounded bg-burgundy px-1.5 text-[0.75rem] font-bold text-ivory">{doc.mimeType === 'application/pdf' ? 'PDF' : 'IMG'}</span></span><span className="min-w-0 leading-snug"><b className="block text-slate">{dyn(t, 'docOne', doc.category)}</b><span className="block truncate">{doc.name}</span><span className="text-mute">{t(x.source === 'gemini' ? 'vault.readAi' : x.source === 'manual' ? 'vault.readYou' : 'vault.readText')}</span></span></Link>
      <section className="mt-5"><div className="flex items-baseline justify-between"><h2 className="text-[1.25rem]">{t('vault.extracted')}</h2><button className="inline-flex min-h-[40px] items-center gap-1.5 text-burgundy" onClick={() => setEdit(true)}><Pencil size={15} />{t('vault.correct')}</button></div><dl className="border-t rule">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-3 border-b rule py-2"><dt className="eyebrow w-[7.5rem] flex-none pt-0.5 !text-[0.72rem] text-mute">{k}</dt><dd className="text-slate">{v}</dd></div>)}{rows.every(([, v]) => !v) && <p className="py-3 text-mute">{t('vault.nothingRead')}</p>}</dl></section>
      {top && <section className="mt-5"><h2 className="text-[1.25rem]">{t('vault.suggested')}</h2><div className="mt-2 rounded-[10px] border border-gold bg-[#f3ead8] p-4"><div className="flex gap-3"><Calendar size={21} strokeWidth={1.5} className="mt-0.5 flex-none text-gold-ink" /><div className="min-w-0 flex-1 leading-snug"><b className="text-slate">{top.activity.title}</b><span className="block">{[top.activity.city, fmtDate(top.activity.date, lang), top.activity.startTime].filter(Boolean).join(' · ')}</span><span className="mt-1.5 inline-block rounded-full bg-[#e5cd9d] px-2.5 py-0.5 text-[0.94rem] text-[#4d3812]">{pct(top.score)}</span><span className="mt-1 block text-[0.94rem] text-mute">{t('vault.because')} {top.why.map((w) => dyn(t, 'why', w)).join(', ')}</span></div></div></div>
        <div className="mt-3 grid grid-cols-2 gap-2.5"><button className="btn btn-primary" onClick={() => void toggle(top.activity, top.score)}>{linked.includes(top.activity.id) ? t('act.unlink') : t('vault.confirm')}</button><button className="btn btn-line" onClick={() => setAll(true)}>{t('vault.other')}</button></div></section>}
      {m.length > 1 && <section className="mt-5"><h2 className="text-[1.25rem]">{t('vault.alternatives')}</h2><ul className="mt-1 space-y-2">{m.slice(1, 4).map((z) => <li key={z.activity.id}><button className="panel flex min-h-[56px] w-full items-center gap-3 px-3.5 py-2 text-left" onClick={() => void toggle(z.activity, z.score)}><span className="min-w-0 flex-1 leading-snug"><b className="text-slate">{z.activity.title}</b><span className="block text-mute">{fmtDate(z.activity.date, lang)}{z.activity.startTime ? `, ${z.activity.startTime}` : ''}</span></span><span className="flex-none rounded-full bg-sand px-2.5 text-[0.9rem]">{pct(z.score)}</span></button></li>)}</ul></section>}
      <div className="mt-5 grid gap-2.5">{!top && <button className="btn btn-line" onClick={() => setAll(true)}>{t('vault.pick')}</button>}<button className={`btn ${top ? 'btn-line' : 'btn-primary'}`} onClick={() => setMaking(true)}><Plus size={18} />{t('vault.create')}</button></div>
      <Sheet open={all} onClose={() => setAll(false)} title={t('vault.pick')} footer={<button className="btn btn-primary flex-1" onClick={() => setAll(false)}>{t('ui.doneBtn')}</button>}><p className="mb-2 text-mute">{t('vault.multi')}</p><ul className="divide-y divide-line">{[...acts].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order).map((a) => <li key={a.id}><button aria-pressed={linked.includes(a.id)} className="flex min-h-[50px] w-full items-center gap-3 py-1.5 text-left" onClick={() => void toggle(a, null)}><span className="min-w-0 flex-1 leading-snug"><b className="text-slate">{a.title}</b><span className="block text-mute">{fmtDate(a.date, lang)}{a.startTime ? `, ${a.startTime}` : ''}</span></span>{linked.includes(a.id) && <Link2 size={19} className="text-burgundy" />}</button></li>)}</ul></Sheet>
      <FormSheet open={edit} onClose={() => setEdit(false)} title={t('vault.correct')} initial={{ category: doc.category, date: x.dates[0] ?? '', time: x.times[0] ?? '', bookingRef: x.bookingRef ?? '', venue: x.venue ?? '', transportNo: x.transportNo ?? '' }}
        fields={[{ name: 'category', label: t('f.type'), type: 'select', options: DOC_CATEGORIES.map((c) => [c, dyn(t, 'docOne', c)]) }, { name: 'date', label: t('f.date'), type: 'date', half: true }, { name: 'time', label: t('f.time'), type: 'time', half: true }, { name: 'venue', label: t('f.place') }, { name: 'bookingRef', label: t('f.ref'), half: true }, { name: 'transportNo', label: t('f.transport'), half: true }]}
        onSubmit={(v) => void patch('documents', doc.id, { category: v.category, sensitive: SENSITIVE.includes(v.category), extracted: { ...x, docType: v.category, dates: v.date ? [v.date, ...x.dates.slice(1)] : [], times: v.time ? [v.time, ...x.times.slice(1)] : [], venue: v.venue, bookingRef: v.bookingRef, transportNo: v.transportNo, source: 'manual' } })} />
      <FormSheet open={making} onClose={() => setMaking(false)} title={t('vault.create')} initial={{ ...draftAct, title: draftAct.title || doc.name.replace(/\.\w+$/, '') }} fields={[{ name: 'title', label: t('f.title'), required: true }, { name: 'date', label: t('f.date'), type: 'date', required: true, half: true }, { name: 'startTime', label: t('f.start'), type: 'time', half: true }, { name: 'place', label: t('f.place') }, { name: 'bookingRef', label: t('f.ref') }]}
        onSubmit={(v) => { const { ops, activity } = createFromDoc(doc, { ...draftAct, ...v, order: orderFor(v.startTime) }, trip); void commit([...ops, ...(activity.bookingRef ? [opSet('bookings', newRecord('bookings', { title: activity.title, type: doc.category, reference: activity.bookingRef, date: activity.date, time: activity.startTime, activityId: activity.id }, trip))] : [])]); toast(t('vault.created')); nav(`/activity/${activity.id}`, { replace: true }) }} />
    </Screen>
  )
}

/** The actual ticket: QR first and large, then the original document, zoomable. */
export function DocViewer() {
  const { id } = useParams(), { t, lang } = useT(), nav = useNavigate(), docs = useColl('documents'), doc = docs.find((d) => d.id === id), links = useColl('documentLinks'), acts = useColl('itineraryActivities'), held = useStore((s) => s.offlineDocs)
  const [pages, setPages] = useState<string[]>([]), [qr, setQr] = useState<string | null>(null), [state, setState] = useState<'loading' | 'ready' | 'locked' | 'error'>('loading'), [err, setErr] = useState(''), [pass, setPass] = useState(''), [zoom, setZoom] = useState(1), [big, setBig] = useState(false), [asking, setAsking] = useState(false), [rename, setRename] = useState(false), [blob, setBlob] = useState<Blob | null>(null)
  const load = async (phrase?: string) => {
    if (!doc) return
    setState('loading')
    try {
      const b = await openDoc(doc, phrase)
      setBlob(b)
      const out: string[] = []; let code: string | null = null
      if (b.type === 'application/pdf') { const pdf = await openPdf(b); for (let i = 1; i <= Math.min(pdf.numPages, 12); i++) { const c = await renderPage(pdf, i, 1400); if (!code && i <= 3) code = await findQr(c); out.push(c.toDataURL('image/jpeg', 0.9)); setPages([...out]) } }
      else { const c = await imageCanvas(b).catch(() => null); if (!c) throw new Error(t('doc.cannotShow')); code = await findQr(c); out.push(URL.createObjectURL(b)); setPages(out) }
      setQr(code); setState('ready')
    } catch (e) {
      if (e instanceof NeedsPassphrase) setState('locked')
      else if (e instanceof WrongPassphrase) { setState('locked'); setErr(t('doc.wrongPass')) }
      else { setState('error'); setErr((e as GasError).code === 'offline' ? t('doc.offlineMissing') : (e as Error).message) }
    }
  }
  const ready = !!doc
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setPages([]); setQr(null); void load() }, [id, ready])
  useEffect(() => { if (!big) return; let lock: WakeLockSentinel | undefined; void navigator.wakeLock?.request('screen').then((l) => { lock = l }, () => {}); return () => void lock?.release() }, [big])
  if (!doc) return <Screen back="/vault"><Empty icon={FileText} title={t('vault.gone')} /></Screen>
  const x = doc.extracted, off = held.includes(doc.id) || !!doc.demoPath, mine = links.filter((l) => l.documentId === doc.id && l.targetType === 'activity').map((l) => acts.find((a) => a.id === l.targetId)).filter((a): a is Activity => !!a)
  return (
    <Screen back title={dyn(t, 'docOne', doc.category)} right={<button className="icon-btn" aria-label={t('vault.rename')} onClick={() => setRename(true)}><Pencil size={19} strokeWidth={1.6} /></button>}>
      {state === 'locked' ? <form className="panel p-5" onSubmit={(e) => { e.preventDefault(); setErr(''); void load(pass) }}><Lock size={26} strokeWidth={1.4} className="text-burgundy" /><p className="mt-2">{t('doc.locked')}</p><label className="mt-3 block font-medium text-slate">{t('doc.passphrase')}<input className="field mt-1" type="password" autoComplete="off" value={pass} onChange={(e) => setPass(e.target.value)} /></label>{err && <p role="alert" className="mt-1 text-burgundy">{err}</p>}<button className="btn btn-primary mt-3 w-full">{t('doc.unlock')}</button></form>
        : state === 'error' ? <Empty icon={CloudOff} title={t('doc.failed')} text={err}><button className="btn btn-primary" onClick={() => void load()}>{t('ui.retry')}</button></Empty>
        : <>
          <article className="relative overflow-hidden rounded-xl border rule bg-paper shadow-[0_6px_24px_#3828191f]">
            <div className="px-5 pt-5 pb-4"><p className="font-serif text-[1.55rem] leading-tight text-slate uppercase">{x?.venue ?? (x?.from && x?.to ? `${x.from} → ${x.to}` : x?.title ?? doc.name)}</p><p className="eyebrow mt-2 text-mute">{dyn(t, 'docOne', doc.category)}</p></div>
            <div className="relative border-t border-dashed border-[#b9ad99]"><span className="absolute top-[-9px] -left-2.5 size-[18px] rounded-full border rule bg-ivory" /><span className="absolute top-[-9px] -right-2.5 size-[18px] rounded-full border rule bg-ivory" /></div>
            {state === 'loading' && !pages.length ? <Spinner label={t('doc.opening')} /> : qr && <button className="mx-auto my-5 block w-[min(64vw,250px)] rounded-lg bg-white p-2" aria-label={t('doc.enlargeQr')} onClick={() => setBig(true)}><img src={qr} alt={t('doc.qr')} className="w-full [image-rendering:pixelated]" /></button>}
            {x && (x.bookingRef || x.dates[0]) && <dl className="grid grid-cols-3 divide-x divide-line border-t rule px-3 py-3.5">{([[t('f.ref'), x.bookingRef ?? x.transportNo], [t('f.date'), x.dates[0] && fmtDate(x.dates[0], lang)], [t('f.time'), x.times[0]]] as const).map(([k, v]) => <div key={k} className="min-w-0 px-2"><dt className="text-[0.85rem] text-mute">{k}</dt><dd className="font-serif text-[1.15rem] leading-tight break-words text-slate">{v ?? '·'}</dd></div>)}</dl>}
          </article>
          <p className="mt-3 text-center text-gold-ink">{off ? <Offline on /> : t('doc.online')}{doc.upload === 'queued' && ` · ${t('vault.waiting')}`}</p>
          {mine.map((a) => <Link key={a.id} to={`/activity/${a.id}`} className="mt-3 flex min-h-[46px] items-center gap-2.5 border-y rule text-slate"><Calendar size={18} className="text-burgundy" /><span className="min-w-0 flex-1 truncate">{a.title}</span><span className="text-mute">{fmtDate(a.date, lang)}</span></Link>)}
          <Link to={`/vault/review/${doc.id}`} className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-burgundy"><Link2 size={17} />{mine.length ? t('vault.editLinks') : t('vault.linkTitle')}</Link>
          {pages.length > 0 && <section className="mt-3"><div className="flex items-center justify-between"><h2 className="text-[1.25rem]">{t('doc.original')}</h2><span><button className="icon-btn" aria-label={t('doc.zoomOut')} disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.5))}><ZoomOut size={20} /></button><button className="icon-btn" aria-label={t('doc.zoomIn')} disabled={zoom >= 4} onClick={() => setZoom((z) => Math.min(4, z + 0.5))}><ZoomIn size={20} /></button></span></div><div className="max-h-[80dvh] overflow-auto overscroll-contain rounded-lg border rule bg-white" tabIndex={0} role="region" aria-label={t('doc.original')}>{pages.map((p, i) => <img key={i} src={p} alt={t('doc.page', { n: i + 1 })} style={{ width: `${zoom * 100}%`, maxWidth: 'none' }} className="block" />)}</div></section>}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {!doc.demoPath && (held.includes(doc.id) ? <button className="btn btn-line" onClick={async () => { if (!doc.driveFileId && !confirm(t('doc.onlyCopy'))) return; await forgetOffline(doc); toast(t('doc.offRemoved')) }}><CloudOff size={18} />{t('doc.removeOffline')}</button> : <button className="btn btn-line" disabled={!blob} onClick={async () => { if (doc.sensitive) return setAsking(true); await keepOffline(doc); toast(t('doc.offSaved')) }}><HardDriveDownload size={18} />{t('doc.saveOffline')}</button>)}
            <button className="btn btn-line" disabled={!blob} onClick={() => { const u = URL.createObjectURL(blob!), a = document.createElement('a'); a.href = u; a.download = doc.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000) }}><Download size={18} />{t('doc.download')}</button>
          </div>
        </>}
      <button className="mt-6 inline-flex min-h-[44px] items-center gap-1.5 text-burgundy" onClick={async () => { if (!confirm(t('doc.confirmDelete', { name: doc.name }))) return; try { await deleteDoc(doc); toast(t('ui.deleted')); nav('/vault', { replace: true }) } catch (e) { toast((e as Error).message, { tone: 'error' }) } }}><Trash2 size={17} />{t('doc.delete')}</button>
      {big && qr && <div role="dialog" aria-modal aria-label={t('doc.qr')} className="fixed inset-0 z-50 grid place-content-center gap-5 bg-white p-6 text-center" onClick={() => setBig(false)}><img src={qr} alt={t('doc.qr')} className="w-[min(88vw,70dvh)] [image-rendering:pixelated]" /><p className="font-serif text-[1.5rem] text-slate">{x?.bookingRef}</p><button autoFocus className="btn btn-primary" onClick={() => setBig(false)}>{t('ui.doneBtn')}</button></div>}
      <FormSheet open={rename} onClose={() => setRename(false)} title={t('vault.rename')} initial={{ name: doc.name, category: doc.category, expires: doc.expires ?? '' }} fields={[{ name: 'name', label: t('f.name'), required: true }, { name: 'category', label: t('f.category'), type: 'select', options: DOC_CATEGORIES.map((c) => [c, dyn(t, 'docOne', c)]) }, { name: 'expires', label: t('f.expires'), type: 'date' }]} onSubmit={(v) => { const sensitive = SENSITIVE.includes(v.category); void patch('documents', doc.id, { ...v, sensitive }); if (doc.driveFileId && v.name !== doc.name) void api.renameFile(doc.driveFileId, v.name).catch(() => {}); if (sensitive && !doc.sensitive && doc.driveFileId) void drop(doc.id).then(refreshHeld) }} />
      <Sheet open={asking} onClose={() => setAsking(false)} title={t('doc.protect')}><p className="mb-3">{t('doc.protectBody')}</p><Form id="passform" fields={[{ name: 'pass', label: t('doc.passphrase'), type: 'password', required: true, hint: t('doc.passHint') }]} initial={{}} validate={(v) => (String(v.pass ?? '').length < 8 ? { pass: t('doc.passHint') } : {}) as Record<string, string>} onSubmit={async (v) => { await keep(doc.id, blob!, v.pass); await refreshHeld(); setAsking(false); toast(t('doc.offSaved')) }} /><button form="passform" className="btn btn-primary mt-4 w-full">{t('doc.saveOffline')}</button></Sheet>
    </Screen>
  )
}
