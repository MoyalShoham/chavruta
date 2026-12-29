import { useEffect, useState } from 'react'
import { api } from '../api'
import { useDisplay } from '../display'
import { useAttempt } from '../errors'
import { useI18n } from '../i18n'
import { CONSENT, fillIn, SIGN_UP_NOTICE, TEXTS, type LegalDetails, type LegalPage } from '../legal'
import { BrandMark } from '../ui'
import { ErrorNotice } from './ErrorNotice'

const MAIL = 'support@leadhub.co.il'
const LINKED = new RegExp(`(\\[[^\\]]+\\]\\((?:privacy|terms)\\)|${MAIL.replaceAll('.', '\\.')})`)

/** A line of one of the texts, with its links and its mail address to press. */
function Inline({ text }: { text: string }) {
  const parts = text.split(LINKED).map((part, i) => {
    if (part === MAIL)
      return (
        <a key={i} href={`mailto:${MAIL}`} dir="ltr">
          {MAIL}
        </a>
      )
    const [, words, page] = /^\[(.+)\]\((.+)\)$/.exec(part) ?? []
    // in a tab of its own: what they already typed in the form stays
    return words && page ? (
      <a key={i} href={`/${page}`} target="_blank" rel="noopener">
        {words}
      </a>
    ) : (
      part
    )
  })
  return <>{parts}</>
}

/** One part of a text: a heading, a list, a numbered list whose items have names, or a paragraph. */
function Part({ text }: { text: string }) {
  const lines = text.split('\n')
  const heading = /^\*\*(.+)\*\*$/.exec(text)?.[1]
  if (heading) return <h2>{heading}</h2>
  if (text.startsWith('- '))
    return (
      <ul>
        {lines.map((line) => (
          <li key={line}>
            <Inline text={line.slice(2)} />
          </li>
        ))}
      </ul>
    )
  if (text.startsWith('1. '))
    return (
      <ol>
        {lines.map((line) => {
          const [, name = '', rest = line] = /^\d+\. \*\*(.+?)\*\* (.+)$/.exec(line) ?? []
          return (
            <li key={line}>
              <strong>{name}</strong> <Inline text={rest} />
            </li>
          )
        })}
      </ol>
    )
  return (
    <p>
      <Inline text={text} />
    </p>
  )
}

/** The way to both texts, at the bottom of every screen. */
export function LegalLinks() {
  const { t } = useI18n()
  return (
    <nav className="legal-links" aria-label={t('legalTexts')}>
      <a href="/privacy" target="_blank" rel="noopener">
        {t('privacyPolicy')}
      </a>
      <a href="/terms" target="_blank" rel="noopener">
        {t('termsOfUse')}
      </a>
    </nav>
  )
}

/** The privacy policy or the terms: pages of their own, which take no account and stay open on
 * Shabbat. */
export function LegalText({ page }: { page: LegalPage }) {
  const { t, lang } = useI18n()
  useDisplay() // the theme and the text size they chose
  const [details, setDetails] = useState<LegalDetails | null>(null)
  const { failed, attempt } = useAttempt()
  useEffect(() => attempt(() => api<LegalDetails>('/api/legal').then(setDetails)), [])
  const { title, text } = TEXTS[page]
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="/">
          <BrandMark />
          <div className="brand-text">
            <span className="logo">{t('appName')}</span>
            <span className="tagline">{t('tagline')}</span>
          </div>
        </a>
      </header>
      <main id="content">
        {failed && <ErrorNotice error={failed.error} onRetry={failed.again} />}
        {details && (
          <>
            {lang !== 'he' && <p className="muted">{t('inHebrew')}</p>}
            <article className="legal" lang="he" dir="rtl">
              <h1>{title}</h1>
              {fillIn(text, details)
                .split('\n\n')
                .map((part) => (
                  <Part key={part} text={part} />
                ))}
            </article>
          </>
        )}
      </main>
      <footer>{details && <LegalLinks />}</footer>
    </div>
  )
}

/** What is said before an account is opened, and the consent it takes, which nobody ticks for them. */
export function SignUpConsent({
  given,
  onChange,
}: {
  given: boolean
  onChange: (given: boolean) => void
}) {
  const { t, lang } = useI18n()
  return (
    <>
      {lang !== 'he' && <p className="muted small">{t('inHebrew')}</p>}
      <p className="small" lang="he" dir="rtl">
        <Inline text={SIGN_UP_NOTICE} />
      </p>
      <label className="consent" lang="he" dir="rtl">
        <input type="checkbox" checked={given} onChange={(e) => onChange(e.target.checked)} />
        <span>{CONSENT}</span>
      </label>
    </>
  )
}
