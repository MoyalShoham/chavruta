/** Small shared pieces of the design system: the brand mark, category colors, the empty state and
 * the theme. Styles live in index.css; this file holds only what needs markup or state. */
import { useEffect, useState, type ReactNode } from 'react'

/** Two open pages facing each other: two learners over one text. */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      className="brand-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M16 9.5c-2.6-2-6.2-2.8-10-2.5v16c3.8-.3 7.4.5 10 2.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M16 9.5c2.6-2 6.2-2.8 10-2.5v16c-3.8-.3-7.4.5-10 2.5V9.5Z"
        fill="currentColor"
        fillOpacity=".16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="4.5" r="1.6" fill="var(--gold)" />
    </svg>
  )
}

/** One color per category of text, shared by source tags and the connections map. */
export const CATEGORY_COLORS: Record<string, string> = {
  Commentary: '#b5651d',
  Tanakh: '#2e6f9e',
  Talmud: '#6b4c9a',
  Halakhah: '#2f855a',
  Mishnah: '#9b2c2c',
  Midrash: '#b7791f',
  Liturgy: '#4a5568',
  Targum: '#2c7a7b',
  Kabbalah: '#805ad5',
  Chasidut: '#3182ce',
  Musar: '#718096',
}

export const categoryColor = (category: string) => CATEGORY_COLORS[category] ?? '#718096'

export const CATEGORY_HE: Record<string, string> = {
  Commentary: 'מפרשים',
  Tanakh: 'תנ״ך',
  Talmud: 'תלמוד',
  Halakhah: 'הלכה',
  Mishnah: 'משנה',
  Midrash: 'מדרש',
  Liturgy: 'תפילה',
  Kabbalah: 'קבלה',
  Responsa: 'שו״ת',
  'Jewish Thought': 'מחשבה',
  Musar: 'מוסר',
  Chasidut: 'חסידות',
  Targum: 'תרגום',
  'Quoting Commentary': 'מצטטים',
  Reference: 'עיון',
  Essay: 'מאמרים',
  Guides: 'מדריכים',
  Tosefta: 'תוספתא',
  'Second Temple': 'בית שני',
  Other: 'אחר',
}

export function EmptyState({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <span className="empty-icon" aria-hidden="true">
        {icon}
      </span>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
    </div>
  )
}

export type Theme = 'light' | 'dark'

function systemTheme(): Theme {
  return typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

function savedTheme(): Theme | null {
  try {
    const t = localStorage.getItem('chavruta-theme')
    return t === 'light' || t === 'dark' ? t : null
  } catch {
    return null // storage unavailable: follow the system
  }
}

/** Follows the system until the learner picks one; the choice is kept in this browser only. */
export function useTheme(): [Theme, () => void] {
  const [chosen, setChosen] = useState<Theme | null>(savedTheme)
  const theme = chosen ?? systemTheme()
  useEffect(() => {
    if (chosen) document.documentElement.dataset.theme = chosen
    else delete document.documentElement.dataset.theme
  }, [chosen])
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    setChosen(next)
    try {
      localStorage.setItem('chavruta-theme', next)
    } catch {
      /* storage unavailable: the choice lasts for this visit */
    }
  }
  return [theme, toggle]
}

const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט']
const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ']
const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת', 'תק', 'תר', 'תש', 'תת', 'תתק']

/** A number in Hebrew letters, as a daf is numbered: 2 -> ב׳, 15 -> ט״ו, 176 -> קע״ו. */
export function hebrewNumeral(n: number): string {
  if (n < 1 || n > 999) return String(n)
  let letters = HUNDREDS[Math.floor(n / 100)] ?? ''
  const rest = n % 100
  if (rest === 15) letters += 'טו'
  else if (rest === 16) letters += 'טז'
  else letters += (TENS[Math.floor(rest / 10)] ?? '') + (ONES[rest % 10] ?? '')
  return letters.length === 1 ? `${letters}׳` : `${letters.slice(0, -1)}״${letters.slice(-1)}`
}

/** An amud as a learner writes it: "2a" -> "ב׳ ע״א" in Hebrew, "2a" otherwise. */
export function amudLabel(amud: string, lang: 'he' | 'en'): string {
  const m = /^(\d+)([ab])$/.exec(amud)
  if (!m || lang !== 'he') return amud
  return `${hebrewNumeral(Number(m[1]))} ${m[2] === 'a' ? 'ע״א' : 'ע״ב'}`
}
