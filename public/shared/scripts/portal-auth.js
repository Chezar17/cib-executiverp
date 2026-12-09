/**
 * portal-auth.js
 *
 * Session keys (sessionStorage, set by /api/login via login page):
 *   cib_auth, cib_token, cib_badge, cib_name, cib_rank, cib_division,
 *   cib_classification, cib_expires
 *
 *   PortalAuth.init(config)   — verify token, show page, start clock + idle timer
 *   PortalAuth.logout()       — invalidate server session + redirect
 *   PortalAuth.showToast(msg, type, containerId) — toast helper
 *   PortalAuth.getSession()   — read structured session from sessionStorage
 *   PortalAuth.formatClassificationTitle(s)  — e.g. "Secret", "Top Secret"
 *   PortalAuth.formatClassificationUpper(s)   — e.g. "SECRET", "TOP SECRET"
 *
 * Config for init (optional lists of element IDs to fill from session):
 *   loginHref, badgeEls, nameEls, rankEls, divisionEls,
 *   classificationEls, clearanceEls
 *   (clearanceEls and classificationEls both receive formatted UPPER label)
 *   clockEl, idleMs, gateDelay, onReady
 *   requireAccess — optional: a section key ('hvc', 'gang', 'informant', 'budget',
 *     'announcements', 'reports', 'caseboard', …) needing at least "View",
 *     or 'superAdmin' | 'giuWeekly' | 'giuArea'.
 *     Uses the server's answer from /api/verify-token (access rules live in
 *     api/_lib/access.js). Without that access the page shows ACCESS DENIED
 *     and returns to NEXUS. The server refuses the data anyway — this is
 *     only so the person sees a clear message.
 *   onReady(badge, session, verify) — verify = full /api/verify-token answer
 */
;(function (global) {
  'use strict'

  /** Default redirect target — root-relative so it works from /portal/… and subfolders. */
  const LOGIN_HREF   = '/Page_Login.html'
  const IDLE_MS      = 2 * 60 * 60 * 1000  // 2 h of no activity → logout (server session also slides to 2 h)
  const PING_MS      = 5 * 60 * 1000       // while active, refresh the server session at most every 5 min
  const GATE_DELAY   = 0      // was 900 ms of waiting before the login check even started — the loading screen now shows only as long as the check takes

  // ── Keep the login when a new tab is opened ──────────────────
  // sessionStorage is per tab, so the session is also mirrored to localStorage
  // and copied back into a tab that has no session yet.
  const PERSIST_KEY  = 'cib_persist'
  const SESSION_KEYS = ['cib_auth', 'cib_token', 'cib_badge', 'cib_name', 'cib_rank', 'cib_division', 'cib_classification', 'cib_expires']

  function persistSessionLocally () {
    try {
      const data = {}
      SESSION_KEYS.forEach(function (k) { const v = sessionStorage.getItem(k); if (v !== null) data[k] = v })
      localStorage.setItem(PERSIST_KEY, JSON.stringify(data))
    } catch (e) {}
  }

  function clearPersistedSession () {
    try { localStorage.removeItem(PERSIST_KEY) } catch (e) {}
  }

  function restorePersistedSession () {
    try {
      if (sessionStorage.getItem('cib_token')) return
      const raw = localStorage.getItem(PERSIST_KEY)
      if (!raw) return
      const data = JSON.parse(raw)
      const expires = parseInt(data.cib_expires, 10)
      if (!data.cib_token || isNaN(expires) || Date.now() > expires) { clearPersistedSession(); return }
      SESSION_KEYS.forEach(function (k) { if (data[k] !== undefined) sessionStorage.setItem(k, data[k]) })
    } catch (e) {}
  }

  restorePersistedSession()
  global.CIBSession = { persist: persistSessionLocally, clear: clearPersistedSession }

  // ── Loading screen ───────────────────────────────────────────
  // Portal pages start invisible (body without .page-visible) until the
  // login check passes, and they fade out again when a link is clicked.
  // Because the whole body is invisible, any loading screen placed inside
  // it is invisible too — so the user only saw a blank page.
  // This loading screen is placed OUTSIDE the body, so it stays visible,
  // and it shows whenever the body is hidden.
  var LOADER_ID = 'cib-page-loader'

  // Same look as the NEXUS eye's "diving into the pupil" screen, so opening a
  // module from the eye flows straight into this page without a jump.
  var LOADER_TITLE_KEY = 'cib_loading_title'

  function injectLoaderStyles () {
    if (document.getElementById(LOADER_ID + '-style')) return
    var css =
      '#' + LOADER_ID + '{position:fixed;inset:0;z-index:2147483000;background:radial-gradient(circle at 50% 50%,#060B18 0%,#03050C 45%,#020409 100%);opacity:0;visibility:hidden;pointer-events:none;transition:opacity .25s ease .12s,visibility 0s linear .37s;}' +
      '#' + LOADER_ID + '.cpl-on{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .25s ease .12s,visibility 0s;}' +
      '#' + LOADER_ID + '.cpl-instant{transition:none;}' +
      '#' + LOADER_ID + ' .cpl-title{position:absolute;left:0;right:0;top:50%;margin-top:-44px;padding:0 24px;text-align:center;font:200 52px/1.1 Oswald,sans-serif;letter-spacing:10px;text-transform:uppercase;color:#D8D4C8;}' +
      '#' + LOADER_ID + ' .cpl-text{position:absolute;left:0;right:0;top:50%;margin-top:30px;text-align:center;font:400 10px "Roboto Mono",monospace;letter-spacing:6px;color:#5E6880;text-transform:uppercase;}' +
      '#' + LOADER_ID + ' .cpl-bar{position:absolute;left:50%;top:50%;margin:62px 0 0 -110px;width:220px;height:1px;background:rgba(201,168,76,.15);overflow:hidden;}' +
      '#' + LOADER_ID + ' .cpl-bar span{position:absolute;top:0;left:0;height:100%;width:40%;background:#B89B55;box-shadow:0 0 8px rgba(201,168,76,.6);animation:cplSlide 1.1s ease-in-out infinite;}' +
      '@keyframes cplSlide{0%{transform:translateX(-100%)}100%{transform:translateX(260%)}}' +
      '@media (max-width:760px){#' + LOADER_ID + ' .cpl-title{font-size:30px;letter-spacing:6px;margin-top:-28px}}' +
      '@media (prefers-reduced-motion:reduce){#' + LOADER_ID + ' .cpl-bar span{animation-duration:2.5s}}'
    var style = document.createElement('style')
    style.id = LOADER_ID + '-style'
    style.textContent = css
    ;(document.head || document.documentElement).appendChild(style)
    if (!document.getElementById(LOADER_ID + '-font')) {
      var f = document.createElement('link')
      f.id = LOADER_ID + '-font'; f.rel = 'stylesheet'
      f.href = 'https://fonts.googleapis.com/css2?family=Oswald:wght@200&display=swap'
      ;(document.head || document.documentElement).appendChild(f)
    }
  }

  function buildLoader () {
    // The name of the module that was opened from the NEXUS eye (if any)
    var title = ''
    try { title = sessionStorage.getItem(LOADER_TITLE_KEY) || ''; sessionStorage.removeItem(LOADER_TITLE_KEY) } catch (e) {}
    var el = document.createElement('div')
    el.id = LOADER_ID
    el.setAttribute('role', 'status')
    el.setAttribute('aria-live', 'polite')
    el.innerHTML = '<div class="cpl-title"></div><div class="cpl-text"></div><div class="cpl-bar"><span></span></div>'
    el.children[0].textContent = title || 'NEXUS'
    el.children[1].textContent = title ? 'Opening' : 'Loading'
    // Outside <body> on purpose — see note above.
    document.documentElement.appendChild(el)
    return el
  }

  function setupPageLoader () {
    var body = document.body
    if (!body) return
    // Only for pages that hide the body while loading (pages using base.css).
    // Pages that are already visible (e.g. Gang Intel with its own password
    // screen) are left alone so nothing gets covered.
    if (!body.classList.contains('page-visible') &&
        parseFloat(global.getComputedStyle(body).opacity) >= 1) return

    injectLoaderStyles()
    var loader = document.getElementById(LOADER_ID) || buildLoader()

    function sync (instant) {
      var loading = !body.classList.contains('page-visible')
      if (instant) loader.classList.add('cpl-instant')
      loader.classList.toggle('cpl-on', loading)
      if (instant) { void loader.offsetWidth; loader.classList.remove('cpl-instant') }
    }

    // Show it straight away on first load (no fade-in delay)
    sync(true)
    new MutationObserver(function () { sync(false) })
      .observe(body, { attributes: true, attributeFilter: ['class'] })
  }

  if (document.body) setupPageLoader()
  else document.addEventListener('DOMContentLoaded', setupPageLoader)

  // ── Coming back with the browser's Back / Forward button ─────
  // Chrome keeps a frozen copy of the page you left. Our links fade the page
  // out before leaving, so that frozen copy is invisible — pressing Back
  // showed a blank page. When the page is restored like this, check the
  // login is still valid, then make the page visible again.
  global.addEventListener('pageshow', function (e) {
    if (!e.persisted) return
    if (!getToken() || isSessionExpired()) { redirectToLogin(LOGIN_HREF, true); return }
    if (document.body) document.body.classList.add('page-visible')
  })

  // ── Session keys ─────────────────────────────────────────────

  function getToken () {
    return sessionStorage.getItem('cib_token') || ''
  }

  function readSessionFromStorage () {
    const ex = sessionStorage.getItem('cib_expires')
    let expires = null
    if (ex != null && ex !== '') {
      const n = parseInt(ex, 10)
      if (!isNaN(n)) expires = n
    }
    return {
      auth:            sessionStorage.getItem('cib_auth') === 'true',
      token:           getToken(),
      badge:           sessionStorage.getItem('cib_badge') || '',
      name:            sessionStorage.getItem('cib_name') || '',
      rank:            sessionStorage.getItem('cib_rank') || '',
      division:        sessionStorage.getItem('cib_division') || '',
      classification:  sessionStorage.getItem('cib_classification') || '',
      expires:         expires
    }
  }

  function isSessionExpired () {
    const s = readSessionFromStorage()
    if (s.expires == null) return false
    return Date.now() > s.expires
  }

  function normalizeClass (s) {
    if (s == null || s === '') return ''
    return String(s).toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
  }

  function formatClassificationTitle (raw) {
    const n = normalizeClass(raw)
    const map = {
      'unclassified': 'Unclassified',
      'confidential': 'Confidential',
      'classified': 'Classified',
      'cui': 'CUI',
      'secret': 'Secret',
      'top secret': 'Top Secret',
      'ts': 'Top Secret',
      'topsecret': 'Top Secret',
    }
    if (map[n]) return map[n]
    if (!n) return 'Confidential'
    return String(raw)
      .trim()
      .split(/[\s_]+/)
      .map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() })
      .join(' ')
  }

  function formatClassificationUpper (raw) {
    return formatClassificationTitle(raw).toUpperCase()
  }

  /** Current page (path + query) so login can send the user straight back. */
  function currentPlace () {
    var p = window.location.pathname + window.location.search
    if (!p || p === '/' || /Page_Login/i.test(p)) return ''
    return p
  }

  function redirectToLogin (href, keepPlace, reason) {
    sessionStorage.clear()
    clearPersistedSession()
    var dest = href && String(href).length ? href : LOGIN_HREF
    var place = keepPlace ? currentPlace() : ''
    if (place) dest += (dest.indexOf('?') === -1 ? '?' : '&') + 'next=' + encodeURIComponent(place)
    if (reason) dest += (dest.indexOf('?') === -1 ? '?' : '&') + 'out=' + encodeURIComponent(reason)
    window.location.assign(dest)
  }

  /** Save a new expiry time that the server sent back. */
  function storeExpiry (ms) {
    var n = parseInt(ms, 10)
    if (!n || isNaN(n)) return
    sessionStorage.setItem('cib_expires', String(n))
    persistSessionLocally()
  }

  // ── Keep the server session alive while the user is active ──
  let _lastPing = Date.now()
  function keepAlive () {
    if (Date.now() - _lastPing < PING_MS) return
    _lastPing = Date.now()
    const token = getToken()
    if (!token) return
    fetch('/api/verify-token', { method: 'GET', headers: { 'x-session-token': token } })
      .then(function (r) { return r.ok ? r.json() : null })
      .then(function (j) { if (j && j.expiresAt) storeExpiry(j.expiresAt) })
      .catch(function () {})
  }

  function setTextById (id, value) {
    const el = document.getElementById(id)
    if (el) el.textContent = value
  }

  function fillEls (ids, value) {
    if (ids == null) return
    const list = Array.isArray(ids) ? ids : [ids]
    const v = value == null ? '' : String(value)
    list.forEach(function (id) { setTextById(id, v) })
  }

  function applySessionToDom (cfg) {
    const s = readSessionFromStorage()
    const clsU = formatClassificationUpper(s.classification)
    const clsT = formatClassificationTitle(s.classification)

    fillEls(cfg.badgeEls, s.badge)
    fillEls(cfg.nameEls, s.name)
    fillEls(cfg.rankEls, s.rank)
    fillEls(cfg.divisionEls, s.division)
    fillEls(cfg.classificationEls, clsU)
    fillEls(cfg.clearanceEls, clsU)
    if (cfg.clearanceTitleEls) fillEls(cfg.clearanceTitleEls, clsT)
  }

  // ── Live Clock ──────────────────────────────────────────────

  function startClock (clockElId) {
    const id = clockElId || 'liveClock'
    function tick () {
      const now = new Date()
      const pad = function (n) { return String(n).padStart(2, '0') }
      const d   = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      setTextById(id, d + ' · ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds()))
    }
    tick()
    setInterval(tick, 1000)
  }

  // ── Idle Session Timeout ────────────────────────────────────

  let _idleTimer = null

  function startIdleTimer (idleMs, loginHref) {
    const ms = idleMs || IDLE_MS
    function reset () {
      clearTimeout(_idleTimer)
      _idleTimer = setTimeout(function () { PortalAuth.logout(loginHref, true, 'idle') }, ms)
      keepAlive()
    }
    ;['mousemove', 'keydown', 'click', 'scroll'].forEach(function (ev) {
      document.addEventListener(ev, reset, { passive: true })
    })
    reset()
  }

  // ── Access denied screen ────────────────────────────────────

  var DENIED_TEXT = {
    portal: 'You do not have access to this section.',
    budget: 'You do not have access to the Budget Ledger.',
    superAdmin: 'This page is only for super admins.',
    giuWeekly: 'This section is only for GIU members.'
  }

  function showAccessDenied (kind) {
    var gate = document.getElementById('access-gate')
    if (!gate) {
      gate = document.createElement('div')
      gate.id = 'access-gate'
      document.body.appendChild(gate)
    }
    gate.classList.remove('hidden')
    // Inline styles so this works on every page, even ones without portal-shell.css
    gate.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#0A0F1E;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:20px;font-family:"Roboto Mono",monospace;'
    gate.innerHTML =
      '<div style="width:64px;height:64px;border:2px solid #C0392B;border-radius:50%;display:flex;align-items:center;justify-content:center;"><img src="/images/cib-logo.png" alt="CIB" style="width:48px;height:48px;object-fit:contain;" onerror="this.style.display=\'none\'"/></div>' +
      '<div style="color:#C0392B;font-size:14px;letter-spacing:5px;text-transform:uppercase;">Access Denied</div>' +
      '<div style="color:#8A95AA;font-size:11px;letter-spacing:1px;max-width:360px;text-align:center;line-height:1.7;"></div>' +
      '<a href="/nexus.html" style="margin-top:8px;font-family:Oswald,sans-serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#C9A84C;border:1px solid rgba(201,168,76,.4);padding:7px 16px;text-decoration:none;">\u2039 Back to Nexus</a>'
    gate.children[2].textContent = (DENIED_TEXT[kind] || 'You do not have access to this page.') + ' Returning you to NEXUS\u2026'
    document.body.classList.add('page-visible')
    setTimeout(function () { window.location.assign('/nexus.html') }, 3500)
  }

  // ── Auth Gate ───────────────────────────────────────────────

  async function verifyAndInit (cfg) {
    const href     = cfg.loginHref || LOGIN_HREF
    const badgeEls = cfg.badgeEls  || ['badgeDisplay']
    const delay    = (cfg.gateDelay !== undefined) ? cfg.gateDelay : GATE_DELAY

    const token = getToken()
    if (!token) { redirectToLogin(href, true); return }
    if (isSessionExpired()) { redirectToLogin(href, true); return }

    await new Promise(function (r) { setTimeout(r, delay) })

    try {
      const res = await fetch('/api/verify-token', {
        method: 'GET',
        headers: { 'x-session-token': token }
      })

      if (!res.ok) { redirectToLogin(href, true); return }
      let vj = null
      try { vj = await res.clone().json(); if (vj && vj.expiresAt) storeExpiry(vj.expiresAt) } catch (_) {}
      _lastPing = Date.now()
      PortalAuth.lastVerify = vj

      // Page needs a specific access (decided by the server) — fail closed
      if (cfg.requireAccess) {
        const a = (vj && vj.access) || {}
        const sec = a.sections || {}
        const ok = Object.prototype.hasOwnProperty.call(sec, cfg.requireAccess)
          ? sec[cfg.requireAccess] >= 1
          : a[cfg.requireAccess] === true
        if (!ok) { showAccessDenied(cfg.requireAccess); return }
      }

      const gate = document.getElementById('access-gate')
      if (gate) gate.classList.add('hidden')
      document.body.classList.add('page-visible')

      const merged = Object.assign({}, cfg, { badgeEls: badgeEls })
      applySessionToDom(merged)

      startClock(cfg.clockEl)
      startIdleTimer(cfg.idleMs, href)

      const s = readSessionFromStorage()
      if (typeof cfg.onReady === 'function') cfg.onReady(s.badge, s, vj)
    } catch (_) {
      redirectToLogin(href, true)
    }
  }

  // ── Toast ───────────────────────────────────────────────────

  function showToast (msg, type, containerId) {
    type        = type        || 'success'
    containerId = containerId || 'inf-toast'
    const c = document.getElementById(containerId)
    if (!c) return
    const t = document.createElement('div')
    t.className = 'inf-toast-item toast-' + type
    t.textContent = msg
    c.appendChild(t)
    requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('show') }) })
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { t.remove() }, 350) }, 2800)
  }

  // ── Logout ──────────────────────────────────────────────────

  /** keepPlace = true → after logging in again, come back to this page (used by the idle timeout). */
  async function logout (loginHref, keepPlace, reason) {
    const token = getToken()
    try {
      await fetch('/api/logout', {
        method: 'POST',
        headers: { 'x-session-token': token }
      })
    } catch (_) { }
    redirectToLogin(loginHref, keepPlace === true, reason)
  }

  // ── Public API ─────────────────────────────────────────────

  var PortalAuth = {
    init: function (cfg) {
      cfg = cfg || {}
      // Normally init() is called once, synchronously, while the document is
      // still parsing — so waiting for DOMContentLoaded is correct. But a
      // page may legitimately need to call init() a second time later on
      // (e.g. right after an in-page login gate obtains a fresh token,
      // well after the page has finished loading). DOMContentLoaded only
      // ever fires once, so a listener added after that point would never
      // run — check readyState and, if the document is already loaded,
      // verify immediately instead of waiting on an event that already happened.
      if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', function () { verifyAndInit(cfg) })
      } else {
        verifyAndInit(cfg)
      }
    },
    logout: logout,
    showToast: showToast,
    getSession: readSessionFromStorage,
    formatClassificationTitle: formatClassificationTitle,
    formatClassificationUpper: formatClassificationUpper,
    showAccessDenied: showAccessDenied,
    lastVerify: null,
    /** Access level in a section: 0 none · 1 view · 2 contribute · 3 manage */
    level: function (section) {
      const a = (PortalAuth.lastVerify && PortalAuth.lastVerify.access) || {}
      return (a.sections && a.sections[section]) || 0
    },
    /** May the current user change an item owned by ownerBadge? (server checks too) */
    canModify: function (section, ownerBadge) {
      const l = PortalAuth.level(section)
      if (l >= 3) return true
      return l >= 2 && !!ownerBadge && ownerBadge === sessionStorage.getItem('cib_badge')
    },
    /**
     * Manually re-apply session fields to the DOM (same keys as init).
     */
    applySession: applySessionToDom
  }

  global.PortalAuth = PortalAuth
})(window)
