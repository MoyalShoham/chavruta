import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Lang } from './types'

const strings = {
  appName: { he: 'חברותא', en: 'Chavruta' },
  tagline: {
    he: 'שותפה ללימוד: תשובות מתוך המקורות, עם מראי מקום',
    en: 'A study partner: answers from the sources, with citations',
  },
  ask: { he: 'שאלה', en: 'Ask' },
  learn: { he: 'סוגיה', en: 'Text' },
  study: { he: 'לימוד יומי', en: 'Study plan' },
  notes: { he: 'הערות', en: 'Notes' },
  corpus: { he: 'ספרייה', en: 'Library' },
  signIn: { he: 'כניסה', en: 'Sign in' },
  signOut: { he: 'יציאה', en: 'Sign out' },
  username: { he: 'שם משתמש', en: 'Username' },
  password: { he: 'סיסמה', en: 'Password' },
  questionPlaceholder: {
    he: 'שאלו על התורה, הגמרא, הרמב״ם או השולחן ערוך…',
    en: 'Ask about the Torah, the Gemara, the Rambam or the Shulchan Arukh…',
  },
  send: { he: 'שליחה', en: 'Send' },
  thinking: { he: 'מעיינת במקורות…', en: 'Looking in the sources…' },
  newConversation: { he: 'שיחה חדשה', en: 'New conversation' },
  history: { he: 'שיחות קודמות', en: 'Earlier conversations' },
  sources: { he: 'מקורות', en: 'Sources' },
  openInSefaria: { he: 'פתיחה בספריא', en: 'Open in Sefaria' },
  fetched: { he: 'מספריא', en: 'From Sefaria' },
  fetchedTitle: {
    he: 'נשלף מספריא לשאלה הזו; לא חלק מהספרייה',
    en: 'Looked up on Sefaria for this question; not part of the library',
  },
  license: { he: 'רישיון', en: 'License' },
  version: { he: 'מהדורה', en: 'Version' },
  samples: { he: 'שאלות לדוגמה', en: 'Sample questions' },
  chavrutaMode: { he: 'לימוד בחברותא', en: 'Chavruta mode' },
  chavrutaOn: {
    he: 'לומדים יחד על: ',
    en: 'Learning together on: ',
  },
  learnThis: { he: 'ללמוד בחברותא', en: 'Learn in chavruta' },
  commentaries: { he: 'מפרשים', en: 'Commentaries' },
  translation: { he: 'תרגום', en: 'Translation' },
  connections: { he: 'קשרים', en: 'Connections' },
  inLibrary: { he: 'בספרייה', en: 'In the library' },
  previous: { he: 'הקודם', en: 'Previous' },
  next: { he: 'הבא', en: 'Next' },
  addNote: { he: 'הוספת הערה', en: 'Add a note' },
  save: { he: 'שמירה', en: 'Save' },
  cancel: { he: 'ביטול', en: 'Cancel' },
  delete: { he: 'מחיקה', en: 'Delete' },
  edit: { he: 'עריכה', en: 'Edit' },
  makeCards: { he: 'כרטיסי חזרה', en: 'Review cards' },
  suggestCards: { he: 'הצעת כרטיסים', en: 'Suggest cards' },
  addCard: { he: 'הוספת כרטיס', en: 'Add card' },
  question: { he: 'שאלה', en: 'Question' },
  answer: { he: 'תשובה', en: 'Answer' },
  show: { he: 'הצגת התשובה', en: 'Show answer' },
  again: { he: 'שוב', en: 'Again' },
  hard: { he: 'קשה', en: 'Hard' },
  good: { he: 'טוב', en: 'Good' },
  easy: { he: 'קל', en: 'Easy' },
  dueCards: { he: 'כרטיסים לחזרה היום', en: 'Cards due today' },
  noDue: { he: 'אין כרטיסים לחזרה היום.', en: 'No cards due today.' },
  dafYomi: { he: 'הדף היומי', en: 'Daf Yomi' },
  notInLibrary: {
    he: 'הדף אינו בספרייה: הוא נקרא מספריא, במהדורות ברישיון פתוח.',
    en: 'Not in the library: it is read from Sefaria, in openly licensed versions.',
  },
  fromSefariaDaf: {
    he: 'הדף נקרא מספריא כשנפתח, במהדורות ברישיון פתוח בלבד. הוא אינו חלק מהספרייה שנמדדה, ואינו נסרק כששואלים שאלה.',
    en: 'Read from Sefaria when opened, in openly licensed versions only. It is not part of the measured library, and is not searched when you ask a question.',
  },
  talmud: { he: 'תלמוד בבלי', en: 'Babylonian Talmud' },
  library: { he: 'הספרייה', en: 'Library' },
  readingDaf: { he: 'קורא את הדף מספריא…', en: 'Reading the daf from Sefaria…' },
  noTranslation: {
    he: 'לדף הזה אין תרגום אנגלי ברישיון פתוח.',
    en: 'This daf has no openly licensed English translation.',
  },
  notShown: { he: 'לא הוצגו, ברישיון שאינו פתוח:', en: 'Not shown, license not open:' },
  anatomy: { he: 'אנטומיה', en: 'Anatomy' },
  anatomyTitle: {
    he: 'אנטומיה של הסוגיה: המכונה, המהלך והעמוד כולו',
    en: 'Anatomy of the sugya: the machine, the give-and-take and the whole amud',
  },
  anatomyNote: { he: 'נוצר בידי Claude · לא מקור', en: 'Made with Claude · not a source' },
  anatomyCheck: {
    he: 'המבנה, ההסברים והמכונה נכתבו בידי Claude, ואינם מקור: בדקו בדף עצמו.',
    en: 'The structure, the explanations and the machine were written with Claude and are not a source: check them against the daf.',
  },
  anatomyGenerated: {
    he: 'נכתב בידי Claude ונבדק מול הטקסט בקוד · לא מקור · לא נסקר בידי אדם',
    en: 'Written by Claude and checked against the text by code · not a source · not reviewed by a person',
  },
  makeAnatomy: { he: 'צור אנטומיה', en: 'Make an anatomy' },
  makeAnatomyTitle: {
    he: 'Claude ימפה את העמוד: הקטעים שלו ומהלך הסוגיה המרכזית. נשמר לכולם, ונכתב פעם אחת.',
    en: 'Claude maps the amud: its parts and the give-and-take of its central sugya. Written once and kept for everyone.',
  },
  makingAnatomy: {
    he: 'Claude כותב את האנטומיה של העמוד ובודק אותה מול הטקסט. זה לוקח עד כדקה…',
    en: 'Claude is writing the anatomy of the amud and checking it against the text. This takes up to a minute…',
  },
  showInDaf: { he: 'הראה בדף', en: 'Show in the daf' },
  runInMachine: { he: 'הפעל במכונה', en: 'Run in the machine' },
  theFlow: { he: 'מהלך הסוגיה', en: 'The give-and-take' },
  flowHint: {
    he: 'לחצו על שלב, או עברו עם החיצים',
    en: 'Choose a step, or move with the arrow keys',
  },
  theAmud: { he: 'העמוד כולו', en: 'The whole amud' },
  amudHint: {
    he: 'רוחב כל קטע לפי אורך הטקסט שלו בעמוד',
    en: 'Each part is as wide as its share of the text',
  },
  line: { he: 'שורה', en: 'line' },
  plans: { he: 'תוכניות לימוד', en: 'Study plans' },
  newPlan: { he: 'תוכנית חדשה', en: 'New plan' },
  perDay: { he: 'ביום', en: 'per day' },
  today: { he: 'היום', en: 'Today' },
  done: { he: 'סיימתי', en: 'Done' },
  progress: { he: 'התקדמות', en: 'Progress' },
  closedTitle: { he: 'שבת שלום', en: 'Shabbat Shalom' },
  closedYomTov: { he: 'חג שמח', en: 'Chag Sameach' },
  closedText: {
    he: 'חברותא סגורה בשבת ובחג. נתראה במוצאי',
    en: 'Chavruta is closed on Shabbat and Yom Tov. See you after',
  },
  opensAt: { he: 'נפתחת שוב ב־', en: 'Opens again at ' },
  timesFallback: {
    he: 'זמני השבת אינם זמינים כרגע, ולכן חברותא סגורה מיום שישי בצהריים.',
    en: 'Shabbat times are unavailable right now, so Chavruta closes from Friday noon.',
  },
  starting: {
    he: 'הספרייה נטענת. בהפעלה הראשונה זה לוקח זמן; הדף יתעדכן לבד.',
    en: 'The library is loading. The first start takes a while; this page updates by itself.',
  },
  works: { he: 'חיבורים', en: 'Works' },
  enabled: { he: 'פעיל', en: 'Enabled' },
  versions: { he: 'מהדורות', en: 'Versions' },
  included: { he: 'נכלל', en: 'Included' },
  skipped: { he: 'לא נכלל', en: 'Not included' },
  chunks: { he: 'יחידות', en: 'Units' },
  embedded: { he: 'מוטמעות', en: 'Embedded' },
  strictness: { he: 'מסנן נושאים', en: 'Scope filter' },
  strict: { he: 'מחמיר', en: 'Strict' },
  balanced: { he: 'מאוזן', en: 'Balanced' },
  lenient: { he: 'מקל', en: 'Lenient' },
  llmMode: { he: 'מצב המודל', en: 'Model mode' },
  licenseNote: {
    he: 'רק מהדורות ברישיון פתוח (נחלת הכלל, CC0, CC-BY, CC-BY-SA) נשמרות ומוצגות.',
    en: 'Only openly licensed versions (Public Domain, CC0, CC-BY, CC-BY-SA) are stored and shown.',
  },
  noNotes: { he: 'עדיין אין הערות.', en: 'No notes yet.' },
  unverified: { he: 'לא אומת', en: 'unverified' },
  uncited: { he: 'קטע זה אינו מצוטט ממקור', en: 'This part is not tied to a cited source' },
  uncitedLegend: {
    he: 'טקסט עם קו מקווקו אינו מצוטט ממקור',
    en: 'Text with a dotted underline is not tied to a cited source',
  },
  error: { he: 'שגיאה', en: 'Error' },
  language: { he: 'English', en: 'עברית' },
  greeting: { he: 'על מה לומדים היום?', en: 'What are we learning today?' },
  greetingSub: {
    he: 'שאלו על כל מקור בספרייה. כל משפט בתשובה מקושר למקור שלו, כדי שתוכלו לבדוק בעצמכם.',
    en: 'Ask about any text in the library. Every sentence of the answer links to its source, so you can check it yourself.',
  },
  trustCited: { he: 'מקור לכל טענה', en: 'A source for every claim' },
  trustOpen: { he: 'טקסטים ברישיון פתוח מספריא', en: 'Openly licensed texts from Sefaria' },
  trustNotPosek: { he: 'שותפה ללימוד, לא פוסקת', en: 'A study partner, not a posek' },
  enterHint: {
    he: 'ציון ספר ומקום עוזר · Enter לשליחה · Shift+Enter לשורה חדשה',
    en: 'Naming the book and place helps · Enter to send · Shift+Enter for a new line',
  },
  themeDark: { he: 'מצב כהה', en: 'Dark mode' },
  themeLight: { he: 'מצב בהיר', en: 'Light mode' },
  conversations: { he: 'שיחות', en: 'Conversations' },
  noHistory: { he: 'עוד אין שיחות.', en: 'No conversations yet.' },
  notCited: { he: 'לא צוטט', en: 'Not cited' },
  loginLead: {
    he: 'שותפה ללימוד שעונה מתוך המקורות, עם מראה מקום לכל משפט.',
    en: 'A study partner that answers from the sources, with a citation for every sentence.',
  },
  notesHint: {
    he: 'אפשר להוסיף הערה לכל קטע מתוך מסך הסוגיה.',
    en: 'Add a note to any passage from the Text screen.',
  },
  learnDaf: { he: 'ללמוד את הדף', en: 'Learn this daf' },
  noPlans: {
    he: 'עוד אין תוכניות. בחרו חיבור וקצב, והתוכנית תציע מה ללמוד בכל יום.',
    en: 'No plans yet. Pick a work and a pace, and the plan suggests what to learn each day.',
  },
  skipToContent: { he: 'דילוג לתוכן', en: 'Skip to content' },
} satisfies Record<string, Record<Lang, string>>

export type Key = keyof typeof strings

interface I18n {
  lang: Lang
  setLang: (l: Lang) => void
  t: (k: Key) => string
}

const Ctx = createContext<I18n>({ lang: 'he', setLang: () => undefined, t: (k) => strings[k].he })

function initial(): Lang {
  try {
    const saved = localStorage.getItem('chavruta-lang')
    if (saved === 'he' || saved === 'en') return saved
  } catch {
    /* storage unavailable */
  }
  return 'he'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(initial)
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr'
    try {
      localStorage.setItem('chavruta-lang', lang)
    } catch {
      /* storage unavailable */
    }
  }, [lang])
  return (
    <Ctx.Provider value={{ lang, setLang, t: (k) => strings[k][lang] }}>{children}</Ctx.Provider>
  )
}

export const useI18n = () => useContext(Ctx)

/** Hebrew text gets dir="rtl", Latin dir="ltr", whatever the page direction. */
export function dirOf(language: string): 'rtl' | 'ltr' {
  return language === 'he' ? 'rtl' : 'ltr'
}
