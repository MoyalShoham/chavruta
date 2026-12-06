import { Cog, Sparkles } from 'lucide-react'
import { anatomies, splitRef, tractateHe } from '../anatomy'
import { useI18n } from '../i18n'
import { amudLabel } from '../ui'

/** How an amud is named to a learner: "ברכות ל״ז ע״ב" in Hebrew, "Berakhot 37b" otherwise. */
export function refLabel(ref: string, lang: 'he' | 'en'): string {
  const parts = splitRef(ref)
  const he = parts && tractateHe(parts[0])
  return parts && he && lang === 'he' ? `${he} ${amudLabel(parts[1], 'he')}` : ref
}

/**
 * The amudim with a hand-written anatomy, as cards: the way in to the machine for someone who
 * does not know which amudim have one.
 */
export function AnatomyGallery({
  onOpen,
  current,
  compact = false,
}: {
  onOpen: (ref: string) => void
  current?: string | undefined
  compact?: boolean
}) {
  const { t, lang } = useI18n()
  return (
    <section className={compact ? 'gallery compact' : 'gallery'} aria-label={t('galleryTitle')}>
      <div className="gallery-head">
        <h3>
          <Sparkles size={16} aria-hidden="true" />
          {t('galleryTitle')}
        </h3>
        {!compact && <p className="muted">{t('galleryLead')}</p>}
      </div>
      <ul>
        {anatomies.map((a) => (
          <li key={a.ref}>
            <button
              type="button"
              className={a.ref === current ? 'gallery-card current' : 'gallery-card'}
              aria-current={a.ref === current ? 'page' : undefined}
              onClick={() => onOpen(a.ref)}
            >
              <span className="gallery-ref">{refLabel(a.ref, lang)}</span>
              <strong dir="rtl" lang="he">
                {a.title}
              </strong>
              {a.figure && !compact && (
                <span className="gallery-machine" dir="rtl" lang="he">
                  <Cog size={13} aria-hidden="true" />
                  {a.figure.title}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
