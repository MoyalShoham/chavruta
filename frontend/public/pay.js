// Loads Paddle.js with the server's client-side token (public by design) and lets it open the
// checkout named by ?_ptxn=. After paying, the learner returns to the app; the subscription itself
// reaches the account by Paddle's webhook, not from this page.
;(function () {
  var status = document.getElementById('status')
  function fail() {
    status.textContent = 'התשלום אינו זמין כרגע · Payments are not available right now'
  }
  fetch('/api/billing/client', { credentials: 'same-origin' })
    .then(function (r) {
      return r.ok ? r.json() : Promise.reject(r.status)
    })
    .then(function (cfg) {
      var script = document.createElement('script')
      script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js'
      script.onerror = fail
      script.onload = function () {
        if (cfg.sandbox) window.Paddle.Environment.set('sandbox')
        window.Paddle.Initialize({
          token: cfg.token,
          checkout: { settings: { successUrl: location.origin + '/?subscribed=1' } },
        })
      }
      document.head.appendChild(script)
    })
    .catch(fail)
})()
