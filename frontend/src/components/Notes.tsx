import { ArrowRight, NotebookPen, Pencil, Search, StickyNote, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAccount } from '../account'
import { api, ApiError, del, newRequestId, post, put } from '../api'
import { useAttempt } from '../errors'
import { useI18n } from '../i18n'
import { change, keep, type Change, type Kept } from '../notes'
import { bookName, byPlace, placeLabel, placeOf, type Place as Where } from '../places'
import { fill } from '../strings/daily'
import type { Note } from '../types'
import { EmptyState } from '../ui'
import { ErrorNotice } from './ErrorNotice'

/**
 * A note, in the daf and in the list of notes: its text, changed in place, and deleted at once with
 * a way to take it back. The place it was deleted from keeps "undo" until the page is left, so no one
 * is asked "are you sure" about every note, and no timer runs out on them. What became of it is kept by
 * the screen it is on (notes.ts), since a search or another note can take this row away and back.
 */
export function NoteItem({
  kept: { note, deleted, editing, undoId },
  onChange,
  lead,
}: {
  kept: Kept
  onChange: (now: Change) => void
  /** what stands before the text: where it was written */
  lead?: ReactNode
}) {
  const { t, lang } = useI18n()
  const mode = deleted ? 'deleted' : editing ? 'editing' : 'shown'
  const [draft, setDraft] = useState(note.body)
  const [busy, setBusy] = useState(false)
  const { failed, attempt, reset } = useAttempt()
  const id = useId()

  // each change takes away the button that made it: the focus goes to what stands in its place, unless
  // it went on to something else, like the search, while the server was asked
  const editButton = useRef<HTMLButtonElement>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const text = useRef<HTMLTextAreaElement>(null)
  const moved = useRef(false)
  useLayoutEffect(() => {
    if (!moved.current) return
    moved.current = false
    if (document.activeElement && document.activeElement !== document.body) return
    if (mode === 'shown') editButton.current?.focus()
    if (mode === 'deleted') undoButton.current?.focus()
    if (mode === 'editing') {
      text.current?.focus()
      text.current?.setSelectionRange(draft.length, draft.length)
    }
  }, [mode])
  const change = (now: Change) => {
    moved.current = true
    onChange(now)
  }

  const run = (what: () => Promise<void>) => {
    if (busy) return
    attempt(() => {
      setBusy(true)
      return what().finally(() => setBusy(false))
    })
  }
  const remove = () =>
    run(async () => {
      try {
        await del(`/api/notes/${note.id}`)
      } catch (e) {
        // there is no such note: it was deleted before, and that answer was lost on the way
        if (!(e instanceof ApiError && e.status === 404)) throw e
      }
      change({ deleted: true, undoId: newRequestId() })
    })
  const undo = () =>
    run(async () => {
      const back = { ref: note.ref, body: note.body, request_id: undoId }
      change({ deleted: false, note: await post<Note>('/api/notes', back) })
    })
  const save = () =>
    run(async () => {
      const body = draft.trim()
      const now =
        body === note.body
          ? note
          : await put<Note>(`/api/notes/${note.id}`, { ref: note.ref, body })
      change({ editing: false, note: now })
    })
  const error = failed && <ErrorNotice error={failed.error} onRetry={failed.again} />
  const place = placeLabel(note.ref, lang)

  if (mode === 'deleted')
    return (
      <div className="note note-deleted">
        <span id={id}>{t('noteDeleted')}</span>
        <button
          type="button"
          className="btn soft"
          disabled={busy}
          aria-describedby={id}
          ref={undoButton}
          onClick={undo}
        >
          <Undo2 size={16} className="flip-rtl" aria-hidden="true" />
          {t('undoDelete')}
        </button>
        {error}
      </div>
    )
  if (mode === 'editing')
    return (
      <form
        className="note note-editing"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        {lead}
        <textarea
          ref={text}
          value={draft}
          rows={3}
          maxLength={10_000}
          dir="auto"
          aria-label={`${t('edit')}: ${place}`}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="note-actions">
          <button type="submit" className="btn" disabled={busy || !draft.trim()}>
            {t('save')}
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              reset()
              change({ editing: false })
            }}
          >
            {t('cancel')}
          </button>
        </div>
        {error}
      </form>
    )
  return (
    <div className="note">
      {lead ?? <StickyNote size={16} aria-hidden="true" />}
      <p className="note-body" dir="auto">
        {note.body}
      </p>
      <div className="note-actions">
        <button
          ref={editButton}
          type="button"
          className="icon-btn"
          aria-label={`${t('edit')}: ${place}`}
          title={t('edit')}
          onClick={() => {
            reset()
            setDraft(note.body)
            change({ editing: true })
          }}
        >
          <Pencil size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={`${t('delete')}: ${place}`}
          title={t('delete')}
          disabled={busy}
          onClick={remove}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </div>
      {error}
    </div>
  )
}

/** Letters only: "לז" finds "ל״ז", and vowels and capitals make no difference. */
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\u0591-\u05c7\u05f3\u05f4'"\u2018\u2019\u201c\u201d]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')

/** The notes that hold every word that was typed: in their text, their place's name or its reference.
 * A single letter is a daf or a side ("ברכות לז ב"), so it has to stand alone in the note; while
 * nothing has it, it is the start of a word still being typed, and is left out. */
function search(entries: Entry[], typed: string): Entry[] {
  const words = plain(typed).split(' ').filter(Boolean)
  const having = (all: string[]) =>
    entries.filter(({ note }) => {
      const where = placeLabel(note.ref, 'he')
      const text = ` ${plain(`${note.body} ${where} ${where.replace('ע״', '')} ${note.ref}`)} `
      return all.every((word) => text.includes(word.length === 1 ? ` ${word} ` : word))
    })
  const found = having(words)
  return found.length || words.at(-1)?.length !== 1 ? found : having(words.slice(0, -1))
}

/** One of the learner's notes on this screen; it keeps its place in the list after it is deleted. */
interface Entry extends Kept {
  place: Where
}

interface Group {
  book: string
  sections: { section: string; entries: Entry[] }[]
}

/** The notes by book and daf, in the order of the books. */
function grouped(entries: Entry[]): Group[] {
  const groups: Group[] = []
  for (const e of [...entries].sort((a, b) => byPlace(a.place, b.place))) {
    let group = groups.at(-1)
    if (group?.book !== e.place.book) groups.push((group = { book: e.place.book, sections: [] }))
    const last = group.sections.at(-1)
    if (last?.section === e.place.section) last.entries.push(e)
    else group.sections.push({ section: e.place.section, entries: [e] })
  }
  return groups
}

/** What this screen keeps in its entry of the browser's history when a note is opened from it. */
interface Left {
  notesTyped: string
  noteOpened: number
  /** whose it is: Back can also bring here whoever signed in after them */
  notesOf: number | undefined
}
const leftBehind = (by: number | undefined): Partial<Left> => {
  const left = (window.history.state ?? {}) as Partial<Left>
  return left.notesOf === by ? left : {}
}

/** The learner's notes: by tractate and daf, with a box to find one, each opening at its line. */
export function Notes({ onOpen }: { onOpen: (ref: string) => void }) {
  const { t, lang } = useI18n()
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const by = useAccount().user?.id
  const [back] = useState(() => leftBehind(by))
  const [typed, setTyped] = useState(back.notesTyped ?? '')
  const read = entries !== null
  // Back from the daf: the same search, at the note that was opened
  useLayoutEffect(() => {
    if (!read || back.noteOpened === undefined) return
    window.history.replaceState(null, '') // once
    const button = document.getElementById(`note-${back.noteOpened}`)
    button?.scrollIntoView?.({ block: 'center' })
    button?.focus({ preventScroll: true })
  }, [read])
  const open = (note: Note) => {
    const left: Left = { notesTyped: typed, noteOpened: note.id, notesOf: by }
    window.history.replaceState(left, '')
    onOpen(note.ref)
  }
  const { failed, attempt } = useAttempt()
  useEffect(() => {
    attempt(() =>
      api<Note[]>('/api/notes').then((notes) =>
        setEntries(notes.map((note) => ({ ...keep(note), place: placeOf(note.ref) }))),
      ),
    )
  }, [])
  const found = useMemo(() => search(entries ?? [], typed), [entries, typed])
  // A note does not leave from under the hand that changes it, whatever is searched for: it stays while
  // its text is open, and after that until the search is typed again.
  const [held, setHeld] = useState<number[]>([])
  const shown = useMemo(() => {
    const all = new Set(found)
    return (entries ?? []).filter((e) => all.has(e) || e.editing || held.includes(e.key))
  }, [entries, found, held])

  if (failed) return <ErrorNotice error={failed.error} onRetry={failed.again} />
  if (!entries) return <p className="muted">…</p>
  if (!entries.length)
    return (
      <EmptyState icon={<NotebookPen size={24} />} title={t('noNotes')}>
        {t('notesHint')}
      </EmptyState>
    )

  const count = found.filter((e) => !e.deleted).length
  const changed = (key: number) => (now: Change) => {
    setHeld((keys) => [...keys, key])
    setEntries((all) => all && change(all, key, now))
  }
  const line = (e: Entry) =>
    e.place.line === null ? t('wholePlace') : `${t('line')} ${e.place.line}`
  /** the daf without its tractate, which stands over it: "ל״ז ע״ב" */
  const within = (book: string, section: string) => {
    const name = lang === 'he' ? bookName(book) : book
    const label = placeLabel(section, lang)
    return name && label.startsWith(`${name} `) ? label.slice(name.length + 1) : label
  }
  return (
    <div className="notes-screen">
      <div className="page-head">
        <h1>{t('notes')}</h1>
        <span className="count">{entries.filter((e) => !e.deleted).length}</span>
      </div>
      <div className="notes-find">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value)
            setHeld([])
          }}
          aria-label={t('findNote')}
          placeholder={t('findNoteHint')}
          dir={typed ? 'auto' : undefined}
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>
      <p className={found.length ? 'sr-only' : 'muted'} role="status">
        {typed.trim() &&
          (found.length === 0
            ? t('noNoteFound')
            : count === 1
              ? t('oneNoteFound')
              : fill(t('notesFound'), { n: count }))}
      </p>
      {grouped(shown).map((g) => (
        <section key={g.book} className="notes-book">
          <h2>
            <bdi>{(lang === 'he' && bookName(g.book)) || g.book}</bdi>
          </h2>
          {g.sections.map((s) => (
            <div key={s.section} className="notes-daf">
              <h3>
                <bdi>{within(g.book, s.section)}</bdi>
              </h3>
              <ul>
                {s.entries.map((e) => (
                  <li key={e.key}>
                    <NoteItem
                      kept={e}
                      onChange={changed(e.key)}
                      lead={
                        <button
                          id={`note-${e.note.id}`}
                          type="button"
                          className="note-ref"
                          aria-label={`${line(e)}, ${t('openThere')}: ${placeLabel(e.place.section, lang)}`}
                          onClick={() => open(e.note)}
                        >
                          {line(e)}
                          <ArrowRight size={15} className="flip-rtl" aria-hidden="true" />
                        </button>
                      }
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
