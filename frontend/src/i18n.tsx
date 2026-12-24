import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Lang } from './types'

const strings = {
  appName: { he: 'חברותא', en: 'Chavruta' },
  tagline: {
    he: 'שותפה ללימוד: שואלים, לומדים דף, ורואים את הסוגיה כמכונה',
    en: 'A study partner: ask, learn a daf, and see the sugya as a machine',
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
  close: { he: 'סגירה', en: 'Close' },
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
  moveTypes: { he: 'סוגי המהלכים בסוגיה', en: 'Types of move in the sugya' },
  moveTypesHint: {
    he: 'לכל מהלך יש צבע. בחרו סוג כדי לראות מה הוא אומר ואיפה הוא מופיע בסוגיה.',
    en: 'Every move has a color. Choose a type to see what it means and where it comes in the sugya.',
  },
  explainLine: { he: 'הסבר לשורה', en: 'Explain this line' },
  explainPassage: { he: 'הסבר לקטע', en: 'Explain this passage' },
  explainLineQuestion: {
    he: 'הסבירי לי את השורה, עם רש״י ותוספות.',
    en: 'Explain this line, with Rashi and Tosafot.',
  },
  explainPassageQuestion: { he: 'הסבירי לי את הקטע.', en: 'Explain this passage.' },
  explainCost: {
    he: 'Claude יסביר במילים פשוטות מה כתוב כאן. זה עולה שאלה אחת מהשאלות החינמיות, וההסבר נשמר לכם.',
    en: 'Claude will explain in plain words what this says. It uses one of your free questions, and the explanation is kept for you.',
  },
  explainGo: { he: 'כן, הסבירו לי', en: 'Yes, explain it' },
  explaining: { he: 'רגע, ההסבר בדרך…', en: 'One moment, the explanation is on its way…' },
  explainBy: { he: 'הסבר של Claude · לא מקור', en: 'Explained by Claude · not a source' },
  explainKept: { he: 'שמור', en: 'Saved' },
  explainFailed: {
    he: 'לא הצלחנו להביא את ההסבר כרגע. אפשר לנסות שוב בעוד רגע.',
    en: 'The explanation could not be fetched right now. Try again in a moment.',
  },
  tryAgain: { he: 'לנסות שוב', en: 'Try again' },
  tooManyCalls: {
    he: 'שאלתם הרבה שאלות בזמן קצר. אפשר להמשיך לשאול מאוחר יותר.',
    en: 'You have asked a lot in a short time. You can ask more later.',
  },
  more: { he: 'עוד', en: 'More' },
  draftNotReviewed: {
    he: 'טיוטה: עוד לא נבדקה בידי אדם מול הדף',
    en: 'Draft: not yet checked against the daf by a person',
  },
  draftReport: {
    he: 'ייתכן שיש בה טעויות. מצאתם טעות? כתבו לנו מתוך השלב שבו היא נמצאת.',
    en: 'It may have mistakes. Found one? Write to us from the step it is in.',
  },
  reviewedBy: { he: 'נבדקה מול הדף בידי', en: 'Checked against the daf by' },
  siteAdmin: { he: 'הנהלת האתר', en: 'the people who run this site' },
  reviewedBySomeone: { he: 'נבדקה מול הדף', en: 'Checked against the daf' },
  corrections: { he: 'תיקונים', en: 'corrections' },
  oneCorrection: { he: 'תיקון אחד', en: 'one correction' },
  markReviewed: { he: 'סימון כנבדקה', en: 'Mark as checked' },
  backToDraft: { he: 'החזרה לטיוטה', en: 'Back to draft' },
  reports: { he: 'דיווחים על טעויות', en: 'Reported mistakes' },
  noReports: { he: 'אין דיווחים שמחכים לטיפול.', en: 'No reports are waiting.' },
  reportsUnread: {
    he: 'לא הצלחנו להביא את הדיווחים כרגע.',
    en: 'The reports could not be fetched right now.',
  },
  wholeAnatomy: { he: 'כל האנטומיה', en: 'The whole anatomy' },
  step: { he: 'שלב', en: 'Step' },
  resolve: { he: 'טופל', en: 'Done' },
  reportMistake: { he: 'מצאתי טעות בשלב הזה', en: 'I found a mistake in this step' },
  reportWhat: { he: 'מה לא נכון בשלב הזה?', en: 'What is wrong in this step?' },
  reportPlaceholder: {
    he: 'אפשר לכתוב גם מה צריך להיות, ואיפה זה כתוב',
    en: 'You can also say what it should be, and where it is written',
  },
  reportSent: { he: 'תודה, הדיווח נשלח.', en: 'Thank you, the report was sent.' },
  reportFailed: {
    he: 'הדיווח לא נשלח. אפשר לנסות שוב בעוד רגע.',
    en: 'The report was not sent. Try again in a moment.',
  },
  reportsWaiting: {
    he: 'הדיווח לא נשלח: כבר יש הרבה דיווחים שלכם שמחכים לקריאה. תודה עליהם.',
    en: 'The report was not sent: many of yours are already waiting to be read. Thank you for them.',
  },
  correctStep: { he: 'תיקון השלב', en: 'Correct this step' },
  changeFailed: {
    he: 'השינוי לא נשמר. אפשר לנסות שוב בעוד רגע.',
    en: 'The change was not saved. Try again in a moment.',
  },
  field_kind: { he: 'סוג המהלך', en: 'Move' },
  field_who: { he: 'מי אומר', en: 'Who' },
  field_title: { he: 'כותרת', en: 'Title' },
  field_gloss: { he: 'הסבר', en: 'Explanation' },
  dictionary: { he: 'מילון', en: 'Dictionary' },
  lookingUp: { he: 'רגע, מחפשים במילון…', en: 'Looking it up…' },
  noEntry: {
    he: 'המילה לא נמצאה במילונים. אפשר לראות איפה עוד היא מופיעה:',
    en: 'This word is not in the dictionaries. You can see where else it appears:',
  },
  searchSefaria: { he: 'חיפוש בספריא', en: 'Search Sefaria' },
  noDictionary: {
    he: 'המילון לא זמין כרגע. אפשר לנסות שוב בעוד רגע.',
    en: 'The dictionary is not available right now. Try again in a moment.',
  },
  abbreviation: {
    he: 'זה קיצור, ראשי תיבות או מספר באותיות. המילון מסביר רק מילים שלמות.',
    en: 'This is an abbreviation, or a number written in letters. The dictionary explains whole words only.',
  },
  wordHint: {
    he: 'מילה לא מוכרת? לחצו עליה והיא תיפתח במילון. ההסברים במילון, של יסטרוב, כתובים באנגלית.',
    en: "A word you don't know? Tap it to open it in Jastrow's dictionary.",
  },
  wordHelp: {
    he: 'Enter פותח את המילה במילון. חצים ימינה ושמאלה עוברים בין המילים.',
    en: 'Enter opens the word in the dictionary. The left and right arrows move between words.',
  },
  lexJastrow: { he: 'מילון יסטרוב', en: 'Jastrow' },
  lexBdb: { he: 'מילון BDB לתנ״ך', en: 'BDB (Hebrew Bible)' },
  lexBdbAramaic: { he: 'מילון BDB לארמית שבתנ״ך', en: 'BDB (Biblical Aramaic)' },
  lexKlein: { he: 'מילון קליין', en: 'Klein' },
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
  anatomyGenerated: { he: 'נכתב בידי Claude · לא מקור', en: 'Written by Claude · not a source' },
  makeAnatomy: { he: 'פרקו לי את הסוגיה', en: 'Map this sugya' },
  makeAnatomyExplain: {
    he: 'לעמוד הזה עוד אין אנטומיה. "פרקו לי את הסוגיה" מבקש מ-Claude לחלק אותו לשלבים (מימרא, קושיא, תירוץ) ולסמן כל שלב בדף. זה לוקח עד דקה, והתוצאה נשמרת לכולם.',
    en: 'This amud has no anatomy yet. "Map this sugya" asks Claude to break it into steps (statement, challenge, answer) and mark each one in the daf. It takes up to a minute, and is kept for everyone.',
  },
  guideTitle: { he: 'איך קוראים את זה?', en: 'How to read this' },
  guideClose: { he: 'הבנתי', en: 'Got it' },
  guideMachine: { he: 'המכונה:', en: 'The machine:' },
  guideMachineText: {
    he: 'הסוגיה בתור מכשיר. בוחרים למטה מקרה ושיטה, והמכונה מראה מה יוצא לפי כל אמורא, ובאיזו שורה בדף זה נאמר.',
    en: 'The sugya as a device. Choose a case and an opinion below, and the machine shows the outcome by each Amora, and the line of the daf that says so.',
  },
  guideFlowText: {
    he: 'הסוגיה צעד אחר צעד: מימרא, קושיא, תירוץ, מסקנה. לחיצה על צעד מסמנת את המילים שלו בדף, ומראה מה רש"י ותוספות אומרים עליו.',
    en: 'The sugya step by step: statement, challenge, answer, conclusion. Choosing a step marks its words in the daf, with what Rashi and Tosafot say on it.',
  },
  guideAmudText: {
    he: 'איפה הסוגיה הזו יושבת בעמוד, ומה עוד יש בו. כל רצועה היא קטע, ורוחבה לפי אורך הטקסט.',
    en: 'Where this sugya sits on the amud, and what else is on it. Each band is a part, as wide as its share of the text.',
  },
  playSugya: { he: 'נגנו את הסוגיה', en: 'Play the sugya' },
  playerTitle: { he: 'הסוגיה מתנגנת', en: 'The sugya, playing' },
  playerIntro: { he: 'על מה הסוגיה', en: 'What the sugya asks' },
  playerEndMeta: { he: 'זה מהלך הסוגיה', en: 'That is the give-and-take' },
  playerEnd: {
    he: 'עכשיו נסו בעצמכם: שנו את המכונה, או לחצו על צעד במהלך הסוגיה.',
    en: 'Now try it yourself: change the machine, or choose a step of the give-and-take.',
  },
  playerAgain: { he: 'שוב מההתחלה', en: 'Play again' },
  playerPause: { he: 'השהיה', en: 'Pause' },
  playerResume: { he: 'המשך', en: 'Resume' },
  playerClose: { he: 'סגירת הנגן', en: 'Close the player' },
  machineTry: {
    he: 'נסו בעצמכם: החליפו שיטה או מקרה כאן למטה, ותראו איך התוצאה משתנה.',
    en: 'Try it: switch the opinion or the case below, and watch the outcome change.',
  },
  waysTitle: { he: 'שלוש דרכים ללמוד כאן', en: 'Three ways to learn here' },
  wayAsk: { he: 'לשאול', en: 'Ask' },
  wayAskText: {
    he: 'שאלה על התורה, הגמרא או ההלכה. כל משפט בתשובה מקושר למקור שלו.',
    en: 'A question on the Torah, the Gemara or halakha. Every sentence of the answer links to its source.',
  },
  wayDaf: { he: 'ללמוד דף', en: 'Learn a daf' },
  wayDafText: {
    he: 'כל דף בש"ס, עם רש"י ותוספות ליד כל שורה ומפת הקשרים שלו.',
    en: 'Any daf of the Shas, with Rashi and Tosafot by each line and a map of its connections.',
  },
  wayMachine: { he: 'לראות סוגיה כמכונה', en: 'See a sugya as a machine' },
  wayMachineText: {
    he: 'צפו בסוגיה מתנגנת צעד אחר צעד: מכונה שמריצה את השיטות, והמילים מסומנות בדף.',
    en: 'Watch a sugya play step by step: a machine that runs the opinions, its words marked in the daf.',
  },
  chavrutaLead: {
    he: 'במצב חברותא השותפה לא עונה במקומכם: היא שואלת אתכם שאלות על הקטע, אחת בכל פעם, ומכוונת אתכם עד שהקטע מובן. בחרו איך להתחיל:',
    en: 'In chavruta mode the partner does not answer for you: she asks you about the passage, one question at a time, and guides you until it is clear. Choose how to begin:',
  },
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
  signUp: { he: 'פתיחת חשבון', en: 'Create an account' },
  haveAccount: { he: 'כבר יש לי חשבון', en: 'I have an account' },
  noAccount: { he: 'אין לי חשבון עדיין', en: "I don't have an account yet" },
  displayName: { he: 'שם (לא חובה)', en: 'Name (optional)' },
  signUpHint: {
    he: 'שם משתמש באותיות לטיניות קטנות או ספרות, וסיסמה של 10 תווים לפחות.',
    en: 'A username of lowercase letters or digits, and a password of at least 10 characters.',
  },
  inviteCode: { he: 'קוד הזמנה', en: 'Invite code' },
  wrongInvite: {
    he: 'קוד ההזמנה לא נכון. אפשר לבקש אותו ממי שהזמין אתכם.',
    en: 'That invite code is not right. Ask whoever invited you for it.',
  },
  budgetUsedUp: {
    he: 'השאלות נגמרו לחודש הזה, וייפתחו שוב בתחילת החודש הבא. הלימוד בדפים ממשיך כרגיל.',
    en: 'Questions are used up for this month, and open again at the start of the next one. Reading goes on as usual.',
  },
  subscribe: { he: 'הצטרפות למנוי', en: 'Subscribe' },
  manageSubscription: { he: 'ניהול המנוי', en: 'Manage subscription' },
  paymentsSoon: { he: 'המנויים ייפתחו בקרוב', en: 'Subscriptions open soon' },
  quotaUsedUp: {
    he: 'השאלות החינמיות לתקופה הזו נוצלו. מנוי פותח שאלות בלי הגבלה, חברותא על כל קטע ומיפוי של כל סוגיה.',
    en: 'The free questions for now are used up. A subscription opens unlimited questions, chavruta on any passage and a map of any sugya.',
  },
  anatomyForSubscribers: {
    he: 'מיפוי סוגיה חדשה נכתב על ידי Claude, והוא חלק מהמנוי.',
    en: 'Mapping a new sugya is written by Claude, and is part of the subscription.',
  },
  freeIncludes: {
    he: 'בלי מנוי אפשר לקרוא כל דף עם רש״י ותוספות, ולצפות בכל אנטומיה שכבר נכתבה.',
    en: 'Without one you can read every daf with Rashi and Tosafot, and open every anatomy already written.',
  },
  freeLeft: {
    he: 'נותרו {left} מתוך {total} שאלות חינם',
    en: '{left} of {total} free questions left',
  },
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
