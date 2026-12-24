import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DisplayMenu } from '../components/DisplayMenu'
import { SIZE_KEY, SIZES, THEME_KEY, THEMES, useDisplay } from '../display'
import { I18nProvider } from '../i18n'
import { repoFile } from './repo'

const page = document.documentElement
const early = repoFile('frontend/public/display.js')
/** what the browser does with the page's first script, before anything is drawn */
const load = () => {
  delete page.dataset.theme
  delete page.dataset.size
  page.lang = 'he'
  page.dir = 'rtl'
  new Function(early)()
  return { size: page.dataset.size, theme: page.dataset.theme }
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  delete page.dataset.theme
  delete page.dataset.size
})

const menu = () => {
  render(
    <I18nProvider>
      <DisplayMenu />
      <button type="button">אחרי</button>
    </I18nProvider>,
  )
  return screen.getByRole('button', { name: 'גודל הטקסט ותצוגה' })
}

describe('the size of the text', () => {
  it('is one tap from the daf, changes the page at once and is remembered', async () => {
    const button = menu()
    expect(button).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(button)
    const sizes = within(screen.getByRole('group', { name: 'גודל הטקסט' }))
    expect(sizes.getAllByRole('radio')).toHaveLength(4)
    expect(sizes.getByRole('radio', { name: 'רגיל' })).toBeChecked()
    await userEvent.click(sizes.getByRole('radio', { name: 'הכי גדול' }))
    expect(page.dataset.size).toBe('largest')
    expect(localStorage.getItem(SIZE_KEY)).toBe('largest')
    // it stays open, for whoever wants to try another
    await userEvent.click(sizes.getByRole('radio', { name: 'רגיל' }))
    expect(page.dataset.size).toBeUndefined()
    expect(localStorage.getItem(SIZE_KEY)).toBeNull()
  })

  it('works from the keyboard, and Escape gives the focus back', async () => {
    const button = menu()
    await userEvent.tab()
    expect(button).toHaveFocus()
    await userEvent.keyboard('{Enter}{Tab}')
    expect(screen.getByRole('radio', { name: 'רגיל' })).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    expect(page.dataset.size).toBeDefined()
    await userEvent.keyboard('{Escape}')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
  })

  it('closes when the learner goes back to the page', async () => {
    const button = menu()
    await userEvent.click(button)
    await userEvent.click(screen.getByRole('button', { name: 'אחרי' }))
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('light and dark', () => {
  function Shown() {
    return <p role="status">{useDisplay().shown}</p>
  }

  it('can go back to what the device asks for', async () => {
    const button = menu()
    await userEvent.click(button)
    const themes = within(screen.getByRole('group', { name: 'רקע' }))
    expect(themes.getByRole('radio', { name: 'כמו במכשיר' })).toBeChecked()
    await userEvent.click(themes.getByRole('radio', { name: 'כהה' }))
    expect(page.dataset.theme).toBe('dark')
    expect(localStorage.getItem(THEME_KEY)).toBe('dark')
    await userEvent.click(themes.getByRole('radio', { name: 'כמו במכשיר' }))
    expect(page.dataset.theme).toBeUndefined()
    expect(localStorage.getItem(THEME_KEY)).toBeNull()
  })

  it('follows the device while the app is open, and a choice in another tab', () => {
    let changed: () => void = () => undefined
    const device = {
      matches: false,
      addEventListener: (_: string, f: () => void) => (changed = f),
      removeEventListener: () => undefined,
    }
    vi.stubGlobal('matchMedia', () => device)
    render(<Shown />)
    expect(screen.getByRole('status')).toHaveTextContent('light')
    device.matches = true
    act(() => changed())
    expect(screen.getByRole('status')).toHaveTextContent('dark')
    localStorage.setItem(THEME_KEY, 'light')
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY })))
    expect(screen.getByRole('status')).toHaveTextContent('light')
    expect(page.dataset.theme).toBe('light')
  })
})

describe('before the first paint', () => {
  it('sets what the app would set, for every choice that can be kept, and for a broken one', () => {
    for (const size of [...SIZES, 'enormous', null])
      for (const theme of [...THEMES, 'purple', null]) {
        localStorage.clear()
        if (size) localStorage.setItem(SIZE_KEY, size)
        if (theme) localStorage.setItem(THEME_KEY, theme)
        const first = load()
        const { unmount } = render(
          <I18nProvider>
            <DisplayMenu />
          </I18nProvider>,
        )
        expect({ size: page.dataset.size, theme: page.dataset.theme }).toEqual(first)
        unmount()
      }
  })

  it('opens an English reader’s page from left to right', () => {
    localStorage.setItem('chavruta-lang', 'en')
    load()
    expect([page.lang, page.dir]).toEqual(['en', 'ltr'])
  })

  it('opens the page as it is when the browser keeps nothing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied')
      },
    })
    expect(load()).toEqual({ size: undefined, theme: undefined })
    vi.unstubAllGlobals()
  })

  it('is a file that is read before the app, as the page’s security policy needs', () => {
    const html = repoFile('frontend/index.html')
    expect(html.indexOf('<script src="/display.js"></script>')).toBeGreaterThan(0)
    expect(html.indexOf('/display.js')).toBeLessThan(html.indexOf('type="module"'))
    expect(html).not.toMatch(/<script>/)
  })
})

describe('the stylesheet', () => {
  const css = repoFile('frontend/src/index.css')
  const daily = repoFile('frontend/src/daily.css')
  /** the rules of the stylesheet for exactly this selector */
  const rules = (selector: string) =>
    [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) => m[1]?.replace(/\/\*.*?\*\//gs, '').trim() === selector)
      .map((m) => m[2] ?? '')

  it('has a scale for every size, and every text that is learned follows it', () => {
    for (const size of SIZES.filter((s) => s !== 'normal'))
      expect(rules(`:root[data-size='${size}']`).join()).toMatch(/--read: [\d.]+;/)
    for (const text of [
      '.segment-texts > p.hebrew',
      ".segment-texts > p[dir='ltr']:not(.commentary)",
      '.commentary',
      '.note',
      '.an-gloss',
      '.an-he-line',
      '.an-comm p',
      '.an-en p',
      '.flashcard .front',
      '.flashcard .back',
      '.explained .answer-text',
    ]) {
      const sized = rules(text).filter((r) => /font(-size)?:/.test(r))
      expect([text, sized.length > 0, sized.every((r) => r.includes('var(--read)'))]).toEqual([
        text,
        true,
        true,
      ])
    }
  })

  it('breaks a word that is too long at the largest size', () => {
    expect(daily).toMatch(/\.segment-texts,\n\.an-detail,[^}]*overflow-wrap: anywhere;/)
  })
})
