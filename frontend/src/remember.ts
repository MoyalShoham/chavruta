/** A flag kept in the browser, for hints a learner has already seen. */
export function remembered(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

export function remember(key: string) {
  try {
    localStorage.setItem(key, '1')
  } catch {
    /* storage unavailable */
  }
}
