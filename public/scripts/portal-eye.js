/* ═══════════════════════════════════════════════════════════
   NEXUS — EYE PORTAL (portal.html only)
   • Not logged in  → the eye is closed (gold line) with the login form.
   • Login accepted → the eye opens and the dashboard appears around it.
   • Logout / timeout → the eye closes back into the gold line.
   The server still decides everything: nothing is shown around the eye
   until /api/verify-token has accepted the login (see portal-nexus.js).
   ═══════════════════════════════════════════════════════════ */
;(function () {
  'use strict'

  // ── Modules on the iris ────────────────────────────────────
  // panel = a NEXUS panel on this page · href = another page
  // sec   = access section (the server decides who sees it)
  var ICON = {
    guidebook: 'M5 4h10l4 4v12H5z M15 4v4h4 M8 12h8 M8 16h6',
    penal: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z M9 12l2 2 4-4',
    roster: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M3 20c0-3 3-5 6-5s6 2 6 5 M16 5a3 3 0 0 1 0 6 M21 20c0-2-1-3.5-3-4.5',
    picp: 'M12 4l9 5-9 5-9-5z M7 11.5V16c2.5 2 7.5 2 10 0v-4.5',
    directory: 'M3 6h6l2 2h10v11H3z',
    weekly: 'M4 5h16v15H4z M4 9h16 M8 3v4 M16 3v4',
    weapons: 'M12 3v4 M12 17v4 M3 12h4 M17 12h4 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    osint: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z M9 4v14 M15 6v14',
    informant: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    hvc: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M12 12h.01',
    budget: 'M3 7h18v12H3z M3 11h18 M7 15h3',
    announcements: 'M4 10v4l10 5V5z M14 9a3 3 0 0 1 0 6 M7 15.5V19',
    reports: 'M6 3h9l4 4v14H6z M9 12h7 M9 16h7 M9 8h3',
    medicolegal: 'M10 3h4 M11 3v6l-6 10h14l-6-10V3 M8 15h8',
    users: 'M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M3 21c0-4 3-6 7-6 M18 14v7 M14.5 17.5h7',
    caseboard: 'M9 3h6v3H9z M8 4.5H5V21h14V4.5h-3 M8.5 11h7 M8.5 15h5'
  }
  var GROUPS = ['Documents', 'Intelligence', 'Internal', 'Medicolegal', 'Administration']
  var MODS = [
    { k: 'guidebook', g: 0, n: 'CIB Guidebook', d: 'Procedures and chain of command', panel: 'guidebook', sec: 'guidebook' },
    { k: 'penal', g: 0, n: 'Penal Codes', d: 'Statutes, charges and sentencing', panel: 'penal' },
    { k: 'roster', g: 0, n: 'LEO Roster', d: 'Personnel and callsigns', href: '/roster/roster.html' },
    { k: 'picp', g: 0, n: 'PICP Certification', d: 'Patrol investigator course', href: '/picp/picp.html' },
    { k: 'directory', g: 0, n: 'Main Directory', d: 'Case files and archives', panel: 'directory', sec: 'directory' },
    { k: 'weekly', g: 0, n: 'Weekly Report', d: 'CIB and GIU weekly templates', panel: 'weekly-report', sec: 'weekly' },
    { k: 'weapons', g: 1, n: 'Weapons Tracker', d: 'Arms networks and seizures', panel: 'weapons', sec: 'weapons' },
    { k: 'osint', g: 1, n: 'ARGUS', d: 'State of San Andreas map: places and gang locations', href: '/osint', sec: 'osint', words: 'argus idus osint state san andreas gang intel map places restaurant store' },
    { k: 'informant', g: 1, n: 'Informant Registry', d: 'Handlers and tasking', panel: 'informant', sec: 'informant' },
    { k: 'hvc', g: 1, n: 'High-Value Criminals', d: 'Targets and warrants', href: 'targets/hvc.html', sec: 'hvc' },
    { k: 'budget', g: 2, n: 'Budget Ledger', d: 'Budget and expenses', href: 'budget/finance.html', sec: 'budget' },
    { k: 'announcements', g: 2, n: 'Announcements', d: 'Public statements', panel: 'announcements', sec: 'announcements' },
    { k: 'reports', g: 2, n: 'Investigation Reports', d: 'Court-ready case reports', panel: 'reports', sec: 'reports' },
    { k: 'medicolegal', g: 3, n: 'Medicolegal Archive', d: 'Autopsy reports and lab analysis', href: '/medicolegal', sec: 'medicolegal', words: 'autopsy lab dna fingerprint' },
    { k: 'users', g: 4, n: 'User Management', d: 'Personnel and access', href: '/usermgmt/users.html', admin: true }
  ]
  var CASEBOARD = { k: 'caseboard', g: 3, n: 'Case Board', d: 'Your cases, deadlines and updates', href: 'caseboard/caseboard.html', sec: 'caseboard' }
  var GROUP_NAMES = GROUPS.slice()

  var CX = 600, CY = 350, R = 212
  var IDLE_MS = 2 * 60 * 60 * 1000
  var $ = function (id) { return document.getElementById(id) }
  var body = document.body

  var S = {
    phase: 'login', lid: 0, list: [], sel: -1, sector: -1, q: '', px: 0, py: 0,
    lastMove: Date.now(), idleAt: Date.now(), sound: (function () { try { return localStorage.getItem('pe_sound') !== 'off' } catch (e) { return true } })(), boardOk: false, tries: 0,
    resetToken: null, resetBadge: null
  }
  var lraf = 0, ac = null

  function reduced () { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch (e) { return false } }
  function pad (n) { return String(n).padStart(2, '0') }
  function esc (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }

  // ── Body state ─────────────────────────────────────────────
  var PHASES = ['pe-login', 'pe-boot', 'pe-opening', 'pe-dash', 'pe-panel', 'pe-closing']
  function setPhase (p) {
    S.phase = p
    PHASES.forEach(function (c) { body.classList.remove(c) })
    body.classList.add('pe-' + p)
  }

  // ── Sound (soft tones; browsers allow sound only after the first click) ──
  function beep (f, len) {
    if (!S.sound) return
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)()
      if (ac.state === 'suspended') ac.resume()
      var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime, d = len || 0.09
      o.frequency.value = f; g.gain.value = 0.03
      g.gain.exponentialRampToValueAtTime(0.0001, t + d)
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(t + d + 0.01)
    } catch (e) {}
  }

  // ── Spoken welcome (a woman's voice, from the browser's own voices) ──
  // Spoken only right after a login with the form — not every time someone
  // comes back to NEXUS from another page.
  function speechOk () { return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window }
  function pickVoice () {
    try {
      var voices = speechSynthesis.getVoices() || []
      var en = voices.filter(function (v) { return /^en/i.test(v.lang || '') })
      var tests = [
        /google uk english female/i,
        /microsoft (libby|sonia|maisie|hazel|susan|aria|jenny|michelle|ava|emma|zira)/i,
        /\b(serena|kate|stephanie|martha|samantha|victoria|karen|moira|tessa|fiona|allison|susan|zoe)\b/i,
        /female|woman/i
      ]
      for (var i = 0; i < tests.length; i++) {
        var m = en.filter(function (v) { return tests[i].test(v.name || '') })
        var gb = m.filter(function (v) { return /en[-_]gb/i.test(v.lang || '') })
        if (gb.length) return gb[0]
        if (m.length) return m[0]
      }
      return en.filter(function (v) { return /en[-_]gb/i.test(v.lang || '') })[0] || en[0] || null
    } catch (e) { return null }
  }
  function speakWelcome (text) {
    if (!S.sound || !speechOk()) return
    try {
      speechSynthesis.cancel()
      var u = new SpeechSynthesisUtterance(text)
      var v = pickVoice()
      if (v) { u.voice = v; u.lang = v.lang } else u.lang = 'en-GB'
      u.rate = 0.95; u.pitch = 1.05; u.volume = 1
      speechSynthesis.speak(u)
    } catch (e) {}
  }
  if (speechOk()) {                      // voices load in the background — ask early
    try { speechSynthesis.getVoices(); speechSynthesis.addEventListener('voiceschanged', function () { speechSynthesis.getVoices() }) } catch (e) {}
  }

  // ── Fit the eye to the window ──────────────────────────────
  function fit () {
    var s = Math.min(1, (window.innerWidth - 16) / 1200, window.innerHeight / 900)
    s = Math.max(0.28, s)
    var off = window.innerWidth <= 760 ? 150 : 0      // phones: leave room above the eye for the title / greeting
    body.style.setProperty('--pe-s', s.toFixed(4))
    body.style.setProperty('--pe-off', off + 'px')
    body.style.setProperty('--pe-line', Math.round(off + (112 + 350) * s) + 'px')
  }

  // ── The eyelids ────────────────────────────────────────────
  function drawLid (k) {
    S.lid = k
    var ci = 390 - 652 * k, li = 390 + 572 * k
    $('pe-upper').setAttribute('d', 'M20 350 Q600 ' + (ci - (8 + 20 * k)).toFixed(1) + ' 1180 350 Q600 ' + ci.toFixed(1) + ' 20 350 Z')
    $('pe-lower').setAttribute('d', 'M20 350 Q600 ' + (li + 8 + 20 * k).toFixed(1) + ' 1180 350 Q600 ' + li.toFixed(1) + ' 20 350 Z')
    var inner = 'M20 350 Q600 ' + ci.toFixed(1) + ' 1180 350 Q600 ' + li.toFixed(1) + ' 20 350 Z'
    $('pe-inner').setAttribute('d', inner)
    $('pe-clip').style.clipPath = k > 0.999 ? 'none' : "path('" + inner + "')"
  }
  function lidTo (frames, done) {
    cancelAnimationFrame(lraf)
    if (reduced()) { drawLid(frames[frames.length - 1][1]); if (done) done(); return }
    var t0 = 0
    function step (t) {
      if (!t0) t0 = t
      var e = t - t0, k = frames[frames.length - 1][1], fin = true
      for (var i = 1; i < frames.length; i++) {
        if (e <= frames[i][0]) {
          var a = frames[i - 1], b = frames[i], p = (e - a[0]) / Math.max(1, b[0] - a[0])
          var w = b[1] < a[1] ? p * p : 1 - Math.pow(1 - p, 3)
          k = a[1] + (b[1] - a[1]) * w; fin = false; break
        }
      }
      drawLid(k)
      if (!fin) lraf = requestAnimationFrame(step)
      else if (done) done()
    }
    lraf = requestAnimationFrame(step)
  }
  function setLidColour (red) {
    var f = red ? 'url(#pe-lid-red)' : 'url(#pe-lid)'
    $('pe-upper').setAttribute('fill', f); $('pe-lower').setAttribute('fill', f)
    body.classList.toggle('pe-red', !!red)
  }

  // ── Who may see what (the server's answer, via portal-nexus.js) ──
  function canSee (m) {
    var a = window.NX_ACCESS || (typeof NX_ACCESS !== 'undefined' ? NX_ACCESS : null)
    if (m.admin) return !!(a && a.superAdmin)
    if (!m.sec) return true
    return typeof nxCanOpen === 'function' ? nxCanOpen(m.sec) : false
  }

  // ── Build the ring of modules ──────────────────────────────
  function rad (a) { return a * Math.PI / 180 }
  function pt (r, a) { return [CX + r * Math.sin(rad(a)), CY - r * Math.cos(rad(a))] }
  function svgIcon (k) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + ICON[k] + '"></path></svg>'
  }

  function buildRing () {
    var nodes = $('pe-nodes'), labels = $('pe-labels'), arcs = $('pe-arcs'), list = $('pe-list')
    nodes.innerHTML = ''; labels.innerHTML = ''; arcs.innerHTML = ''; list.innerHTML = ''
    GROUP_NAMES = GROUPS.slice()
    S.list = MODS.filter(function (m) { return canSee(m) && m !== S.home })
    if (S.home && S.home.k === 'medicolegal' && canSee(CASEBOARD)) {     // Medicolegal users: Case Board goes on the wheel
      var at = S.list.length
      for (var q = 0; q < S.list.length; q++) if (S.list[q].g > 3) { at = q; break }
      S.list.splice(at, 0, CASEBOARD)
      GROUP_NAMES[3] = 'Cases'
    }
    var groups = GROUPS.map(function (_, gi) { return S.list.filter(function (m) { return m.g === gi }) }).filter(function (g) { return g.length })
    if (!groups.length) return
    var slots = 0; groups.forEach(function (g) { slots += g.length + 1 })
    var step = 360 / slots, a = -(groups[0].length - 1) / 2 * step, idx = 0
    groups.forEach(function (g) {
      var first = a
      g.forEach(function (m) {
        m.ang = (a + 360) % 360; m.i = idx++
        var p = pt(R, a), l = pt(282, a), s = Math.sin(rad(a)), c = Math.cos(rad(a))
        var b = document.createElement('button')
        b.type = 'button'; b.className = 'pe-node' + (m.k === 'hvc' ? ' dash-mod mod-hvc' : '')
        b.setAttribute('aria-label', m.n); b.setAttribute('data-k', m.k)
        b.style.left = (p[0] - 22).toFixed(1) + 'px'; b.style.top = (p[1] - 22).toFixed(1) + 'px'
        b.style.animationDelay = (m.i * 40) + 'ms'
        // Attributes the portal tour (onboarding) looks for
        if (m.panel && m.k !== 'penal') b.setAttribute('onclick', "PortalEye.go('" + m.panel + "')")
        else b.addEventListener('click', function () { go(m.k) })
        if (m.k === 'penal') b.setAttribute('data-penal', '')
        if (m.href) b.setAttribute('href', m.href)
        b.innerHTML = svgIcon(m.k)
        b.addEventListener('mouseenter', function () { if (S.phase === 'dash') { S.lastMove = Date.now(); select(m.i) } })
        b.addEventListener('focus', function () { if (S.phase === 'dash') select(m.i, true) })
        nodes.appendChild(b); m.el = b
        var lb = document.createElement('span')
        lb.className = 'pe-lbl'; lb.textContent = m.n
        lb.style.left = l[0].toFixed(1) + 'px'; lb.style.top = l[1].toFixed(1) + 'px'
        lb.style.transform = Math.abs(s) < 0.25 ? (c > 0 ? 'translate(-50%,-100%)' : 'translate(-50%,0)') : (s > 0 ? 'translate(0,-50%)' : 'translate(-100%,-50%)')
        labels.appendChild(lb); m.lb = lb
        var lt = document.createElement('button')
        lt.type = 'button'; lt.textContent = m.n
        lt.addEventListener('click', function () { go(m.k) })
        list.appendChild(lt)
        a += step
      })
      var last = a - step, a1 = first - step / 2 + 3, a2 = last + step / 2 - 3, p1 = pt(256, a1), p2 = pt(256, a2), gm = pt(256, last + step)
      var gi = g[0].g
      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      path.setAttribute('d', 'M' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + ' A256 256 0 ' + (a2 - a1 > 180 ? 1 : 0) + ' 1 ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1))
      path.setAttribute('fill', 'none'); path.setAttribute('stroke', '#C9A84C'); path.setAttribute('stroke-linecap', 'round')
      path.setAttribute('data-g', gi)
      arcs.appendChild(path)
      var d = document.createElement('button')
      d.type = 'button'; d.className = 'pe-sec'; d.id = 'pe-sec-' + gi
      d.setAttribute('data-tip', GROUP_NAMES[gi].toUpperCase()); d.setAttribute('aria-label', GROUP_NAMES[gi])
      d.style.left = gm[0].toFixed(1) + 'px'; d.style.top = gm[1].toFixed(1) + 'px'
      d.innerHTML = '<i></i>'
      d.addEventListener('click', function () { S.lastMove = Date.now(); S.sector = S.sector === gi ? -1 : gi; paint() })
      nodes.appendChild(d)
      a += step
    })
    paint()
  }

  function matches (m) {
    if (S.sector >= 0 && m.g !== S.sector) return false
    var q = S.q.trim().toLowerCase()
    return !q || (m.n + ' ' + (m.d || '') + ' ' + (m.words || '') + ' ' + GROUP_NAMES[m.g]).toLowerCase().indexOf(q) >= 0
  }
  function visible () { return S.list.filter(matches) }

  // ── Selection + pupil ──────────────────────────────────────
  function paint () {
    var sel = S.sel >= 0 ? S.list[S.sel] : null
    var activeG = sel ? sel.g : S.sector
    S.list.forEach(function (m) {
      var hit = matches(m), on = sel === m
      m.el.classList.toggle('sel', on); m.el.classList.toggle('dim', !hit)
      m.lb.classList.toggle('show', m.g === activeG && hit); m.lb.classList.toggle('on', on)
    })
    document.querySelectorAll('#pe-arcs path').forEach(function (p) {
      var act = +p.getAttribute('data-g') === activeG
      p.setAttribute('stroke-width', act ? 2 : 1); p.setAttribute('opacity', act ? 0.55 : 0.16)
    })
    document.querySelectorAll('.pe-sec').forEach(function (d) { d.classList.toggle('act', d.id === 'pe-sec-' + activeG) })
    if (S.phase === 'dash' && !S.welcome) showPupil(sel ? 'module' : 'board', sel)
    look(S.px, S.py)
  }
  function showPupil (which, m) {
    ;['pe-pv-welcome', 'pe-pv-module', 'pe-pv-board', 'pe-pv-idle'].forEach(function (id) { $(id).classList.remove('on') })
    if (which === 'board' && !S.home) which = 'idle'      // 'board' = the user's home module in the pupil
    if (which === 'module' && m) { $('pe-pm-name').textContent = m.n; $('pe-pm-desc').textContent = m.d || '' }
    if (which === 'board') $('pe-home-name').textContent = S.home.n
    $('pe-pv-' + which).classList.add('on')
    $('pe-pupil').classList.toggle('board', which === 'board')
    $('pe-pupil').setAttribute('aria-label', which === 'module' && m ? 'Open ' + m.n : (which === 'board' ? 'Open ' + S.home.n : 'NEXUS'))
  }
  function select (i, quiet) {
    if (i === S.sel) return
    S.sel = i; paint()
    if (i >= 0 && !quiet) beep(1400)
  }
  function look (px, py) {
    S.px = px; S.py = py
    var dil = S.sel >= 0 && S.phase === 'dash' ? 1.06 : 1        // the pupil widens a little when it focuses on a module
    $('pe-pupil').style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px) scale(' + dil + ')'
    $('pe-glint').style.transform = 'translate(' + (-px * 1.3).toFixed(1) + 'px,' + (-py * 1.3).toFixed(1) + 'px)'
    $('pe-fibers').style.transform = 'translate(' + (px * 0.4).toFixed(1) + 'px,' + (py * 0.4).toFixed(1) + 'px)'
  }

  function tourRunning () {
    var b = $('ob-backdrop'), c = $('ob-confirm')
    return (b && b.classList.contains('ob-active')) || (c && c.classList.contains('ob-active'))
  }

  var bgRaf = 0
  function moveBg (e) {                  // the city drifts a little with the mouse (depth)
    if (bgRaf || reduced()) return
    bgRaf = requestAnimationFrame(function () {
      bgRaf = 0
      var nx = e.clientX / window.innerWidth - 0.5, ny = e.clientY / window.innerHeight - 0.5
      var bg = $('pe-bg'); if (bg) bg.style.transform = 'translate(' + (-nx * 26).toFixed(1) + 'px,' + (-ny * 16).toFixed(1) + 'px)'
    })
  }
  function onMouseMove (e) {
    S.idleAt = Date.now()
    moveBg(e)
    if (S.phase !== 'dash') return
    S.lastMove = Date.now()
    var r = $('pe-stage').getBoundingClientRect(); if (!r.width) return
    var k = r.width / 1200
    var dx = (e.clientX - r.left) / k - CX, dy = (e.clientY - r.top) / k - CY
    var dist = Math.sqrt(dx * dx + dy * dy) || 1, pull = Math.min(14, dist / 30)
    look(dx / dist * pull, dy / dist * pull)
    if (tourRunning() || S.welcome) return
    if (dist < 135 || dist > 420) { if (S.sel !== -1) { S.sel = -1; paint() } return }
    if (dist > 150 && dist < 330) {
      var a = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360, best = -1, bd = 999
      S.list.forEach(function (m) { if (!matches(m)) return; var d = Math.abs(((m.ang - a) % 360 + 540) % 360 - 180); if (d < bd) { bd = d; best = m.i } })
      select(best)
    }
  }

  // The eye looks around by itself when the mouse is still
  function scanTick () {
    if (S.phase !== 'dash' || S.welcome || document.hidden || tourRunning() || !$('pe-search-box').classList.contains('pe-hidden') || reduced()) return
    if (Date.now() - S.lastMove < 4000) return
    var v = visible(); if (!v.length) return
    var pos = v.indexOf(S.list[S.sel])
    if (pos === v.length - 1) { S.sel = -1; look(0, 0); paint(); return }
    var m = v[pos + 1]
    look(Math.sin(rad(m.ang)) * 14, -Math.cos(rad(m.ang)) * 14)
    select(m.i, true)
  }
  function idleBlink () {
    setTimeout(function () {
      if (S.phase === 'dash' && S.lid > 0.98 && !document.hidden) lidTo([[0, 1], [110, 0], [150, 0], [330, 1]])
      idleBlink()
    }, 6000 + Math.random() * 4000)
  }

  // ── Opening a module ───────────────────────────────────────
  function flash (name, ms) {
    var f = $('pe-flash')
    f.querySelector('.b').textContent = name
    f.classList.remove('on'); void f.offsetWidth; f.classList.add('on')
    setTimeout(function () { f.classList.remove('on') }, ms || 1300)
  }
  function find (k) {
    if (k === 'caseboard') return CASEBOARD
    for (var i = 0; i < MODS.length; i++) if (MODS[i].k === k || MODS[i].panel === k) return MODS[i]
    return null
  }
  // ── Diving into the pupil ──────────────────────────────────
  // The pupil grows until it fills the screen, the eye zooms past the edges,
  // and the module name becomes the loading screen.
  var Z = { anims: [] }
  function zoomEls () { return { z: $('pe-zoom'), c: $('pe-zc'), t: $('pe-zt'), sub: $('pe-zs'), bar: $('pe-zb'), root: $('pe-root') } }
  function clearZoomAnims () { Z.anims.forEach(function (a) { try { a.cancel() } catch (e) {} }); Z.anims = [] }
  function pupilGeo () {
    var r = $('pe-pupil').getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2, d = Math.max(40, r.width)
    var far = Math.max(Math.hypot(cx, cy), Math.hypot(W - cx, cy), Math.hypot(cx, H - cy), Math.hypot(W - cx, H - cy))
    return { cx: cx, cy: cy, d: d, big: (far * 2) / d + 0.15, dx: cx - W / 2, dy: cy - H / 2 }
  }
  function placeCircle (e, g) {
    e.c.style.left = (g.cx - g.d / 2) + 'px'; e.c.style.top = (g.cy - g.d / 2) + 'px'
    e.c.style.width = g.d + 'px'; e.c.style.height = g.d + 'px'
  }
  var EASE = 'cubic-bezier(.7,0,.25,1)'
  function zoomIn (title, then) {
    var e = zoomEls(), g = pupilGeo(), fast = reduced()
    clearZoomAnims()
    placeCircle(e, g)
    e.t.textContent = title
    e.sub.classList.remove('on'); e.bar.classList.remove('on')
    e.z.classList.add('on'); body.classList.add('pe-zooming')
    if (fast) {
      Z.anims.push(e.z.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: 'forwards' }))
      e.c.style.transform = 'scale(' + g.big + ')'
      e.sub.classList.add('on')
      setTimeout(then, 250); return
    }
    e.c.style.transform = ''
    var tStart = 'translate(' + g.dx.toFixed(1) + 'px,' + g.dy.toFixed(1) + 'px) scale(0.42)'
    e.root.style.transformOrigin = g.cx + 'px ' + g.cy + 'px'
    Z.anims.push(e.c.animate([{ transform: 'scale(1)' }, { transform: 'scale(' + g.big.toFixed(3) + ')' }], { duration: 760, easing: EASE, fill: 'forwards' }))
    Z.anims.push(e.root.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(3.4)', opacity: 0 }], { duration: 760, easing: EASE, fill: 'forwards' }))
    Z.anims.push(e.t.animate([{ transform: tStart, opacity: 0.85 }, { transform: 'translate(0,0) scale(1)', opacity: 1 }], { duration: 820, easing: EASE, fill: 'forwards' }))
    setTimeout(function () { e.sub.classList.add('on'); e.bar.classList.add('on') }, 640)
    setTimeout(then, 1320)
  }
  function zoomEnd () {          // the module is showing → the loading screen fades away
    var e = zoomEls()
    var a = e.z.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced() ? 150 : 420, easing: 'ease', fill: 'forwards' })
    a.onfinish = function () { e.z.classList.remove('on'); clearZoomAnims(); a.cancel(); body.classList.remove('pe-zooming') }
  }
  function afterZoom () { Z.running = false; var f = Z.after; Z.after = null; if (f) f() }
  function zoomOut (title, before) {  // back from a module: the screen shrinks back into the pupil
    var e = zoomEls(), fast = reduced()
    Z.running = true
    clearZoomAnims()
    e.t.textContent = title || ''
    e.sub.classList.remove('on'); e.bar.classList.remove('on')
    e.z.classList.add('on'); body.classList.add('pe-zooming')
    var already = e.z.classList.contains('on') && body.classList.contains('pe-zooming')
    e.c.style.transform = 'scale(60)'
    if (!already) Z.anims.push(e.z.animate([{ opacity: 0 }, { opacity: 1 }], { duration: fast ? 120 : 220, easing: 'ease', fill: 'forwards' }))
    setTimeout(function () {
      before()                                          // the eye is behind the black screen again
      var g = pupilGeo()
      placeCircle(e, g)
      e.c.style.transform = ''
      if (fast) { zoomEnd(); afterZoom(); return }
      e.root.style.transformOrigin = g.cx + 'px ' + g.cy + 'px'
      var tEnd = 'translate(' + g.dx.toFixed(1) + 'px,' + g.dy.toFixed(1) + 'px) scale(0.42)'
      Z.anims.push(e.c.animate([{ transform: 'scale(' + g.big.toFixed(3) + ')' }, { transform: 'scale(1)' }], { duration: 720, easing: EASE, fill: 'forwards' }))
      var ra = e.root.animate([{ transform: 'scale(3.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 720, easing: EASE, fill: 'forwards' })
      Z.anims.push(ra)
      Z.anims.push(e.t.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: tEnd, opacity: 0 }], { duration: 700, easing: EASE, fill: 'forwards' }))
      ra.onfinish = function () {
        var f = e.z.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' })
        f.onfinish = function () { e.z.classList.remove('on'); clearZoomAnims(); f.cancel(); body.classList.remove('pe-zooming'); afterZoom() }
      }
    }, already ? 30 : (fast ? 130 : 240))
  }
  // Coming back with the browser's Back button after opening another page
  window.addEventListener('pageshow', function (ev) {
    if (!ev.persisted) return
    var e = zoomEls(); clearZoomAnims(); e.z.classList.remove('on'); body.classList.remove('pe-zooming')
    if (S.phase === 'dash') { drawLid(1); S.sel = -1; look(0, 0); paint() }
  })

  function go (k) {
    var m = find(k)
    if (!m || S.phase !== 'dash' || S.welcome || body.classList.contains('pe-zooming')) return
    if (m === CASEBOARD && !S.boardOk) return
    if (m !== CASEBOARD && !canSee(m)) return
    beep(480)
    if (m.panel === 'penal') {               // opens the Executive RP Codex in a new tab — just a blink
      lidTo([[0, S.lid], [110, 0], [150, 0], [330, 1]])
      if (typeof showPanel === 'function') showPanel('penal')
      return
    }
    S.sel = S.list.indexOf(m) >= 0 ? m.i : -1
    paint()                                  // the pupil shows the module's name before diving in
    beep(220, 0.5)
    zoomIn(m.n, function () {
      if (m.href) {
        try {
          sessionStorage.setItem('cib_loading_title', m.n)   // the next page's loading screen keeps the same name
          sessionStorage.setItem('pe_back', JSON.stringify({ t: m.n, at: Date.now() }))   // coming back → zoom out of it
        } catch (e) {}
        window.location.href = m.href
        return
      }
      if (typeof showPanelByName === 'function') showPanelByName(m.panel)
      var act = document.querySelector('.nx-panel.panel-active')
      if (act && act.id !== 'panel-dashboard') { setPhase('panel'); zoomEnd(); return }
      zoomOut(m.n, function () {})          // no access → back out to the eye
    })
  }
  function backToEye () {
    if (S.phase === 'panel') {
      var t = ($('panelTitle') && $('panelTitle').textContent) || ''
      zoomOut(t, function () {
        if (typeof showPanel === 'function') showPanel('dashboard')
        setPhase('dash'); drawLid(1); S.sel = -1; look(0, 0); paint()
        S.lastMove = Date.now()
      })
    } else if (S.phase === 'dash') {
      openSearch()
    }
  }

  // ── Search ─────────────────────────────────────────────────
  function openSearch () {
    $('pe-search-btn').classList.add('pe-hidden'); $('pe-search-box').classList.remove('pe-hidden')
    var q = $('pe-q'); q.value = S.q; setTimeout(function () { q.focus() }, 30)
  }
  function closeSearch (clear) {
    if (clear) { S.q = ''; $('pe-q').value = ''; paint() }
    if (S.q) return
    $('pe-search-box').classList.add('pe-hidden'); $('pe-search-btn').classList.remove('pe-hidden')
  }

  // ── Login form (same checks as the old login page) ─────────
  var LOCK_KEY = 'loginLockUntil', MAX_ATTEMPTS = 5, LOCK_MS = 5 * 60 * 1000
  async function sha256 (message) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(message))
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0') }).join('')
  }
  function safeNextUrl () {
    try {
      var n = new URLSearchParams(window.location.search).get('next')
      if (!n) return null
      if (!/^\/[A-Za-z0-9\-_\/.]*(\?[A-Za-z0-9=&\-_.%]*)?$/.test(n)) return null
      if (n.indexOf('//') === 0 || /Page_Login|portal(\.html)?$|nexus(\.html)?$/i.test(n)) return null
      return n
    } catch (e) { return null }
  }
  function loginError (msg) {
    var e = $('pe-err'); e.textContent = msg; e.classList.remove('pe-hidden')
    $('pe-ok').classList.add('pe-hidden')
    beep(180, 0.15)
    setLidColour(true)
    var st = $('pe-stage'); st.classList.remove('pe-shake'); void st.offsetWidth; st.classList.add('pe-shake')
    ;['pe-in-name', 'pe-in-pass'].forEach(function (id) { $(id).classList.add('bad') })
    setTimeout(function () {
      setLidColour(false)
      ;['pe-in-name', 'pe-in-pass'].forEach(function (id) { $(id).classList.remove('bad') })
    }, 900)
  }
  function setLoading (on) {
    var b = $('pe-go'); b.disabled = on; b.textContent = on ? 'Verifying…' : 'Access Portal'
    body.classList.toggle('pe-boot-glow', on)
  }
  function showAttempts () {
    var el = $('pe-attempts')
    if (S.tries > 0 && S.tries < MAX_ATTEMPTS) { el.textContent = (MAX_ATTEMPTS - S.tries) + ' attempt(s) left'; el.classList.remove('pe-hidden') }
    else el.classList.add('pe-hidden')
  }
  async function submitLogin () {
    if (S.phase !== 'login') return
    $('pe-err').classList.add('pe-hidden')
    var lockUntil = parseInt(sessionStorage.getItem(LOCK_KEY) || '0', 10)
    if (Date.now() < lockUntil) { loginError('Account locked. Try again in ' + Math.ceil((lockUntil - Date.now()) / 60000) + ' minute(s).'); return }
    var badge = $('pe-in-name').value.trim(), password = $('pe-in-pass').value
    if (!badge || !password) { loginError('Enter your name and password.'); return }
    setLoading(true)
    try {
      var hash = await sha256(password)
      var res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ badge: badge, password: hash }) })
      var result = await res.json()
      if (res.ok && result.success) {
        S.tries = 0; sessionStorage.removeItem(LOCK_KEY)
        sessionStorage.setItem('cib_auth', 'true')
        sessionStorage.setItem('cib_token', result.token)
        sessionStorage.setItem('cib_badge', result.user.badge)
        sessionStorage.setItem('cib_name', result.user.name)
        sessionStorage.setItem('cib_rank', result.user.rank)
        sessionStorage.setItem('cib_division', result.user.division)
        sessionStorage.setItem('cib_classification', result.user.classification || '')
        sessionStorage.setItem('cib_expires', result.expiresAt)
        setLoading(false)
        if (result.user.mustChangePassword) { showReset(result.token, result.user.badge); return }
        if (window.CIBSession) CIBSession.persist()
        $('pe-in-pass').value = ''
        var next = safeNextUrl()
        if (next) { setPhase('boot'); setTimeout(function () { window.location.href = next }, 500); return }
        S.greet = true
        startBoot()
      } else {
        S.tries++
        setLoading(false)
        showAttempts()
        $('pe-in-pass').value = ''
        if (S.tries >= MAX_ATTEMPTS) {
          sessionStorage.setItem(LOCK_KEY, String(Date.now() + LOCK_MS))
          loginError('Too many failed attempts. Try again in 5 minutes.')
        } else {
          loginError((result.error || 'Invalid credentials') + '. ' + (MAX_ATTEMPTS - S.tries) + ' attempt(s) remaining.')
        }
      }
    } catch (err) {
      setLoading(false)
      loginError('Connection error. Check your network and try again.')
    }
  }

  // First login: the account must set its own password
  function showReset (token, badge) {
    S.resetToken = token; S.resetBadge = badge
    $('pe-login-box').classList.add('pe-hidden'); $('pe-reset-box').classList.remove('pe-hidden')
    ;['pe-r-old', 'pe-r-new', 'pe-r-ver'].forEach(function (id) { $(id).value = '' })
    strength(''); $('pe-r-err').classList.add('pe-hidden')
    setTimeout(function () { $('pe-r-old').focus() }, 50)
  }
  function strength (pw) {
    var fill = $('pe-str-fill'), label = $('pe-str-txt')
    if (!pw) { fill.style.width = '0%'; label.textContent = ''; return }
    var sc = 0
    if (pw.length >= 8) sc++
    if (pw.length >= 12) sc++
    if (/[A-Z]/.test(pw)) sc++
    if (/[0-9]/.test(pw)) sc++
    if (/[^A-Za-z0-9]/.test(pw)) sc++
    var map = [['20%', '#B5443A', 'VERY WEAK'], ['40%', '#C8763A', 'WEAK'], ['60%', '#B89B55', 'FAIR'], ['80%', '#6E9A6A', 'STRONG'], ['100%', '#5FA59A', 'VERY STRONG']][Math.min(sc, 4)]
    fill.style.width = map[0]; fill.style.background = map[1]; label.textContent = map[2]; label.style.color = map[1]
  }
  function resetError (msg) { var e = $('pe-r-err'); e.textContent = msg; e.classList.remove('pe-hidden') }
  async function saveReset () {
    var oldPw = $('pe-r-old').value.trim(), newPw = $('pe-r-new').value, ver = $('pe-r-ver').value, btn = $('pe-r-go')
    $('pe-r-err').classList.add('pe-hidden')
    if (!oldPw) return resetError('Current password is required.')
    if (!newPw) return resetError('New password is required.')
    if (newPw.length < 8) return resetError('New password must be at least 8 characters.')
    if (newPw !== ver) return resetError('Passwords do not match.')
    if (oldPw === newPw) return resetError('New password must differ from the current password.')
    btn.disabled = true; btn.textContent = 'Saving…'
    try {
      var hashes = await Promise.all([sha256(oldPw), sha256(newPw)])
      var res = await fetch('/api/login?action=change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.resetToken },
        body: JSON.stringify({ badge: S.resetBadge, oldPassword: hashes[0], newPassword: hashes[1] })
      })
      var data = await res.json()
      btn.disabled = false; btn.textContent = 'Save New Password'
      if (!res.ok) return resetError(data.error || 'Unknown error.')
      sessionStorage.clear()
      try { localStorage.removeItem('cib_persist') } catch (e) {}
      $('pe-reset-box').classList.add('pe-hidden'); $('pe-login-box').classList.remove('pe-hidden')
      $('pe-in-name').value = S.resetBadge || ''; $('pe-in-pass').value = ''
      var ok = $('pe-ok'); ok.textContent = 'Password updated. Log in again with your new password.'; ok.classList.remove('pe-hidden')
      S.resetToken = null; S.resetBadge = null
      setTimeout(function () { $('pe-in-pass').focus() }, 50)
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Save New Password'
      resetError('Network error. Please try again.')
    }
  }

  // ── Visitor data (shown only; the IP lookup is the only request) ──
  function setText (id, v) { var el = $(id); if (el) el.textContent = v }
  function fillDevice () {
    var ua = navigator.userAgent || ''
    var br = /Edg\//.test(ua) ? 'Microsoft Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Unknown browser'
    var os = /Windows NT/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown'
    setText('info-browser', br); setText('info-os', os)
    setText('info-screen', screen.width + ' × ' + screen.height + ' @ ' + (window.devicePixelRatio || 1) + 'x')
    setText('info-cores', navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : 'Not reported')
    setText('info-lang', (navigator.languages && navigator.languages.length ? navigator.languages.join(', ') : navigator.language) || 'Not reported')
    var tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone } catch (e) {}
    setText('info-tz', tz || 'Not reported')
    var c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = 'SES-'
    for (var i = 0; i < 12; i++) { if (i === 4 || i === 8) r += '-'; r += c[Math.floor(Math.random() * c.length)] }
    setText('surv-session-ref', r)
  }
  function fetchGeo () {
    var apis = [
      { url: 'https://ipwho.is/', parse: function (d) { return { ok: !!d.success, ip: d.ip, region: d.region, isp: d.connection && (d.connection.isp || d.connection.org) } } },
      { url: 'https://freeipapi.com/api/json', parse: function (d) { return { ok: true, ip: d.ipAddress, region: d.regionName, isp: null } } }
    ]
    var i = 0
    function next () {
      if (i >= apis.length) { ['surv-ip', 'surv-region', 'surv-isp'].forEach(function (id) { setText(id, 'Unavailable') }); return }
      var api = apis[i++]
      fetch(api.url).then(function (r) { return r.json() }).then(function (raw) {
        var d = api.parse(raw)
        if (!d.ok) return next()
        setText('surv-ip', d.ip || 'Unavailable'); setText('surv-region', d.region || 'Unavailable'); setText('surv-isp', d.isp || 'Unavailable')
      }).catch(next)
    }
    next()
  }
  function toggleCorner (btn) {
    var c = btn.closest('.pe-corner'), open = !c.classList.contains('open')
    document.querySelectorAll('.pe-corner').forEach(function (x) { x.classList.remove('open'); x.querySelector('.pe-tab').setAttribute('aria-expanded', 'false') })
    if (open) { c.classList.add('open'); btn.setAttribute('aria-expanded', 'true') }
  }

  // ── Boot: check the login with the server, then open the eye ──
  function startBoot () {
    setPhase('boot')
    if (typeof window.nxBoot === 'function') window.nxBoot()
  }

  function greetingWord () {
    var h = new Date().getHours()
    return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  }

  var OPEN_MS = 2600
  function ready (session, verify) {
    S.boardOk = canSee(CASEBOARD)
    // What the pupil shows when nobody points at a module:
    // MI (Medicolegal) users → Medicolegal Archive · can open the Case Board → Case Board · otherwise → NEXUS
    var medico = MODS.filter(function (m) { return m.k === 'medicolegal' })[0]
    S.home = (verify && verify.is_mi === true && canSee(medico)) ? medico : (S.boardOk ? CASEBOARD : null)
    $('pe-greet-word').textContent = greetingWord()
    var who = [(session && session.rank) || '', (session && session.name) || ''].join(' ').trim() || 'Detective'
    $('pe-pw-who').textContent = who
    if (S.greet) {                       // "Good afternoon, Sergeant Scott Hawkes."
      S.greet = false
      var line = greetingWord() + ', ' + who + '.'
      setTimeout(function () { speakWelcome(line) }, reduced() ? 0 : 450)
    }
    if (S.returning) {                    // back from a module page: the eye already zoomed out — now the server
      S.returning = null                  // has confirmed the login, so the modules and the top bar can appear
      var show = function () {
        S.welcome = false
        buildRing(); setPhase('dash'); drawLid(1); S.sel = -1; paint()
        S.lastMove = Date.now(); S.idleAt = Date.now()
      }
      if (Z.running) Z.after = show; else show()
      return
    }
    setPhase('opening')
    S.welcome = true
    showPupil('welcome')
    S.sel = -1; look(0, 0)
    beep(660, 0.25)
    lidTo([[0, 0], [380, 0.42], [540, 0.3], [1100, 1]])
    setTimeout(function () {
      buildRing()
      setPhase('dash')
      showPupil('welcome')
    }, reduced() ? 0 : 1000)
    setTimeout(function () {
      S.welcome = false
      S.lastMove = Date.now(); S.idleAt = Date.now()
      if (S.phase === 'dash') paint()
    }, reduced() ? 300 : OPEN_MS)
  }

  function logout () {
    if (S.phase === 'closing') return
    beep(300, 0.2)
    if (S.phase === 'panel') { setPhase('dash'); drawLid(1) }
    setPhase('closing')
    closeSearch(true)
    lidTo([[0, S.lid], [520, 0]])
    setTimeout(function () { PortalAuth.logout('/portal.html') }, reduced() ? 50 : 700)
  }

  // Countdown to the automatic logout (mirrors portal-auth.js: 2 h without activity)
  function tickTimer () {
    var left = Math.max(0, IDLE_MS - (Date.now() - S.idleAt)), s = Math.floor(left / 1000)
    setText('pe-timer-v', pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s % 3600 / 60)) + ':' + pad(s % 60))
    var n = new Date()
    setText('pe-lclock', pad(n.getHours()) + ':' + pad(n.getMinutes()) + ':' + pad(n.getSeconds()))
  }

  // ── Sound on/off (remembered on this computer) ─────────────
  function paintMute () {
    var b = $('pe-mute'); if (!b) return
    b.classList.toggle('off', !S.sound)
    b.setAttribute('aria-pressed', S.sound ? 'false' : 'true')
    b.setAttribute('data-tip', S.sound ? 'Sound on' : 'Sound off'); b.setAttribute('aria-label', S.sound ? 'Sound on — click to mute' : 'Sound off — click to turn on')
    $('pe-mute-on').style.display = S.sound ? '' : 'none'; $('pe-mute-off').style.display = S.sound ? 'none' : ''
  }
  function toggleSound () {
    S.sound = !S.sound
    try { localStorage.setItem('pe_sound', S.sound ? 'on' : 'off') } catch (e) {}
    if (!S.sound && speechOk()) { try { speechSynthesis.cancel() } catch (e) {} }
    paintMute(); if (S.sound) beep(1200)
  }

  // ── "What needs you" line under the greeting (from the Case Board numbers) ──
  function paintNeeds () {
    var el = $('pe-needs'); if (!el) return
    if (!S.boardOk || S.phase !== 'dash') { el.classList.add('pe-hidden'); return }
    function n (id) { var v = parseInt(($(id) || {}).textContent, 10); return isNaN(v) ? 0 : v }
    var o = n('cbfOverdue'), b = n('cbfBlocked'), u = n('cbfUnread'), parts = []
    if (o) parts.push('<span><i class="pe-dot" style="background:#C8763A"></i>' + o + ' overdue</span>')
    if (b) parts.push('<span><i class="pe-dot" style="background:#B5443A"></i>' + b + ' blocked</span>')
    if (u) parts.push('<span><i class="pe-dot" style="background:#C9A84C"></i>' + u + (u === 1 ? ' new update' : ' new updates') + '</span>')
    if (!parts.length) { el.classList.add('pe-hidden'); return }
    var html = parts.join('')
    if (el.innerHTML !== html) el.innerHTML = html
    el.classList.remove('pe-hidden')
  }

  // ── Day / night city picture ───────────────────────────────
  // Daytime (07:00–17:59) uses images/nexus-bg-day.jpg if that file exists; otherwise the night picture stays.
  function pickBackground () {
    var h = new Date().getHours(), bg = $('pe-bg'); if (!bg) return
    if (h >= 7 && h < 18) {
      var img = new Image()
      img.onload = function () { bg.style.backgroundImage = 'url(images/nexus-bg-day.jpg)' }
      img.src = 'images/nexus-bg-day.jpg'
    } else bg.style.backgroundImage = ''
  }

  // ── Start ──────────────────────────────────────────────────
  function init () {
    fit(); drawLid(0); setLidColour(false)
    paintMute(); pickBackground()
    setInterval(pickBackground, 10 * 60 * 1000)
    setInterval(paintNeeds, 1500)
    $('pe-mute').addEventListener('click', toggleSound)
    $('pe-needs').addEventListener('click', function () { go('caseboard') })
    // Caps Lock warning on the password field
    ;['keydown', 'keyup'].forEach(function (ev) {
      $('pe-in-pass').addEventListener(ev, function (e) {
        if (e.getModifierState) $('pe-caps').classList.toggle('pe-hidden', !e.getModifierState('CapsLock'))
      })
    })
    $('pe-in-pass').addEventListener('blur', function () { $('pe-caps').classList.add('pe-hidden') })
    window.addEventListener('resize', fit)
    document.addEventListener('mousemove', onMouseMove, { passive: true })
    ;['keydown', 'click', 'scroll'].forEach(function (ev) { document.addEventListener(ev, function () { S.idleAt = Date.now() }, { passive: true }) })
    setInterval(tickTimer, 1000); tickTimer()
    setInterval(scanTick, 2200)
    idleBlink()

    // Login form
    $('pe-go').addEventListener('click', submitLogin)
    ;['pe-in-name', 'pe-in-pass'].forEach(function (id) {
      $(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') submitLogin() })
      $(id).addEventListener('focus', function () { body.classList.add('pe-focus') })
      $(id).addEventListener('blur', function () { body.classList.remove('pe-focus') })
    })
    $('pe-peek').addEventListener('click', function () {
      var p = $('pe-in-pass'), show = p.type === 'password'
      p.type = show ? 'text' : 'password'; this.setAttribute('aria-label', show ? 'Hide password' : 'Show password')
    })
    $('pe-r-new').addEventListener('input', function () { strength(this.value) })
    $('pe-r-go').addEventListener('click', saveReset)
    ;['pe-r-old', 'pe-r-new', 'pe-r-ver'].forEach(function (id) { $(id).addEventListener('keydown', function (e) { if (e.key === 'Enter') saveReset() }) })
    document.querySelectorAll('.pe-tab').forEach(function (b) { b.addEventListener('click', function () { toggleCorner(b) }) })
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') document.querySelectorAll('.pe-corner').forEach(function (x) { x.classList.remove('open') })
    })

    // Dashboard
    $('pe-pupil').addEventListener('click', function () {
      if (S.phase !== 'dash') return
      var m = S.sel >= 0 ? S.list[S.sel] : (S.home || null)
      if (m) go(m.k)
    })
    $('pe-search-btn').addEventListener('click', openSearch)
    $('pe-q').addEventListener('input', function () {
      S.q = this.value; S.lastMove = Date.now()
      var v = visible(); if (S.q.trim() && v.length) S.sel = v[0].i
      paint()
    })
    $('pe-q').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && S.sel >= 0 && matches(S.list[S.sel])) go(S.list[S.sel].k)
      if (e.key === 'Escape') closeSearch(true)
    })
    $('pe-q').addEventListener('blur', function () { closeSearch(false) })
    $('pe-stage').addEventListener('keydown', function (e) {
      if (S.phase !== 'dash' || e.target.tagName === 'INPUT') return
      var v = visible(); if (!v.length) return
      var pos = v.indexOf(S.list[S.sel])
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); S.lastMove = Date.now(); var m1 = v[(pos + 1) % v.length]; select(m1.i); m1.el.focus() }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); S.lastMove = Date.now(); var m2 = v[(pos - 1 + v.length) % v.length]; select(m2.i); m2.el.focus() }
    })

    // Already logged in (stored login) → straight to the closed eye, then open it.
    // Otherwise → the login form.
    var s = window.PortalAuth ? PortalAuth.getSession() : null
    var stored = !!(s && s.token && !(s.expires && Date.now() > s.expires))
    if (stored) {
      var back = null
      try { back = JSON.parse(sessionStorage.getItem('pe_back') || 'null'); sessionStorage.removeItem('pe_back') } catch (e) {}
      if (back && back.t && Date.now() - (back.at || 0) < IDLE_MS) {
        S.returning = back.t
        Z.running = true                 // ready() waits for the zoom-out to finish
        var e = zoomEls()
        e.t.textContent = back.t; e.c.style.left = '0px'; e.c.style.top = '0px'; e.c.style.width = '40px'; e.c.style.height = '40px'
        e.c.style.transform = 'scale(200)'; e.sub.classList.remove('on'); e.bar.classList.remove('on')
        e.z.classList.add('on'); body.classList.add('pe-zooming')
        // Zoom out straight away (no waiting for the server): only the empty eye is shown;
        // the modules are added once the server has confirmed the login (see ready()).
        requestAnimationFrame(function () {
          zoomOut(back.t, function () { setPhase('opening'); drawLid(1); look(0, 0); showPupil('idle') })
        })
        if (typeof window.nxBoot === 'function') window.nxBoot()
      } else {
        startBoot()
      }
    } else {
      setPhase('login')
      fillDevice(); fetchGeo()
      // Logged out by the 2-hour idle timer → say so (and tidy the address)
      try {
        var qs = new URLSearchParams(window.location.search)
        if (qs.get('out') === 'idle') {
          var ok = $('pe-ok'); ok.textContent = 'You were logged out after 2 hours without activity.'; ok.classList.remove('pe-hidden')
          qs.delete('out')
          var rest = qs.toString()
          history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash)
        }
      } catch (e) {}
      setTimeout(function () { var n = $('pe-in-name'); if (n && window.innerWidth > 760) n.focus() }, 600)
    }
  }

  window.PortalEye = {
    go: go,
    backToEye: backToEye,
    logout: logout,
    ready: ready,
    openDelay: function () { return OPEN_MS + 600 },
    toggleSound: function () { toggleSound(); return S.sound }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()
})()
