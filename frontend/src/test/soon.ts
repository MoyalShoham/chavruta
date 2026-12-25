/**
 * Runs `then` the moment `there` finds something on the screen: before anything that React puts off
 * till a little after it. What a reader could already see, or press, is so from that moment on.
 */
export function asSoonAs(there: () => unknown, then: () => void) {
  const seen = new MutationObserver(() => {
    if (!there()) return
    seen.disconnect()
    then()
  })
  seen.observe(document.body, { childList: true, subtree: true, attributes: true })
}
