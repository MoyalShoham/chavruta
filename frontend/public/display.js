// Runs before the page is first drawn, so the text opens in the size, the colours and the direction
// this device was left in, and nothing jumps. A file of its own: the page allows no script inside it.
// The same choices, while the app runs: src/display.ts and src/i18n.tsx.
;(function () {
  try {
    var page = document.documentElement
    var theme = localStorage.getItem('chavruta-theme')
    var size = localStorage.getItem('chavruta-text-size')
    if (theme === 'light' || theme === 'dark') page.dataset.theme = theme
    if (size === 'small' || size === 'large' || size === 'largest') page.dataset.size = size
    if (localStorage.getItem('chavruta-lang') === 'en') {
      page.lang = 'en'
      page.dir = 'ltr'
    }
  } catch (e) {
    // no storage in this browser: the page opens as it is written
  }
})()
