export type Lang = 'he' | 'en'

export interface User {
  id: number
  username: string
  display_name: string
  role: 'LEARNER' | 'ADMIN'
  /** with billing off every account is a subscriber, and usage is null */
  plan?: 'free' | 'pro'
  plan_until?: string | null
  subscriber?: boolean
  can_manage?: boolean
  usage?: Usage | null
}

/** The free plan's model calls: questions and card suggestions. */
export interface Usage {
  today: number
  month: number
  per_day: number
  per_month: number
  left: number
}

export interface ClosedStatus {
  closed: boolean
  until: string | null
  reason: string | null
  reason_he: string | null
  source: string
  /** anyone may open an account */
  signup?: boolean
  /** ... who has the invite code */
  signup_code?: boolean
  /** a subscription is needed beyond the free quota */
  billing?: boolean
  /** dapim and ready anatomies can be read without an account */
  guest_reading?: boolean
  /** it has a privacy policy and terms, which opening an account takes consent to */
  legal?: boolean
  /** what the admin tells everyone: a closing first, then the newest */
  announcements?: Announcement[]
}

export interface Announcement {
  id: number
  body: string
  /** the day the app closes, when that is what it announces */
  closes_on: string | null
}

/** An account as the admin's list shows it. */
export interface AccountRow {
  username: string
  display_name: string
  role: 'LEARNER' | 'ADMIN'
  created_at: string
}

/** A one-time link to a new password: shown once, when it is made. */
export interface ResetLink {
  path: string
  expires_at: string
}

export interface Citation {
  source_index: number
  ref: string
  language: string
  cited_text: string
}

export interface Segment {
  text: string
  citations: Citation[]
}

export interface Notice {
  kind:
    | 'safety'
    | 'ask_rabbi_first'
    | 'not_psak'
    | 'unretrieved_mention'
    | 'refusal'
    | 'no_source'
    | 'fetched'
    | 'lookup_failed'
  en: string
  he: string
}

export interface SourceText {
  language: string
  version: string
  license: string
  text: string
}

export interface Source {
  index: number
  ref: string
  work: string
  category: string
  url: string
  texts: SourceText[]
  /** Looked up on Sefaria for this question, not part of the library. */
  fetched?: boolean
}

export interface Answer {
  conversation_id?: number
  status: 'answered' | 'refused' | 'no_source'
  segments: Segment[]
  notices: Notice[]
  sources: Source[]
  unretrieved: string[]
  decision: { reason: string; sensitive_area: string | null; scope: string; kind: string } | null
  model: string | null
}

export interface ConversationMessage {
  role: 'user' | 'assistant'
  text: string
  answer: Answer | null
}

export interface Conversation {
  id: number
  mode: 'ask' | 'chavruta' | 'explain'
  anchor_ref: string | null
  title: string
  messages: ConversationMessage[]
}

export interface ConversationSummary {
  id: number
  mode: string
  anchor_ref: string | null
  title: string
  created_at: string
}

export interface SugyaText {
  language: string
  text: string
  version: string
  license: string
}

export interface Commentary {
  ref: string
  work: string
  language: string
  text: string
  license: string
}

export interface Note {
  id: number
  ref: string
  body: string
  updated_at: string
}

export interface Sugya {
  ref: string
  work: string
  /** "sefaria": a daf the library does not hold, read from Sefaria when opened */
  source: 'library' | 'sefaria'
  segments: { ref: string; texts: SugyaText[]; commentary: Commentary[] }[]
  notes: Note[]
  /** lines this learner has had explained, and the conversation that holds each explanation */
  explained?: Record<string, number>
  /** steps of the amud's anatomy this learner keeps as review cards */
  saved_steps?: SavedStep[]
  previous: string | null
  next: string | null
  attribution: { language: string; version: string; license: string }[]
  /** versions passed over because their license is not open */
  skipped?: { language: string; version: string; license: string }[]
}

export interface Tractate {
  title: string
  he_title: string
  seder: string
  amudim: string[]
}

export interface Shas {
  tractates: Tractate[]
  /** tractates the library holds */
  library: string[]
}

export interface WorkInfo {
  title: string
  he_title: string
  category: string
  sections: string[]
}

export interface LinkItem {
  ref: string
  anchor: string
  type: string
  in_library: boolean
  url: string
}

export interface Links {
  ref: string
  groups: Record<string, LinkItem[]>
  total: number
}

export interface Card {
  id: number
  ref: string
  front: string
  back: string
  due: string | null
  interval: number
  repetitions: number
  ease: number
  origin: string
  /** the step of the amud's anatomy it was made from, counted from 0; `ref` is then the step's line */
  step?: number | null
  /** that anatomy as the server has it now; null when it holds none (one written by hand is in the app) */
  anatomy?: 'draft' | 'reviewed' | null
  /** the step was corrected, or written again, after the card was made */
  changed?: boolean
}

/** A step of an anatomy that the learner keeps as a review card. */
export interface SavedStep {
  id: number
  ref: string
  step: number
}

export interface PlanSummary {
  id: number
  kind: 'daf_yomi' | 'work'
  title: string
  start_date: string
}

export interface PlanToday {
  id: number
  title: string
  kind: string
  units: { ref: string; done: boolean }[]
  done: number
  total: number | null
}

export interface DafYomi {
  date: string
  ref: string | null
  in_library: boolean
  /** the amud it opens on in the app ("Arakhin 14" -> "Arakhin 14a") */
  open: string | null
  url: string | null
}

export interface VersionInfo {
  language: string
  title: string
  license: string
  included: boolean
  reason: string | null
}

export interface CorpusWork {
  id: number
  title: string
  he_title: string
  category: string
  enabled: boolean
  synced_at: string | null
  chunks: Record<string, number>
  embedded: string
  versions: VersionInfo[]
}

export interface CorpusOverview {
  works: CorpusWork[]
  library: { chunks: number; refs: number }
  strictness: 'strict' | 'balanced' | 'lenient'
  relevance_threshold: number
  llm_mode: string
}

/** A run of a definition: plain text, a passage it cites, or italics. */
export interface WordRun {
  text: string
  ref?: string
  i?: boolean
}

export interface WordSense {
  depth: number
  number?: string
  grammar?: string
  form?: string
  runs?: WordRun[]
}

export interface WordEntry {
  headword: string
  lexicon: string
  version: string
  license: string
  senses: WordSense[]
}

export interface WordLookup {
  word: string
  letters: string
  ref: string
  /** initials or a shortened word: not looked up */
  abbreviation: boolean
  entries: WordEntry[]
  skipped: { lexicon: string; license: string }[]
}
