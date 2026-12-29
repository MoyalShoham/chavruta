import {
  BookOpenText,
  CalendarCheck,
  Languages,
  Library,
  LogIn,
  MessageCircleQuestionMark,
  Moon,
  NotebookPen,
  ShieldCheck,
  Sun,
  UserRound,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AccountContext, Personal } from './account'
import { api, ApiError, onClosed, onTakenForGuest } from './api'
import type { Arrival } from './arrive'
import { AccountPanel } from './components/Account'
import { Accounts } from './components/Accounts'
import { Announce, Announcements } from './components/Announcements'
import { Ask } from './components/Ask'
import { Corpus } from './components/Corpus'
import { Dialog } from './components/Dialog'
import { ErrorNotice } from './components/ErrorNotice'
import { GuestHome, GuestNotes, NeedsAccount, SignedOut } from './components/Guest'
import { LegalLinks, LegalText } from './components/Legal'
import { Notes } from './components/Notes'
import { PlanButton } from './components/Plan'
import { ResetPassword } from './components/ResetPassword'
import { Closed, Login, Starting } from './components/Simple'
import { Study } from './components/Study'
import { SugyaView } from './components/SugyaView'
import { isReason } from './errors'
import { useDisplay } from './display'
import { useI18n } from './i18n'
import { legalPage } from './legal'
import { useOverlay } from './overlay'
import { sectionOf } from './places'
import { isReset } from './reset'
import { currentRoute, goTo, type Route, type Tab } from './route'
import type { ClosedStatus, User } from './types'
import { BrandMark } from './ui'

/** The amud the Text screen opens on: one with a hand-written anatomy, the app's clearest feature. */
export const FIRST_DAF = 'Berakhot 37b'

/** What an address asks to be shown: a line or a step, where it names one. */
const arrivalOf = (r: Route): Arrival | null => {
  if (r.play || !r.ref) return null
  if (r.ref !== sectionOf(r.ref)) return { at: 'line', line: r.ref }
  return r.step ? { at: 'step' } : null
}

/** How often a screen in view asks whether its session is still there. Asking does not prolong it. */
const LOOK_EVERY = 5 * 60_000

type Expired = false | 'pressed' | 'found'

const ICONS: Record<Tab, LucideIcon> = {
  ask: MessageCircleQuestionMark,
  learn: BookOpenText,
  study: CalendarCheck,
  notes: NotebookPen,
  corpus: Library,
}

export function App() {
  const [page] = useState(legalPage)
  return page ? <LegalText page={page} /> : <Screens />
}

function Screens() {
  const { t, lang, setLang } = useI18n()
  const { shown: theme, setTheme } = useDisplay()
  const [status, setStatus] = useState<ClosedStatus | null>(null)
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [initial] = useState(currentRoute)
  const [tab, setTabState] = useState<Tab>(initial.tab)
  const [sugyaRef, setSugyaRef] = useState(initial.ref ?? FIRST_DAF)
  const [step, setStep] = useState(initial.step ?? 0)
  // a link with ?play=1 plays the sugya once; the address then drops it
  const [play, setPlay] = useState(initial.play ?? false)
  // what the daf was opened for, to bring it into view; nothing when they only came back to the tab
  const [arrival, setArrival] = useState(() => arrivalOf(initial))
  const [anchor, setAnchor] = useState<{ ref: string; label: string } | null>(null)
  // a one-time link to a new password: the only screen that is no tab
  const [resetting, setResetting] = useState(isReset)
  // signing in and the account open over the screen, which stays as it is behind them
  const overlay = useOverlay<'signIn' | 'account'>()
  const here = useRef<Route>(initial)
  here.current = tab === 'learn' ? { tab, ref: sugyaRef, step } : { tab }

  // Back and Forward move between the screens and dafs the address bar has seen.
  useEffect(() => {
    const onPop = () => {
      if (overlay.wentBack()) return goTo(here.current, 'replace') // a step may have changed behind it
      const r = currentRoute()
      setResetting(isReset())
      setTabState(r.tab)
      if (r.ref) setSugyaRef(r.ref)
      setStep(r.step ?? 0)
      setPlay(r.play ?? false)
      setArrival(arrivalOf(r))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const setTab = (k: Tab) => {
    // another screen starts at its top, not as far down as they were in the daf
    if (k !== tab) document.documentElement.scrollTop = 0
    setTabState(k)
    setArrival(null)
    goTo(k === 'learn' ? { tab: k, ref: sugyaRef, step } : { tab: k })
  }

  // no answer from the API: it is still starting, or there is no connection
  const [starting, setStarting] = useState<'no' | 'loading' | 'offline'>('no')
  // asks at once, when the admin has just announced something
  const [asks, setAsks] = useState(0)

  useEffect(() => {
    const check = () =>
      api<ClosedStatus>('/api/status')
        .then((s) => {
          setStatus(s)
          setStarting('no')
        })
        .catch((e: unknown) => setStarting(isReason(e, 'offline') ? 'offline' : 'loading'))
    void check()
    // Every minute normally; every few seconds while the API is still starting up.
    const timer = window.setInterval(check, starting === 'no' ? 60_000 : 5_000)
    // a refusal says when the app opens again, and nothing about this server
    const off = onClosed((s) => setStatus((was) => ({ ...s, legal: !!(s.legal ?? was?.legal) })))
    return () => {
      window.clearInterval(timer)
      off()
    }
  }, [starting, asks])

  const isOpen = status !== null && !status.closed
  const [userError, setUserError] = useState<unknown>(null)
  // The session ended while the app was open: the screen stays, with a way to sign in again.
  // 'pressed': something they did was refused. It says so itself, opens the sign-in, and goes on after it
  // (ErrorNotice), so what they were doing stays in view behind it.
  // 'found': the app noticed by itself, perhaps with someone else at a shared computer by now. The daf
  // stays, and what is personal is hidden until they sign in.
  const [expired, setExpired] = useState<Expired>(false)
  const wasExpired = useRef(expired)
  wasExpired.current = expired
  const away = expired === 'found'
  const [session, setSession] = useState(0)
  const [deleted, setDeleted] = useState(false)
  const lastUser = useRef(user)
  /** Someone is signed in: here, or in another tab of this browser, where it can be someone else. */
  const signedIn = (u: User) => {
    if (lastUser.current?.id !== u.id) setAnchor(null)
    setUser(u)
    setDeleted(false)
    setExpired(false)
    setSession((n) => n + 1)
    overlay.close()
  }
  const refreshUser = (how: 'pressed' | 'found') => {
    setUserError(null)
    return api<User>('/api/me')
      .then((u) => {
        const same = lastUser.current?.id === u.id && !wasExpired.current
        if (lastUser.current === undefined || same) setUser(u)
        else signedIn(u)
      })
      .catch((e: unknown) => {
        if (!(e instanceof ApiError && e.status === 401)) setUserError(e)
        else if (lastUser.current) setExpired((was) => (was === 'found' ? was : how))
        else setUser(null)
      })
  }
  useEffect(() => {
    // Nothing is requested until the status says the app is open.
    if (!isOpen) return
    void refreshUser('found')
    // a tab that was left open overnight finds out when someone is back at it, and one that is left in
    // view, on a computer that others use, within minutes
    const look = () => {
      if (document.visibilityState === 'visible' && lastUser.current) void refreshUser('found')
    }
    document.addEventListener('visibilitychange', look)
    const timer = window.setInterval(look, LOOK_EVERY)
    // and at once when the server takes us for a guest: a daf would come without its notes, and
    // nothing would say why
    let checking = false
    const off = onTakenForGuest((refused) => {
      if (checking || !lastUser.current) return
      checking = true
      void refreshUser(refused ? 'pressed' : 'found').finally(() => (checking = false))
    })
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', look)
      off()
    }
  }, [isOpen])

  // Who is signed in is known from the moment their screen is up, and not a little after: what is
  // refused in between is then the end of their session, and not a guest's.
  useLayoutEffect(() => {
    lastUser.current = user
  }, [user])

  // Signing in or out can take away the button that had the focus: it goes back to the screen.
  const main = useRef<HTMLElement>(null)
  const focusedFor = useRef(user)
  useEffect(() => {
    const before = focusedFor.current
    focusedFor.current = user
    if (before === undefined || before?.id === user?.id) return // the first load moves nothing
    if (document.activeElement === document.body) main.current?.focus({ preventScroll: true })
  }, [user])

  useEffect(() => {
    if (away && overlay.shown === 'account') overlay.close()
  }, [away])

  if (status?.closed) return <Closed status={status} />
  if (starting !== 'no' && status === null) return <Starting offline={starting === 'offline'} />

  const guest = user === null && !!status?.guest_reading
  // a screen that is all theirs gives way to a word on it; the daf only loses what is theirs
  const hidden = away && tab !== 'learn' && !resetting
  const canSignUp = !!status?.signup
  const announced = status?.announcements ?? []
  const needsCode = !!status?.signup_code
  const signIn = () => overlay.open('signIn')
  const signedOut = () => {
    overlay.close()
    setAnchor(null)
    setUser(null)
    setExpired(false)
    setSession((n) => n + 1)
  }

  /** Opens a daf from another screen: at its beginning, at the line its ref names, or at a step. */
  const open = (ref: string, at?: number, andPlay = false) => {
    document.documentElement.scrollTop = 0
    setSugyaRef(ref)
    setStep(at ?? 0)
    setPlay(andPlay)
    setArrival(
      andPlay
        ? null
        : at !== undefined
          ? { at: 'step' }
          : (arrivalOf({ tab: 'learn', ref }) ?? { at: 'daf' }),
    )
    setTabState('learn')
    goTo({ tab: 'learn', ref, step: at ?? 0 })
  }
  const tabs: Tab[] =
    user?.role === 'ADMIN'
      ? ['ask', 'learn', 'study', 'notes', 'corpus']
      : ['ask', 'learn', 'study', 'notes']

  const showNav = (!!user || guest) && !resetting

  const navButtons = (where: string) =>
    tabs.map((k) => {
      const Icon = ICONS[k]
      return (
        <button
          key={`${where}-${k}`}
          type="button"
          className={tab === k ? 'tab active' : 'tab'}
          aria-current={tab === k ? 'page' : undefined}
          onClick={() => setTab(k)}
        >
          <Icon size={17} aria-hidden="true" />
          {t(k)}
        </button>
      )
    })

  return (
    <AccountContext.Provider
      value={{
        user: user ?? null,
        refresh: () => void refreshUser('pressed'),
        guest,
        session,
        away,
        signIn,
        canSignUp,
        needsCode,
        billing: !!status?.billing,
        legal: !!status?.legal,
      }}
    >
      <div className="app">
        <a className="skip-link" href="#content">
          {t('skipToContent')}
        </a>
        <header className="topbar">
          <div className="brand">
            <BrandMark />
            <div className="brand-text">
              <span className="logo">{t('appName')}</span>
              <span className="tagline">{t('tagline')}</span>
            </div>
          </div>
          {showNav && (
            <nav className="mainnav" aria-label="main">
              {navButtons('top')}
            </nav>
          )}
          <div className="header-actions">
            {user && !away && <PlanButton />}
            <button
              type="button"
              className="icon-btn"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={theme === 'dark' ? t('themeLight') : t('themeDark')}
              title={theme === 'dark' ? t('themeLight') : t('themeDark')}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              type="button"
              className="lang-btn"
              onClick={() => setLang(lang === 'he' ? 'en' : 'he')}
            >
              <Languages size={16} aria-hidden="true" />
              {t('language')}
            </button>
            {user && !away && (
              <button
                type="button"
                className="icon-btn"
                aria-label={t('myAccount')}
                title={t('myAccount')}
                aria-haspopup="dialog"
                onClick={() => overlay.open('account')}
              >
                <UserRound size={18} aria-hidden="true" />
              </button>
            )}
            {(guest || away) && !resetting && (
              <button type="button" className="lang-btn" aria-haspopup="dialog" onClick={signIn}>
                <LogIn size={16} className="flip-rtl" aria-hidden="true" />
                {t('signIn')}
              </button>
            )}
          </div>
        </header>
        {starting !== 'no' && (
          <p className="notice offline" role="status">
            <WifiOff size={16} aria-hidden="true" />
            {t('offlineNow')}
          </p>
        )}
        {/* once it is known who is here, and so what they have read */}
        {(user !== undefined || userError !== null) && <Announcements all={announced} />}
        {deleted && (
          <p className="notice" role="status">
            {t('accountDeleted')}
          </p>
        )}
        {expired && !hidden && (
          <div className="notice offline" role="status">
            <LogIn size={16} className="flip-rtl" aria-hidden="true" />
            <span>
              {t('errSignIn')} {away && t('hiddenTillBack')}{' '}
              <button type="button" className="link" onClick={signIn}>
                {t('signIn')}
              </button>
            </span>
          </div>
        )}
        {resetting ? (
          <main id="content" tabIndex={-1}>
            {isOpen && (
              <div className="auth">
                <ResetPassword
                  onSignedIn={signedIn}
                  onLeave={() => {
                    setResetting(false)
                    setTabState('ask')
                    goTo({ tab: 'ask' }, 'replace')
                  }}
                />
              </div>
            )}
          </main>
        ) : (
          <main id="content" key={tab} tabIndex={-1} ref={main}>
            {user === undefined && userError !== null && (
              <ErrorNotice error={userError} onRetry={() => void refreshUser('found')} />
            )}
            {user === null && !guest && (
              <div className="auth">
                <Login onSignedIn={signedIn} canSignUp={canSignUp} needsCode={needsCode} />
              </div>
            )}
            {guest && tab === 'ask' && <GuestHome onOpen={open} />}
            {guest && tab === 'notes' && <GuestNotes />}
            {guest && tab === 'corpus' && <NeedsAccount need="library" />}
            {hidden && <SignedOut />}
            {(user || guest) && tab === 'learn' && (
              <SugyaView
                initialRef={sugyaRef}
                initialStep={step}
                autoplay={play}
                arriving={arrival}
                onNavigate={(ref, at) => {
                  setPlay(false)
                  // a new daf is a new entry in the history; a step within it replaces the entry
                  const how = sectionOf(ref) === sectionOf(sugyaRef) ? 'replace' : 'push'
                  setSugyaRef(ref)
                  setStep(at)
                  goTo({ tab: 'learn', ref, step: at }, how)
                }}
                onChavruta={(ref, label) => {
                  setAnchor({ ref, label })
                  setTab('ask')
                }}
                isAdmin={user?.role === 'ADMIN'}
              />
            )}
            {guest && tab === 'study' && <Study onOpen={open} />}
            {user && tab !== 'learn' && (
              <Personal key={user.id}>
                {tab === 'ask' && (
                  <Ask
                    anchorRef={anchor?.ref ?? null}
                    anchorLabel={anchor?.label ?? null}
                    onLeaveChavruta={() => setAnchor(null)}
                    onOpen={open}
                  />
                )}
                {tab === 'study' && <Study onOpen={open} />}
                {tab === 'notes' && <Notes onOpen={open} />}
                {tab === 'corpus' && user.role === 'ADMIN' && (
                  <>
                    <Announce all={announced} onChanged={() => setAsks((n) => n + 1)} />
                    <Accounts />
                  </>
                )}
                {tab === 'corpus' && <Corpus onOpen={open} />}
              </Personal>
            )}
          </main>
        )}
        <footer>
          <ShieldCheck size={14} aria-hidden="true" />
          {lang === 'he'
            ? 'חברותא היא שותפה ללימוד ואינה פוסקת הלכה. לשאלות למעשה יש לפנות לרב. הטקסטים מספריא, ברישיון פתוח.'
            : 'Chavruta is a study partner, not a posek. For practical questions, ask a rabbi. Texts from Sefaria, openly licensed.'}
          {status?.legal && <LegalLinks />}
        </footer>
        {showNav && (
          <nav className="bottomnav" aria-label="main (mobile)">
            {navButtons('bottom')}
          </nav>
        )}
        {overlay.shown === 'signIn' && (
          <Dialog label={t('signIn')} onClose={overlay.close}>
            <Login onSignedIn={signedIn} canSignUp={canSignUp} needsCode={needsCode} returning />
          </Dialog>
        )}
        {overlay.shown === 'account' && user && !away && (
          <Dialog label={t('myAccount')} onClose={overlay.close}>
            <AccountPanel
              user={user}
              onSignedOut={signedOut}
              onDeleted={() => {
                signedOut()
                setDeleted(true)
              }}
            />
          </Dialog>
        )}
      </div>
    </AccountContext.Provider>
  )
}
