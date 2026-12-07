/* ══════════════════════════════════════════════════════════════
   MEDICOLEGAL ARCHIVE — small shared helpers
   Used by: /medicolegal, /medicolegal/autopsy, /medicolegal/autopsy/form
   Needs /shared/scripts/portal-auth.js loaded first.
   The server checks access on every request — hiding buttons here
   is only for looks, not for security.
   ══════════════════════════════════════════════════════════════ */
;(function (global) {
  'use strict'

  const API = '/api/reports'
  // Which register this page talks to: 'autopsy' (Register 01) or 'lab' (Register 02)
  let REG = 'autopsy'
  function setRegister (r) { REG = r }

  function esc (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#039;')
  }

  /** Call the autopsy API: ML.api('GET', 'list') · ML.api('POST', 'update', body, { id }) */
  async function api (method, action, body, params) {
    const q = new URLSearchParams(Object.assign({ [REG]: action }, params || {}))
    const res = await fetch(API + '?' + q.toString(), {
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'x-session-token': sessionStorage.getItem('cib_token') || '',
      },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    })
    let data = {}
    try { data = await res.json() } catch (_) {}
    if (res.status === 401) {
      toast('Your session has ended. Please log in again.', 'error')
      setTimeout(function () { global.PortalAuth && PortalAuth.logout(undefined, true) }, 1200)
    }
    if (!res.ok) {
      const err = new Error(data.error || ('Request failed (' + res.status + ')'))
      err.status = res.status
      err.data = data
      throw err
    }
    return data
  }

  // ── Toasts ───────────────────────────────────────────────────
  function toast (msg, type) {
    let box = document.querySelector('.ml-toasts')
    if (!box) { box = document.createElement('div'); box.className = 'ml-toasts'; document.body.appendChild(box) }
    const t = document.createElement('div')
    t.className = 'ml-toast' + (type === 'error' ? ' error' : '')
    t.setAttribute('role', 'status')
    t.textContent = msg
    box.appendChild(t)
    requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('show') }) })
    setTimeout(function () { t.classList.remove('show'); setTimeout(function () { t.remove() }, 300) }, type === 'error' ? 5200 : 3000)
  }

  // ── Confirm box (no browser pop-ups) ─────────────────────────
  function confirmBox (opts) {
    return new Promise(function (resolve) {
      const wrap = document.createElement('div')
      wrap.className = 'ml-modal'
      wrap.innerHTML =
        '<div class="ml-modal-box" role="dialog" aria-modal="true">' +
          '<div class="ml-modal-head">' + esc(opts.title || 'Are you sure?') + '</div>' +
          '<div class="ml-modal-body">' + (opts.html || esc(opts.text || '')) + '</div>' +
          '<div class="ml-modal-foot">' +
            '<button class="ml-btn" type="button" data-v="0">' + esc(opts.cancel || 'Cancel') + '</button>' +
            '<button class="ml-btn ' + (opts.danger ? 'ml-btn-danger' : 'ml-btn-primary') + '" type="button" data-v="1">' + esc(opts.ok || 'OK') + '</button>' +
          '</div>' +
        '</div>'
      function done (v) { wrap.remove(); document.removeEventListener('keydown', onKey); resolve(v) }
      function onKey (e) { if (e.key === 'Escape') done(false) }
      wrap.addEventListener('click', function (e) {
        if (e.target === wrap) return done(false)
        const b = e.target.closest('button[data-v]')
        if (b) done(b.dataset.v === '1')
      })
      document.addEventListener('keydown', onKey)
      document.body.appendChild(wrap)
      wrap.querySelector('[data-v="1"]').focus()
    })
  }

  // ── Dates ────────────────────────────────────────────────────
  function fmtDate (iso) {
    if (!iso) return ''
    const d = new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso)
    if (isNaN(d)) return ''
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  }
  function fmtDateTime (iso) {
    const d = new Date(iso)
    if (isNaN(d)) return ''
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' · ' +
      d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  }
  function ago (iso) {
    const d = new Date(iso)
    if (isNaN(d)) return ''
    const s = Math.round((Date.now() - d.getTime()) / 1000)
    if (s < 45) return 'just now'
    if (s < 3600) return Math.round(s / 60) + ' min ago'
    if (s < 86400) return Math.round(s / 3600) + ' h ago'
    if (s < 86400 * 7) return Math.round(s / 86400) + ' d ago'
    return fmtDate(iso)
  }

  function mannerClass (m) {
    return String(m || '').toLowerCase().trim().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')
  }

  // /autopsy?k=<code> works on Vercel even without a special rule in vercel.json
  function shareUrl (key) { return location.origin + '/' + REG + '?k=' + key }

  async function copy (text) {
    try { await navigator.clipboard.writeText(text); return true } catch (_) {}
    try {
      const ta = document.createElement('textarea')
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
      document.body.appendChild(ta); ta.select()
      const ok = document.execCommand('copy'); ta.remove(); return ok
    } catch (_) { return false }
  }

  /** Start a portal page: login check + NEXUS bar (name, clock). */
  function start (cfg) {
    cfg = cfg || {}
    const section = cfg.access || REG
    PortalAuth.init({
      requireAccess: cfg.anyOf ? undefined : section,
      loginHref: '/Page_Login.html',
      badgeEls: ['mlBadge'],
      nameEls: ['mlName'],
      clockEl: 'mlClock',
      gateDelay: 200,
      onReady: function (badge, session, verify) {
        if (cfg.anyOf && !cfg.anyOf.some((k) => PortalAuth.level(k) >= 1)) { PortalAuth.showAccessDenied('portal'); return }
        const lvl = cfg.anyOf ? Math.max.apply(null, cfg.anyOf.map((k) => PortalAuth.level(k))) : PortalAuth.level(section)
        document.querySelectorAll('[data-ml-level]').forEach(function (el) {
          el.textContent = lvl >= 3 ? 'Manage access' : lvl >= 2 ? 'Contribute access' : 'View only'
          el.classList.toggle('view', lvl < 2)
        })
        if (cfg && typeof cfg.onReady === 'function') cfg.onReady(lvl, session, verify)
      },
    })
    const lo = document.getElementById('mlLogout')
    if (lo) lo.addEventListener('click', function () { PortalAuth.logout() })
  }

  global.ML = { setRegister, api, esc, toast, confirmBox, fmtDate, fmtDateTime, ago, mannerClass, shareUrl, copy, start }
})(window)
