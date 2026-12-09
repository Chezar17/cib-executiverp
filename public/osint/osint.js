// ============================================================
//  OSINT · City Map  (/osint)
//  Anyone can look (when the Super Admin has it set to Public).
//  CIB (OSINT access "Contribute" or "Manage") can add, edit and remove places.
//  Pins live on the Sketchfab 3D model through its official Viewer API.
//  Server side: api/_lib/osint.js  (/api/reports?osint=…)
// ============================================================
(function () {
  'use strict'

  var MODEL_UID = '61cc46fc244245dfa288d17643712949'
  var MAX_PINS = 300            // more than this gets slow
  var $ = function (id) { return document.getElementById(id) }

  var ICONS = {
    pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    gang: 'M12 3l8 4v5c0 5-3.5 8-8 9-4.5-1-8-4-8-9V7z M9 10l6 6 M15 10l-6 6',
    restaurant: 'M7 3v8 M5 3v5a2 2 0 0 0 4 0V3 M7 11v10 M16 3c-2 1-3 4-3 7h3v11 M16 3v18',
    gas: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16 M3 21h12 M7 8h4 M14 10h2a2 2 0 0 1 2 2v4a1.5 1.5 0 0 0 3 0V8l-3-3',
    store: 'M4 9l1.5-5h13L20 9 M4 9h16v1a3 3 0 0 1-5.3 2 3 3 0 0 1-5.4 0A3 3 0 0 1 4 10z M5 12v9h14v-9 M10 21v-5h4v5',
    clothing: 'M9 3l3 2 3-2 5 3-2 4-2-1v12H8V9l-2 1-2-4z',
    bar: 'M5 4h14l-7 8z M12 12v8 M8 20h8',
    hospital: 'M4 8h16v13H4z M9 8V4h6v4 M12 11v6 M9 14h6',
    police: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z M12 9l1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5L11 11z',
    mechanic: 'M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.5 2.5-2.5-.5-.5-2.5z',
    bank: 'M3 9l9-5 9 5 M5 10v8 M9.5 10v8 M14.5 10v8 M19 10v8 M3 20h18',
    house: 'M4 11l8-7 8 7 M6 9.5V20h12V9.5 M10 20v-6h4v6',
    car: 'M5 16V12l2-5h10l2 5v4 M3 16h18v3H3z M7 19v2 M17 19v2 M7 12h10',
    weapon: 'M3 12h12l2-3h4v4h-4 M7 12v5h3l1-5',
    drug: 'M10.5 20.5a5 5 0 0 1-7-7l6-6a5 5 0 0 1 7 7z M7 10l7 7',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z'
  }
  var THREATS = ['critical', 'high', 'medium', 'low']

  var S = {
    token: '', cfg: null, cats: [], places: [], gangs: [], unpinned: [],
    filters: { q: '', cats: new Set(), area: '', vis: '' },
    sel: null, editing: null, picking: false, api: null, ready: false,
    pins: [], lb: { list: [], i: 0 }
  }

  // ── Small helpers ─────────────────────────────────────────
  function esc (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }
  function icon (k) { return '<svg viewBox="0 0 24 24"><path d="' + (ICONS[k] || ICONS.pin) + '"/></svg>' }
  function cat (id) { return S.cats.find(function (c) { return String(c.id) === String(id) }) || { name: 'Other', icon: 'pin', color: '#C9A84C' } }
  function gang (id) { return S.gangs.find(function (g) { return String(g.id) === String(id) }) || null }
  function place (id) { return S.places.find(function (p) { return String(p.id) === String(id) }) || null }
  function canEdit () { return !!(S.cfg && S.cfg.canEdit) }
  function canManage () { return !!(S.cfg && S.cfg.canManage) }
  function canChange (p) { return canManage() || (canEdit() && S.cfg.badge && p.created_by === S.cfg.badge) || (canEdit() && !S.cfg.badge) }
  function when (iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) }
  var toastT
  function toast (msg, bad) { var t = $('os-toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show') }, bad ? 4200 : 2600) }

  // ── Login (read the NEXUS login if there is one; never forces it) ──
  function readToken () {
    try {
      var t = sessionStorage.getItem('cib_token'), ex = parseInt(sessionStorage.getItem('cib_expires'), 10)
      if (t && (!ex || Date.now() < ex)) return t
      var raw = localStorage.getItem('cib_persist')
      if (raw) {
        var d = JSON.parse(raw), e2 = parseInt(d.cib_expires, 10)
        if (d.cib_token && e2 && Date.now() < e2) {
          Object.keys(d).forEach(function (k) { sessionStorage.setItem(k, d[k]) })
          return d.cib_token
        }
      }
    } catch (e) {}
    return ''
  }
  function badge () { try { return sessionStorage.getItem('cib_badge') || '' } catch (e) { return '' } }

  function api (method, action, opts) {
    opts = opts || {}
    var url = '/api/reports?osint=' + encodeURIComponent(action) + (opts.query || '')
    var h = { 'Content-Type': 'application/json' }
    if (S.token) h['x-session-token'] = S.token
    return fetch(url, { method: method, headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return {} }).then(function (d) {
          if (!r.ok) { var e = new Error(d.error || 'Something went wrong.'); e.code = d.code; e.status = r.status; throw e }
          return d
        })
      })
  }

  // ── Start ─────────────────────────────────────────────────
  function start () {
    try { var lt = sessionStorage.getItem('cib_loading_title'); if (lt) { $('os-ld-title').textContent = lt; sessionStorage.removeItem('cib_loading_title') } } catch (e) {}
    S.token = readToken()
    S.cfgReady = api('GET', 'config').then(function (cfg) {
      S.cfg = cfg; cfg.badge = badge()
      $('os-login').classList.toggle('os-hidden', cfg.loggedIn)
      $('os-back').classList.toggle('os-hidden', !cfg.loggedIn)
      $('os-edit-actions').classList.toggle('os-hidden', !cfg.canEdit)
      $('os-cats-btn').classList.toggle('os-hidden', !cfg.canManage)
      $('os-vis').classList.toggle('os-hidden', !cfg.seesRestricted)
      setWater(cfg.water)
      if (cfg.superAdmin) {
        $('os-set-btn').classList.remove('os-hidden')
        $('os-water').value = cfg.water || WATER
        $('os-public').classList.remove('os-hidden')
        $('os-public-box').checked = !!cfg.public
        paintPublic()
      }
      return load()
    }).catch(function (e) { lock(e.message || 'The city map is not available right now.') })
    startMap()
    bind()
  }

  function load () {
    return api('GET', 'list').then(function (d) {
      S.cats = d.categories || []; S.places = d.places || []; S.gangs = d.gangs || []; S.unpinned = d.unpinned || []
      $('os-locked').classList.add('os-hidden')
      paintChips(); paintAreas(); paintList(); syncPins()
      if (!S.dataDone) { S.dataDone = true; maybeReveal() }
      var want = new URLSearchParams(location.search).get('place')
      if (want && place(want) && !S.sel) openCard(want, true)
    }).catch(function (e) {
      if (e.code === 'LOGIN_REQUIRED') return lock('The city map is open to staff only right now. Please log in to see it.')
      lock(e.message)
    })
  }
  function lock (msg) { $('os-locked-text').textContent = msg; $('os-locked').classList.remove('os-hidden'); document.body.classList.remove('os-loading') }

  // ── Filters + list ────────────────────────────────────────
  function matches (p) {
    var f = S.filters
    if (f.cats.size && !f.cats.has(String(p.category_id))) return false
    if (f.area && (p.area || '') !== f.area) return false
    if (f.vis && p.visibility !== f.vis) return false
    if (f.q) {
      var g = p.gang_id ? gang(p.gang_id) : null
      var hay = [p.name, p.area, p.description, cat(p.category_id).name, (p.tags || []).join(' '),
        (p.details || []).map(function (d) { return d.k + ' ' + d.v }).join(' '),
        g ? [g.sector, (g.known_members || []).join(' '), (g.known_og || []).join(' ')].join(' ') : ''].join(' ').toLowerCase()
      if (hay.indexOf(f.q) < 0) return false
    }
    return true
  }
  function shown () { return S.places.filter(matches) }

  function paintChips () {
    var counts = {}
    S.places.forEach(function (p) { counts[p.category_id] = (counts[p.category_id] || 0) + 1 })
    $('os-chips').innerHTML = S.cats.map(function (c) {
      var on = S.filters.cats.has(String(c.id))
      return '<button type="button" class="os-chip' + (on ? ' on' : '') + '" style="--c:' + esc(c.color) + '" data-cat="' + esc(c.id) + '">' +
        '<span class="os-ico" style="--c:' + esc(c.color) + ';width:18px;height:18px;border-radius:5px">' + icon(c.icon) + '</span>' +
        esc(c.name) + ' <small>' + (counts[c.id] || 0) + '</small></button>'
    }).join('')
  }
  function paintAreas () {
    var areas = Array.from(new Set(S.places.map(function (p) { return p.area }).filter(Boolean))).sort()
    var sel = $('os-area'), cur = S.filters.area
    sel.innerHTML = '<option value="">All areas</option>' + areas.map(function (a) { return '<option' + (a === cur ? ' selected' : '') + '>' + esc(a) + '</option>' }).join('')
    if (cur && areas.indexOf(cur) < 0) S.filters.area = ''
  }

  function itemHtml (p) {
    var c = cat(p.category_id)
    return '<button type="button" class="os-item' + (S.sel === String(p.id) ? ' sel' : '') + '" data-id="' + esc(p.id) + '">' +
      '<span class="os-ico" style="--c:' + esc(c.color) + '">' + icon(c.icon) + '</span>' +
      '<span class="os-item-t"><b>' + esc(p.name) + '</b><span>' + esc([p.area, c.name].filter(Boolean).join(' · ')) + '</span></span>' +
      (p.visibility === 'restricted' ? '<span class="os-lock" title="Restricted: only people with access see it">RESTR</span>' : '') + '</button>'
  }

  function paintList () {
    var list = shown(), html = ''
    $('os-count').textContent = list.length + (list.length === 1 ? ' place' : ' places')
    S.cats.forEach(function (c) {
      var items = list.filter(function (p) { return String(p.category_id) === String(c.id) })
      if (!items.length) return
      html += '<div class="os-group"><span>' + esc(c.name) + '</span><span>' + items.length + '</span></div>' + items.map(itemHtml).join('')
    })
    var orphans = list.filter(function (p) { return !S.cats.some(function (c) { return String(c.id) === String(p.category_id) }) })
    if (orphans.length) html += '<div class="os-group"><span>No category</span><span>' + orphans.length + '</span></div>' + orphans.map(itemHtml).join('')
    if (!list.length) html = '<div class="os-empty">' + (S.places.length ? 'Nothing matches these filters.' : (canEdit() ? 'No places yet. Use “+ Add place” to put the first one on the map.' : 'No places on the map yet.')) + '</div>'
    if (canEdit() && S.unpinned.length && !S.filters.q && !S.filters.area) {
      html += '<div class="os-group"><span>Gangs not on the map yet</span><span>' + S.unpinned.length + '</span></div>' +
        '<div class="os-note">These gang profiles came from the old Gang Intel page. Click one to pin it on the map.</div>' +
        S.unpinned.map(function (id) {
          var g = gang(id); if (!g) return ''
          return '<button type="button" class="os-item os-unpinned" data-gang="' + esc(g.id) + '"><span class="os-ico" style="--c:#B5443A">' + icon('gang') + '</span>' +
            '<span class="os-item-t"><b>' + esc(g.name) + '</b><span>' + esc([g.threat ? g.threat + ' threat' : '', g.sector].filter(Boolean).join(' · ')) + '</span></span><span class="os-lock" style="color:#6F7890">+ PIN</span></button>'
        }).join('')
    }
    $('os-list').innerHTML = html
  }

  function refresh () { paintChips(); paintList(); syncPins() }

  // ── Map (Sketchfab Viewer API) ────────────────────────────
  // Sketchfab's own numbered pins are not used: our pins are drawn on top of
  // the map and follow it (each frame we ask the viewer where each place is
  // on screen). The view starts from above and can't be tilted under the map.
  // This map model was made upside down (its satellite side faces "down").
  // When it loads we turn it over so its top faces the viewer's own top: then
  // Sketchfab's normal drag controls work the right way round.
  // Pins are still SAVED in the map's original position; F converts both ways.
  var TOP_SIDE = 1
  var VIEW_FRAME = 'turned-v1'         // saved starting views from before the turn are ignored
  var F = { T: null, Ti: null }        // 4x4 matrices (column order), stored → shown and back
  var UNDER = 2 * Math.PI / 180        // only if someone rolls below the map's edge…
  var BACK_TO = 6 * Math.PI / 180      // …ease them back just above it. Otherwise the camera stays where people leave it.
  var WATER = '#1E3540'                // deep sea colour around the city
  var M = { cam: null, start: null, side: TOP_SIDE, scale: 1, moving: false, busy: false, els: {} }

  function mapMsg (t, err) { var m = $('os-map-msg'); m.textContent = t || ''; m.classList.toggle('os-err', !!err); m.classList.toggle('os-hidden', !t) }

  // vector helpers
  function sub (a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
  function add (a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
  function mul (a, k) { return [a[0] * k, a[1] * k, a[2] * k] }
  function len (a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) }
  function dot (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
  // camera position at angle `tilt` above the map, keeping the direction it faces
  function eyeAt (target, from, dist, tilt, side) {
    var v = sub(from, target), h = Math.sqrt(v[0] * v[0] + v[1] * v[1])
    var dx = h > 1e-6 ? v[0] / h : 0, dy = h > 1e-6 ? v[1] / h : -1
    return [target[0] + dx * dist * Math.cos(tilt), target[1] + dy * dist * Math.cos(tilt), target[2] + side * dist * Math.sin(tilt)]
  }

  function apply (Mx, p) { return [Mx[0] * p[0] + Mx[4] * p[1] + Mx[8] * p[2] + Mx[12], Mx[1] * p[0] + Mx[5] * p[1] + Mx[9] * p[2] + Mx[13], Mx[2] * p[0] + Mx[6] * p[1] + Mx[10] * p[2] + Mx[14]] }
  function mmul (A, B) { var C = new Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) { var t = 0; for (var k = 0; k < 4; k++) t += A[k * 4 + r] * B[c * 4 + k]; C[c * 4 + r] = t } return C }
  function minv (m) { // inverse of a position/rotation/scale matrix
    var a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10]
    var A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C
    if (!det) return null
    var r = [A, (c * h - b * i), (b * f - c * e), B, (a * i - c * g), -(a * f - c * d), C, -(a * h - b * g), (a * e - b * d)].map(function (x) { return x / det })
    // r is row order [r00 r01 r02 r10 …]
    var out = [r[0], r[3], r[6], 0, r[1], r[4], r[7], 0, r[2], r[5], r[8], 0, 0, 0, 0, 1]
    var t = apply(out, [m[12], m[13], m[14]])
    out[12] = -t[0]; out[13] = -t[1]; out[14] = -t[2]
    return out
  }
  function toShown (p) { var a = Array.isArray(p) ? p : [p.x, p.y, p.z]; return F.T ? apply(F.T, a) : a }
  function toStored (a) { return F.Ti ? apply(F.Ti, a) : a }

  // Turn the model over (180° around its left-right line)
  function turnMap (done) {
    var a = S.api, finished = false
    function end () { if (!finished) { finished = true; done() } }
    setTimeout(end, 4000)
    if (typeof a.getSceneGraph !== 'function' || typeof a.getMatrix !== 'function' || typeof a.setMatrix !== 'function') return end()
    a.getSceneGraph(function (err, root) {
      if (err || !root) return end()
      // the first movable node holds the whole model
      var q = [root], node = null
      while (q.length && !node) { var n = q.shift(); if (n.type === 'MatrixTransform') node = n; else (n.children || []).forEach(function (c) { q.push(c) }) }
      if (!node) return end()
      a.getMatrix(node.instanceID, function (e1, before) {
        if (e1 || !before || !before.local) return end()
        var L = before.local.slice()
        var R = [1, 0, 0, 0, 0, -1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1]
        a.setMatrix(node.instanceID, mmul(R, L), function () {
          a.getMatrix(node.instanceID, function (e2, after) {
            var Wb = before.world || L, Wa = (!e2 && after && after.world) ? after.world : mmul(R, Wb)
            var inv = minv(Wb)
            if (inv) { F.T = mmul(Wa, inv); F.Ti = minv(F.T) }
            end()
          })
        })
      })
    })
  }

  function mapDone () { if (!M.done) { M.done = true; maybeReveal() } }
  function maybeReveal () {
    if (M.done && S.dataDone) {
      document.body.classList.add('os-map-ready')
      setTimeout(function () { document.body.classList.remove('os-loading') }, 150)
    }
  }

  function startMap () {
    var frame = $('os-map')
    setTimeout(function () { if (!M.done) { mapMsg('The 3D map is taking long to load. You can use the list meanwhile.', true); setTimeout(function () { mapMsg('') }, 7000); mapDone() } }, 20000)
    if (window.__osNoViewer || typeof window.Sketchfab !== 'function') {
      frame.src = 'https://sketchfab.com/models/' + MODEL_UID + '/embed?ui_infos=0&ui_watermark=0'
      mapMsg('The interactive map could not load, so pins can’t be shown on it right now. You can still use the list on the left.', true)
      setTimeout(function () { mapMsg('') }, 9000)
      mapDone(); return
    }
    try {
      var client = new window.Sketchfab('1.12.1', frame)
      client.init(MODEL_UID, {
        success: function (a) {
          S.api = a
          a.start()
          a.addEventListener('viewerready', function () {
            turnMap(function () { a.getCameraLookAt(function (err, cam) {
              if (!err && cam) M.cam = { position: cam.position, target: F.T ? apply(F.T, cam.target) : cam.target }
              ;(S.cfgReady || Promise.resolve()).catch(function () {}).then(function () { setWater(S.cfg && S.cfg.water); setStartView(false, function () {
                S.ready = true
                a.addEventListener('click', onMapClick, { pick: 'slow' })
                a.addEventListener('camerastart', function () { M.moving = true; loopPins() })
                a.addEventListener('camerastop', function () { M.moving = false; refreshCam(keepAbove); updatePins() })
                calibrate(function () { syncPins(); setTimeout(mapDone, 350) })
                var want = new URLSearchParams(location.search).get('place')
                if (want) setTimeout(function () { flyTo(want) }, 600)
              }) })
            }) })
          })
        },
        error: function () { mapMsg('The city map could not load. Please refresh the page.', true); mapDone() },
        autostart: 1, preload: 1, camera: 0, ui_infos: 0, ui_watermark_link: 1, ui_inspector: 0, ui_settings: 0, ui_vr: 0, ui_ar: 0,
        ui_help: 0, ui_annotations: 0, ui_hint: 0, ui_loading: 0, ui_start: 0, annotations_visible: 0, scrollwheel: 1
      })
    } catch (e) { mapMsg('The city map could not load. Please refresh the page.', true); mapDone() }
  }

  function refreshCam (then) {
    if (!S.api) return
    S.api.getCameraLookAt(function (err, cam) { if (!err && cam) { M.cam = { position: cam.position, target: cam.target }; if (then) then() } })
  }

  // The view everyone starts from: the Super Admin's saved view, or from above
  function setStartView (animate, done) {
    var v = S.cfg && S.cfg.view
    if (v && v.position && v.target && v.frame === VIEW_FRAME) M.start = { position: v.position, target: v.target }
    else if (M.cam) {
      var d = len(sub(M.cam.position, M.cam.target)) || 100
      M.start = { position: eyeAt(M.cam.target, add(M.cam.target, [0, -1, 0]), d, 70 * Math.PI / 180, TOP_SIDE), target: M.cam.target }
    }
    if (!M.start) { if (done) done(); return }
    M.side = (M.start.position[2] - M.start.target[2]) >= 0 ? 1 : -1
    S.api.setCameraLookAt(M.start.position, M.start.target, animate ? 1 : 0, function () {
      M.cam = { position: M.start.position.slice(), target: M.start.target.slice() }
      if (done) done()
    })
  }

  // If someone tilts under the map (or too flat), ease the view back above it
  function keepAbove () {
    if (!M.cam || M.fixing) return
    var v = sub(M.cam.position, M.cam.target), d = len(v)
    var h = Math.sqrt(v[0] * v[0] + v[1] * v[1])
    var tilt = Math.atan2(v[2] * M.side, h)
    if (tilt >= UNDER) return
    M.fixing = true
    var eye = eyeAt(M.cam.target, M.cam.position, d, BACK_TO, M.side)
    S.api.setCameraLookAt(eye, M.cam.target, 0.5, function () { setTimeout(function () { M.fixing = false }, 600) })
  }

  // The viewer may report screen points in device pixels: compare with the centre once
  function calibrate (done) {
    M.scale = 1
    if (!M.cam) return done && done()
    S.api.getWorldToScreenCoordinates(M.cam.target, function (err, r) {
      var w = $('os-map').clientWidth
      if (!err && r && r.canvasCoord && w) {
        var k = r.canvasCoord[0] / (w / 2)
        if (k > 0.6 && k < 4.5) M.scale = Math.abs(k - 1) < 0.15 ? 1 : k
      }
      if (done) done()
    })
  }

  function pinFace (p) {
    var c = cat(p.category_id), g = p.gang_id ? gang(p.gang_id) : null
    var pic = p.pin_icon || (g && g.logo_url) || ''
    return pic ? '<img src="' + esc(pic) + '" alt="" loading="lazy"/>' : icon(c.icon)
  }

  // Rebuild our pins for what the filters show
  function syncPins () {
    var layer = $('os-pins')
    var want = shown().filter(function (p) { return p.pos })
    var over = want.length > MAX_PINS
    if (over) want = want.slice(0, MAX_PINS)
    var keep = {}
    want.forEach(function (p) {
      var id = String(p.id), c = cat(p.category_id), el = M.els[id]
      if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'os-mpin off'; el.setAttribute('data-pin', id); layer.appendChild(el); M.els[id] = el }
      el.style.setProperty('--c', c.color)
      el.classList.toggle('restricted', p.visibility === 'restricted')
      el.classList.toggle('sel', S.sel === id)
      el.innerHTML = pinFace(p) + '<span>' + esc(p.name) + '</span>'
      el.setAttribute('aria-label', p.name)
      el._pos = toShown(p.pos)
      keep[id] = 1
    })
    Object.keys(M.els).forEach(function (id) { if (!keep[id]) { M.els[id].remove(); delete M.els[id] } })
    S.pins = Object.keys(M.els)
    if (over && !M.warned) { M.warned = true; toast('Showing the first ' + MAX_PINS + ' pins. Use the filters to see the others.') }
    updatePins()
  }

  function updatePins (then) {
    if (!S.api || !S.ready || M.busy) return
    var ids = Object.keys(M.els)
    if (!ids.length) return then && then()
    M.busy = true
    var frame = $('os-map'), W = frame.clientWidth, H = frame.clientHeight
    var cam = M.cam, fwd = cam ? sub(cam.target, cam.position) : null
    var left = ids.length
    ids.forEach(function (id) {
      var el = M.els[id]
      S.api.getWorldToScreenCoordinates(el._pos, function (err, r) {
        if (M.els[id] === el) {
          var x, y, show = false
          if (!err && r && r.canvasCoord) {
            x = r.canvasCoord[0] / M.scale; y = r.canvasCoord[1] / M.scale
            var front = !fwd || dot(sub(el._pos, cam.position), fwd) > 0
            show = front && x > -40 && y > -40 && x < W + 40 && y < H + 60
          }
          if (show) { el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)'; el.classList.remove('off') } else el.classList.add('off')
        }
        if (--left === 0) { M.busy = false; if (then) then() }
      })
    })
  }

  // While the map moves, keep the pins glued to it
  function loopPins () {
    if (M.looping) return
    M.looping = true
    ;(function tick () {
      refreshCam()
      updatePins(function () {
        if (M.moving) requestAnimationFrame(tick)
        else { M.looping = false; updatePins() }
      })
    })()
  }

  function flyTo (id) {
    var p = place(id)
    if (!S.api || !S.ready || !p || !p.pos) return
    var target = toShown(p.pos)
    var from = M.cam ? add(target, sub(M.cam.position, M.cam.target)) : add(target, [0, -1, 1])
    var startD = M.start ? len(sub(M.start.position, M.start.target)) : 100
    var d = Math.max(startD * 0.22, 1)
    var v = M.cam ? sub(M.cam.position, M.cam.target) : [0, -1, 1]
    var tilt = Math.max(Math.atan2(v[2] * M.side, Math.sqrt(v[0] * v[0] + v[1] * v[1])), 35 * Math.PI / 180)
    S.api.setCameraLookAt(eyeAt(target, from, d, tilt, M.side), target, 1.2)
    M.moving = true; loopPins(); setTimeout(function () { M.moving = false }, 1400)
  }

  function onMapClick (info) {
    if (!S.picking || !info || !info.position3D) return
    var p = info.position3D
    var sp = toStored([+p[0], +p[1], +p[2]])
    var pos = { x: sp[0], y: sp[1], z: sp[2] }
    var se = M.cam ? toStored(M.cam.position) : null
    var eye = se ? { x: se[0], y: se[1], z: se[2] } : null
    stopPick()
    if (S.editing) { S.editing.pos = pos; S.editing.eye = eye; paintPinStatus() }
    toast('Pin placed. You can click “Move pin” again if it is not right.')
  }
  function startPick () {
    if (!S.api || !S.ready) { toast('The map is still loading. Try again in a moment.', true); return }
    S.picking = true; document.body.classList.add('os-picking'); $('os-pick').classList.remove('os-hidden')
    $('os-editor').classList.remove('open')
  }
  function stopPick () { S.picking = false; document.body.classList.remove('os-picking'); $('os-pick').classList.add('os-hidden'); if (S.editing) $('os-editor').classList.add('open') }

  // ── Map settings (Super Admin) ────────────────────────────
  function hexRgb (c) { var m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return null; var n = parseInt(m[1], 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, 1] }
  function setWater (c) {
    c = c || WATER
    document.body.style.setProperty('--water', c)
    var rgb = hexRgb(c)
    if (S.api && rgb && typeof S.api.setBackground === 'function') { try { S.api.setBackground({ color: rgb }) } catch (e) {} }
  }
  function saveSetting (body, msg) {
    return api('POST', 'setting', { body: body }).then(function (d) { Object.keys(d).forEach(function (k) { S.cfg[k] = d[k] }); toast(msg) }).catch(function (e) { toast(e.message, true) })
  }

  // ── Place card ────────────────────────────────────────────
  function openCard (id, fly) {
    var p = place(id); if (!p) return
    S.sel = String(p.id); closeEditor(true)
    var c = cat(p.category_id), g = p.gang_id ? gang(p.gang_id) : null
    var photos = p.photos || []
    var h = '<div class="os-p-head"><span class="os-ico" style="--c:' + esc(c.color) + '">' + icon(c.icon) + '</span>' +
      '<div class="os-p-title"><h2>' + esc(p.name) + '</h2><div>' + esc([c.name, p.area].filter(Boolean).join(' · ')) + '</div></div>' +
      '<button type="button" class="os-x" data-close="card" aria-label="Close">×</button></div><div class="os-p-body">'
    if (photos.length) {
      h += '<div class="os-photos' + (photos.length === 1 ? ' one' : '') + '">' + photos.map(function (ph, i) {
        return '<button type="button" data-photo="' + i + '"><img src="' + esc(ph.url) + '" alt="' + esc(ph.caption || p.name) + '" loading="lazy"/></button>'
      }).join('') + '</div>'
    }
    if (g) {
      h += '<div class="os-gang"><div class="os-gang-top">' + (g.logo_url ? '<img src="' + esc(g.logo_url) + '" alt=""/>' : '') +
        '<div><span class="os-threat ' + esc(g.threat) + '">' + esc(g.threat) + ' threat</span>' + (g.sector ? '<div style="font-size:11.5px;color:#AEB4C2;margin-top:4px">' + esc(g.sector) + '</div>' : '') + '</div></div>' +
        (g.bio ? '<p class="os-desc" style="margin:6px 0">' + esc(g.bio) + '</p>' : '') +
        ((g.known_og || []).length ? '<div class="os-sec" style="margin-top:8px">Known OG</div><div class="os-tags">' + g.known_og.map(function (x) { return '<span>' + esc(x) + '</span>' }).join('') + '</div>' : '') +
        ((g.known_members || []).length ? '<div class="os-sec" style="margin-top:8px">Known members (' + g.known_members.length + ')</div><div class="os-tags">' + g.known_members.map(function (x) { return '<span>' + esc(x) + '</span>' }).join('') + '</div>' : '') +
        '</div>'
    }
    if (p.description) h += '<p class="os-desc">' + esc(p.description) + '</p>'
    if ((p.details || []).length) h += '<dl class="os-kv">' + p.details.map(function (d) { return '<dt>' + esc(d.k) + '</dt><dd>' + esc(d.v) + '</dd>' }).join('') + '</dl>'
    if ((p.tags || []).length) h += '<div class="os-tags">' + p.tags.map(function (t) { return '<span>#' + esc(t) + '</span>' }).join('') + '</div>'
    if (S.cfg && S.cfg.seesRestricted) h += '<span class="os-vis ' + esc(p.visibility) + '">' + (p.visibility === 'restricted' ? 'Restricted' : 'Public') + '</span>'
    h += '<div class="os-meta">' + (p.verified_at ? 'Last checked ' + esc(when(p.verified_at)) + ' · ' : '') + 'Updated ' + esc(when(p.updated_at)) +
      (canEdit() && p.updated_by_name ? ' by ' + esc(p.updated_by_name) : '') + '</div>'
    if (!p.pos) h += '<div class="os-note">This place has no pin on the map yet.</div>'
    h += '<div id="os-hist-box"></div></div><div class="os-p-foot">' +
      '<button type="button" class="os-btn" data-act="share">Copy link</button>' +
      (p.pos ? '<button type="button" class="os-btn" data-act="fly">Show on map</button>' : '')
    if (canEdit() && canChange(p)) {
      h += '<button type="button" class="os-btn" data-act="edit">Edit</button>' +
        '<button type="button" class="os-btn" data-act="history">History</button>' +
        '<button type="button" class="os-btn os-btn-red" data-act="delete">Remove</button>'
    }
    h += '</div>'
    var card = $('os-card'); card.innerHTML = h; card.classList.add('open')
    paintList(); markPin()
    if (fly) flyTo(p.id)
    try { history.replaceState(null, '', '/osint?place=' + encodeURIComponent(p.id)) } catch (e) {}
    document.body.classList.remove('os-side-open')
  }
  function markPin () { Object.keys(M.els).forEach(function (id) { M.els[id].classList.toggle('sel', id === S.sel) }) }
  function closeCard () {
    $('os-card').classList.remove('open'); S.sel = null; paintList(); markPin()
    try { history.replaceState(null, '', '/osint') } catch (e) {}
  }

  function showHistory (id) {
    var box = $('os-hist-box'); box.innerHTML = '<div class="os-sec">History</div><div class="os-help">Loading…</div>'
    api('GET', 'history', { query: '&id=' + encodeURIComponent(id) }).then(function (d) {
      var list = d.history || []
      box.innerHTML = '<div class="os-sec">History</div>' + (list.length ? '<ul class="os-hist">' + list.map(function (h) {
        return '<li><b>' + esc(h.actor_name || h.actor_badge || 'Someone') + '</b> — ' + esc((h.changes || []).join(', ')) +
          '<small>' + esc(new Date(h.updated_at || h.created_at).toLocaleString()) + (h.save_count > 1 ? ' · ' + h.save_count + ' saves' : '') + '</small></li>'
      }).join('') + '</ul>' : '<div class="os-help">No changes recorded yet.</div>')
    }).catch(function (e) { box.innerHTML = '<div class="os-help">' + esc(e.message) + '</div>' })
  }

  function removePlace (id) {
    var p = place(id); if (!p) return
    var extra = p.gang_id ? '\n\nThe gang profile itself is kept — it will show under “Gangs not on the map yet”.' : ''
    if (!window.confirm('Remove "' + p.name + '" from the map?' + extra)) return
    api('POST', 'delete', { query: '&id=' + encodeURIComponent(id) }).then(function () {
      toast('Removed from the map.'); closeCard(); return load()
    }).catch(function (e) { toast(e.message, true) })
  }

  // ── Lightbox ──────────────────────────────────────────────
  function openLb (list, i) { S.lb = { list: list, i: i }; paintLb(); $('os-lightbox').classList.remove('os-hidden') }
  function paintLb () { var ph = S.lb.list[S.lb.i]; if (!ph) return; $('os-lb-img').src = ph.url; $('os-lb-cap').textContent = ph.caption || ''; $('os-lb-prev').style.display = $('os-lb-next').style.display = S.lb.list.length > 1 ? '' : 'none' }
  function stepLb (d) { var n = S.lb.list.length; S.lb.i = (S.lb.i + d + n) % n; paintLb() }

  // ── Editor ────────────────────────────────────────────────
  function blankFor (catId) {
    var c = cat(catId)
    return { id: null, category_id: catId, name: '', area: '', description: '', details: (c.template || []).map(function (k) { return { k: k, v: '' } }),
      tags: [], photos: [], pin_icon: '', pos: null, eye: null, visibility: c.restricted ? 'restricted' : 'public', verified_at: '', gang_id: null, gang: { threat: 'medium' } }
  }
  function openEditor (p, gangId) {
    closeCard()
    if (p) {
      var g = p.gang_id ? gang(p.gang_id) : null
      S.editing = JSON.parse(JSON.stringify(p)); S.editing.gang = g ? JSON.parse(JSON.stringify(g)) : { threat: 'medium' }
      S.editing.verified_at = p.verified_at || ''
    } else {
      var gc = S.cats.find(function (c) { return c.is_gang })
      var first = gangId && gc ? gc : (S.cats.find(function (c) { return !c.is_gang }) || S.cats[0])
      if (!first) { toast('Add a category first.', true); return }
      S.editing = blankFor(first.id)
      if (gangId) {
        var gg = gang(gangId)
        if (gg) { S.editing.gang_id = gg.id; S.editing.name = gg.name; S.editing.gang = JSON.parse(JSON.stringify(gg)); S.editing.area = gg.location || '' }
      }
    }
    paintEditor()
    $('os-editor').classList.add('open')
    document.body.classList.remove('os-side-open')
  }
  function closeEditor (quiet) {
    if (!S.editing) return
    S.editing = null; stopPick(); $('os-editor').classList.remove('open')
    if (!quiet) paintList()
  }

  function paintPinStatus () {
    var e = S.editing, el = $('os-pin-status'); if (!el) return
    el.className = 'os-pin-status ' + (e.pos ? 'ok' : 'no')
    el.innerHTML = '<span>' + (e.pos ? '✓ Pin is on the map' : 'Not on the map yet') + '</span><button type="button" class="os-btn" data-ed="pick">' + (e.pos ? 'Move pin' : 'Place pin') + '</button>'
  }

  function paintEditor () {
    var e = S.editing, c = cat(e.category_id)
    var h = '<div class="os-p-head"><span class="os-ico" style="--c:' + esc(c.color) + '">' + icon(c.icon) + '</span>' +
      '<div class="os-p-title"><h2>' + (e.id ? 'Edit place' : 'Add a place') + '</h2><div>' + esc(c.name) + '</div></div>' +
      '<button type="button" class="os-x" data-close="editor" aria-label="Close">×</button></div><div class="os-p-body">'
    h += '<div class="os-field"><label>Category</label><select id="ed-cat">' + S.cats.map(function (x) { return '<option value="' + esc(x.id) + '"' + (String(x.id) === String(e.category_id) ? ' selected' : '') + '>' + esc(x.name) + '</option>' }).join('') + '</select></div>'
    if (c.is_gang) {
      var choices = S.gangs.filter(function (g) { return S.unpinned.some(function (u) { return String(u) === String(g.id) }) || String(g.id) === String(e.gang_id) })
      h += '<div class="os-field"><label>Gang profile</label><select id="ed-gang"><option value="">+ New gang</option>' + choices.map(function (g) {
        return '<option value="' + esc(g.id) + '"' + (String(g.id) === String(e.gang_id) ? ' selected' : '') + '>' + esc(g.name) + '</option>'
      }).join('') + '</select><div class="os-help">Pick an existing gang from the old Gang Intel list, or make a new one.</div></div>'
    }
    h += '<div class="os-field"><label>Name</label><input id="ed-name" maxlength="120" value="' + esc(e.name) + '" placeholder="e.g. Bean Machine Coffee"/></div>'
    h += '<div class="os-field"><label>Location on map</label><div id="os-pin-status"></div><div class="os-help">Click “Place pin”, then click the exact spot on the 3D map.</div></div>'
    h += '<div class="os-row"><div class="os-field"><label>Area</label><input id="ed-area" list="ed-areas" maxlength="120" value="' + esc(e.area) + '" placeholder="e.g. Vinewood"/>' +
      '<datalist id="ed-areas">' + Array.from(new Set(S.places.map(function (p) { return p.area }).filter(Boolean))).map(function (a) { return '<option value="' + esc(a) + '">' }).join('') + '</datalist></div>' +
      '<div class="os-field"><label>Last checked</label><input id="ed-ver" type="date" value="' + esc(e.verified_at || '') + '"/></div></div>'
    h += '<div class="os-field"><label>Who can see it</label><div class="os-seg" id="ed-vis">' +
      '<button type="button" data-v="public" class="' + (e.visibility === 'public' ? 'on' : '') + '">Everyone</button>' +
      '<button type="button" data-v="restricted" class="' + (e.visibility === 'restricted' ? 'on' : '') + '">Restricted</button></div>' +
      '<div class="os-help">Restricted places are only shown to people allowed in User Management → Access Control (“OSINT · Restricted places”).</div></div>'
    if (c.is_gang) {
      var g = e.gang || {}
      h += '<div class="os-gang-box"><div class="os-lab" style="color:#D98A80;margin-bottom:8px">Gang profile</div>' +
        '<div class="os-row"><div class="os-field"><label>Threat</label><select id="ed-threat">' + THREATS.map(function (t) { return '<option' + (g.threat === t ? ' selected' : '') + '>' + t + '</option>' }).join('') + '</select></div>' +
        '<div class="os-field"><label>Sector</label><input id="ed-sector" maxlength="80" value="' + esc(g.sector || '') + '"/></div></div>' +
        '<div class="os-field"><label>Known OG (one per line)</label><textarea id="ed-og" rows="2">' + esc((g.known_og || []).join('\n')) + '</textarea></div>' +
        '<div class="os-field"><label>Known members (one per line)</label><textarea id="ed-members" rows="3">' + esc((g.known_members || []).join('\n')) + '</textarea></div>' +
        '<div class="os-field"><label>About the gang</label><textarea id="ed-bio" rows="3">' + esc(g.bio || '') + '</textarea></div>' +
        '<div class="os-field"><label>Logo link (https://…)</label><input id="ed-logo" value="' + esc(/^https:/.test(g.logo_url || '') ? g.logo_url : '') + '" placeholder="Optional"/>' +
        (g.logo_url && !/^https:/.test(g.logo_url) ? '<div class="os-help">The current logo is kept.</div>' : '') + '</div></div>'
    }
    h += '<div class="os-field"><label>Description</label><textarea id="ed-desc" rows="3" maxlength="8000">' + esc(e.description) + '</textarea></div>'
    h += '<div class="os-field"><span class="os-lab">Details</span><div id="ed-details">' + e.details.map(function (d, i) {
      return '<div class="os-dr"><input data-dk="' + i + '" value="' + esc(d.k) + '" placeholder="e.g. Phone" maxlength="60"/><input data-dv="' + i + '" value="' + esc(d.v) + '" placeholder="…" maxlength="300"/><button type="button" class="os-mini" data-drm="' + i + '" aria-label="Remove">×</button></div>'
    }).join('') + '</div><button type="button" class="os-linkbtn" data-ed="add-detail">+ Add detail</button></div>'
    h += '<div class="os-field"><label>Tags (comma separated)</label><input id="ed-tags" value="' + esc((e.tags || []).join(', ')) + '" placeholder="e.g. 24/7, drive-thru"/></div>'
    var pc = cat(e.category_id)
    h += '<div class="os-field"><span class="os-lab">Pin picture (optional)</span><div class="os-pin-pic">' +
      '<span class="os-mpin" style="--c:' + esc(pc.color) + '">' + pinFace(e) + '</span>' +
      '<label class="os-btn" style="flex:none">Upload<input type="file" id="ed-pinfile" accept="image/png,image/jpeg,image/webp" hidden/></label>' +
      (e.pin_icon ? '<button type="button" class="os-btn" data-ed="pin-clear">Remove</button>' : '') +
      '</div><div class="os-help">A small logo shown as the pin on the map. Without one, ' + (pc.is_gang ? 'the gang logo or ' : '') + 'the category icon is used.</div></div>'
    h += '<div class="os-field"><span class="os-lab">Photos</span><div class="os-ph-edit">' + e.photos.map(function (ph, i) {
      return '<div><img src="' + esc(ph.url) + '" alt=""/><button type="button" data-prm="' + i + '" aria-label="Remove photo">×</button></div>'
    }).join('') + '</div>' +
      '<div class="os-row" style="gap:6px"><label class="os-btn" style="flex:none">Upload<input type="file" id="ed-file" accept="image/png,image/jpeg,image/webp" multiple hidden/></label>' +
      '<input id="ed-photo-url" placeholder="…or paste a picture link (https://)" style="padding:7px 8px;border:1px solid var(--line);border-radius:6px;background:#060B17;outline:none"/>' +
      '<button type="button" class="os-btn" data-ed="add-photo" style="flex:none">Add</button></div></div>'
    h += '</div><div class="os-p-foot"><button type="button" class="os-btn os-btn-gold" data-ed="save">' + (e.id ? 'Save changes' : 'Add to map') + '</button><button type="button" class="os-btn" data-close="editor">Cancel</button></div>'
    $('os-editor').innerHTML = h
    paintPinStatus()
  }

  // copy what is typed into S.editing (so re-painting keeps it)
  function readEditor () {
    var e = S.editing; if (!e) return
    var v = function (id) { var el = $(id); return el ? el.value : '' }
    e.name = v('ed-name'); e.area = v('ed-area'); e.verified_at = v('ed-ver'); e.description = v('ed-desc')
    e.tags = v('ed-tags').split(',').map(function (t) { return t.trim() }).filter(Boolean)
    e.details = e.details.map(function (d, i) { var k = document.querySelector('[data-dk="' + i + '"]'), vv = document.querySelector('[data-dv="' + i + '"]'); return { k: k ? k.value : d.k, v: vv ? vv.value : d.v } })
    if ($('ed-threat')) {
      e.gang = e.gang || {}
      e.gang.threat = v('ed-threat'); e.gang.sector = v('ed-sector'); e.gang.bio = v('ed-bio')
      e.gang.known_og = v('ed-og').split('\n').map(function (t) { return t.trim() }).filter(Boolean)
      e.gang.known_members = v('ed-members').split('\n').map(function (t) { return t.trim() }).filter(Boolean)
      var logo = v('ed-logo').trim(); if (logo || /^https:/.test(e.gang.logo_url || '')) e.gang.logo_url = logo
    }
  }

  function shrinkImage (file, max, square) {
    return new Promise(function (ok, bad) {
      var r = new FileReader()
      r.onerror = function () { bad(new Error('Could not read that picture.')) }
      r.onload = function () {
        var img = new Image()
        img.onerror = function () { bad(new Error('That file is not a picture we can use.')) }
        img.onload = function () {
          max = max || 1600
          var w = img.width, h = img.height, cv = document.createElement('canvas')
          if (square) {
            var side = Math.min(w, h), out = Math.min(max, side)
            cv.width = cv.height = out
            cv.getContext('2d').drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, out, out)
          } else {
            var k = Math.min(1, max / Math.max(w, h)); cv.width = Math.round(w * k); cv.height = Math.round(h * k)
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)
          }
          ok(cv.toDataURL('image/jpeg', 0.88))
        }
        img.src = r.result
      }
      r.readAsDataURL(file)
    })
  }
  function uploadFiles (files) {
    readEditor()
    var list = Array.from(files || []).slice(0, 12)
    if (!list.length) return
    toast('Uploading ' + list.length + (list.length === 1 ? ' picture…' : ' pictures…'))
    list.reduce(function (pr, f) {
      return pr.then(function () {
        return shrinkImage(f).then(function (data) { return api('POST', 'upload', { body: { data: data } }) })
          .then(function (d) { if (S.editing) S.editing.photos.push({ url: d.url, caption: '' }) })
      })
    }, Promise.resolve()).then(function () { if (S.editing) { paintEditor(); toast('Pictures added. Remember to save.') } })
      .catch(function (e) { if (S.editing) paintEditor(); toast(e.message, true) })
  }

  function save () {
    readEditor()
    var e = S.editing
    if (!e.name.trim()) { toast('The place needs a name.', true); return }
    if (!e.pos) { toast('Place the pin on the map first.', true); return }
    var btn = document.querySelector('[data-ed="save"]'); if (btn) { btn.disabled = true; btn.textContent = 'Saving…' }
    var body = { id: e.id, category_id: e.category_id, name: e.name.trim(), area: e.area, description: e.description, details: e.details.filter(function (d) { return d.k.trim() && d.v.trim() }),
      tags: e.tags, photos: e.photos, pos: e.pos, eye: e.eye, pin_icon: e.pin_icon || null, visibility: e.visibility, verified_at: e.verified_at || null, gang_id: e.gang_id || null, gang: cat(e.category_id).is_gang ? e.gang : undefined }
    api('POST', 'save', { body: body }).then(function (d) {
      var id = d.place.id
      S.editing = null; $('os-editor').classList.remove('open')
      toast(e.id ? 'Saved.' : 'Added to the map.')
      return load().then(function () { openCard(id, true) })
    }).catch(function (er) {
      toast(er.message, true)
      if (btn) { btn.disabled = false; btn.textContent = e.id ? 'Save changes' : 'Add to map' }
    })
  }

  // ── Categories (Manage) ───────────────────────────────────
  var catEdit = null
  function openCats () { catEdit = null; paintCats(); $('os-cats').classList.remove('os-hidden') }
  function paintCats () {
    var h = '<div class="os-p-head"><div class="os-p-title"><h2>Categories</h2><div>What kinds of places can be added</div></div><button type="button" class="os-x" data-cclose aria-label="Close">×</button></div><div class="os-p-body">'
    if (catEdit) {
      var c = catEdit
      h += '<div class="os-field"><label>Name</label><input id="cat-name" maxlength="60" value="' + esc(c.name || '') + '"/></div>' +
        '<div class="os-field"><span class="os-lab">Icon</span><div class="os-icons" id="cat-icons">' + Object.keys(ICONS).map(function (k) { return '<button type="button" data-icon="' + k + '" class="' + (c.icon === k ? 'on' : '') + '" title="' + k + '">' + icon(k) + '</button>' }).join('') + '</div></div>' +
        '<div class="os-row"><div class="os-field"><label>Colour</label><input id="cat-color" type="color" value="' + esc(c.color || '#C9A84C') + '" style="height:38px;padding:3px"/></div>' +
        '<div class="os-field"><label>Order in list</label><input id="cat-sort" type="number" value="' + esc(c.sort == null ? 100 : c.sort) + '"/></div></div>' +
        '<div class="os-field"><label>Detail boxes offered for new places (comma separated)</label><input id="cat-tpl" value="' + esc((c.template || []).join(', ')) + '" placeholder="e.g. Opening hours, Phone, Owner"/></div>' +
        '<label class="os-check"><input type="checkbox" id="cat-gang"' + (c.is_gang ? ' checked' : '') + '/> This is a gang category (places get a gang profile)</label>' +
        '<label class="os-check"><input type="checkbox" id="cat-restr"' + (c.restricted ? ' checked' : '') + '/> New places start as “Restricted”</label>' +
        '</div><div class="os-p-foot"><button type="button" class="os-btn os-btn-gold" data-csave>Save category</button><button type="button" class="os-btn" data-cback>Back</button></div>'
    } else {
      h += S.cats.map(function (c) {
        var n = S.places.filter(function (p) { return String(p.category_id) === String(c.id) }).length
        return '<div class="os-cat-row"><span class="os-ico" style="--c:' + esc(c.color) + '">' + icon(c.icon) + '</span><span class="os-item-t"><b>' + esc(c.name) + '</b><span>' + n + ' place' + (n === 1 ? '' : 's') +
          (c.is_gang ? ' · gang' : '') + (c.restricted ? ' · starts restricted' : '') + '</span></span>' +
          '<button type="button" class="os-btn" data-cedit="' + esc(c.id) + '">Edit</button>' +
          '<button type="button" class="os-btn os-btn-red" data-cdel="' + esc(c.id) + '"' + (n ? ' disabled title="Move or remove its places first"' : '') + '>Delete</button></div>'
      }).join('') + '</div><div class="os-p-foot"><button type="button" class="os-btn os-btn-gold" data-cnew>+ New category</button></div>'
    }
    $('os-cats-box').innerHTML = h
  }
  function saveCat () {
    var c = catEdit
    var body = { id: c.id, name: $('cat-name').value, icon: c.icon || 'pin', color: $('cat-color').value, sort: $('cat-sort').value,
      template: $('cat-tpl').value.split(',').map(function (t) { return t.trim() }).filter(Boolean), is_gang: $('cat-gang').checked, restricted: $('cat-restr').checked }
    api('POST', 'category', { body: body }).then(function () { toast('Category saved.'); catEdit = null; return load() }).then(paintCats).catch(function (e) { toast(e.message, true) })
  }

  // ── Public / login switch (Super Admin) ───────────────────
  function paintPublic () { $('os-public-text').textContent = $('os-public-box').checked ? 'Open to public' : 'Staff login needed' }

  // ── Events ────────────────────────────────────────────────
  function bind () {
    $('os-q').addEventListener('input', function () { S.filters.q = this.value.trim().toLowerCase(); paintList(); clearTimeout(S.qT); S.qT = setTimeout(syncPins, 350) })
    $('os-area').addEventListener('change', function () { S.filters.area = this.value; refresh() })
    $('os-vis').addEventListener('change', function () { S.filters.vis = this.value; refresh() })
    $('os-chips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-cat]'); if (!b) return
      var id = b.getAttribute('data-cat')
      if (S.filters.cats.has(id)) S.filters.cats.delete(id); else S.filters.cats.add(id)
      refresh()
    })
    $('os-list').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-id]'); if (b) return openCard(b.getAttribute('data-id'), true)
      var g = ev.target.closest('[data-gang]'); if (g) openEditor(null, g.getAttribute('data-gang'))
    })
    $('os-add').addEventListener('click', function () { openEditor(null) })
    $('os-cats-btn').addEventListener('click', openCats)
    $('os-list-btn').addEventListener('click', function () { document.body.classList.toggle('os-side-open') })
    $('os-pick-cancel').addEventListener('click', stopPick)
    $('os-pins').addEventListener('click', function (ev) { var b = ev.target.closest('[data-pin]'); if (b && !S.picking) openCard(b.getAttribute('data-pin'), false) })
    var rz; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { if (S.ready) calibrate(updatePins) }, 200) })
    $('os-set-btn').addEventListener('click', function (ev) { ev.stopPropagation(); $('os-settings').classList.toggle('os-hidden') })
    document.addEventListener('click', function (ev) { var pop = $('os-settings'); if (!pop.classList.contains('os-hidden') && !pop.contains(ev.target) && !ev.target.closest('#os-set-btn')) pop.classList.add('os-hidden') })
    $('os-view-save').addEventListener('click', function () {
      if (!S.ready) return toast('The map is still loading.', true)
      S.api.getCameraLookAt(function (err, cam) {
        if (err || !cam) return toast('Could not read the view.', true)
        saveSetting({ view: { position: cam.position, target: cam.target, frame: VIEW_FRAME } }, 'Starting view saved. Everyone now opens the map like this.').then(function () { setStartView(false) })
      })
    })
    $('os-view-flip').addEventListener('click', function () {
      if (!S.ready || !M.cam) return
      var t = M.cam.target, v = sub(M.cam.position, t)
      M.side = -M.side
      M.fixing = true
      S.api.setCameraLookAt([t[0] + v[0], t[1] + v[1], t[2] - v[2]], t, 1, function () { setTimeout(function () { M.fixing = false }, 600) })
      toast('Showing the other side. Click “Save this view” to keep it.')
    })
    $('os-view-reset').addEventListener('click', function () {
      saveSetting({ view: null }, 'Starting view reset.').then(function () { M.cam && (M.cam.target = M.start ? M.start.target : M.cam.target); setStartView(true) })
    })
    $('os-water').addEventListener('input', function () { setWater(this.value) })
    $('os-water-save').addEventListener('click', function () { saveSetting({ water: $('os-water').value }, 'Water colour saved.') })

    $('os-card').addEventListener('click', function (ev) {
      if (ev.target.closest('[data-close="card"]')) return closeCard()
      var ph = ev.target.closest('[data-photo]'); if (ph) { var p0 = place(S.sel); return openLb(p0.photos, +ph.getAttribute('data-photo')) }
      var a = ev.target.closest('[data-act]'); if (!a) return
      var act = a.getAttribute('data-act'), p = place(S.sel); if (!p) return
      if (act === 'fly') flyTo(p.id)
      else if (act === 'edit') openEditor(p)
      else if (act === 'history') showHistory(p.id)
      else if (act === 'delete') removePlace(p.id)
      else if (act === 'share') {
        var url = location.origin + '/osint?place=' + encodeURIComponent(p.id)
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Link copied.') }, function () { toast(url) })
        else toast(url)
      }
    })

    var ed = $('os-editor')
    ed.addEventListener('click', function (ev) {
      var e = S.editing; if (!e) return
      if (ev.target.closest('[data-close="editor"]')) return closeEditor()
      var vis = ev.target.closest('#ed-vis [data-v]'); if (vis) { readEditor(); e.visibility = vis.getAttribute('data-v'); return paintEditor() }
      var drm = ev.target.closest('[data-drm]'); if (drm) { readEditor(); e.details.splice(+drm.getAttribute('data-drm'), 1); return paintEditor() }
      var prm = ev.target.closest('[data-prm]'); if (prm) { readEditor(); e.photos.splice(+prm.getAttribute('data-prm'), 1); return paintEditor() }
      var b = ev.target.closest('[data-ed]'); if (!b) return
      var k = b.getAttribute('data-ed')
      if (k === 'pick') { readEditor(); startPick() }
      else if (k === 'pin-clear') { readEditor(); e.pin_icon = ''; paintEditor() }
      else if (k === 'add-detail') { readEditor(); e.details.push({ k: '', v: '' }); paintEditor() }
      else if (k === 'add-photo') {
        readEditor()
        var u = $('ed-photo-url').value.trim()
        if (!/^https:\/\/\S+$/i.test(u)) return toast('Paste a full picture link starting with https://', true)
        e.photos.push({ url: u, caption: '' }); paintEditor()
      } else if (k === 'save') save()
    })
    ed.addEventListener('change', function (ev) {
      var e = S.editing; if (!e) return
      if (ev.target.id === 'ed-cat') {
        readEditor()
        var old = cat(e.category_id), nc = cat(ev.target.value)
        e.category_id = ev.target.value
        // fill empty detail boxes from the new category, keep anything typed
        var typed = e.details.filter(function (d) { return d.v.trim() })
        var keys = typed.map(function (d) { return d.k })
        e.details = typed.concat((nc.template || []).filter(function (k) { return keys.indexOf(k) < 0 }).map(function (k) { return { k: k, v: '' } }))
        if (!e.id && old.restricted !== nc.restricted) e.visibility = nc.restricted ? 'restricted' : 'public'
        if (!nc.is_gang) e.gang_id = null
        paintEditor()
      } else if (ev.target.id === 'ed-gang') {
        readEditor()
        var g = gang(ev.target.value)
        e.gang_id = g ? g.id : null
        e.gang = g ? JSON.parse(JSON.stringify(g)) : { threat: 'medium' }
        if (g) { e.name = g.name; if (!e.area) e.area = g.location || '' }
        paintEditor()
      } else if (ev.target.id === 'ed-file') uploadFiles(ev.target.files)
      else if (ev.target.id === 'ed-pinfile' && ev.target.files[0]) {
        readEditor(); toast('Uploading pin picture…')
        shrinkImage(ev.target.files[0], 160, true).then(function (data) { return api('POST', 'upload', { body: { data: data } }) })
          .then(function (d) { if (S.editing) { S.editing.pin_icon = d.url; paintEditor(); toast('Pin picture added. Remember to save.') } })
          .catch(function (er) { toast(er.message, true) })
      }
    })

    $('os-cats').addEventListener('click', function (ev) {
      if (ev.target === $('os-cats') || ev.target.closest('[data-cclose]')) return $('os-cats').classList.add('os-hidden')
      if (ev.target.closest('[data-cnew]')) { catEdit = { name: '', icon: 'pin', color: '#C9A84C', template: [], sort: 100 }; return paintCats() }
      if (ev.target.closest('[data-cback]')) { catEdit = null; return paintCats() }
      if (ev.target.closest('[data-csave]')) return saveCat()
      var ic = ev.target.closest('[data-icon]')
      if (ic && catEdit) { catEdit.icon = ic.getAttribute('data-icon'); document.querySelectorAll('#cat-icons button').forEach(function (b) { b.classList.toggle('on', b === ic) }); return }
      var ce = ev.target.closest('[data-cedit]'); if (ce) { catEdit = JSON.parse(JSON.stringify(cat(ce.getAttribute('data-cedit')))); return paintCats() }
      var cd = ev.target.closest('[data-cdel]')
      if (cd && !cd.disabled) {
        var c = cat(cd.getAttribute('data-cdel'))
        if (!window.confirm('Delete the category "' + c.name + '"?')) return
        api('POST', 'category-delete', { query: '&id=' + encodeURIComponent(c.id) }).then(function () { toast('Category deleted.'); return load() }).then(paintCats).catch(function (e) { toast(e.message, true) })
      }
    })

    $('os-public-box').addEventListener('change', function () {
      var box = this, want = box.checked
      paintPublic()
      api('POST', 'setting', { body: { public: want } }).then(function (d) {
        toast(d.public ? 'The city map is now open to everyone.' : 'The city map now needs a staff login.')
      }).catch(function (e) { box.checked = !want; paintPublic(); toast(e.message, true) })
    })

    $('os-lb-close').addEventListener('click', function () { $('os-lightbox').classList.add('os-hidden') })
    $('os-lb-prev').addEventListener('click', function () { stepLb(-1) })
    $('os-lb-next').addEventListener('click', function () { stepLb(1) })
    $('os-lightbox').addEventListener('click', function (ev) { if (ev.target === $('os-lightbox')) $('os-lightbox').classList.add('os-hidden') })
    document.addEventListener('keydown', function (ev) {
      if (!$('os-lightbox').classList.contains('os-hidden')) {
        if (ev.key === 'Escape') $('os-lightbox').classList.add('os-hidden')
        if (ev.key === 'ArrowLeft') stepLb(-1)
        if (ev.key === 'ArrowRight') stepLb(1)
        return
      }
      if (ev.key === 'Escape') {
        if (S.picking) stopPick()
        else if (!$('os-cats').classList.contains('os-hidden')) $('os-cats').classList.add('os-hidden')
        else if (S.editing) closeEditor()
        else if (S.sel) closeCard()
      }
    })
  }

  // test hook
  window.OsintMap = { state: S, map: M, reload: load }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
