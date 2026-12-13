(function () {
  'use strict'

  var MODEL_UID = '61cc46fc244245dfa288d17643712949'
  var MAX_PINS = 300
  var $ = function (id) { return document.getElementById(id) }

  var ICONS = {
    pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    skull: 'M12 3a7 7 0 0 0-7 7c0 2.4 1.2 4.1 2.5 5.2V18a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-2.8c1.3-1.1 2.5-2.8 2.5-5.2a7 7 0 0 0-7-7z M9.5 12.5a1 1 0 1 0 0-.01 M14.5 12.5a1 1 0 1 0 0-.01 M10.5 19v2 M13.5 19v2',
    zone: 'M4 7l6-3 6 3 4-2v12l-4 2-6-3-6 3z M10 4v13 M16 7v12',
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
    showIncidents: false, showLore: false, zones: [], zoneSel: null, zoneEdit: null, drawing: null, showZones: (function () { try { return localStorage.getItem('os_show_zones') !== '0' } catch (e) { return true } })(),
    homicides: null, seesReports: false, pickMode: new URLSearchParams(location.search).get('pick') === 'incident',
    pins: [], lb: { list: [], i: 0 },
    briefCode: (function () {
      var m = /^\/brief\/([A-Za-z0-9]{6,20})\/?$/.exec(location.pathname), q = new URLSearchParams(location.search).get('brief') || ''
      if (m) return m[1].toUpperCase()
      return /^[A-Za-z0-9]{6,20}$/.test(q) ? q.toUpperCase() : ''
    })()
  }
  var HOOK = { draw: null, click: null }

  function esc (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] }) }
  function icon (k) { return '<svg viewBox="0 0 24 24"><path d="' + (ICONS[k] || ICONS.pin) + '"/></svg>' }
  function cat (id) { return S.cats.find(function (c) { return String(c.id) === String(id) }) || { name: 'Other', icon: 'pin', color: '#C9A84C' } }
  function gang (id) { return S.gangs.find(function (g) { return String(g.id) === String(id) }) || null }
  function place (id) { return S.places.find(function (p) { return String(p.id) === String(id) }) || null }
  function canEdit () { return !!(S.cfg && S.cfg.canEdit) }
  function canManage () { return !!(S.cfg && S.cfg.canManage) }
  function canChange (p) { return canManage() || (canEdit() && S.cfg.badge && p.created_by === S.cfg.badge) || (canEdit() && !S.cfg.badge) }
  function when (iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) }

  function busy (btn, promise) {
    if (!btn) return promise
    btn.classList.add('os-busy'); btn.disabled = true
    var end = function () { if (btn.isConnected) { btn.classList.remove('os-busy'); btn.disabled = false } }
    return Promise.resolve(promise).then(function (v) { end(); return v }, function (e) { end(); throw e })
  }
  var toastT
  function toast (msg, bad) { var t = $('os-toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show') }, bad ? 4200 : 2600) }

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

  function start () {
    try { var lt = sessionStorage.getItem('cib_loading_title'); if (lt) { $('os-ld-title').textContent = lt; $('os-ld-sub').textContent = 'Opening'; sessionStorage.removeItem('cib_loading_title') } } catch (e) {}
    S.token = readToken()
    if (S.briefCode) {
      document.body.classList.add('os-brief')
      S.cfgReady = new Promise(function (ok) { S.cfgOk = ok })
      startMap(); bind()
      if (window.ArgusBrief) window.ArgusBrief.boot(S.briefCode)
      return
    }
    S.cfgReady = api('GET', 'config').then(function (cfg) {
      S.cfg = cfg; cfg.badge = badge()
      $('os-login').classList.toggle('os-hidden', cfg.loggedIn)
      $('os-back').classList.toggle('os-hidden', !cfg.loggedIn)
      $('os-edit-actions').classList.toggle('os-hidden', !cfg.canEdit)
      $('os-cats-btn').classList.toggle('os-hidden', !cfg.canManage)
      $('os-vis').classList.toggle('os-hidden', !cfg.seesRestricted)
      $('os-vis-head').classList.toggle('os-hidden', !cfg.seesRestricted)
      setWater(cfg.water)
      loadFlat(cfg.flat)
      $('os-cal-start').classList.toggle('os-hidden', !cfg.superAdmin)
      $('os-brief-btn').classList.toggle('os-hidden', !(cfg.briefLevel >= 1))
      if (cfg.superAdmin) {
        $('os-set-btn').classList.remove('os-hidden')
        $('os-water').value = cfg.water || WATER
        $('os-public').classList.remove('os-hidden')
        $('os-public-box').checked = !!cfg.public
        paintPublic()
      }
      return load()
    }).catch(function (e) { lock(e.message || 'The State of San Andreas map is not available right now.') })
    startMap()
    bind()
  }

  function load () {
    return api('GET', 'list').then(function (d) {
      S.cats = d.categories || []; S.places = d.places || []; S.gangs = d.gangs || []; S.unpinned = d.unpinned || []
      S.zones = d.areas || []; S.seesReports = !!d.seesReports
      S.views = (S.cfg && Array.isArray(S.cfg.views) && S.cfg.views.length) ? S.cfg.views : defaultViews()
      paintViews()
      drawZones(true)
      $('os-locked').classList.add('os-hidden')
      paintChips(); paintAreas(); paintActive(); paintList(); syncPins()
      if (!S.dataDone) { S.dataDone = true; maybeReveal() }
      var want = new URLSearchParams(location.search).get('place')
      if (want && place(want) && place(want).is_incident && !S.showIncidents) { S.showIncidents = true; paintViews(); refresh() }
      if (want && place(want) && place(want).is_lore && !S.showLore) { S.showLore = true; paintViews(); refresh() }
      if (want && place(want) && !S.sel) openCard(want, true)
    }).catch(function (e) {
      if (e.code === 'LOGIN_REQUIRED') return lock('The State of San Andreas map is open to staff only right now. Please log in to see it.')
      lock(e.message)
    })
  }
  function lock (msg) { $('os-locked-text').textContent = msg; $('os-locked').classList.remove('os-hidden'); document.body.classList.remove('os-loading') }

  function matches (p) {
    var f = S.filters
    if (p.is_incident && !S.showIncidents) return false
    if (p.is_lore && !S.showLore) return false
    if (S.viewCats && !S.viewCats.has(String(p.category_id))) return false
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
  function filterCount () { var f = S.filters; return f.cats.size + (f.area ? 1 : 0) + (f.vis ? 1 : 0) }
  function paintActive () {
    var f = S.filters, h = ''
    f.cats.forEach(function (id) { var c = cat(id); h += '<span class="os-af" style="--c:' + esc(c.color) + '">' + esc(c.name) + '<button type="button" data-afc="' + esc(id) + '" aria-label="Remove filter">×</button></span>' })
    if (f.area) h += '<span class="os-af">' + esc(f.area) + '<button type="button" data-afa aria-label="Remove filter">×</button></span>'
    if (f.vis) h += '<span class="os-af">' + (f.vis === 'public' ? 'Public only' : 'Restricted only') + '<button type="button" data-afv aria-label="Remove filter">×</button></span>'
    $('os-active').innerHTML = h
    var n = filterCount(), b = $('os-filter-n')
    b.textContent = n; b.classList.toggle('os-hidden', !n)
  }
  function paintAreas () {
    var areas = Array.from(new Set(S.places.map(function (p) { return p.area }).filter(Boolean))).sort()
    var sel = $('os-area'), cur = S.filters.area
    sel.innerHTML = '<option value="">All areas</option>' + areas.map(function (a) { return '<option' + (a === cur ? ' selected' : '') + '>' + esc(a) + '</option>' }).join('')
    if (cur && areas.indexOf(cur) < 0) S.filters.area = ''
  }

  function itemHtml (p) {
    var c = cat(p.category_id), pic = pinPic(p), t = threatOf(p)
    return '<button type="button" class="os-item' + (S.sel === String(p.id) ? ' sel' : '') + '" data-id="' + esc(p.id) + '">' +
      '<span class="os-ico' + (pic ? ' pic' : '') + (t ? ' thr-' + t : '') + '" style="--c:' + esc(colorOf(p)) + '">' + (pic ? '<img src="' + esc(pic) + '" alt="" loading="lazy"/>' : icon(c.icon)) + threatBars(t) + '</span>' +
      '<span class="os-item-t"><b>' + esc(p.name) + '</b><span>' + esc([p.area, c.name].filter(Boolean).join(' · ')) + '</span></span>' +
      (p.visibility === 'restricted' ? '<span class="os-lock" title="Restricted: only people with access see it">RESTR</span>' : '') + '</button>'
  }

  var ZONE_KIND = { gang: 'Gang territory', jurisdiction: 'Jurisdiction', other: 'Zone' }
  function zoneShown (z) {
    var q = S.filters.q
    if (S.viewZones && S.viewZones.indexOf(z.kind) < 0) return false
    if (S.filters.vis && z.visibility !== S.filters.vis) return false
    if (!q) return true
    var g = z.gang_id ? gang(z.gang_id) : null
    return (z.name + ' ' + (ZONE_KIND[z.kind] || '') + ' ' + (z.notes || '') + ' ' + (g ? g.name : '')).toLowerCase().indexOf(q) >= 0
  }
  function paintList () {
    var list = shown(), html = ''
    $('os-count').textContent = list.length + (list.length === 1 ? ' place' : ' places')
    var zl = S.showZones ? S.zones.filter(zoneShown) : []
    if (zl.length) {
      html += '<div class="os-group"><span>Zones</span><span>' + zl.length + '</span></div>' + zl.map(function (z) {
        var g = z.gang_id ? gang(z.gang_id) : null
        return '<button type="button" class="os-item' + (S.zoneSel === String(z.id) ? ' sel' : '') + '" data-zone="' + esc(z.id) + '"><span class="os-ico" style="--c:' + esc(z.color) + '">' + icon('zone') + '</span>' +
          '<span class="os-item-t"><b>' + esc(z.name) + '</b><span>' + esc([ZONE_KIND[z.kind], g ? g.name : '', z.closed ? '' : 'border line'].filter(Boolean).join(' · ')) + '</span></span>' +
          (z.visibility === 'restricted' ? '<span class="os-lock">RESTR</span>' : '') + '</button>'
      }).join('')
    }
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

  function refresh () { paintChips(); paintActive(); paintList(); syncPins() }

  var TOP_SIDE = 1
  var VIEW_FRAME = 'turned-v1'
  var F = { T: null, Ti: null }
  var UNDER = 2 * Math.PI / 180
  var BACK_TO = 6 * Math.PI / 180
  var WATER = '#4A7F9F'
  var M = { cam: null, start: null, side: TOP_SIDE, scale: 1, moving: false, busy: false, els: {} }

  function mapMsg (t, err) { var m = $('os-map-msg'); m.textContent = t || ''; m.classList.toggle('os-err', !!err); m.classList.toggle('os-hidden', !t) }

  function sub (a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
  function add (a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]] }
  function mul (a, k) { return [a[0] * k, a[1] * k, a[2] * k] }
  function len (a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) }
  function dot (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }

  function eyeAt (target, from, dist, tilt, side) {
    var v = sub(from, target), h = Math.sqrt(v[0] * v[0] + v[1] * v[1])
    var dx = h > 1e-6 ? v[0] / h : 0, dy = h > 1e-6 ? v[1] / h : -1
    return [target[0] + dx * dist * Math.cos(tilt), target[1] + dy * dist * Math.cos(tilt), target[2] + side * dist * Math.sin(tilt)]
  }

  function apply (Mx, p) { return [Mx[0] * p[0] + Mx[4] * p[1] + Mx[8] * p[2] + Mx[12], Mx[1] * p[0] + Mx[5] * p[1] + Mx[9] * p[2] + Mx[13], Mx[2] * p[0] + Mx[6] * p[1] + Mx[10] * p[2] + Mx[14]] }
  function mmul (A, B) { var C = new Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) { var t = 0; for (var k = 0; k < 4; k++) t += A[k * 4 + r] * B[c * 4 + k]; C[c * 4 + r] = t } return C }
  function minv (m) {
    var a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10]
    var A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C
    if (!det) return null
    var r = [A, (c * h - b * i), (b * f - c * e), B, (a * i - c * g), -(a * f - c * d), C, -(a * h - b * g), (a * e - b * d)].map(function (x) { return x / det })

    var out = [r[0], r[3], r[6], 0, r[1], r[4], r[7], 0, r[2], r[5], r[8], 0, 0, 0, 0, 1]
    var t = apply(out, [m[12], m[13], m[14]])
    out[12] = -t[0]; out[13] = -t[1]; out[14] = -t[2]
    return out
  }
  function toShown (p) { var a = Array.isArray(p) ? p : [p.x, p.y, p.z]; return F.T ? apply(F.T, a) : a }
  function toStored (a) { return F.Ti ? apply(F.Ti, a) : a }

  function turnMap (done) {
    var a = S.api, finished = false
    function end () { if (!finished) { finished = true; done() } }
    setTimeout(end, 4000)
    if (typeof a.getSceneGraph !== 'function' || typeof a.getMatrix !== 'function' || typeof a.setMatrix !== 'function') return end()
    a.getSceneGraph(function (err, root) {
      if (err || !root) return end()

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
    if (M.done && S.dataDone && !M.revealed) {
      M.revealed = true
      document.body.classList.add('os-map-ready')
      if (S.briefCode) { document.body.classList.remove('os-loading'); if (window.ArgusBrief) window.ArgusBrief.revealed(); return }
      var FX = window.OsintFX
      if (FX && document.getElementById('os-idus')) FX.intro(function () { document.body.classList.remove('os-loading') }, function () { setTimeout(function () { showGuide(false) }, 300) })
      else setTimeout(function () { document.body.classList.remove('os-loading') }, 150)
      startSoundTick()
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
              if (!err && cam) {
                M.cam = { position: cam.position, target: F.T ? apply(F.T, cam.target) : cam.target }
                M.home = M.cam.target.slice()
                M.d0 = len(sub(cam.position, cam.target)) || 100
              }
              ;(S.cfgReady || Promise.resolve()).catch(function () {}).then(function () { setWater(S.cfg && S.cfg.water); setStartView(false, function () {
                S.ready = true
                a.addEventListener('click', onMapClick, { pick: 'slow' })
                calibrate(function () { syncPins(); loopPins(); setTimeout(mapDone, 350); if (S.pickMode) startPickMode(); try { if (localStorage.getItem('os_view_mode') === '2d' && FL.m) setMode('2d') } catch (e) {} })
                var want = new URLSearchParams(location.search).get('place')
                if (want) setTimeout(function () { flyTo(want) }, 600)
              }) })
            }) })
          })
        },
        error: function () { mapMsg('The State of San Andreas map could not load. Please refresh the page.', true); mapDone() },
        autostart: 1, preload: 1, camera: 0, ui_infos: 0, ui_watermark_link: 1, ui_inspector: 0, ui_settings: 0, ui_vr: 0, ui_ar: 0,
        ui_help: 0, ui_annotations: 0, ui_hint: 0, ui_loading: 0, ui_start: 0, annotations_visible: 0, scrollwheel: 1
      })
    } catch (e) { mapMsg('The State of San Andreas map could not load. Please refresh the page.', true); mapDone() }
  }

  function refreshCam (then) {
    if (!S.api) return
    S.api.getCameraLookAt(function (err, cam) { if (!err && cam) { M.cam = { position: cam.position, target: cam.target }; if (then) then() } })
  }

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

  function keepAbove () {
    if (CS && CS.b) M.cam = { position: CS.b.position, target: CS.b.target }
    if (!M.cam || M.fixing) return
    var v = sub(M.cam.position, M.cam.target), d = len(v)
    var h = Math.sqrt(v[0] * v[0] + v[1] * v[1])
    var tilt = Math.atan2(v[2] * M.side, h)
    if (tilt >= UNDER) return
    M.fixing = true
    var eye = eyeAt(M.cam.target, M.cam.position, d, BACK_TO, M.side)
    S.api.setCameraLookAt(eye, M.cam.target, 0.5, function () { setTimeout(function () { M.fixing = false }, 600) })
  }

  function pinPic (p) { var g = p.gang_id ? gang(p.gang_id) : null; return p.pin_icon || (g && g.logo_url) || '' }
  function pinFace (p) {
    var c = cat(p.category_id), pic = pinPic(p)
    return pic ? '<img src="' + esc(pic) + '" alt="" loading="lazy"/>' : icon(c.icon)
  }

  var THREAT_COLOR = { low: '#5FAE5A', medium: '#D9A83A', high: '#E0762E', critical: '#E0453A' }
  var THREAT_BARS = { low: 1, medium: 2, high: 3, critical: 4 }
  function threatOf (p) { var g = p.gang_id ? gang(p.gang_id) : null; return g && THREAT_BARS[g.threat] ? g.threat : '' }
  function threatBars (t) {
    if (!t) return ''
    var h = '<i class="os-thr" title="' + t + ' threat">'
    for (var i = 1; i <= 4; i++) h += '<b class="' + (i <= THREAT_BARS[t] ? 'on' : '') + '"></b>'
    return h + '</i>'
  }
  function colorOf (p) { var t = threatOf(p); return t ? THREAT_COLOR[t] : cat(p.category_id).color }

  function syncPins () {
    var layer = $('os-pins')
    var want = shown().filter(function (p) { return p.pos })
    var over = want.length > MAX_PINS
    if (over) want = want.slice(0, MAX_PINS)
    var keep = {}
    want.forEach(function (p) {
      var id = String(p.id), c = cat(p.category_id), el = M.els[id]
      if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'os-mpin off'; el.setAttribute('data-pin', id); layer.appendChild(el); M.els[id] = el }
      var t = threatOf(p)
      el.style.setProperty('--c', colorOf(p))
      el.classList.toggle('restricted', p.visibility === 'restricted')
      el.classList.toggle('sel', S.sel === id)
      el.className = el.className.replace(/\bthr-\w+/g, '').trim() + (t ? ' thr-' + t : '')
      var html = pinFace(p) + threatBars(t) + '<span>' + esc(p.name) + '</span>'
      if (el._html !== html) { el.innerHTML = html; el._html = html }
      el.setAttribute('aria-label', p.name)
      el._sp = [p.pos.x, p.pos.y, p.pos.z]
      el.classList.toggle('lore', !!p.is_lore)
      keep[id] = 1
    })
    Object.keys(M.els).forEach(function (id) { if (!keep[id]) { M.els[id].remove(); delete M.els[id] } })
    S.pins = Object.keys(M.els)
    if (over && !M.warned) { M.warned = true; toast('Showing the first ' + MAX_PINS + ' pins. Use the filters to see the others.') }
    updatePins()
  }

  var P = { fov: 45, fovIsWide: false, right: [1, 0, 0], lastKey: '', still: 0, checked: '' }
  function cross (a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] }
  function norm (a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
  function project (p, W, H) {
    var cam = M.cam; if (!cam) return null
    var f = norm(sub(cam.target, cam.position))
    var r = cross(f, [0, 0, 1])
    if (len(r) < 1e-4) r = P.right; else { r = norm(r); P.right = r }
    var u = cross(r, f)
    var d = sub(p, cam.position), z = dot(d, f)
    if (z <= 1e-6) return null
    var t = Math.tan(P.fov * Math.PI / 360)
    var ty = P.fovIsWide ? t * H / W : t, tx = ty * W / H
    return [W / 2 * (1 + dot(d, r) / (z * tx)), H / 2 * (1 - dot(d, u) / (z * ty))]
  }

  function calibrate (done) {
    var a = S.api, left = 2, finished = false
    function end () { if (!finished) { finished = true; if (done) done() } }
    function one () { if (--left <= 0) end() }
    setTimeout(end, 2500)
    try {
      if (typeof a.getFov === 'function') a.getFov(function (err, fov) { if (!err && fov > 1 && fov < 170) P.fov = fov; P.checked += 'fov ' + (+P.fov).toFixed(1) + ' · '; one() })
      else { P.checked += 'no fov (45) · '; one() }
    } catch (e) { one() }
    try {
      if (typeof a.getWorldToScreenCoordinates === 'function' && M.cam) {
        var probe = add(M.cam.target, mul(norm(cross(norm(sub(M.cam.target, M.cam.position)), [0, 0, 1])), len(sub(M.cam.target, M.cam.position)) * 0.2))
        a.getWorldToScreenCoordinates(probe, function (err, res) {
          var W = $('os-map').clientWidth, H = $('os-map').clientHeight, c = res && (res.canvasCoord || res.glCoord)
          if (!err && c && W) {
            P.fovIsWide = false; var tall = project(probe, W, H)
            P.fovIsWide = true; var wide = project(probe, W, H)
            var dpr = window.devicePixelRatio || 1
            var best = null
            ;[1, dpr].forEach(function (k) {
              var x = c[0] / k
              ;[[tall, false], [wide, true]].forEach(function (o) { if (o[0]) { var e = Math.abs(o[0][0] - x); if (!best || e < best.e) best = { e: e, wide: o[1] } } })
            })
            P.fovIsWide = best ? best.wide : false
            P.checked += 'map says x=' + Math.round(c[0]) + ' · lens ' + (P.fovIsWide ? 'wide' : 'tall')
          } else { P.fovIsWide = false; P.checked += 'no map answer' }
          one()
        })
      } else { P.checked += 'no map check'; one() }
    } catch (e) { P.checked += 'map check failed'; one() }
  }

  function paintDraft (drop) {
    var e = S.editing, el = M.draft
    if (!e || !e.pos) { if (el) { el.remove(); M.draft = null } return }
    if (!el) { el = M.draft = document.createElement('div'); el.className = 'os-mpin os-draft off'; $('os-pins').appendChild(el) }
    var c = cat(e.category_id)
    el.style.setProperty('--c', c.color)
    el.innerHTML = pinFace(e) + '<span>' + esc(e.name || 'New place') + ' · not saved</span>'
    el._sp = [e.pos.x, e.pos.y, e.pos.z]
    if (drop) { el.classList.remove('os-drop'); void el.offsetWidth; el.classList.add('os-drop') }
    updatePins()
  }
  function viewReady () { return M.mode === '2d' ? !!FL.m : !!M.cam }
  function screenOf (sp, W, H, offY) {
    if (M.mode === '2d') { var q = toFlat(sp); return q ? [q[0] * FL.s + FL.tx, q[1] * FL.s + FL.ty] : null }
    var s0 = project(toShown(sp), W, H)
    return s0 ? [s0[0], s0[1] + offY] : null
  }
  function updatePins () {
    var ids = Object.keys(M.els)
    var frame = $('os-map'), W = frame.clientWidth, H = frame.clientHeight, shown = 0
    var offY = frame.offsetTop || 0
    if (M.mode === '2d') { var wr = $('os-map-wrap'); W = wr.clientWidth; H = wr.clientHeight; offY = 0 }
    if (M.draft && viewReady()) {
      var ds = screenOf(M.draft._sp, W, H, offY)
      if (ds) { M.draft.style.transform = 'translate(' + ds[0].toFixed(1) + 'px,' + ds[1].toFixed(1) + 'px)'; M.draft.classList.remove('off') } else M.draft.classList.add('off')
    }
    drawZones(false, W, H, offY)
    if (HOOK.draw) HOOK.draw(W, H, offY)
    if (!viewReady() || !ids.length) { placeBubble(); return }
    ids.forEach(function (id) {
      var el = M.els[id], s = screenOf(el._sp, W, H, offY)
      var show = !!s && s[0] > -40 && s[1] > -40 && s[0] < W + 40 && s[1] < H + offY + 60
      if (show) {
        var tr = 'translate(' + s[0].toFixed(1) + 'px,' + s[1].toFixed(1) + 'px)'
        if (el._tr !== tr) { el.style.transform = tr; el._tr = tr }
        if (el._off !== false) { el.classList.remove('off'); el._off = false }
        el._xy = s; shown++
      } else { if (el._off !== true) { el.classList.add('off'); el._off = true } el._xy = null }
    })
    M.shownCount = shown
    placeBubble()
  }

  var CS = { inflight: 0, seq: 0, applied: 0, a: null, b: null, still: 0, key: '' }
  function lerpCam (now) {
    var A = CS.a, B = CS.b
    if (!B) return null
    if (!A || B.t <= A.t || CS.still > 1) return { position: B.position, target: B.target }
    var k = Math.min(now - B.t, 90) / (B.t - A.t)
    if (k <= 0) return { position: B.position, target: B.target }
    return { position: add(B.position, mul(sub(B.position, A.position), k)), target: add(B.target, mul(sub(B.target, A.target), k)) }
  }
  function loopPins () {
    if (M.looping) return
    M.looping = true
    ;(function tick () {
      requestAnimationFrame(tick)
      if (document.hidden || !S.api || !S.ready) return
      var now = performance.now()
      if (CS.inflight >= 3 && now - (CS.lastReply || now) > 1000) CS.inflight = 0

      CS.frame = (CS.frame || 0) + 1
      var idle = CS.still > 20 && !M.fixing
      if (CS.inflight < (idle ? 1 : 3) && (!idle || CS.frame % 10 === 0)) {
        var id = ++CS.seq, sent = now
        CS.inflight++
        S.api.getCameraLookAt(function (err, cam) {
          CS.inflight = Math.max(0, CS.inflight - 1); CS.lastReply = performance.now()
          if (err || !cam || id < CS.applied) return
          CS.applied = id
          var key = cam.position.map(function (v) { return v.toFixed(3) }).join() + '|' + cam.target.map(function (v) { return v.toFixed(3) }).join()
          if (key === CS.key) { if (++CS.still === 20) keepAbove() ; return }
          CS.key = key; CS.still = 0
          CS.a = CS.b; CS.b = { t: sent, position: cam.position, target: cam.target }
        })
      }
      var c = lerpCam(now)
      if (c) {
        var k2 = c.position.join() + c.target.join()
        if (k2 !== M.lastDrawn) { M.lastDrawn = k2; M.cam = c; if (M.mode !== '2d') updatePins() }
      }
    })()
  }

  function soundTick () {
    if (!M.cam || !window.OsintFX || !window.OsintFX.hudOn) return
    var key = M.cam.position.join() + M.cam.target.join()
    if (key === M.hudKey) return
    M.hudKey = key
    var tg = M.cam.target, pos = M.cam.position
    var startD = M.start ? len(sub(M.start.position, M.start.target)) : len(sub(pos, tg))
    var v = sub(tg, pos), heading = Math.atan2(v[0], v[1]) * 180 / Math.PI
    var scale = 2000 / (startD || 1)
    window.OsintFX.hud({ x: tg[0] * scale, y: tg[1] * scale, alt: Math.max(0, (pos[2] - tg[2]) * M.side) * scale * 0.5, heading: heading })
  }
  function startSoundTick () { if (!M.soundT) M.soundT = setInterval(soundTick, 300) }

  function flyTo (id) {
    var p = place(id)
    if (p && p.pos && M.mode === '2d') return flatCenter([p.pos.x, p.pos.y, p.pos.z], 0.9)
    if (!S.api || !S.ready || !p || !p.pos) return
    var target = toShown(p.pos)
    var from = M.cam ? add(target, sub(M.cam.position, M.cam.target)) : add(target, [0, -1, 1])
    var startD = M.start ? len(sub(M.start.position, M.start.target)) : 100
    var d = Math.max(startD * 0.22, 1)
    var v = M.cam ? sub(M.cam.position, M.cam.target) : [0, -1, 1]
    var tilt = Math.max(Math.atan2(v[2] * M.side, Math.sqrt(v[0] * v[0] + v[1] * v[1])), 35 * Math.PI / 180)
    S.api.setCameraLookAt(eyeAt(target, from, d, tilt, M.side), target, 1.2)
  }

  function onMapClick (info) {
    if (!info || !info.position3D || M.mode === '2d') return
    var p = info.position3D, sp = toStored([+p[0], +p[1], +p[2]])
    if (S.cal) return calClick3d(sp)
    mapClickStored(sp, M.cam ? toStored(M.cam.position) : null)
  }
  function mapClickStored (sp, se) {
    if (HOOK.click && sp && HOOK.click(sp, se)) return
    if (S.drawing) { S.drawing.pts.push(sp); paintDrawBar(); drawZones(true); return }
    if (!S.picking) return
    var pos = { x: sp[0], y: sp[1], z: sp[2] }
    var eye = se ? { x: se[0], y: se[1], z: se[2] } : null
    stopPick()
    if (S.pickMode) return sendPickBack(pos, eye)
    if (S.editing) { S.editing.pos = pos; S.editing.eye = eye; paintPinStatus(); paintDraft(true) }
    toast('Pin placed. Click “Move pin” if it isn’t right.')
  }
  function mapUsable () {
    if (M.mode === '2d') { if (!FL.m) { toast('The satellite map isn’t lined up yet.', true); return false } return true }
    if (!S.api || !S.ready) { toast('The map is still loading. Try again in a moment.', true); return false }
    return true
  }
  function startPick () {
    if (!mapUsable()) return
    readEditor()
    var nm = S.editing && S.editing.name ? S.editing.name : ''
    $('os-pick-text').innerHTML = nm ? 'Click the exact spot for <b>' + esc(nm) + '</b>' : 'Click the exact spot on the map'
    S.picking = true; document.body.classList.add('os-picking'); $('os-pick').classList.remove('os-hidden')
    $('os-editor').classList.remove('open')
  }
  function stopPick () { S.picking = false; document.body.classList.remove('os-picking'); $('os-pick').classList.add('os-hidden'); if (S.editing) $('os-editor').classList.add('open') }

  function hexRgb (c) { var m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return null; var n = parseInt(m[1], 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, 1] }
  function setWater (c) {
    c = c || WATER
    document.body.style.setProperty('--water', c)
    var rgb = hexRgb(c)
    if (S.api && rgb && typeof S.api.setBackground === 'function') { try { S.api.setBackground({ color: rgb }) } catch (e) {} }
  }
  function saveSetting (body, msg, btn) {
    return busy(btn, api('POST', 'setting', { body: body })).then(function (d) { Object.keys(d).forEach(function (k) { S.cfg[k] = d[k] }); toast(msg) }).catch(function (e) { toast(e.message, true) })
  }

  function openCard (id, fly) {
    var p = place(id); if (!p) return
    if (S.zoneSel) { S.zoneSel = null; drawZones(true) }
    closeZoneEditor(true)
    S.sel = String(p.id); closeEditor(true)
    var c = cat(p.category_id), g = p.gang_id ? gang(p.gang_id) : null
    var photos = p.photos || []
    var cpic = pinPic(p), ct = threatOf(p)
    var h = '<div class="os-p-head">' + (cpic
      ? '<button type="button" class="os-ico pic big" data-pinpic title="Show bigger" style="--c:' + esc(colorOf(p)) + '"><img src="' + esc(cpic) + '" alt=""/>' + threatBars(ct) + '</button>'
      : '<span class="os-ico" style="--c:' + esc(colorOf(p)) + '">' + icon(c.icon) + threatBars(ct) + '</span>') +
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
    if (p.incident) h += '<div class="os-incident">' + incidentHtml(p.incident, true) + '</div>'
    if (p.is_lore) h += loreHtml(p)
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
        '<button type="button" class="os-btn os-btn-red" data-act="delete">Delete</button>'
    }
    h += '</div>'
    var card = $('os-card'); card.innerHTML = h; card.classList.add('open')
    paintList(); markPin()
    if (fly) flyTo(p.id)
    try { history.replaceState(null, '', '/osint?place=' + encodeURIComponent(p.id)) } catch (e) {}
    document.body.classList.remove('os-side-open')
  }
  function markPin () {
    Object.keys(M.els).forEach(function (id) { M.els[id].classList.toggle('sel', id === S.sel) })
    var b = $('os-bubble'), p = S.sel ? place(S.sel) : null
    if (!p) { b.classList.add('os-hidden'); return }
    var mine = canEdit() && canChange(p)
    b.innerHTML = '<b>' + esc(p.name) + '</b>' + (mine ? '<button type="button" class="os-btn" data-bub="edit">Edit</button><button type="button" class="os-btn os-btn-red" data-bub="delete">Delete</button>' : '')
    b.classList.toggle('only-name', !mine)
    placeBubble()
  }
  function placeBubble () {
    var b = $('os-bubble'); if (!b) return
    var el = S.sel ? M.els[S.sel] : null
    if (!el || !el._xy || !S.sel) { b.classList.add('os-hidden'); return }
    b.classList.remove('os-hidden')
    b.style.transform = 'translate(' + el._xy[0].toFixed(1) + 'px,' + el._xy[1].toFixed(1) + 'px)'
  }
  function closeCard () {
    $('os-card').classList.remove('open'); S.sel = null; paintList(); markPin()
    try { history.replaceState(null, '', '/osint') } catch (e) {}
  }

  function showHistory (id, btn) {
    var box = $('os-hist-box'); box.innerHTML = '<div class="os-sec">History</div><div class="os-help">Loading…</div>'
    return busy(btn, api('GET', 'history', { query: '&id=' + encodeURIComponent(id) }).then(function (d) {
      var list = d.history || []
      box.innerHTML = '<div class="os-sec">History</div>' + (list.length ? '<ul class="os-hist">' + list.map(function (h) {
        return '<li><b>' + esc(h.actor_name || h.actor_badge || 'Someone') + '</b> — ' + esc((h.changes || []).join(', ')) +
          '<small>' + esc(new Date(h.updated_at || h.created_at).toLocaleString()) + (h.save_count > 1 ? ' · ' + h.save_count + ' saves' : '') + '</small></li>'
      }).join('') + '</ul>' : '<div class="os-help">No changes recorded yet.</div>')
    }).catch(function (e) { box.innerHTML = '<div class="os-help">' + esc(e.message) + '</div>' }))
  }

  function askConfirm (title, text, okLabel) {
    return new Promise(function (done) {
      var box = $('os-confirm')
      $('os-confirm-title').textContent = title
      $('os-confirm-text').textContent = text || ''
      $('os-confirm-ok').textContent = okLabel || 'Delete'
      box.classList.remove('os-hidden')
      var finish = function (v) { box.classList.add('os-hidden'); box.onclick = null; document.removeEventListener('keydown', key, true); done(v) }
      var key = function (ev) { if (ev.key === 'Escape') { ev.stopPropagation(); finish(false) } if (ev.key === 'Enter') { ev.preventDefault(); finish(true) } }
      document.addEventListener('keydown', key, true)
      box.onclick = function (ev) {
        if (ev.target.closest('#os-confirm-ok')) finish(true)
        else if (ev.target.closest('#os-confirm-no') || ev.target === box) finish(false)
      }
      setTimeout(function () { $('os-confirm-ok').focus() }, 30)
    })
  }

  function removePlace (id, btn) {
    var p = place(id); if (!p) return
    var extra = p.gang_id ? 'The gang profile itself is kept — it will show under “Gangs not on the map yet”.'
      : p.is_incident ? 'Only the pin is removed from the map. The investigation report is NOT deleted and stays exactly as it is.' : ''
    askConfirm('Delete "' + p.name + '" from the map?', extra, p.is_incident ? 'Delete pin' : 'Delete').then(function (yes) {
      if (!yes) return
      busy(btn, api('POST', 'delete', { query: '&id=' + encodeURIComponent(id) }).then(function () {
        toast(p.is_incident ? 'Pin deleted. The investigation report is untouched.' : 'Deleted from the map.'); closeCard(); return load()
      })).catch(function (e) { toast(e.message, true) })
    })
  }

  function openLb (list, i) { S.lb = { list: list, i: i }; paintLb(); $('os-lightbox').classList.remove('os-hidden') }
  function paintLb () { var ph = S.lb.list[S.lb.i]; if (!ph) return; $('os-lb-img').src = ph.url; $('os-lb-cap').textContent = ph.caption || ''; $('os-lb-prev').style.display = $('os-lb-next').style.display = S.lb.list.length > 1 ? '' : 'none' }
  function stepLb (d) { var n = S.lb.list.length; S.lb.i = (S.lb.i + d + n) % n; paintLb() }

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
      var first = gangId && gc ? gc : (S.cats.find(function (c) { return !c.is_gang && !c.is_incident && !c.is_lore }) || S.cats[0])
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
    S.editing = null; stopPick(); $('os-editor').classList.remove('open'); paintDraft()
    if (!quiet) paintList()
  }

  function paintPinStatus () {
    var e = S.editing, el = $('os-pin-status'); if (!el) return
    el.className = 'os-pin-status ' + (e.pos ? 'ok' : 'no')
    el.innerHTML = '<span>' + (e.pos ? '✓ Pin is on the map' : 'Not on the map yet') + '</span><button type="button" class="os-btn" data-ed="pick">' + (e.pos ? 'Move pin' : 'Place pin') + '</button>'
  }

  function chipBox (id, list, ph) {
    return '<div class="os-chipbox" data-chipbox="' + id + '">' + (list || []).map(function (x, i) {
      return '<span class="os-chipi">' + esc(x) + '<button type="button" data-chiprm="' + id + ':' + i + '" aria-label="Remove">×</button></span>'
    }).join('') + '<input data-chipin="' + id + '" placeholder="' + esc(ph) + '" maxlength="120"/><button type="button" class="os-mini os-chipadd" data-chipadd="' + id + '" aria-label="Add">+</button></div>' +
      '<div class="os-help">Type a name and press Enter (or +).</div>'
  }
  function addChip (id, val) {
    var e = S.editing; if (!e) return false
    var v = String(val || '').trim(); if (!v) return false
    readEditor()
    e.gang = e.gang || {}
    var list = e.gang[id] = e.gang[id] || []
    v.split(/[,\n]/).map(function (x) { return x.trim() }).filter(Boolean).forEach(function (x) { if (list.indexOf(x) < 0) list.push(x) })
    paintEditor(); var inp = document.querySelector('[data-chipin="' + id + '"]'); if (inp) inp.focus()
    return true
  }
  function paintEditor () {
    var e = S.editing, c = cat(e.category_id)
    var oldBody = document.querySelector('#os-editor .os-p-body'), keepScroll = oldBody ? oldBody.scrollTop : 0
    var h = '<div class="os-p-head"><span class="os-ico" style="--c:' + esc(c.color) + '">' + icon(c.icon) + '</span>' +
      '<div class="os-p-title"><h2>' + (e.id ? 'Edit place' : 'Add a place') + '</h2><div>' + esc(c.name) + '</div></div>' +
      '<button type="button" class="os-x" data-close="editor" aria-label="Close">×</button></div><div class="os-p-body">'

    var heroPic = (e.photos[0] && e.photos[0].url) || ''
    if (!c.is_incident) h += '<div class="os-hero' + (heroPic ? '' : ' empty') + '">' + (heroPic ? '<img src="' + esc(heroPic) + '" alt=""/>' : '<div>No photos yet — add them below</div>') +
      '<span class="os-mpin os-hero-pin" style="--c:' + esc(c.color) + '">' + pinFace(e) + '</span></div>' +
      (e.photos.length > 1 ? '<div class="os-hero-thumbs">' + e.photos.map(function (ph, i) { return '<img src="' + esc(ph.url) + '" alt="" data-hero="' + i + '"' + (i === 0 ? ' class="on"' : '') + '/>' }).join('') + '</div>' : '')
    h += '<div class="os-field"><label>Category</label><select id="ed-cat">' + S.cats.filter(function (x) { return !x.is_incident || S.seesReports }).map(function (x) { return '<option value="' + esc(x.id) + '"' + (String(x.id) === String(e.category_id) ? ' selected' : '') + '>' + esc(x.name) + '</option>' }).join('') + '</select></div>'
    if (c.is_gang) {
      var choices = S.gangs.filter(function (g) { return S.unpinned.some(function (u) { return String(u) === String(g.id) }) || String(g.id) === String(e.gang_id) })
      h += '<div class="os-field"><label>Gang profile</label><select id="ed-gang"><option value="">+ New gang</option>' + choices.map(function (g) {
        return '<option value="' + esc(g.id) + '"' + (String(g.id) === String(e.gang_id) ? ' selected' : '') + '>' + esc(g.name) + '</option>'
      }).join('') + '</select><div class="os-help">Pick an existing gang from the old Gang Intel list, or make a new one.</div></div>'
    }
    if (c.is_incident) {
      var hs = S.homicides
      h += '<div class="os-field"><label>Investigation report (homicide)</label>' + (hs === null
        ? '<div class="os-help">Loading homicide reports…</div>'
        : !hs.length ? '<div class="os-help">No homicide reports found. A report’s “Highest Type of Offense” must say homicide or murder.</div>'
        : '<select id="ed-report"><option value="">— Choose a report —</option>' + hs.map(function (r) {
          var taken = r.pinned && String(r.pinned) !== String(e.id || '')
          return '<option value="' + esc(r.id) + '"' + (String(r.id) === String(e.report_id || '') ? ' selected' : '') + (taken ? ' disabled' : '') + '>' + esc((r.case_number ? r.case_number + ' · ' : '') + (r.title || 'Untitled') + (taken ? ' (already pinned)' : '')) + '</option>'
        }).join('') + '</select>') + '<div class="os-help">Everything else (victims, suspects, offense, status, lead investigator, incident report, expert witnesses) is taken from the report.</div></div>'
      if (hs === null) loadHomicides()
    } else
    h += '<div class="os-field"><label>Name</label><input id="ed-name" maxlength="120" value="' + esc(e.name) + '" placeholder="e.g. Bean Machine Coffee"/></div>'
    h += '<div class="os-field"><label>Location on map</label><div id="os-pin-status"></div><div class="os-help">Click “Place pin”, then click the exact spot on the map (3D or Satellite).</div></div>'
    if (!c.is_incident) h += '<div class="os-row"><div class="os-field"><label>Area</label><input id="ed-area" list="ed-areas" maxlength="120" value="' + esc(e.area) + '" placeholder="e.g. Vinewood"/>' +
      '<datalist id="ed-areas">' + Array.from(new Set(S.places.map(function (p) { return p.area }).filter(Boolean))).map(function (a) { return '<option value="' + esc(a) + '">' }).join('') + '</datalist></div>' +
      '<div class="os-field"><label>Last checked</label><input id="ed-ver" type="date" value="' + esc(e.verified_at || '') + '"/></div></div>'
    h += '<div class="os-field"><label>Who can see it</label><div class="os-seg" id="ed-vis">' +
      '<button type="button" data-v="public" class="' + (e.visibility === 'public' ? 'on' : '') + '">Everyone</button>' +
      '<button type="button" data-v="restricted" class="' + (e.visibility === 'restricted' ? 'on' : '') + '">Restricted</button></div>' +
      '<div class="os-help">' + (c.is_incident ? 'Everyone: anyone who opens the map sees all the report details below (including the public, if the map is public). Restricted: only people allowed “ARGUS · Restricted places” see it; for everyone else it doesn’t exist.' : 'Restricted places are only shown to people allowed in User Management → Access Control (“ARGUS · Restricted places”).') + '</div></div>'
    if (c.is_incident) {

      var det = e.report_id && S.incPreview && String(S.incPreview.id) === String(e.report_id) ? S.incPreview.detail : null
      h += '<div class="os-field"><span class="os-lab">From the report</span>' + (!e.report_id ? '<div class="os-help">Choose a report to see what the pin will show.</div>'
        : det ? '<div class="os-inc-prev">' + incidentHtml(det, false) + '</div>' : '<div class="os-help">Loading the report…</div>') + '</div>'
      if (e.report_id && !det) loadIncidentPreview(e.report_id)
      h += '</div><div class="os-p-foot"><button type="button" class="os-btn os-btn-gold" data-ed="save">' + (e.id ? 'Save changes' : 'Add to map') + '</button><button type="button" class="os-btn" data-close="editor">Cancel</button></div>'
      $('os-editor').innerHTML = h
      var nb0 = document.querySelector('#os-editor .os-p-body'); if (nb0) nb0.scrollTop = keepScroll
      paintDraft(false); paintPinStatus()
      return
    }
    if (c.is_lore) {
      h += '<div class="os-row"><div class="os-field"><label>Type</label><select id="ed-lore-type">' + Object.keys(LORE_TYPES).map(function (k) { return '<option value="' + k + '"' + ((e.lore_type || 'sighting') === k ? ' selected' : '') + '>' + LORE_TYPES[k] + '</option>' }).join('') + '</select></div>' +
        '<div class="os-field"><label>Last sighted</label><input id="ed-lore-seen" type="datetime-local" value="' + esc(localDT(e.lore_seen_at)) + '"/></div></div>'
    }
    if (c.is_gang) {
      var g = e.gang || {}
      h += '<div class="os-gang-box"><div class="os-lab" style="color:#D98A80;margin-bottom:8px">Gang profile</div>' +
        '<div class="os-row"><div class="os-field"><label>Threat</label><select id="ed-threat">' + THREATS.map(function (t) { return '<option' + (g.threat === t ? ' selected' : '') + '>' + t + '</option>' }).join('') + '</select></div>' +
        '<div class="os-field"><label>Sector</label><input id="ed-sector" maxlength="80" value="' + esc(g.sector || '') + '"/></div></div>' +
        '<div class="os-field"><span class="os-lab">Known OG</span>' + chipBox('known_og', g.known_og, 'Add a name…') + '</div>' +
        '<div class="os-field"><span class="os-lab">Known members (' + (g.known_members || []).length + ')</span>' + chipBox('known_members', g.known_members, 'Add a member…') + '</div>' +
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
      '</div><div class="os-row" style="gap:6px;margin-top:6px"><input id="ed-pin-url" placeholder="…or paste a picture link (https://)" style="padding:7px 8px;border:1px solid var(--line);border-radius:6px;background:#060B17;outline:none"/>' +
      '<button type="button" class="os-btn" data-ed="pin-link" style="flex:none">Use link</button></div>' +
      '<div class="os-help">A small logo shown as the pin on the map. Without one, ' + (pc.is_gang ? 'the gang logo or ' : '') + 'the category icon is used.</div></div>'
    h += '<div class="os-field"><span class="os-lab">Photos</span><div class="os-ph-edit">' + e.photos.map(function (ph, i) {
      return '<div><img src="' + esc(ph.url) + '" alt=""/><button type="button" data-prm="' + i + '" aria-label="Remove photo">×</button></div>'
    }).join('') + '</div>' +
      '<div class="os-row" style="gap:6px"><label class="os-btn" style="flex:none">Upload<input type="file" id="ed-file" accept="image/png,image/jpeg,image/webp" multiple hidden/></label>' +
      '<input id="ed-photo-url" placeholder="…or paste a picture link (https://)" style="padding:7px 8px;border:1px solid var(--line);border-radius:6px;background:#060B17;outline:none"/>' +
      '<button type="button" class="os-btn" data-ed="add-photo" style="flex:none">Add</button></div></div>'
    h += '</div><div class="os-p-foot"><button type="button" class="os-btn os-btn-gold" data-ed="save">' + (e.id ? 'Save changes' : 'Add to map') + '</button><button type="button" class="os-btn" data-close="editor">Cancel</button></div>'
    $('os-editor').innerHTML = h
    var nb = document.querySelector('#os-editor .os-p-body'); if (nb) nb.scrollTop = keepScroll
    paintDraft(false)
    paintPinStatus()
  }

  function readEditor () {
    var e = S.editing; if (!e) return
    var v = function (id) { var el = $(id); return el ? el.value : '' }
    if ($('ed-lore-type')) { e.lore_type = v('ed-lore-type'); var ls = v('ed-lore-seen'); e.lore_seen_at = ls ? new Date(ls).toISOString() : null }
    if ($('ed-report')) { e.report_id = v('ed-report'); var hr = (S.homicides || []).find(function (r) { return String(r.id) === String(e.report_id) }); e.name = hr ? (hr.title || 'Homicide incident') : '' }
    else e.name = v('ed-name'); e.area = v('ed-area'); e.verified_at = v('ed-ver'); e.description = v('ed-desc')
    e.tags = v('ed-tags').split(',').map(function (t) { return t.trim() }).filter(Boolean)
    e.details = e.details.map(function (d, i) { var k = document.querySelector('[data-dk="' + i + '"]'), vv = document.querySelector('[data-dv="' + i + '"]'); return { k: k ? k.value : d.k, v: vv ? vv.value : d.v } })
    if ($('ed-threat')) {
      e.gang = e.gang || {}
      e.gang.threat = v('ed-threat'); e.gang.sector = v('ed-sector'); e.gang.bio = v('ed-bio')

      ;['known_og', 'known_members'].forEach(function (k) {
        var inp = document.querySelector('[data-chipin="' + k + '"]'), t = inp ? inp.value.trim() : ''
        e.gang[k] = e.gang[k] || []
        if (t && e.gang[k].indexOf(t) < 0) { e.gang[k].push(t); inp.value = '' }
      })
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
    var lab = document.getElementById('ed-file'); lab = lab && lab.closest('label')
    var list = Array.from(files || []).slice(0, 12)
    if (!list.length) return
    toast('Uploading ' + list.length + (list.length === 1 ? ' picture…' : ' pictures…'))
    busy(lab, list.reduce(function (pr, f) {
      return pr.then(function () {
        return shrinkImage(f).then(function (data) { return api('POST', 'upload', { body: { data: data } }) })
          .then(function (d) { if (S.editing) S.editing.photos.push({ url: d.url, caption: '' }) })
      })
    }, Promise.resolve())).then(function () { if (S.editing) { paintEditor(); toast('Pictures added. Remember to save.') } })
      .catch(function (e) { if (S.editing) paintEditor(); toast(e.message, true) })
  }

  function save () {
    readEditor()
    var e = S.editing
    if (cat(e.category_id).is_incident && !e.report_id) { toast('Choose the investigation report for this homicide.', true); return }
    if (!e.name.trim()) { toast('The place needs a name.', true); return }
    if (!e.pos) { toast('Place the pin on the map first.', true); return }
    var btn = document.querySelector('[data-ed="save"]')
    var body = { id: e.id, category_id: e.category_id, name: e.name.trim(), area: e.area, description: e.description, details: e.details.filter(function (d) { return d.k.trim() && d.v.trim() }),
      tags: e.tags, photos: e.photos, pos: e.pos, eye: e.eye, pin_icon: e.pin_icon || null, visibility: e.visibility, verified_at: e.verified_at || null, gang_id: e.gang_id || null, gang: cat(e.category_id).is_gang ? e.gang : undefined, report_id: e.report_id || null, lore_type: e.lore_type || null, lore_seen_at: e.lore_seen_at || null }
    var id
    if (cat(e.category_id).is_lore) S.showLore = true
    if (cat(e.category_id).is_incident) S.showIncidents = true
    var logoUrl = body.gang && body.gang.logo_url
    busy(btn, (logoUrl && /^https:/i.test(logoUrl) ? copyLink(logoUrl).then(function (u) { body.gang.logo_url = u }) : Promise.resolve())
      .then(function () { return api('POST', 'save', { body: body }) })
      .then(function (d) { id = d.place.id; return load() })
      .then(function () { return waitForPin(id) })
    ).then(function () {
      S.editing = null; $('os-editor').classList.remove('open'); paintDraft()
      openCard(id, true)
      var el = M.els[String(id)]; if (el) { el.classList.remove('os-drop'); void el.offsetWidth; el.classList.add('os-drop') }
      toast(e.id ? 'Saved.' : 'Added to the map.')
    }).catch(function (er) {
      toast(er.message, true)
    })
  }

  var VIEW_SVG = { all: 'M4 6h16M4 12h16M4 18h16', police: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z', hospital: 'M4 8h16v13H4z M12 11v6 M9 14h6', store: 'M4 9l1.5-5h13L20 9 M4 9h16v1a3 3 0 0 1-5.3 2 3 3 0 0 1-5.4 0A3 3 0 0 1 4 10z M5 12v9h14v-9' }
  function viewIcon (k) { return VIEW_SVG[k] ? '<svg viewBox="0 0 24 24"><path d="' + VIEW_SVG[k] + '"/></svg>' : icon(k) }
  function defaultViews () {
    var by = function (fn) { return S.cats.filter(fn).map(function (c) { return String(c.id) }) }
    var plain = function (c) { return !c.is_gang && !c.is_incident && !c.is_lore }
    return [
      { id: 'gangs', name: 'Gangs', icon: 'gang', cats: by(function (c) { return c.is_gang }), zones: ['gang'] },
      { id: 'law', name: 'Law enforcement', icon: 'police', cats: by(function (c) { return plain(c) && /police|sheriff|law|ranger|fib|swat|state patrol|cib|lspd|lscs|sasp/i.test(c.name) }), zones: ['jurisdiction'] },
      { id: 'business', name: 'Businesses', icon: 'store', cats: by(function (c) { return plain(c) && /restaurant|store|shop|gas|clothing|bar|night ?club|mechanic|bank|caf|diner|dealer/i.test(c.name) && !/motorcycle|police/i.test(c.name) }), zones: [] },
      { id: 'medical', name: 'Medical', icon: 'hospital', cats: by(function (c) { return plain(c) && /hospital|medical|clinic|ems|health|pharmac/i.test(c.name) }), zones: [] },
      { id: 'sectors', name: 'Sectors', icon: 'zone', cats: [], zones: ['jurisdiction', 'other'] }
    ]
  }
  function viewVisible (v) {
    if (v.cats.some(function (id) { var c = cat(id); return c && c.is_incident }) && !S.seesReports && v.cats.every(function (id) { var c = cat(id); return c && c.is_incident })) return false
    return v.cats.length || v.zones.length
  }
  function paintViews () {
    var bar = $('os-views'); if (!bar) return
    var vs = (S.views || []).filter(viewVisible)
    bar.innerHTML = '<button type="button" class="os-view' + (!S.view ? ' on' : '') + '" data-view="">' + viewIcon('all') + '<span>All</span></button>' +
      vs.map(function (v) { return '<button type="button" class="os-view' + (S.view === v.id ? ' on' : '') + '" data-view="' + esc(v.id) + '">' + viewIcon(v.icon) + '<span>' + esc(v.name) + '</span></button>' }).join('')
    bar.classList.toggle('os-hidden', !vs.length)
    var lb = $('os-lore-btn')
    if (lb) {
      var nl = S.places.filter(function (p) { return p.is_lore }).length
      lb.classList.toggle('os-hidden', !nl); lb.classList.toggle('on', !!S.showLore); lb.setAttribute('aria-pressed', S.showLore ? 'true' : 'false')
      $('os-lore-n').textContent = nl
    }
    var ib = $('os-inc-btn')
    if (ib) {
      ib.classList.toggle('os-hidden', !S.places.some(function (p) { return p.is_incident }))
      ib.classList.toggle('on', !!S.showIncidents)
      ib.setAttribute('aria-pressed', S.showIncidents ? 'true' : 'false')
      $('os-inc-n').textContent = S.places.filter(function (p) { return p.is_incident }).length
    }
  }
  function applyView (id) {
    var v = id ? (S.views || []).find(function (x) { return x.id === id }) : null
    if (!v || S.view === id) { S.view = null; S.viewCats = null; S.viewZones = null }
    else { S.view = v.id; S.viewCats = new Set(v.cats.map(String)); S.viewZones = v.zones.slice() }
    paintViews(); refresh(); drawZones(true)
    if (S.sel && !shown().some(function (p) { return String(p.id) === S.sel })) closeCard()
    if (S.zoneSel) { var z = zoneById(S.zoneSel); if (z && !zoneShown(z)) closeZone() }
  }

  function isOurPhoto (u) { return /\/storage\/v1\/object\/public\/osint-photos\//.test(u) }
  function copyLink (u) {
    if (isOurPhoto(u)) return Promise.resolve(u)
    return api('POST', 'upload-link', { body: { url: u } }).then(function (d) { return d.url })
  }

  var REDACTED = '<span class="os-person-pic redacted" title="No picture in the investigation report"><i>REDACTED</i></span>'
  function personHtml (x, picKey, sub) {
    var pic = picKey ? x[picKey] : ''
    var face = pic ? '<button type="button" class="os-person-pic" data-pic="' + esc(pic) + '" data-cap="' + esc(x.name || '') + '"><img src="' + esc(pic) + '" alt="" loading="lazy" data-redact/></button>'
      : picKey ? REDACTED : '<span class="os-person-pic none"><svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg></span>'
    return '<div class="os-person">' + face +
      '<div><b>' + esc(x.name || 'Unknown') + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div></div>'
  }
  function incidentHtml (d, withLink) {
    var h = '<div class="os-inc-head"><span class="os-sec" style="margin:0">Homicide</span>' + (d.case_number ? '<span class="os-inc-case">' + esc(d.case_number) + '</span>' : '') + '</div>'
    if (d.title) h += '<div class="os-inc-title">' + esc(d.title) + '</div>'
    h += '<dl class="os-kv">' +
      (d.date || d.time ? '<dt>When</dt><dd>' + esc([d.date ? when(d.date) : '', d.time || ''].filter(Boolean).join(' · ')) + '</dd>' : '') +
      (d.offense ? '<dt>Offense</dt><dd>' + esc(d.offense) + '</dd>' : '') +
      (d.status ? '<dt>Status</dt><dd><span class="os-inc-status ' + esc(String(d.status).toLowerCase()) + '">' + esc(d.status) + '</span></dd>' : '') +
      (d.lead ? '<dt>Lead investigator</dt><dd>' + esc(d.lead) + '</dd>' : '') + '</dl>'
    if ((d.victims || []).length) h += '<div class="os-sec">Victim' + (d.victims.length > 1 ? 's' : '') + '</div>' + d.victims.map(function (v) { return personHtml(v, 'photo', v.occupation) }).join('')
    if ((d.suspects || []).length) h += '<div class="os-sec">Suspect' + (d.suspects.length > 1 ? 's' : '') + '</div>' + d.suspects.map(function (v) { return personHtml(v, 'photo', v.occupation) }).join('')
    if ((d.experts || []).length) h += '<div class="os-sec">Expert witness' + (d.experts.length > 1 ? 'es' : '') + '</div>' + d.experts.map(function (v) { return personHtml(v, '', v.expertise || v.occupation) }).join('')
    if (d.report) h += '<div class="os-sec">Incident report</div><div class="os-inc-report" data-increp>' + esc(d.report) + '</div><button type="button" class="os-linkbtn" data-increp-more>Read more</button>'
    if (withLink && d.link) h += '<a class="os-btn" style="margin-top:10px;text-decoration:none" href="' + esc(d.link) + '">Open the investigation report</a>'
    return h
  }
  function loadIncidentPreview (rid) {
    if (S.incLoading === String(rid)) return
    S.incLoading = String(rid)
    api('GET', 'incident-preview', { query: '&report=' + encodeURIComponent(rid) }).then(function (d) { S.incPreview = { id: rid, detail: d.detail } })
      .catch(function (e) { S.incPreview = { id: rid, detail: { title: e.message } } })
      .then(function () { S.incLoading = null; if (S.editing && String(S.editing.report_id) === String(rid)) { readEditor(); paintEditor() } })
  }

  var FL = { m: null, inv: null, z: 0, s: 0.1, tx: 0, ty: 0, W: 8192, IMG: 8000, tiles: {}, ready: false }
  function loadFlat (f) {
    FL.m = null; FL.inv = null
    if (f && Array.isArray(f.m) && f.m.length === 6) {
      var m = f.m, det = m[0] * m[4] - m[1] * m[3]
      if (Math.abs(det) > 1e-12) { FL.m = m; FL.inv = [m[4] / det, -m[1] / det, -m[3] / det, m[0] / det]; FL.z = +f.z || 0 }
    }
    paintModeSwitch()
  }
  function toFlat (sp) { if (!FL.m) return null; var m = FL.m; return [m[0] * sp[0] + m[1] * sp[1] + m[2], m[3] * sp[0] + m[4] * sp[1] + m[5]] }
  function groundZ (x, y) {
    var best = null, bd = Infinity
    S.places.forEach(function (p) { if (!p.pos) return; var d = Math.hypot(p.pos.x - x, p.pos.y - y); if (d < bd) { bd = d; best = p.pos.z } })
    return best === null ? FL.z : best
  }
  function fromFlat (u, v) {
    if (!FL.m) return null
    var m = FL.m, a = u - m[2], b = v - m[5]
    var x = FL.inv[0] * a + FL.inv[1] * b, y = FL.inv[2] * a + FL.inv[3] * b
    return [x, y, groundZ(x, y)]
  }
  function fitAffine (pairs) {
    var A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bu = [0, 0, 0], bv = [0, 0, 0]
    pairs.forEach(function (q) { var r = [q.p[0], q.p[1], 1]; for (var i = 0; i < 3; i++) { for (var j = 0; j < 3; j++) A[i][j] += r[i] * r[j]; bu[i] += r[i] * q.q[0]; bv[i] += r[i] * q.q[1] } })
    function solve (M3, b) {
      var a = M3.map(function (r, i) { return r.concat([b[i]]) })
      for (var c = 0; c < 3; c++) {
        var piv = c; for (var r = c + 1; r < 3; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r
        var t = a[c]; a[c] = a[piv]; a[piv] = t
        if (Math.abs(a[c][c]) < 1e-9 * (Math.abs(a[0][0]) + 1)) return null
        for (var r2 = 0; r2 < 3; r2++) if (r2 !== c) { var f = a[r2][c] / a[c][c]; for (var k = c; k < 4; k++) a[r2][k] -= f * a[c][k] }
      }
      return [a[0][3] / a[0][0], a[1][3] / a[1][1], a[2][3] / a[2][2]]
    }
    var U = solve(A, bu), V = solve(A, bv)
    return U && V ? U.concat(V) : null
  }
  function flatSize () { var w = $('os-map-wrap'); return [w.clientWidth, w.clientHeight] }
  function flatFit () { var sz = flatSize(); FL.s = Math.min(sz[0], sz[1]) / FL.IMG * 0.95; FL.tx = (sz[0] - FL.IMG * FL.s) / 2; FL.ty = (sz[1] - FL.IMG * FL.s) / 2 }
  function flatMin () { var sz = flatSize(); return Math.min(sz[0], sz[1]) / FL.IMG * 0.6 }
  function flatCenter (sp, scale) {
    var q = toFlat(sp); if (!q) return
    var sz = flatSize(); if (scale) FL.s = Math.max(flatMin(), Math.min(1.5, scale))
    FL.tx = sz[0] / 2 - q[0] * FL.s; FL.ty = sz[1] / 2 - q[1] * FL.s
    renderFlat()
  }
  function renderFlat () {
    var world = $('os-flat-world'); if (!world || M.mode !== '2d') return
    world.style.transform = 'translate(' + FL.tx.toFixed(2) + 'px,' + FL.ty.toFixed(2) + 'px) scale(' + FL.s + ')'
    var L = FL.s > 0.3 ? 2 : FL.s > 0.12 ? 1 : 0
    var n = Math.pow(2, L), tw = FL.W / n, sz = flatSize()
    var x0 = Math.max(0, Math.floor(-FL.tx / FL.s / tw)), x1 = Math.min(n - 1, Math.floor((sz[0] - FL.tx) / FL.s / tw))
    var y0 = Math.max(0, Math.floor(-FL.ty / FL.s / tw)), y1 = Math.min(n - 1, Math.floor((sz[1] - FL.ty) / FL.s / tw))
    var want = {}
    if (L >= 1) {
      for (var ty = y0; ty <= y1; ty++) {
        for (var tx = x0; tx <= x1; tx++) {
          var k = L + '/' + tx + '_' + ty; want[k] = 1
          if (!FL.tiles[k]) {
            var img = document.createElement('img'); img.className = 'os-tile'; img.alt = ''; img.decoding = 'async'; img.draggable = false
            img.style.left = (tx * tw) + 'px'; img.style.top = (ty * tw) + 'px'; img.style.width = img.style.height = (tw + 0.5) + 'px'
            img.onload = function () { this.classList.add('in') }
            img.src = '/osint/sat/' + k + '.jpg'
            world.appendChild(img); FL.tiles[k] = img
          }
        }
      }
    }
    Object.keys(FL.tiles).forEach(function (k) { if (!want[k]) { FL.tiles[k].remove(); delete FL.tiles[k] } })
    updatePins()
  }
  function bindFlat () {
    var el = $('os-flat'), drag = null, pts = {}, pinch = null
    el.addEventListener('pointerdown', function (ev) {
      try { el.setPointerCapture(ev.pointerId) } catch (e) {}
      pts[ev.pointerId] = [ev.clientX, ev.clientY]
      var ids = Object.keys(pts)
      if (ids.length === 2) { var a = pts[ids[0]], b = pts[ids[1]]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, s: FL.s, tx: FL.tx, ty: FL.ty, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 }; drag = null }
      else drag = { x: ev.clientX, y: ev.clientY, tx: FL.tx, ty: FL.ty, moved: 0 }
    })
    el.addEventListener('pointermove', function (ev) {
      if (!pts[ev.pointerId]) return
      pts[ev.pointerId] = [ev.clientX, ev.clientY]
      var ids = Object.keys(pts)
      if (pinch && ids.length === 2) {
        var a = pts[ids[0]], b = pts[ids[1]], r = el.getBoundingClientRect()
        var ns = Math.max(flatMin(), Math.min(1.5, pinch.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d))
        var cx = pinch.cx - r.left, cy = pinch.cy - r.top
        FL.tx = cx - (cx - pinch.tx) * ns / pinch.s; FL.ty = cy - (cy - pinch.ty) * ns / pinch.s; FL.s = ns
        renderFlat(); return
      }
      if (!drag) return
      drag.moved = Math.max(drag.moved, Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y))
      FL.tx = drag.tx + ev.clientX - drag.x; FL.ty = drag.ty + ev.clientY - drag.y
      el.classList.toggle('grab', drag.moved > 4)
      renderFlat()
    })
    function up (ev) {
      var wasDrag = drag, was2 = Object.keys(pts).length > 1
      delete pts[ev.pointerId]
      if (Object.keys(pts).length < 2) pinch = null
      el.classList.remove('grab')
      if (ev.type === 'pointerup' && wasDrag && wasDrag.moved < 5 && !was2) {
        var r = el.getBoundingClientRect(), u = (ev.clientX - r.left - FL.tx) / FL.s, v = (ev.clientY - r.top - FL.ty) / FL.s
        flatClick(u, v)
      }
      drag = null
    }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', function (ev) {
      ev.preventDefault()
      var r = el.getBoundingClientRect(), cx = ev.clientX - r.left, cy = ev.clientY - r.top
      var ns = Math.max(flatMin(), Math.min(1.5, FL.s * Math.pow(1.0015, -ev.deltaY)))
      FL.tx = cx - (cx - FL.tx) * ns / FL.s; FL.ty = cy - (cy - FL.ty) * ns / FL.s; FL.s = ns
      renderFlat()
    }, { passive: false })
    el.addEventListener('dblclick', function (ev) {
      var r = el.getBoundingClientRect(), cx = ev.clientX - r.left, cy = ev.clientY - r.top, ns = Math.min(1.5, FL.s * 2)
      FL.tx = cx - (cx - FL.tx) * ns / FL.s; FL.ty = cy - (cy - FL.ty) * ns / FL.s; FL.s = ns; renderFlat()
    })
    window.addEventListener('resize', function () { if (M.mode === '2d') renderFlat() })
  }
  function flatClick (u, v) {
    if (S.cal) return calClick2d(u, v)
    if (!FL.m) return
    if (S.drawing || S.picking || HOOK.click) mapClickStored(fromFlat(u, v), null)
  }
  function setMode (mode) {
    if (mode === '2d' && !FL.m) {
      toast(S.cfg && S.cfg.superAdmin ? 'Line up the two maps first: gear button → Line up maps.' : 'The satellite map isn’t ready yet.', true)
      return
    }
    if (mode === (M.mode || '3d')) return
    var center = null
    if (mode === '2d' && M.cam) center = toStored(M.cam.target)
    if (mode === '3d' && FL.m) { var sz = flatSize(); center = fromFlat((sz[0] / 2 - FL.tx) / FL.s, (sz[1] / 2 - FL.ty) / FL.s) }
    setModeRaw(mode)
    try { localStorage.setItem('os_view_mode', mode) } catch (e) {}
    if (mode === '2d') { if (center && toFlat(center)) flatCenter(center, null) }
    else if (center && S.api && S.ready && M.cam) {
      var tg = toShown(center), v = sub(M.cam.position, M.cam.target)
      S.api.setCameraLookAt(add(tg, v), tg, 0.8)
    }
    drawZones(true)
  }
  function setModeRaw (mode) {
    M.mode = mode; document.body.classList.toggle('os-2d', mode === '2d')
    if (mode === '2d') { if (!FL.ready) { flatFit(); FL.ready = true } renderFlat() } else updatePins()
    paintModeSwitch(); drawZones(true)
  }
  function paintModeSwitch () {
    var w = $('os-mode'); if (!w) return
    Array.prototype.forEach.call(w.querySelectorAll('[data-mode]'), function (b) { b.classList.toggle('on', b.getAttribute('data-mode') === (M.mode || '3d')) })
    w.classList.toggle('no2d', !FL.m)
  }
  function calStart () {
    if (!S.api || !S.ready) return toast('Wait for the 3D map to finish loading.', true)
    $('os-settings').classList.add('os-hidden')
    closeCard(); closeEditor(true)
    S.cal = { pairs: [], step: '3d' }
    setModeRaw('3d')
    document.body.classList.add('os-calibrating')
    paintCal()
  }
  function paintCal () {
    var c = S.cal, bar = $('os-cal')
    if (!c) { bar.classList.add('os-hidden'); return }
    bar.classList.remove('os-hidden')
    var n = c.pairs.length + 1
    var hint = n === 1 ? ' (e.g. the end of the airport runway)' : n === 2 ? ' (e.g. the tip of the Paleto Bay pier)' : n === 3 ? ' (e.g. the south tip of the port)' : ''
    $('os-cal-text').innerHTML = c.step === '3d'
      ? '<b>Point ' + n + '</b> · click a landmark on the <b>3D map</b>' + hint
      : '<b>Point ' + n + '</b> · now click <b>the same spot</b> on the satellite map'
    $('os-cal-save').disabled = c.pairs.length < 3 || c.step !== '3d'
    $('os-cal-save').textContent = 'Save (' + c.pairs.length + ' points)'
  }
  function calClick3d (sp) {
    var c = S.cal; if (!c || c.step !== '3d') return
    c.cur = sp; c.step = '2d'
    FL.ready = false
    setModeRaw('2d'); paintCal()
  }
  function calClick2d (u, v) {
    var c = S.cal; if (!c || c.step !== '2d') return
    c.pairs.push({ p: c.cur, q: [u, v] }); c.cur = null; c.step = '3d'
    setModeRaw('3d'); paintCal()
    toast('Point ' + c.pairs.length + ' matched.' + (c.pairs.length >= 3 ? ' You can save now, or add more points for extra accuracy.' : ''))
  }
  function calEnd () { S.cal = null; document.body.classList.remove('os-calibrating'); paintCal() }
  function calSave (btn) {
    var c = S.cal; if (!c || c.pairs.length < 3) return
    var m = fitAffine(c.pairs)
    if (!m) return toast('Those points are in a straight line. Pick landmarks spread across the map.', true)
    var zs = c.pairs.map(function (q) { return q.p[2] }).sort(function (a, b) { return a - b })
    var flat = { pairs: c.pairs, m: m, z: zs[Math.floor(zs.length / 2)] }
    saveSetting({ flat: flat }, 'Maps lined up. The Satellite view is ready.', btn).then(function () { loadFlat(S.cfg.flat); calEnd(); FL.ready = false; setMode('2d') })
  }
  var LORE_TYPES = { sighting: 'Sighting', ghost: 'Ghost', legend: 'Legend', ufo: 'UFO', cryptid: 'Cryptid', other: 'Other' }
  function loreHtml (p) {
    return '<div class="os-lore"><div class="os-inc-head"><span class="os-sec" style="margin:0">Lore & sightings</span><span class="os-lore-type">' + esc(LORE_TYPES[p.lore_type] || 'Other') + '</span></div>' +
      (p.lore_seen_at ? '<div class="os-help">Last sighted: ' + esc(new Date(p.lore_seen_at).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</div>' : '') + '</div>'
  }
  function localDT (iso) { if (!iso) return ''; var d = new Date(iso); if (isNaN(d)) return ''; d = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16) }
  function flatGlide (sp, scale, ms) {
    var q = toFlat(sp); if (!q) return
    var sz = flatSize(), s1 = Math.max(flatMin(), Math.min(1.5, scale || FL.s))
    var a = { s: FL.s, tx: FL.tx, ty: FL.ty }, b = { s: s1, tx: sz[0] / 2 - q[0] * s1, ty: sz[1] / 2 - q[1] * s1 }
    var t0 = performance.now(), id = (FL.glide = (FL.glide || 0) + 1)
    ms = ms || 1200
    ;(function step (now) {
      if (id !== FL.glide || M.mode !== '2d') return
      var k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      var ls = Math.log(a.s) + (Math.log(b.s) - Math.log(a.s)) * e
      FL.s = Math.exp(ls)
      var cx = (sz[0] / 2 - a.tx) / a.s + ((sz[0] / 2 - b.tx) / b.s - (sz[0] / 2 - a.tx) / a.s) * e
      var cy = (sz[1] / 2 - a.ty) / a.s + ((sz[1] / 2 - b.ty) / b.s - (sz[1] / 2 - a.ty) / a.s) * e
      FL.tx = sz[0] / 2 - cx * FL.s; FL.ty = sz[1] / 2 - cy * FL.s
      renderFlat()
      if (k < 1) requestAnimationFrame(step)
    })(t0)
  }
  function camNow () {
    if (M.mode === '2d' && FL.m) { var sz = flatSize(); return { t: fromFlat((sz[0] / 2 - FL.tx) / FL.s, (sz[1] / 2 - FL.ty) / FL.s), e: null, s: FL.s } }
    if (!M.cam) return null
    return { t: toStored(M.cam.target), e: toStored(M.cam.position), s: null }
  }
  function flyFocus (f, ms) {
    if (!f || !f.t) return
    if (M.mode === '2d') return flatGlide(f.t, f.s || 0.5, ms)
    if (!S.api || !S.ready) return
    if (f.e) S.api.setCameraLookAt(toShown(f.e), toShown(f.t), (ms || 1600) / 1000)
    else flyToPoint(f.t, 40)
  }
  function flyFit (pts, ms) {
    if (!pts || !pts.length) return
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, zs = 0
    pts.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); zs += p[2] })
    var c = [(x0 + x1) / 2, (y0 + y1) / 2, zs / pts.length], spread = Math.max(x1 - x0, y1 - y0, 20) / 2
    if (M.mode === '2d') {
      var a = toFlat([x0, y0, 0]), b = toFlat([x1, y1, 0]); if (!a || !b) return
      var sz = flatSize(), w = Math.max(Math.abs(b[0] - a[0]), 60), h = Math.max(Math.abs(b[1] - a[1]), 60)
      return flatGlide(c, Math.min((sz[0] * 0.55) / w, (sz[1] * 0.6) / h, 1.2), ms)
    }
    flyToPoint(c, spread * 1.25)
  }
  window.ARGUS = {
    S: S, M: M, FL: FL, HOOK: HOOK, $: $, esc: esc, icon: icon, api: api, toast: toast, busy: busy, askConfirm: askConfirm,
    shrinkImage: shrinkImage, copyLink: copyLink, screenOf: screenOf, viewReady: viewReady, setMode: setMode, setWater: setWater,
    loadFlat: loadFlat, mapUsable: mapUsable, updatePins: updatePins, camNow: camNow, flyFocus: flyFocus, flyFit: flyFit, cat: cat,
    redraw: function () { if (M.mode === '2d') renderFlat(); else updatePins() },
    dataReady: function (cfg) { S.cfg = cfg; if (S.cfgOk) S.cfgOk(cfg); setWater(cfg.water); loadFlat(cfg.flat); if (!S.dataDone) { S.dataDone = true; maybeReveal() } }
  }

  function loadHomicides () {
    if (S.loadingHom) return
    S.loadingHom = true
    api('GET', 'homicides').then(function (d) { S.homicides = d.reports || [] }).catch(function (e) { S.homicides = []; toast(e.message, true) })
      .then(function () { S.loadingHom = false; if (S.editing) { readEditor(); paintEditor() } })
  }

  function sendPickBack (pos, eye) {
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage({ type: 'argus-pick', pos: pos, eye: eye }, location.origin)
        $('os-pick').classList.remove('os-hidden'); $('os-pick-text').innerHTML = '<b>Location sent to the report ✓</b>'; $('os-pick-cancel').classList.add('os-hidden')
        setTimeout(function () { window.close() }, 900)
        return
      }
    } catch (e) {}
    toast('The report form is no longer open. Keep this window and pin from the form again.', true)
  }
  function startPickMode () {
    document.body.classList.add('os-pickmode')
    S.picking = true; document.body.classList.add('os-picking')
    $('os-pick').classList.remove('os-hidden'); $('os-pick-text').innerHTML = 'Click the <b>location of death</b> on the map'
  }

  var SVGNS = 'http://www.w3.org/2000/svg'
  function zonePath (pts, closed, W, H, offY) {
    var d = '', out = []
    for (var i = 0; i < pts.length; i++) {
      var s2 = screenOf(pts[i], W, H, offY); if (!s2) return null
      out.push(s2)
      d += (i ? 'L' : 'M') + s2[0].toFixed(1) + ' ' + s2[1].toFixed(1)
    }
    return { d: d + (closed && pts.length > 2 ? 'Z' : ''), pts: out }
  }
  function drawZones (rebuild, W, H, offY) {
    var svg = $('os-zones'); if (!svg) return
    var frame = $('os-map')
    if (W === undefined) { W = frame.clientWidth; H = frame.clientHeight; offY = frame.offsetTop || 0; if (M.mode === '2d') { W = $('os-map-wrap').clientWidth; H = $('os-map-wrap').clientHeight; offY = 0 } }
    var list = S.showZones ? S.zones.filter(zoneShown) : []
    if (S.zoneEdit && S.zoneEdit.id) list = list.filter(function (z) { return String(z.id) !== String(S.zoneEdit.id) })
    if (rebuild || svg._n !== list.length) {
      svg.innerHTML = ''
      list.forEach(function (z) {
        var g = document.createElementNS(SVGNS, 'g'); g.setAttribute('data-z', z.id)
        var path = document.createElementNS(SVGNS, 'path')
        path.setAttribute('class', 'os-zp' + (z.closed ? '' : ' line') + (z.visibility === 'restricted' ? ' restr' : '') + (S.zoneSel === String(z.id) ? ' sel' : ''))
        path.style.setProperty('--zc', z.color)
        var lab = document.createElementNS(SVGNS, 'text'); lab.setAttribute('class', 'os-zl'); lab.textContent = z.name
        g.appendChild(path); g.appendChild(lab); svg.appendChild(g); g._z = z
      })
      var dr = document.createElementNS(SVGNS, 'g'); dr.setAttribute('id', 'os-zdraw'); svg.appendChild(dr)
      svg._n = list.length
    }
    if (!viewReady()) return
    Array.prototype.forEach.call(svg.querySelectorAll('g[data-z]'), function (g) {
      var z = g._z, r = zonePath(z.points, z.closed, W, H, offY), path = g.firstChild, lab = g.lastChild
      if (!r) { g.style.display = 'none'; return }
      g.style.display = ''
      if (path._d !== r.d) { path.setAttribute('d', r.d); path._d = r.d }
      var cx = 0, cy = 0; r.pts.forEach(function (q) { cx += q[0]; cy += q[1] }); cx /= r.pts.length; cy /= r.pts.length
      lab.setAttribute('x', cx.toFixed(0)); lab.setAttribute('y', cy.toFixed(0))
    })

    var dr2 = $('os-zdraw'); if (!dr2) return
    var pts = S.drawing ? S.drawing.pts : (S.zoneEdit ? S.zoneEdit.points : null)
    if (!pts || !pts.length) { dr2.innerHTML = ''; return }
    var closed = S.drawing ? S.drawing.closed : S.zoneEdit.closed
    var color = S.zoneEdit ? S.zoneEdit.color : '#E8C97A'
    var rr = zonePath(pts, closed, W, H, offY)
    if (!rr) { dr2.innerHTML = ''; return }
    var html = '<path class="os-zp draft' + (closed ? '' : ' line') + '" style="--zc:' + esc(color) + '" d="' + rr.d + '"/>'
    rr.pts.forEach(function (q, i) { html += '<circle class="os-zdot' + (i === rr.pts.length - 1 && S.drawing ? ' last' : '') + '" cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="4"/>' })
    dr2.innerHTML = html
  }
  function zoneById (id) { return S.zones.find(function (z) { return String(z.id) === String(id) }) || null }
  function zoneCenter (z) { var c = [0, 0, 0]; z.points.forEach(function (q) { c[0] += q[0]; c[1] += q[1]; c[2] += q[2] }); return c.map(function (v) { return v / (z.points.length || 1) }) }
  function flyToPoint (stored, spread) {
    if (M.mode === '2d') { var q = toFlat(stored), qe = toFlat([stored[0] + spread, stored[1], stored[2]]); var px = q && qe ? Math.abs(qe[0] - q[0]) : 200; return flatCenter(stored, Math.min(1.2, Math.max(0.15, $('os-map-wrap').clientWidth / (px * 5 || 1)))) }
    if (!S.api || !S.ready) return
    var target = toShown(stored), v = M.cam ? sub(M.cam.position, M.cam.target) : [0, -1, 1]
    var tilt = Math.max(Math.atan2(v[2] * M.side, Math.sqrt(v[0] * v[0] + v[1] * v[1])), 45 * Math.PI / 180)
    var d = Math.max(spread * 2.2, (M.start ? len(sub(M.start.position, M.start.target)) : 100) * 0.15)
    S.api.setCameraLookAt(eyeAt(target, M.cam ? add(target, v) : add(target, [0, -1, 1]), d, tilt, M.side), target, 1.2)
  }
  function openZone (id, fly) {
    var z = zoneById(id); if (!z) return
    closeEditor(true); closeZoneEditor(true)
    S.sel = null; S.zoneSel = String(z.id); markPin()
    var g = z.gang_id ? gang(z.gang_id) : null, mine = canEdit() && (canManage() || z.created_by === S.cfg.badge)
    var h = '<div class="os-p-head"><span class="os-ico" style="--c:' + esc(z.color) + '">' + icon('zone') + '</span>' +
      '<div class="os-p-title"><h2>' + esc(z.name) + '</h2><div>' + esc(ZONE_KIND[z.kind] || 'Zone') + (z.closed ? '' : ' · border line') + '</div></div>' +
      '<button type="button" class="os-x" data-zclose aria-label="Close">×</button></div><div class="os-p-body">'
    if (g) h += '<div class="os-gang"><div class="os-gang-top">' + (g.logo_url ? '<img src="' + esc(g.logo_url) + '" alt=""/>' : '') + '<div><b>' + esc(g.name) + '</b><div><span class="os-threat ' + esc(g.threat) + '">' + esc(g.threat) + ' threat</span></div></div></div></div>'
    if (z.notes) h += '<p class="os-desc">' + esc(z.notes) + '</p>'
    if (S.cfg && S.cfg.seesRestricted) h += '<span class="os-vis ' + esc(z.visibility) + '">' + (z.visibility === 'restricted' ? 'Restricted' : 'Public') + '</span>'
    h += '<div class="os-meta">Updated ' + esc(when(z.updated_at)) + (canEdit() && z.updated_by_name ? ' by ' + esc(z.updated_by_name) : '') + '</div></div><div class="os-p-foot">' +
      '<button type="button" class="os-btn" data-zact="fly">Show on map</button>' +
      (mine ? '<button type="button" class="os-btn" data-zact="edit">Edit</button><button type="button" class="os-btn os-btn-red" data-zact="delete">Delete</button>' : '') + '</div>'
    var card = $('os-card'); card.innerHTML = h; card.classList.add('open')
    paintList(); drawZones(true)
    if (fly) flyToPoint(zoneCenter(z), zoneSpread(z))
  }
  function zoneSpread (z) { var c = zoneCenter(z), m = 0; z.points.forEach(function (q) { m = Math.max(m, Math.hypot(q[0] - c[0], q[1] - c[1])) }); return m }
  function closeZone () { if (S.zoneSel) { S.zoneSel = null; $('os-card').classList.remove('open'); paintList(); drawZones(true) } }

  function startDraw (closed, keep) {
    if (!mapUsable()) return
    closeCard(); closeZone(); closeEditor(true)
    S.drawing = { pts: keep ? keep.slice() : [], closed: closed !== false }
    document.body.classList.add('os-drawing')
    $('os-editor').classList.remove('open')
    paintDrawBar(); drawZones(true)
  }
  function paintDrawBar () {
    var d = S.drawing, bar = $('os-draw'); if (!d) { bar.classList.add('os-hidden'); return }
    bar.classList.remove('os-hidden')
    var need = d.closed ? 3 : 2
    $('os-draw-text').innerHTML = d.pts.length ? '<b>' + d.pts.length + '</b> point' + (d.pts.length === 1 ? '' : 's') + ' · keep clicking around the ' + (d.closed ? 'zone' : 'line') : 'Click the map to place the first corner of the ' + (d.closed ? 'zone' : 'line')
    $('os-draw-finish').disabled = d.pts.length < need
    $('os-draw-undo').disabled = !d.pts.length
    $('os-draw-shape').textContent = d.closed ? 'Make it a line' : 'Make it a zone'
  }
  function endDraw () { S.drawing = null; document.body.classList.remove('os-drawing'); paintDrawBar(); drawZones(true) }
  function finishDraw () {
    var d = S.drawing; if (!d) return
    var pts = d.pts, closed = d.closed
    endDraw()
    if (S.zoneEdit) { S.zoneEdit.points = pts; S.zoneEdit.closed = closed; paintZoneEditor(); $('os-editor').classList.add('open'); drawZones(true); return }
    openZoneEditor({ id: null, name: '', kind: 'gang', color: '#B5443A', gang_id: null, notes: '', points: pts, closed: closed, visibility: 'restricted' })
  }

  function openZoneEditor (z) {
    closeCard(); S.zoneSel = null
    S.zoneEdit = JSON.parse(JSON.stringify(z))
    paintZoneEditor(); $('os-editor').classList.add('open'); drawZones(true)
  }
  function closeZoneEditor (quiet) {
    if (!S.zoneEdit) return
    S.zoneEdit = null; if (!S.editing) $('os-editor').classList.remove('open'); drawZones(true); if (!quiet) paintList()
  }
  function paintZoneEditor () {
    var z = S.zoneEdit
    var h = '<div class="os-p-head"><span class="os-ico" style="--c:' + esc(z.color) + '">' + icon('zone') + '</span>' +
      '<div class="os-p-title"><h2>' + (z.id ? 'Edit zone' : 'New zone') + '</h2><div>' + esc(ZONE_KIND[z.kind] || 'Zone') + '</div></div>' +
      '<button type="button" class="os-x" data-zed="close" aria-label="Close">×</button></div><div class="os-p-body">' +
      '<div class="os-field"><label>Name</label><input id="zd-name" maxlength="120" value="' + esc(z.name) + '" placeholder="e.g. Ballas territory — Davis"/></div>' +
      '<div class="os-row"><div class="os-field"><label>Type</label><select id="zd-kind">' + Object.keys(ZONE_KIND).map(function (k) { return '<option value="' + k + '"' + (z.kind === k ? ' selected' : '') + '>' + ZONE_KIND[k] + '</option>' }).join('') + '</select></div>' +
      '<div class="os-field" style="flex:none;width:80px"><label>Colour</label><input id="zd-color" type="color" value="' + esc(z.color) + '" style="height:36px;padding:2px"/></div></div>' +
      (z.kind === 'gang' ? '<div class="os-field"><label>Gang</label><select id="zd-gang"><option value="">— None —</option>' + S.gangs.map(function (g) { return '<option value="' + esc(g.id) + '"' + (String(g.id) === String(z.gang_id || '') ? ' selected' : '') + '>' + esc(g.name) + '</option>' }).join('') + '</select></div>' : '') +
      '<div class="os-field"><label>Shape</label><div class="os-seg" id="zd-shape"><button type="button" data-v="1" class="' + (z.closed ? 'on' : '') + '">Shaded zone</button><button type="button" data-v="0" class="' + (!z.closed ? 'on' : '') + '">Border line</button></div></div>' +
      '<div class="os-field"><label>On the map</label><div class="os-pin-status ' + (z.points.length >= (z.closed ? 3 : 2) ? 'ok' : 'no') + '"><span>' + z.points.length + ' points</span><button type="button" class="os-btn" data-zed="redraw">Redraw</button></div></div>' +
      '<div class="os-field"><label>Who can see it</label><div class="os-seg" id="zd-vis"><button type="button" data-v="public" class="' + (z.visibility === 'public' ? 'on' : '') + '">Everyone</button><button type="button" data-v="restricted" class="' + (z.visibility === 'restricted' ? 'on' : '') + '">Restricted</button></div></div>' +
      '<div class="os-field"><label>Notes</label><textarea id="zd-notes" rows="3" maxlength="8000">' + esc(z.notes) + '</textarea></div>' +
      '</div><div class="os-p-foot"><button type="button" class="os-btn os-btn-gold" data-zed="save">' + (z.id ? 'Save changes' : 'Save zone') + '</button><button type="button" class="os-btn" data-zed="close">Cancel</button></div>'
    $('os-editor').innerHTML = h
  }
  function readZoneEditor () {
    var z = S.zoneEdit; if (!z) return
    var v = function (id) { var el = $(id); return el ? el.value : null }
    if (v('zd-name') !== null) z.name = v('zd-name')
    if (v('zd-color')) z.color = v('zd-color')
    if (v('zd-notes') !== null) z.notes = v('zd-notes')
    if (v('zd-gang') !== null) z.gang_id = v('zd-gang') || null
  }
  function saveZone (btn) {
    readZoneEditor()
    var z = S.zoneEdit
    if (!z.name.trim()) return toast('The zone needs a name.', true)
    if (z.points.length < (z.closed ? 3 : 2)) return toast('Draw the zone on the map first.', true)
    busy(btn, api('POST', 'area-save', { body: { id: z.id, name: z.name.trim(), kind: z.kind, color: z.color, gang_id: z.kind === 'gang' ? z.gang_id : null, notes: z.notes, points: z.points, closed: z.closed, visibility: z.visibility } })
      .then(function (d) { return load().then(function () { return d }) })
    ).then(function (d) { closeZoneEditor(true); toast(z.id ? 'Zone saved.' : 'Zone added to the map.'); openZone(d.area.id, false) }).catch(function (e) { toast(e.message, true) })
  }
  function deleteZone (id, btn) {
    var z = zoneById(id); if (!z) return
    askConfirm('Delete the zone "' + z.name + '"?', '').then(function (yes) {
      if (!yes) return
      busy(btn, api('POST', 'area-delete', { query: '&id=' + encodeURIComponent(id) }).then(function () { return load() }))
        .then(function () { closeZone(); toast('Zone deleted.') }).catch(function (e) { toast(e.message, true) })
    })
  }

  function waitForPin (id) {
    return new Promise(function (ok) {
      var t0 = Date.now()
      ;(function check () {
        var el = M.els[String(id)]
        if ((el && (el._xy || !S.ready)) || !S.api || Date.now() - t0 > 2500) return ok()
        setTimeout(check, 60)
      })()
    })
  }

  var catEdit = null
  function openCats () { catEdit = null; viewsEdit = null; paintCats(); $('os-cats').classList.remove('os-hidden') }
  var viewsEdit = null
  function paintViewsEditor () {
    var ZK = { gang: 'Gang territory', jurisdiction: 'Jurisdiction', other: 'Other zones' }
    var h = '<div class="os-p-head"><div class="os-p-title"><h2>Views</h2><div>The buttons at the bottom of the map</div></div><button type="button" class="os-x" data-cclose aria-label="Close">×</button></div><div class="os-p-body">'
    h += viewsEdit.map(function (v, i) {
      return '<div class="os-vrow" data-vi="' + i + '"><div class="os-row" style="gap:6px;align-items:center">' +
        '<input class="os-vname" data-vname="' + i + '" value="' + esc(v.name) + '" maxlength="30" placeholder="View name"/>' +
        '<select data-vicon="' + i + '">' + ['gang', 'police', 'skull', 'store', 'hospital', 'pin', 'star', 'zone', 'car', 'bar', 'house'].map(function (k) { return '<option' + (v.icon === k ? ' selected' : '') + '>' + k + '</option>' }).join('') + '</select>' +
        '<button type="button" class="os-mini" data-vup="' + i + '" title="Move left"' + (i ? '' : ' disabled') + '>↑</button>' +
        '<button type="button" class="os-mini" data-vdel="' + i + '" title="Delete view">×</button></div>' +
        '<div class="os-vchecks">' + S.cats.map(function (c) { return '<label><input type="checkbox" data-vcat="' + i + ':' + esc(c.id) + '"' + (v.cats.indexOf(String(c.id)) >= 0 ? ' checked' : '') + '/> ' + esc(c.name) + '</label>' }).join('') + '</div>' +
        '<div class="os-vchecks zones">' + Object.keys(ZK).map(function (k) { return '<label><input type="checkbox" data-vzone="' + i + ':' + k + '"' + (v.zones.indexOf(k) >= 0 ? ' checked' : '') + '/> ' + ZK[k] + '</label>' }).join('') + '</div></div>'
    }).join('') + (viewsEdit.length ? '' : '<div class="os-empty">No views. Add one below.</div>')
    h += '</div><div class="os-p-foot"><button type="button" class="os-btn os-btn-gold" data-vsave>Save views</button><button type="button" class="os-btn" data-vnew>+ New view</button><button type="button" class="os-btn" data-vreset>Starting set</button><button type="button" class="os-btn" data-vback>Back</button></div>'
    $('os-cats-box').innerHTML = h
  }
  function readViewsEditor () {
    if (!viewsEdit) return
    viewsEdit.forEach(function (v, i) {
      var n = document.querySelector('[data-vname="' + i + '"]'); if (n) v.name = n.value
      var ic = document.querySelector('[data-vicon="' + i + '"]'); if (ic) v.icon = ic.value
      v.cats = Array.prototype.filter.call(document.querySelectorAll('[data-vcat^="' + i + ':"]'), function (x) { return x.checked }).map(function (x) { return x.getAttribute('data-vcat').split(':')[1] })
      v.zones = Array.prototype.filter.call(document.querySelectorAll('[data-vzone^="' + i + ':"]'), function (x) { return x.checked }).map(function (x) { return x.getAttribute('data-vzone').split(':')[1] })
    })
  }
  function paintCats () {
    if (viewsEdit) return paintViewsEditor()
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
      }).join('') + '</div><div class="os-p-foot"><button type="button" class="os-btn os-btn-gold" data-cnew>+ New category</button><button type="button" class="os-btn" data-vopen>Views (bottom buttons)</button></div>'
    }
    $('os-cats-box').innerHTML = h
  }
  function saveCat () {
    var c = catEdit
    var body = { id: c.id, name: $('cat-name').value, icon: c.icon || 'pin', color: $('cat-color').value, sort: $('cat-sort').value,
      template: $('cat-tpl').value.split(',').map(function (t) { return t.trim() }).filter(Boolean), is_gang: $('cat-gang').checked, restricted: $('cat-restr').checked }
    busy(document.querySelector('[data-csave]'), api('POST', 'category', { body: body }).then(function () { toast('Category saved.'); catEdit = null; return load() })).then(paintCats).catch(function (e) { toast(e.message, true) })
  }

  function paintPublic () { $('os-public-text').textContent = $('os-public-box').checked ? 'Open to public' : 'Staff login needed' }

  function bind () {
    $('os-q').addEventListener('input', function () { S.filters.q = this.value.trim().toLowerCase(); paintList(); clearTimeout(S.qT); S.qT = setTimeout(syncPins, 350) })
    $('os-filter-btn').addEventListener('click', function () {
      var open = $('os-filter-panel').classList.toggle('os-hidden') === false
      this.setAttribute('aria-expanded', open ? 'true' : 'false')
    })
    $('os-filter-clear').addEventListener('click', function () {
      S.filters.cats.clear(); S.filters.area = ''; S.filters.vis = ''; $('os-area').value = ''; $('os-vis').value = ''; refresh()
    })
    $('os-active').addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return
      if (b.hasAttribute('data-afc')) S.filters.cats.delete(b.getAttribute('data-afc'))
      else if (b.hasAttribute('data-afa')) { S.filters.area = ''; $('os-area').value = '' }
      else if (b.hasAttribute('data-afv')) { S.filters.vis = ''; $('os-vis').value = '' }
      refresh()
    })
    $('os-area').addEventListener('change', function () { S.filters.area = this.value; refresh() })
    $('os-vis').addEventListener('change', function () { S.filters.vis = this.value; refresh() })
    $('os-chips').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-cat]'); if (!b) return
      var id = b.getAttribute('data-cat')
      if (S.filters.cats.has(id)) S.filters.cats.delete(id); else S.filters.cats.add(id)
      refresh()
    })
    $('os-list').addEventListener('click', function (ev) {
      var zb = ev.target.closest('[data-zone]'); if (zb) return openZone(zb.getAttribute('data-zone'), true)
      var b = ev.target.closest('[data-id]'); if (b) return openCard(b.getAttribute('data-id'), true)
      var g = ev.target.closest('[data-gang]'); if (g) openEditor(null, g.getAttribute('data-gang'))
    })
    $('os-add').addEventListener('click', function () { closeZone(); closeZoneEditor(true); openEditor(null) })
    $('os-draw-btn').addEventListener('click', function () { startDraw(true) })
    $('os-lore-btn').addEventListener('click', function () {
      S.showLore = !S.showLore; paintViews(); refresh()
      if (!S.showLore && S.sel && place(S.sel) && place(S.sel).is_lore) closeCard()
      toast(S.showLore ? 'Lore & sightings shown.' : 'Lore & sightings hidden.')
    })
    bindFlat()
    $('os-mode').addEventListener('click', function (ev) { var b = ev.target.closest('[data-mode]'); if (b) setMode(b.getAttribute('data-mode')) })
    $('os-cal-start').addEventListener('click', calStart)
    $('os-cal-save').addEventListener('click', function () { calSave(this) })
    $('os-cal-undo').addEventListener('click', function () { var c = S.cal; if (!c) return; if (c.step === '2d') { c.step = '3d'; c.cur = null; setModeRaw('3d') } else c.pairs.pop(); paintCal() })
    $('os-cal-cancel').addEventListener('click', function () { calEnd(); setModeRaw('3d') })
    $('os-inc-btn').addEventListener('click', function () {
      S.showIncidents = !S.showIncidents; paintViews(); refresh()
      if (!S.showIncidents && S.sel && place(S.sel) && place(S.sel).is_incident) closeCard()
      toast(S.showIncidents ? 'Homicide incidents shown.' : 'Homicide incidents hidden.')
    })
    $('os-views').addEventListener('click', function (ev) { var b = ev.target.closest('[data-view]'); if (b) applyView(b.getAttribute('data-view')) })
    $('os-draw-undo').addEventListener('click', function () { if (S.drawing) { S.drawing.pts.pop(); paintDrawBar(); drawZones(true) } })
    $('os-draw-finish').addEventListener('click', finishDraw)
    $('os-draw-shape').addEventListener('click', function () { if (S.drawing) { S.drawing.closed = !S.drawing.closed; paintDrawBar(); drawZones(true) } })
    $('os-draw-cancel').addEventListener('click', function () { endDraw(); if (S.zoneEdit) $('os-editor').classList.add('open') })
    $('os-show-zones').checked = S.showZones
    $('os-show-zones').addEventListener('change', function () { S.showZones = this.checked; try { localStorage.setItem('os_show_zones', this.checked ? '1' : '0') } catch (e) {} paintList(); drawZones(true) })
    $('os-card').addEventListener('click', function (ev) {
      if (ev.target.closest('[data-zclose]')) return closeZone()
      var a = ev.target.closest('[data-zact]'), z = S.zoneSel ? zoneById(S.zoneSel) : null; if (!a || !z) return
      var k = a.getAttribute('data-zact')
      if (k === 'fly') flyToPoint(zoneCenter(z), zoneSpread(z))
      else if (k === 'edit') openZoneEditor(z)
      else if (k === 'delete') deleteZone(z.id, a)
    })
    $('os-editor').addEventListener('click', function (ev) {
      var z = S.zoneEdit; if (!z) return
      var seg = ev.target.closest('#zd-shape [data-v], #zd-vis [data-v]')
      if (seg) { readZoneEditor(); if (seg.closest('#zd-shape')) z.closed = seg.getAttribute('data-v') === '1'; else z.visibility = seg.getAttribute('data-v'); paintZoneEditor(); drawZones(true); return }
      var b = ev.target.closest('[data-zed]'); if (!b) return
      var k = b.getAttribute('data-zed')
      if (k === 'close') closeZoneEditor()
      else if (k === 'redraw') { readZoneEditor(); startDraw(z.closed) }
      else if (k === 'save') saveZone(b)
    })
    $('os-editor').addEventListener('change', function (ev) {
      var z = S.zoneEdit; if (!z) return
      if (ev.target.id === 'zd-kind') { readZoneEditor(); z.kind = ev.target.value; paintZoneEditor() }
      if (ev.target.id === 'zd-color') { readZoneEditor(); drawZones(true) }
    })
    $('os-cats-btn').addEventListener('click', openCats)
    try { if (localStorage.getItem('os_side_hidden') === '1') document.body.classList.add('os-side-hidden') } catch (e) {}
    $('os-side-toggle').addEventListener('click', function () {
      var h = document.body.classList.toggle('os-side-hidden')
      try { localStorage.setItem('os_side_hidden', h ? '1' : '0') } catch (e) {}
      this.setAttribute('aria-label', h ? 'Show the list' : 'Hide the list'); this.title = h ? 'Show the list' : 'Hide the list'
    })
    var cover = $('os-guide-cover')
    cover.addEventListener('mousemove', function (ev) {
      var r = cover.getBoundingClientRect()
      $('os-guide').style.transform = 'translate(' + (ev.clientX - r.left + 18) + 'px,' + (ev.clientY - r.top + 18) + 'px)'
    })
    cover.addEventListener('mousedown', hideGuide)
    cover.addEventListener('wheel', hideGuide, { passive: true })
    cover.addEventListener('touchstart', hideGuide, { passive: true })
    $('os-help-btn').addEventListener('click', function () { showGuide(true) })
    $('os-list-btn').addEventListener('click', function () { document.body.classList.toggle('os-side-open') })
    $('os-pick-cancel').addEventListener('click', stopPick)
    $('os-bubble').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-bub]'), p = place(S.sel); if (!b || !p) return
      if (b.getAttribute('data-bub') === 'edit') openEditor(p); else removePlace(p.id, b)
    })
    $('os-pins').addEventListener('click', function (ev) { var b = ev.target.closest('[data-pin]'); if (b && !S.picking) openCard(b.getAttribute('data-pin'), false) })
    window.addEventListener('resize', function () { updatePins() })
    $('os-set-btn').addEventListener('click', function (ev) { ev.stopPropagation(); $('os-settings').classList.toggle('os-hidden') })
    document.addEventListener('click', function (ev) { var pop = $('os-settings'); if (!pop.classList.contains('os-hidden') && !pop.contains(ev.target) && !ev.target.closest('#os-set-btn')) pop.classList.add('os-hidden') })
    $('os-view-save').addEventListener('click', function () {
      if (!S.ready) return toast('The map is still loading.', true)
      S.api.getCameraLookAt(function (err, cam) {
        if (err || !cam) return toast('Could not read the view.', true)
        saveSetting({ view: { position: cam.position, target: cam.target, frame: VIEW_FRAME } }, 'Starting view saved. Everyone now opens the map like this.', $('os-view-save')).then(function () { setStartView(false) })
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
      saveSetting({ view: null }, 'Starting view reset.', $('os-view-reset')).then(function () { M.cam && (M.cam.target = M.start ? M.start.target : M.cam.target); setStartView(true) })
    })
    var hb = $('os-hud-box'); hb.checked = !window.OsintFX || window.OsintFX.hudOn
    hb.addEventListener('change', function () { if (window.OsintFX) window.OsintFX.setHud(this.checked) })
    $('os-water').addEventListener('input', function () { setWater(this.value) })
    $('os-water-save').addEventListener('click', function () { saveSetting({ water: $('os-water').value }, 'Water colour saved.', $('os-water-save')) })
    $('os-water-reset').addEventListener('click', function () { saveSetting({ water: null }, 'Water colour back to the map’s ocean blue.', $('os-water-reset')).then(function () { $('os-water').value = WATER; setWater(WATER) }) })
    $('os-set-btn').addEventListener('click', function () { $('os-diag').textContent = 'Pins: ' + Object.keys(M.els).length + ' made, ' + (M.shownCount || 0) + ' on screen · ' + (P.checked || 'map not ready') + (M.cam ? ' · cam ' + M.cam.position.map(function (v) { return Math.round(v) }).join(',') + ' → ' + M.cam.target.map(function (v) { return Math.round(v) }).join(',') : '') })

    $('os-card').addEventListener('click', function (ev) {
      if (ev.target.closest('[data-close="card"]')) return closeCard()
      var ph = ev.target.closest('[data-photo]'); if (ph) { var p0 = place(S.sel); return openLb(p0.photos, +ph.getAttribute('data-photo')) }
      var pp = ev.target.closest('[data-pic]'); if (pp) return openLb([{ url: pp.getAttribute('data-pic'), caption: pp.getAttribute('data-cap') }], 0)
      var rm = ev.target.closest('[data-increp-more]')
      if (rm) { var box = rm.previousElementSibling; var open = box.classList.toggle('open'); rm.textContent = open ? 'Show less' : 'Read more'; return }
      if (ev.target.closest('[data-pinpic]')) { var p1 = place(S.sel); return openLb([{ url: pinPic(p1), caption: p1.name }], 0) }
      var a = ev.target.closest('[data-act]'); if (!a) return
      var act = a.getAttribute('data-act'), p = place(S.sel); if (!p) return
      if (act === 'fly') flyTo(p.id)
      else if (act === 'edit') openEditor(p)
      else if (act === 'history') showHistory(p.id, a)
      else if (act === 'delete') removePlace(p.id, a)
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
      var cr = ev.target.closest('[data-chiprm]')
      if (cr) { readEditor(); var pr = cr.getAttribute('data-chiprm').split(':'); (e.gang[pr[0]] || []).splice(+pr[1], 1); return paintEditor() }
      var ca = ev.target.closest('[data-chipadd]')
      if (ca) { var k0 = ca.getAttribute('data-chipadd'), ip = document.querySelector('[data-chipin="' + k0 + '"]'); var val = ip ? ip.value : ''; if (ip) ip.value = ''; return addChip(k0, val) }
      var ht = ev.target.closest('[data-hero]')
      if (ht) { var hp = document.querySelector('.os-hero img'); if (hp) hp.src = ht.src; document.querySelectorAll('[data-hero]').forEach(function (x) { x.classList.toggle('on', x === ht) }); return }
      var drm = ev.target.closest('[data-drm]'); if (drm) { readEditor(); e.details.splice(+drm.getAttribute('data-drm'), 1); return paintEditor() }
      var prm = ev.target.closest('[data-prm]'); if (prm) { readEditor(); e.photos.splice(+prm.getAttribute('data-prm'), 1); return paintEditor() }
      var b = ev.target.closest('[data-ed]'); if (!b) return
      var k = b.getAttribute('data-ed')
      if (k === 'pick') { readEditor(); startPick() }
      else if (k === 'pin-clear') { readEditor(); e.pin_icon = ''; paintEditor() }
      else if (k === 'pin-link') {
        readEditor()
        var pu = ($('ed-pin-url').value || '').trim()
        if (!/^https:\/\/\S+$/i.test(pu)) return toast('Paste a full picture link starting with https://', true)
        busy(b, copyLink(pu)).then(function (url) { if (S.editing) { S.editing.pin_icon = url; paintEditor(); toast('Pin picture saved. Remember to save the place.') } })
          .catch(function (er) { toast(er.message, true) })
      }
      else if (k === 'add-detail') { readEditor(); e.details.push({ k: '', v: '' }); paintEditor(); var nk = document.querySelector('[data-dk="' + (e.details.length - 1) + '"]'); if (nk) { nk.focus(); nk.scrollIntoView({ block: 'nearest' }) } }
      else if (k === 'add-photo') {
        readEditor()
        var u = $('ed-photo-url').value.trim()
        if (!/^https:\/\/\S+$/i.test(u)) return toast('Paste a full picture link starting with https://', true)
        busy(b, copyLink(u)).then(function (url) { if (S.editing) { S.editing.photos.push({ url: url, caption: '' }); paintEditor(); toast('Picture saved. Remember to save the place.') } })
          .catch(function (er) { toast(er.message, true) })
      } else if (k === 'save') save()
    })
    ed.addEventListener('keydown', function (ev) {
      var ip = ev.target.closest('[data-chipin]')
      if (ip && (ev.key === 'Enter' || ev.key === ',')) { ev.preventDefault(); var k = ip.getAttribute('data-chipin'), v = ip.value; ip.value = ''; addChip(k, v) }
      else if (ip && ev.key === 'Backspace' && !ip.value) { var k2 = ip.getAttribute('data-chipin'); readEditor(); var l = S.editing.gang[k2] || []; if (l.length) { l.pop(); paintEditor(); var ni = document.querySelector('[data-chipin="' + k2 + '"]'); if (ni) ni.focus() } }
    })
    ed.addEventListener('change', function (ev) {
      var e = S.editing; if (!e) return
      if (ev.target.id === 'ed-cat') {
        readEditor()
        var old = cat(e.category_id), nc = cat(ev.target.value)
        e.category_id = ev.target.value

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
      } else if (ev.target.id === 'ed-report') { readEditor(); paintEditor() }
      else if (ev.target.id === 'ed-file') uploadFiles(ev.target.files)
      else if (ev.target.id === 'ed-pinfile' && ev.target.files[0]) {
        readEditor(); toast('Uploading pin picture…')
        busy(ev.target.closest('label'), shrinkImage(ev.target.files[0], 160, true).then(function (data) { return api('POST', 'upload', { body: { data: data } }) }))
          .then(function (d) { if (S.editing) { S.editing.pin_icon = d.url; paintEditor(); toast('Pin picture added. Remember to save.') } })
          .catch(function (er) { toast(er.message, true) })
      }
    })

    $('os-cats').addEventListener('click', function (ev) {
      if (ev.target === $('os-cats') || ev.target.closest('[data-cclose]')) return $('os-cats').classList.add('os-hidden')
      if (ev.target.closest('[data-vopen]')) { viewsEdit = JSON.parse(JSON.stringify(S.views || [])); return paintCats() }
      if (viewsEdit) {
        if (ev.target.closest('[data-vback]')) { viewsEdit = null; return paintCats() }
        if (ev.target.closest('[data-vnew]')) { readViewsEditor(); viewsEdit.push({ id: '', name: 'New view', icon: 'pin', cats: [], zones: [] }); return paintCats() }
        if (ev.target.closest('[data-vreset]')) { viewsEdit = defaultViews(); return paintCats() }
        var vu = ev.target.closest('[data-vup]'); if (vu && !vu.disabled) { readViewsEditor(); var i0 = +vu.getAttribute('data-vup'); viewsEdit.splice(i0 - 1, 0, viewsEdit.splice(i0, 1)[0]); return paintCats() }
        var vd = ev.target.closest('[data-vdel]'); if (vd) { readViewsEditor(); viewsEdit.splice(+vd.getAttribute('data-vdel'), 1); return paintCats() }
        var vs = ev.target.closest('[data-vsave]')
        if (vs) {
          readViewsEditor()
          return busy(vs, api('POST', 'views-save', { body: { views: viewsEdit } })).then(function (d) {
            S.cfg.views = d.views; S.views = d.views; viewsEdit = null
            if (S.view && !S.views.some(function (v) { return v.id === S.view })) applyView('')
            paintViews(); paintCats(); toast('Views saved.')
          }).catch(function (e) { toast(e.message, true) })
        }
        return
      }
      if (ev.target.closest('[data-cnew]')) { catEdit = { name: '', icon: 'pin', color: '#C9A84C', template: [], sort: 100 }; return paintCats() }
      if (ev.target.closest('[data-cback]')) { catEdit = null; return paintCats() }
      if (ev.target.closest('[data-csave]')) return saveCat()
      var ic = ev.target.closest('[data-icon]')
      if (ic && catEdit) { catEdit.icon = ic.getAttribute('data-icon'); document.querySelectorAll('#cat-icons button').forEach(function (b) { b.classList.toggle('on', b === ic) }); return }
      var ce = ev.target.closest('[data-cedit]'); if (ce) { catEdit = JSON.parse(JSON.stringify(cat(ce.getAttribute('data-cedit')))); return paintCats() }
      var cd = ev.target.closest('[data-cdel]')
      if (cd && !cd.disabled) {
        var c = cat(cd.getAttribute('data-cdel'))
        askConfirm('Delete the category "' + c.name + '"?', '').then(function (yes) {
          if (!yes) return
          busy(cd, api('POST', 'category-delete', { query: '&id=' + encodeURIComponent(c.id) }).then(function () { toast('Category deleted.'); return load() })).then(paintCats).catch(function (e) { toast(e.message, true) })
        })
      }
    })

    $('os-public-box').addEventListener('change', function () {
      var box = this, want = box.checked
      paintPublic()
      var lab = $('os-public'); lab.classList.add('os-busy'); box.disabled = true
      api('POST', 'setting', { body: { public: want } }).finally(function () { lab.classList.remove('os-busy'); box.disabled = false }).then(function (d) {
        toast(d.public ? 'The State of San Andreas map is now open to everyone.' : 'The State of San Andreas map now needs a staff login.')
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
        if (S.cal) { calEnd(); setModeRaw('3d') }
        else if (!$('os-guide-cover').classList.contains('os-hidden')) hideGuide()
        else if (S.drawing) { endDraw(); if (S.zoneEdit) $('os-editor').classList.add('open') }
        else if (S.picking) stopPick()
        else if (S.zoneEdit) closeZoneEditor()
        else if (S.zoneSel) closeZone()
        else if (!$('os-cats').classList.contains('os-hidden')) $('os-cats').classList.add('os-hidden')
        else if (S.editing) closeEditor()
        else if (S.sel) closeCard()
      }
    })
  }

  function showGuide (force) {
    if (S.pickMode && !force) return
    try { if (!force && localStorage.getItem('os_guide_seen') === '1') return } catch (e) {}
    var cover = $('os-guide-cover'), tip = $('os-guide')
    cover.classList.remove('os-hidden')
    var r = $('os-map-wrap').getBoundingClientRect()
    tip.style.transform = 'translate(' + (r.width / 2 - 130) + 'px,' + (r.height / 2 - 60) + 'px)'
  }
  function hideGuide () {
    $('os-guide-cover').classList.add('os-hidden')
    try { localStorage.setItem('os_guide_seen', '1') } catch (e) {}
  }

  document.addEventListener('error', function (ev) {
    var img = ev.target
    if (!img || img.tagName !== 'IMG' || !img.hasAttribute('data-redact')) return
    var btn = img.closest('.os-person-pic'); if (!btn) return
    var span = document.createElement('span'); span.className = 'os-person-pic redacted'; span.title = 'The picture in the investigation report is broken or missing'; span.innerHTML = '<i>REDACTED</i>'
    btn.replaceWith(span)
  }, true)

  window.OsintMap = { state: S, map: M, reload: load }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
