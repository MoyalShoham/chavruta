import type { Lang } from '../types'

/** What makes the app one to come back to: finding a daf, reading comfort, notes, and steps to review. */
export const daily = {
  // ---- finding a daf --------------------------------------------------------------------------
  jumpLabel: { he: 'מעבר לדף', en: 'Go to a daf' },
  jumpPlaceholder: { he: 'לאן? ברכות לז ב', en: 'Where to? Berakhot 37b' },
  jumpClear: { he: 'ניקוי', en: 'Clear' },
  jumpOptions: { he: 'דפים ומסכתות', en: 'Dapim and tractates' },
  jumpOne: { he: 'אפשרות אחת', en: 'One option' },
  jumpMany: { he: '{n} אפשרויות', en: '{n} options' },
  jumpNoTractate: {
    he: 'לא מצאנו כאן מסכת בשם הזה. אפשר לכתוב למשל ״ב״מ כא״ או ״ברכות לז ב״.',
    en: 'We could not find a tractate by that name here. You can type, for example, "bm 21" or "Berakhot 37b".',
  },
  jumpNoDaf: {
    he: 'אין דף כזה: {place}. במסכת {tractate} הדפים הם מ־{first} עד {last}.',
    en: 'There is no such daf: {place}. {tractate} runs from {first} to {last}.',
  },
  jumpNoDafAny: {
    he: 'אין דף {daf} במסכתות {tractates}.',
    en: 'None of these has a daf {daf}: {tractates}.',
  },
  jumpWhichDaf: {
    he: 'איזה דף? אפשר לכתוב למשל ״{place}״.',
    en: 'Which daf? You can type, for example, "{place}".',
  },
  byList: { he: 'או מתוך הרשימה:', en: 'Or from the list:' },

  // ---- the size of the text, light and dark ---------------------------------------------------
  display: { he: 'גודל הטקסט ותצוגה', en: 'Text size and display' },
  textSize: { he: 'גודל הטקסט', en: 'Text size' },
  sizeSmall: { he: 'קטן', en: 'Small' },
  sizeNormal: { he: 'רגיל', en: 'Normal' },
  sizeLarge: { he: 'גדול', en: 'Large' },
  sizeLargest: { he: 'הכי גדול', en: 'Largest' },
  theme: { he: 'רקע', en: 'Background' },
  themeSystem: { he: 'כמו במכשיר', en: 'Same as device' },
  themeIsLight: { he: 'בהיר', en: 'Light' },
  themeIsDark: { he: 'כהה', en: 'Dark' },

  previousAmud: { he: 'העמוד הקודם', en: 'Previous amud' },
  nextAmud: { he: 'העמוד הבא', en: 'Next amud' },

  // ---- notes ----------------------------------------------------------------------------------
  noteDeleted: { he: 'ההערה נמחקה.', en: 'The note was deleted.' },
  undoDelete: { he: 'להחזיר אותה', en: 'Bring it back' },
  findNote: { he: 'חיפוש בהערות', en: 'Find a note' },
  findNoteHint: { he: 'מילה, מסכת או דף', en: 'A word, a tractate or a daf' },
  noNoteFound: { he: 'אין הערה עם המילים האלה.', en: 'No note has these words.' },
  oneNoteFound: { he: 'נמצאה הערה אחת', en: 'One note found' },
  notesFound: { he: 'נמצאו {n} הערות', en: '{n} notes found' },
  wholePlace: { he: 'על כל העמוד', en: 'On the whole amud' },
  openThere: { he: 'לפתוח בדף', en: 'open in the daf' },

  // ---- a review card from a step -----------------------------------------------------------------
  saveStep: { he: 'שמירה לחזרה', en: 'Save for review' },
  stepSaved: {
    he: 'השלב שמור לחזרה. הכרטיס מחכה במסך הלימוד היומי.',
    en: 'This step is saved for review. Its card is on the Study plan screen.',
  },
  removeSaved: { he: 'להסיר מהחזרה', en: 'Stop reviewing it' },
  cardFromDraft: {
    he: 'מתוך טיוטה ש-Claude כתב. היא עוד לא נבדקה מול הדף.',
    en: 'From a draft that Claude wrote. It has not been checked against the daf yet.',
  },
  cardChanged: {
    he: 'השלב הזה השתנה מאז שנשמר. כדאי לפתוח אותו בדף, ואפשר לשמור אותו מחדש.',
    en: 'This step has changed since it was saved. Open it in the daf to see, and save it again if you like.',
  },
  noDueHint: {
    he: 'אפשר לשמור לחזרה כל שלב באנטומיה של סוגיה, או לכתוב כרטיס לכל שורה בדף.',
    en: 'Any step in the anatomy of a sugya can be saved for review, and any line of a daf can have a card.',
  },
  openStep: { he: 'לפתוח את השלב בדף', en: 'Open the step in the daf' },
  openLine: { he: 'לפתוח בדף', en: 'Open in the daf' },
  errStepSaved: {
    he: 'השלב הזה כבר שמור לחזרה.',
    en: 'This step is already saved for review.',
  },
} satisfies Record<string, Record<Lang, string>>

/** A sentence with its blanks filled in: fill('{n} options', { n: 3 }) -> "3 options". */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (blank, name: string) => String(values[name] ?? blank))
}
