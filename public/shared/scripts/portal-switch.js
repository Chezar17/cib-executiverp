/* ─────────────────────────────────────────────────────────────
   NEXUS VERSION SWITCH
   'new' → the closed-eye login + eye dashboard   (portal.html)
   'old' → the previous login page + dashboard    (Page_Login.html + nexus.html)

   To go back to the old pages: change 'new' to 'old' below and upload this file.
   Nothing else needs to change — every link on the site keeps working.
   ───────────────────────────────────────────────────────────── */
;(function () {
  var USE = 'new'

  var p = (location.pathname || '').toLowerCase()
  var rest = (location.search || '') + (location.hash || '')
  var isPortal = /\/portal(\.html)?\/?$/.test(p)
  var isNexus  = /\/nexus(\.html)?\/?$/.test(p)
  var isLogin  = /\/page_login(\.html)?\/?$/.test(p)

  if (USE === 'new' && (isNexus || isLogin)) {
    location.replace('/portal.html' + rest)
  } else if (USE === 'old' && isPortal) {
    var hasToken = false
    try { hasToken = !!(sessionStorage.getItem('cib_token') || localStorage.getItem('cib_persist')) } catch (e) {}
    location.replace((hasToken ? '/nexus.html' : '/Page_Login.html') + rest)
  }
})()
