import {
  BookOpenText,
  CalendarCheck,
  Languages,
  Library,
  LogOut,
  MessageCircleQuestionMark,
  Moon,
  NotebookPen,
  ShieldCheck,
  Sun,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { AccountContext } from './account'
import { api, ApiError, del, onClosed } from './api'
import { Ask } from './components/Ask'
import { Corpus } from './components/Corpus'
import { PlanButton } from './components/Plan'
import { Closed, Login, Notes, Starting } from './components/Simple'
import { Study } from './components/Study'
import { SugyaView } from './components/SugyaView'
import { useI18n } from './i18n'
import { currentRoute, goTo, type Tab } from './route'
import type { ClosedStatus, User } from './types'
import { BrandMark, useTheme } from './ui'

/** The amud the Text screen opens on: one with a hand-written anatomy, the app's clearest feature. */
export const FIRST_DAF = 'Berakhot 37b'

const ICONS: Record<Tab, LucideIcon> = {
  ask: MessageCircleQuestionMark,
  learn: BookOpenText,
  study: CalendarCheck,
  notes: NotebookPen,
  corpus: Library,
}

export function App() {
  const { t, lang, setLang } = useI18n()
  const [theme, toggleTheme] = useTheme()
  const [status, setStatus] = useState<ClosedStatus | null>(null)
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [initial] = useState(currentRoute)
  const [tab, setTabState] = useState<Tab>(initial.tab)
  const [sugyaRef, setSugyaRef] = useState(initial.ref ?? FIRST_DAF)
  const [step, setStep] = useState(initial.step ?? 0)
  // a link with ?play=1 plays the sugya once; the address then drops it
  const [play, setPlay] = useState(initial.play ?? false)
  const [anchor, setAnchor] = useState<{ ref: string; label: string } | null>(null)

  // Back and Forward move between the screens and dafs the address bar has seen.
  useEffect(() => {
    const onPop = () => {
      const r = currentRoute()
      setTabState(r.tab)
      if (r.ref) setSugyaRef(r.ref)
      setStep(r.step ?? 0)
      setPlay(r.play ?? false)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const setTab = (k: Tab) => {
    setTabState(k)
    goTo(k === 'learn' ? { tab: k, ref: sugyaRef, step } : { tab: k })
  }

  const [starting, setStarting] = useState(false)

  useEffect(() => {
    const check = () =>
      api<ClosedStatus>('/api/status')
        .then((s) => {
          setStatus(s)
          setStarting(false)
        })
        .catch(() => setStarting(true))
    void check()
    // Every minute normally; every few seconds while the API is still starting up.
    const timer = window.setInterval(check, starting ? 5_000 : 60_000)
    const off = onClosed(setStatus)
    return () => {
      window.clearInterval(timer)
      off()
    }
  }, [starting])

  const isOpen = status !== null && !status.closed
  const refreshUser = () =>
    void api<User>('/api/me')
      .then(setUser)
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) setUser(null)
      })
  useEffect(() => {
    // Nothing is requested until the status says the app is open.
    if (!isOpen) return
    refreshUser()
  }, [isOpen])

  if (status?.closed) return <Closed status={status} />
  if (starting && status === null) return <Starting />

  const open = (ref: string, at = 0, andPlay = false) => {
    setSugyaRef(ref)
    setStep(at)
    setPlay(andPlay)
    setTabState('learn')
    goTo({ tab: 'learn', ref, step: at })
  }
  const tabs: Tab[] =
    user?.role === 'ADMIN'
      ? ['ask', 'learn', 'study', 'notes', 'corpus']
      : ['ask', 'learn', 'study', 'notes']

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
    <AccountContext.Provider value={{ user: user ?? null, refresh: refreshUser }}>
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
          {user && (
            <nav className="mainnav" aria-label="main">
              {navButtons('top')}
            </nav>
          )}
          <div className="header-actions">
            {user && <PlanButton />}
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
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
            {user && (
              <button
                type="button"
                className="icon-btn"
                aria-label={t('signOut')}
                title={t('signOut')}
                onClick={() => void del('/api/session').then(() => setUser(null))}
              >
                <LogOut size={18} className="flip-rtl" />
              </button>
            )}
          </div>
        </header>
        <main id="content" key={tab}>
          {user === null && (
            <div className="auth">
              <Login
                onSignedIn={setUser}
                canSignUp={!!status?.signup}
                needsCode={!!status?.signup_code}
              />
            </div>
          )}
          {user && tab === 'ask' && (
            <Ask
              anchorRef={anchor?.ref ?? null}
              anchorLabel={anchor?.label ?? null}
              onLeaveChavruta={() => setAnchor(null)}
              onOpen={open}
            />
          )}
          {user && tab === 'learn' && (
            <SugyaView
              initialRef={sugyaRef}
              initialStep={step}
              autoplay={play}
              onNavigate={(ref, at) => {
                setPlay(false)
                // a new daf is a new entry in the history; a step within it replaces the entry
                const how = ref === sugyaRef ? 'replace' : 'push'
                setSugyaRef(ref)
                setStep(at)
                goTo({ tab: 'learn', ref, step: at }, how)
              }}
              onChavruta={(ref, label) => {
                setAnchor({ ref, label })
                setTab('ask')
              }}
              isAdmin={user.role === 'ADMIN'}
            />
          )}
          {user && tab === 'study' && <Study onOpen={open} />}
          {user && tab === 'notes' && <Notes onOpen={open} />}
          {user && tab === 'corpus' && <Corpus onOpen={open} />}
        </main>
        <footer>
          <ShieldCheck size={14} aria-hidden="true" />
          {lang === 'he'
            ? 'חברותא היא שותפה ללימוד ואינה פוסקת הלכה. לשאלות למעשה יש לפנות לרב. הטקסטים מספריא, ברישיון פתוח.'
            : 'Chavruta is a study partner, not a posek. For practical questions, ask a rabbi. Texts from Sefaria, openly licensed.'}
        </footer>
        {user && (
          <nav className="bottomnav" aria-label="main (mobile)">
            {navButtons('bottom')}
          </nav>
        )}
      </div>
    </AccountContext.Provider>
  )
}
