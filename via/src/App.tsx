import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { CalendarDays, CloudOff, Ellipsis, MapPin, Sparkles, SquareCheck, Vault as VaultIcon } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import type { Trip } from './lib/types'
import { usePending, useStore, useTrip } from './lib/store'
import { useT } from './lib/i18n'
import { Logo, Screen, Spinner, Star } from './ui/kit'
import { ReturnBlock, Today } from './screens/Today'
import { Plan } from './screens/Plan'
import { ActivityScreen } from './screens/Activity'
import { Checklist } from './screens/Checklist'
import { AddDocs, DocViewer, ReviewDoc, Vault } from './screens/Vault'
import { Assistant, Discover, Guide, Weather } from './screens/Explore'
import { Calendar, Import, Login, More, Settings, TripForm, Trips } from './screens/Manage'
import { Emergency, Expenses } from './screens/Money'
import { Summary } from './screens/Summary'

const TABS = [['/', CalendarDays, 'nav.today', /^\/$|^\/(weather|discover|guide|assistant|return|summary)/], ['/plan', MapPin, 'nav.plan', /^\/(plan|activity|calendar)/], ['/checklist', SquareCheck, 'nav.checklist', /^\/checklist/], ['/vault', VaultIcon, 'nav.vault', /^\/(vault|doc)/], ['/more', Ellipsis, 'nav.more', /^\/(more|settings|trips|trip|import|expenses|emergency)/]] as const

function Shell({ children }: { children: ReactNode }) {
  const { t } = useT(), { pathname } = useLocation(), online = useStore((s) => s.online), pending = usePending(), mode = useStore((s) => s.mode), trip = useTrip()
  useEffect(() => { scrollTo(0, 0) }, [pathname])
  return (
    <div className="lg:pl-60">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-burgundy focus:p-3 focus:text-ivory">{t('ui.skip')}</a>
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-60 flex-col border-r rule bg-paper px-4 py-6 lg:flex">
        <Link to="/" className="mb-8 px-3"><Logo /></Link>
        <nav aria-label={t('nav.main')} className="grid gap-1">{TABS.map(([to, I, k, re]) => <NavLink key={to} to={to} aria-current={re.test(pathname) ? 'page' : undefined} className={`flex min-h-[48px] items-center gap-3.5 rounded-lg px-3 font-medium transition-colors ${re.test(pathname) ? 'bg-burgundy text-ivory' : 'text-slate hover:bg-sand'}`}><I size={21} strokeWidth={1.6} />{t(k)}</NavLink>)}</nav>
        <Link to="/assistant" className="mt-4 flex min-h-[48px] items-center gap-3.5 rounded-lg border border-gold/70 px-3 font-medium text-slate"><Sparkles size={20} strokeWidth={1.5} className="text-gold-ink" />{t('ai.title')}</Link>
        {trip && <Link to="/trips" className="mt-auto px-3 leading-snug"><em className="font-serif text-[1.15rem] text-burgundy">{trip.title}</em><span className="block text-mute">{t('trips.switch')}</span></Link>}
      </aside>
      {(!online || mode === 'demo') && <div role="status" className="flex items-center justify-center gap-2 bg-slate px-4 pt-[max(6px,env(safe-area-inset-top))] pb-1.5 text-center text-[0.93rem] text-ivory">{!online ? <><CloudOff size={15} />{pending ? t('ui.offlinePending') : t('ui.offlineBar')}</> : t('ui.demoBar')}</div>}
      <main id="main" className={`min-h-dvh pb-[calc(76px+env(safe-area-inset-bottom))] lg:pb-10 ${online && mode !== 'demo' ? 'pt-[env(safe-area-inset-top)]' : ''}`}>{children}</main>
      <nav aria-label={t('nav.main')} className="fixed inset-x-0 bottom-0 z-30 border-t rule bg-ivory/97 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-[640px] grid-cols-5">{TABS.map(([to, I, k, re]) => { const on = re.test(pathname); return <NavLink key={to} to={to} aria-current={on ? 'page' : undefined} className={`flex h-[64px] flex-col items-center justify-center gap-0.5 text-[0.86rem] ${on ? 'font-medium text-burgundy' : 'text-slate'}`}><I size={23} strokeWidth={1.5} /><span>{t(k)}</span><span className={`h-[3px] w-10 rounded-full ${on ? 'bg-burgundy' : ''}`} /></NavLink> })}</div>
      </nav>
    </div>
  )
}

function Toaster() {
  const toast = useStore((s) => s.toast), { t } = useT()
  const { needRefresh: [need], updateServiceWorker } = useRegisterSW()
  return <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(78px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:pl-60">
    {need && <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-slate py-1.5 pr-2 pl-4 text-ivory shadow-lg">{t('ui.update')}<button className="min-h-[40px] px-2 font-bold" onClick={() => void updateServiceWorker(true)}>{t('ui.reload')}</button></div>}
    {toast && <div key={toast.id} role={toast.tone === 'error' ? 'alert' : undefined} className={`pointer-events-auto flex max-w-md items-center gap-3 rounded-lg px-4 py-2.5 text-ivory shadow-lg [animation:sheet-up_.3s_var(--ease-via)] ${toast.tone === 'error' ? 'bg-burgundy' : 'bg-slate'}`}><span className="leading-snug">{toast.text}</span>{toast.undo && <button className="-my-1 min-h-[40px] flex-none px-1 font-bold text-[#e9cf9f]" onClick={() => { toast.undo!(); useStore.setState({ toast: null }) }}>{t('ui.undo')}</button>}</div>}
  </div>
}

/** Screens that need a trip get one, or send the traveller to choose it. */
function WithTrip({ of: C }: { of: (p: { trip: Trip }) => ReactNode }) {
  const trip = useTrip(), ready = useStore((s) => s.tripsReady && (s.dataReady || !s.trips.length)), { t } = useT()
  if (!ready) return <div className="pt-40"><Spinner label={t('ui.loading')} /></div>
  return trip ? <C key={trip.id} trip={trip} /> : <Navigate to="/trips" replace />
}
const ReturnHome = ({ trip }: { trip: Trip }) => { const { t } = useT(); return <Screen back wide title={t('ret.title')} sub={t('ret.sub')}><ReturnBlock trip={trip} /></Screen> }

export default function App() {
  const booting = useStore((s) => s.booting), mode = useStore((s) => s.mode), { lang } = useT()
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  if (booting) return <div className="grid min-h-dvh place-items-center"><span className="animate-pulse"><Star size={44} /></span></div>
  if (!mode) return <><Login /><Toaster /></>
  return (
    <BrowserRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<WithTrip of={Today} />} />
          <Route path="/plan" element={<WithTrip of={Plan} />} />
          <Route path="/activity/:id" element={<WithTrip of={ActivityScreen} />} />
          <Route path="/checklist" element={<WithTrip of={Checklist} />} />
          <Route path="/vault" element={<WithTrip of={Vault} />} />
          <Route path="/vault/add" element={<WithTrip of={AddDocs} />} />
          <Route path="/vault/review/:id" element={<WithTrip of={ReviewDoc} />} />
          <Route path="/doc/:id" element={<WithTrip of={DocViewer} />} />
          <Route path="/weather" element={<WithTrip of={Weather} />} />
          <Route path="/discover" element={<WithTrip of={Discover} />} />
          <Route path="/guide/:id" element={<WithTrip of={Guide} />} />
          <Route path="/assistant" element={<WithTrip of={Assistant} />} />
          <Route path="/expenses" element={<WithTrip of={Expenses} />} />
          <Route path="/return" element={<WithTrip of={ReturnHome} />} />
          <Route path="/emergency" element={<WithTrip of={Emergency} />} />
          <Route path="/summary" element={<WithTrip of={Summary} />} />
          <Route path="/trips" element={<Trips />} />
          <Route path="/trip/new" element={<TripForm />} />
          <Route path="/trip/:id/edit" element={<TripForm />} />
          <Route path="/import" element={<Import />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/more" element={<More />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
      <Toaster />
    </BrowserRouter>
  )
}
