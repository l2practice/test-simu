import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Archive, ArrowRight, Images, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react'
import type { JournalEntry, Trip } from '../lib/types'
import { Empty, FormSheet, Label, Photo, Screen, Sheet, TripSwitch } from '../ui/kit'
import { PhotoStack } from '../motion/PhotoStack'
import { useT } from '../lib/i18n'
import { add, patch, remove, saveTrip, toast, useColl, useNow, useStore } from '../lib/store'
import { dateRange, daysBetween, fmtDate, fmtRange, zoned } from '../lib/time'
import { money } from '../lib/fx'
import { imageCanvas } from '../lib/pdf'
import { inTrip } from './Money'
import { PhaseSwitch } from './Today'

/** Journal photos are stored inside the entry, so they are shrunk until four fit well under Firestore's 1 MB document limit. */
const shrink = async (f: File) => { let q = 0.72, c = await imageCanvas(f, 1100), s = c.toDataURL('image/webp', q); while (s.length > 190_000 && q > 0.3) { q -= 0.12; c = await imageCanvas(f, q > 0.45 ? 1000 : 800); s = c.toDataURL('image/webp', q) } return s }
const MAX = 4

export function Summary({ trip, embedded }: { trip: Trip; embedded?: boolean }) {
  const { t, lang } = useT(), nav = useNavigate(), now = useNow(), today = zoned(now, trip.timeZone).date
  const acts = useColl('itineraryActivities'), exp = useColl('expenses'), journal = [...useColl('travelJournal')].sort((a, b) => a.date.localeCompare(b.date)), trips = useStore((s) => s.trips)
  const [edit, setEdit] = useState<JournalEntry | 'new' | null>(null), [gallery, setGallery] = useState(false), [photos, setPhotos] = useState<string[]>([])
  const cur = edit && edit !== 'new' ? journal.find((j) => j.id === edit.id) : null
  const until = today < trip.endDate ? today : trip.endDate, days = Math.max(0, daysBetween(trip.startDate, until) + 1), done = acts.filter((a) => a.status !== 'skipped' && a.date <= until)
  const cities = [...new Set(done.filter((a) => a.type !== 'flight').map((a) => a.city).filter((c): c is string => !!c))], total = exp.filter((e) => !e.estimated).reduce((s, e) => s + (inTrip(e, trip) ?? 0), 0)
  const all = journal.flatMap((j) => j.photos), sights = done.filter((a) => ['sight', 'museum', 'walk'].includes(a.type)).length
  const begin = (j: JournalEntry | 'new') => { setPhotos(j === 'new' ? [] : j.photos); setEdit(j) }
  return (
    <Screen wide back={!embedded} hero={<div className="relative isolate lg:mx-5 lg:overflow-hidden lg:rounded-xl"><Photo src={trip.cover} className="absolute inset-0 -z-10 size-full" /><div className="scrim absolute inset-0 -z-10" /><div className="flex min-h-[260px] flex-col justify-end px-5 pb-5 text-white lg:min-h-[330px] lg:px-8"><p className="eyebrow">{today > trip.endDate ? t('sum.title') : t('jour.title')}</p><h1 className="mt-1 text-[2.5rem] leading-none !text-white">{trip.title}</h1><p className="mt-2">{fmtRange(trip.startDate, trip.endDate, lang)}</p></div></div>}>
      {!embedded && <div className="mt-3"><TripSwitch /></div>}
      <dl className="grid grid-cols-3 divide-x divide-line border-b border-gold py-4 text-center leading-tight">{([[days, t('sum.days', { n: days })], [cities.length, t('sum.places', { n: cities.length })], [money(Math.round(total), trip.currency, lang), t('sum.spent')]] as const).map(([v, l]) => <div key={l} className="flex flex-col-reverse px-1"><dt>{l}</dt><dd className="font-serif text-[1.55rem] text-burgundy">{v}</dd></div>)}</dl>
      <p className="border-b rule py-3">{cities.length ? cities.join(' · ') : t('sum.noPlaces')}{sights > 0 && <span className="text-mute"> · {t('sum.sights', { n: sights })}</span>}</p>
      <section className="mt-5"><div className="flex items-baseline justify-between"><h2 className="text-[1.45rem]">{t('sum.gallery')}</h2>{all.length > 0 && <button className="inline-flex min-h-[40px] items-center gap-1 text-burgundy" onClick={() => setGallery(true)}>{t('ui.allN', { n: all.length })}<ArrowRight size={16} /></button>}</div>{all.length ? <div className="flex justify-center"><PhotoStack photos={all} label={t('sum.gallery')} onOpen={() => setGallery(true)} /></div> : <p className="text-mute">{t('sum.noPhotos')}</p>}</section>
      <section className="mt-5"><Label>{t('jour.title')}</Label>{journal.length ? <ol className="grid grid-cols-1 gap-x-12 lg:grid-cols-2">{journal.map((j) => <li key={j.id} className="border-b rule py-4"><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><p className="eyebrow text-burgundy">{fmtDate(j.date, lang)}{j.place ? ` · ${j.place}` : ''}</p><h3 className="mt-1 text-[1.4rem] leading-tight">{j.title}</h3>{j.text && <p className="mt-1.5 font-serif text-[1.08rem] leading-relaxed whitespace-pre-line">{j.text}</p>}</div><button className="icon-btn" aria-label={`${t('ui.edit')} ${j.title}`} onClick={() => begin(j)}><Pencil size={17} /></button></div>{j.photos.length > 0 && <div className="no-bar mt-3 flex gap-2 overflow-x-auto">{j.photos.map((p, i) => <Photo key={i} src={p} alt={`${j.title} ${i + 1}`} className="h-24 w-32 flex-none rounded-md" />)}</div>}</li>)}</ol> : <Empty icon={Images} title={t('jour.emptyTitle')} text={t('jour.emptyText')} />}</section>
      <div className="mt-5 grid gap-2.5 sm:grid-cols-2"><button className="btn btn-line !border-burgundy !text-burgundy" onClick={() => begin('new')}><Plus size={19} />{t('jour.add')}</button>{trip.status === 'archived' ? <button className="btn btn-line" onClick={() => void saveTrip({ status: 'active' }, trip.id).done}>{t('trips.unarchive')}</button> : today > trip.endDate && <button className="btn btn-primary" onClick={async () => { await saveTrip({ status: 'archived', phaseOverride: null }, trip.id).done; toast(t('sum.archived'), { undo: () => void saveTrip({ status: 'active' }, trip.id).done }); if (trips.length > 1) nav('/trips') }}><Archive size={19} />{t('trips.archive')}</button>}</div>
      {embedded && <><Link to="/expenses" className="mt-3 inline-flex min-h-[44px] items-center gap-1 text-burgundy">{t('exp.title')}<ArrowRight size={16} /></Link><PhaseSwitch trip={trip} /></>}
      <FormSheet key={edit === 'new' ? 'new' : cur?.id ?? 'none'} open={!!edit} onClose={() => setEdit(null)} title={cur ? t('ui.edit') : t('jour.add')} initial={cur ?? { title: '', date: dateRange(trip.startDate, trip.endDate).includes(today) ? today : trip.startDate }}
        fields={[{ name: 'title', label: t('f.title'), required: true }, { name: 'date', label: t('f.date'), type: 'date', required: true, half: true }, { name: 'place', label: t('f.place'), half: true }, { name: 'text', label: t('jour.text'), type: 'textarea' }, { name: '_p', label: t('jour.photos', { n: MAX }), render: () => <div className="flex flex-wrap gap-2">{photos.map((p, i) => <button type="button" key={i} className="relative" aria-label={`${t('ui.remove')} ${i + 1}`} onClick={() => setPhotos(photos.filter((_, k) => k !== i))}><Photo src={p} className="h-20 w-24 rounded-md" /><span className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-slate text-white"><Trash2 size={13} /></span></button>)}{photos.length < MAX && <label className="grid h-20 w-24 cursor-pointer place-items-center rounded-md border border-dashed border-[#b9ad99] text-burgundy"><ImagePlus size={22} /><span className="sr-only">{t('jour.addPhoto')}</span><input type="file" multiple accept="image/*" className="sr-only" onChange={async (e) => { try { const next = await Promise.all([...(e.target.files ?? [])].slice(0, MAX - photos.length).map(shrink)); setPhotos((p) => [...p, ...next].slice(0, MAX)) } catch { toast(t('vaultErr.type'), { tone: 'error' }) } }} /></label>}</div> }]}
        extra={cur ? <button type="button" className="btn btn-line" aria-label={t('ui.delete')} onClick={() => { remove('travelJournal', cur.id, t('ui.deleted')); setEdit(null) }}><Trash2 size={18} /></button> : undefined}
        onSubmit={({ _p, ...v }) => { if (cur) void patch('travelJournal', cur.id, { ...v, photos }); else add('travelJournal', { ...v, photos }) }} />
      <Sheet open={gallery} onClose={() => setGallery(false)} title={t('sum.gallery')}><div className="grid grid-cols-2 gap-2">{all.map((p, i) => <Photo key={i} src={p} alt={t('motion.photo', { n: i + 1, total: all.length })} className="aspect-[4/3] w-full rounded-md" />)}</div></Sheet>
    </Screen>
  )
}
