(function () {
  'use strict'
  var A = window.ARGUS
  if (!A) return
  var $ = A.$, esc = A.esc, S = A.S
  var NS = 'http://www.w3.org/2000/svg'

  var PIN = {
    target: { n: 'Target location', c: '#E5484D', p: 'M12 2v5 M12 17v5 M2 12h5 M17 12h5 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M12 11.4v1.2' },
    lastseen: { n: 'Last seen', c: '#F2C94C', p: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3.5 2' },
    sighting: { n: 'Sighting', c: '#4FA3D9', p: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z' },
    hideout: { n: 'Safehouse / hideout', c: '#F28C28', p: 'M4 11l8-7 8 7 M6 9.5V20h12V9.5 M10 20v-6h4v6' },
    associate: { n: 'Associate’s address', c: '#C98BDB', p: 'M9 4a3 3 0 1 1 0 6 3 3 0 0 1 0-6z M3 20v-2a6 6 0 0 1 12 0v2 M16 4.5a3 3 0 0 1 0 5.6 M18 14a5 5 0 0 1 3 4.5V20' },
    vehicle: { n: 'Vehicle sighting', c: '#8FA3BF', p: 'M5 16V12l2-5h10l2 5v4 M3 16h18v3H3z M7 19v2 M17 19v2 M7 12h10' },
    cctv: { n: 'CCTV / camera', c: '#2EC4B6', p: 'M3 6l13 4-2.2 5L1 11z M14 12.5l3.5 1.2 M18.5 11v7 M16 18h5' },
    threat: { n: 'Weapons / threat', c: '#E5484D', p: 'M12 3l10 18H2z M12 10v4.5 M12 17.6v.4' },
    hostage: { n: 'Hostage / civilian', c: '#FFD166', p: 'M12 3a3.2 3.2 0 1 1 0 6.4A3.2 3.2 0 0 1 12 3z M5.5 21v-3.5a6.5 6.5 0 0 1 13 0V21' },
    poi: { n: 'Point of interest', c: '#C9A84C', p: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z M12 6.6l1 2.1 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z' },
    place: { n: 'ARGUS place', c: '#C9A84C', p: '' }
  }
  var AREA = { interest: { n: 'Area of interest', c: '#4FA3D9' }, territory: { n: 'Known territory', c: '#F28C28' }, hostile: { n: 'Hostile area', c: '#E5484D' }, search: { n: 'Search area', c: '#F2C94C' } }
  var ROUTE = { movement: { n: 'Known movement', c: '#3FB97F' }, escape: { n: 'Possible escape route', c: '#E5484D' } }
  var RING = { possible: { n: 'Possible location', c: '#F2C94C' }, danger: { n: 'Danger zone', c: '#E5484D' } }
  var KIND = { pin: PIN, area: AREA, route: ROUTE, ring: RING }
  var KIND_ICON = {
    area: 'M4 7l6-3 6 3 4-2v12l-4 2-6-3-6 3z M10 4v13 M16 7v12',
    route: 'M4 18c4 0 4-12 8-12s4 8 7 8 M16 11l3 3-3 3',
    ring: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'
  }
  var CLASS = {
    unclassified: { n: 'Unclassified', c: '#3FB97F' }, restricted: { n: 'Restricted', c: '#8FA3BF' },
    confidential: { n: 'Confidential', c: '#4FA3D9' }, secret: { n: 'Secret', c: '#E5484D' }, top_secret: { n: 'Top Secret', c: '#F2A33A' }
  }
  var ROLES = { suspect: 'Suspect', associate: 'Associate', hostage: 'Hostage', witness: 'Witness', vip: 'VIP', other: 'Other' }
  var CONF = { confirmed: { n: 'Confirmed', c: '#3FB97F' }, likely: { n: 'Likely', c: '#F2C94C' }, unconfirmed: { n: 'Unconfirmed', c: '#8FA3BF' } }
  var SRC = { cctv: 'CCTV', informant: 'Informant', witness: 'Witness', patrol: 'Patrol report', surveillance: 'Surveillance', records: 'Records / database', other: 'Other' }
  var THREAT = { low: { n: 'Low', c: '#3FB97F' }, medium: { n: 'Medium', c: '#F2C94C' }, high: { n: 'High', c: '#F28C28' }, extreme: { n: 'Extreme', c: '#E5484D' } }
  var CMD = 'Tactical decisions rest with the operation commander.'
  function confHtml (o, withTime) {
    var bits = []
    if (o.conf && CONF[o.conf]) bits.push('<b style="--k:' + CONF[o.conf].c + '">' + CONF[o.conf].n + '</b>')
    if (o.source && SRC[o.source]) bits.push(esc(SRC[o.source]))
    if (withTime && o.as_of) bits.push('as of ' + esc(fmtDate(o.as_of)))
    return bits.length ? '<div class="br-conf">' + bits.join(' · ') + '</div>' : ''
  }

  var B = { mode: '', brief: null, cur: -1, steps: [], playing: false, voice: false, vol: 0.8, sel: null, tool: null, dirty: false, els: {}, tab: 'overview', list: null, owner: false, run: 0 }
  try { var v0 = parseFloat(localStorage.getItem('argus_brief_vol')); if (v0 >= 0 && v0 <= 1) B.vol = v0 } catch (e) {}
  try { B.voice = localStorage.getItem('argus_brief_voice') !== '0' } catch (e) { B.voice = true }

  function svg (p) { return '<svg viewBox="0 0 24 24"><path d="' + p + '"/></svg>' }
  function uid (p) { return p + Math.random().toString(36).slice(2, 9) }
  function typeOf (m) { return (KIND[m.kind] || PIN)[m.type] || { n: 'Marking', c: '#C9A84C', p: '' } }
  function colorOf (m) { return m.kind === 'pin' && m.type === 'place' ? (m.color || '#C9A84C') : typeOf(m).c }
  function iconOf (m) {
    if (m.kind !== 'pin') return svg(KIND_ICON[m.kind])
    if (m.type === 'place') return A.icon(m.icon || 'pin')
    return svg(typeOf(m).p)
  }
  function nameOf (m) { return m.label || typeOf(m).n }
  function phaseIdx (id) { var ps = (B.brief && B.brief.phases) || []; for (var i = 0; i < ps.length; i++) if (ps[i].id === id) return i; return -1 }
  function fmtDate (iso, withTime) {
    if (!iso) return ''
    var d = new Date(iso); if (isNaN(d)) return ''
    return d.toLocaleString(undefined, withTime === false ? { day: '2-digit', month: 'short', year: 'numeric' } : { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  }
  function localDT (iso) { if (!iso) return ''; var d = new Date(iso); if (isNaN(d)) return ''; d = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16) }
  function fromLocalDT (v) { if (!v) return null; var d = new Date(v); return isNaN(d) ? null : d.toISOString() }
  function link (code) { return location.origin + '/osint?brief=' + code }
  function copyText (t) {
    var done = function () { A.toast('Link copied.') }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () { prompt('Copy this link:', t) })
    else prompt('Copy this link:', t)
  }

  function ringPts (m) {
    var c = m.pts[0], e = m.pts[1], r = Math.hypot(e[0] - c[0], e[1] - c[1]), out = []
    for (var i = 0; i < 56; i++) { var a = i / 56 * Math.PI * 2; out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), c[2]]) }
    return out
  }
  function allPts (m) { return m.kind === 'ring' ? (m.pts.length > 1 ? ringPts(m) : m.pts) : m.pts }

  function marks () {
    var list = (B.brief && B.brief.marks) || []
    if (B.tool && B.tool.draft && B.tool.draft.pts.length) list = list.concat([B.tool.draft])
    return list
  }
  function step () { return B.steps[B.cur] || null }
  function visible (m) {
    if (B.mode === 'edit' || m.id === '_draft') return true
    var st = step()
    if (!st) return !m.phase
    if (st.kind === 'summary') return true
    if (!m.phase) return true
    var pi = phaseIdx(m.phase)
    return pi >= 0 && pi <= st.pi
  }
  function current (m) { var st = step(); return B.mode === 'view' && st && st.kind === 'phase' && m.phase === st.id }

  function drop (id) {
    var e = B.els[id]; if (!e) return
    if (e.g) e.g.remove()
    if (e.el) e.el.remove()
    delete B.els[id]
  }
  function clearLayer () { Object.keys(B.els).forEach(drop); var i = $('br-info'); if (i) i.classList.add('os-hidden') }
  function ensure (m) {
    var e = B.els[m.id]
    if (e && e.kind === m.kind) return e
    if (e) drop(m.id)
    e = B.els[m.id] = { kind: m.kind, on: false }
    if (m.kind !== 'pin') {
      var g = document.createElementNS(NS, 'g')
      g.setAttribute('class', 'br-shape br-' + m.kind)
      g.innerHTML = '<path class="br-fill"/><path class="br-line" pathLength="1"/>' + (m.kind === 'route' ? '<path class="br-arrow"/>' : '')
      $('br-svg').appendChild(g); e.g = g
    }
    var d = document.createElement('button')
    d.type = 'button'; d.className = 'br-pin br-k-' + m.kind; d.setAttribute('data-m', m.id)
    $('br-pins').appendChild(d); e.el = d
    return e
  }
  function paintEl (e, m, col) {
    e.el.style.setProperty('--c', col)
    if (e.g) e.g.style.setProperty('--c', col)
    if (m.kind === 'pin') e.el.innerHTML = '<i>' + iconOf(m) + '</i>' + (m.label ? '<span>' + esc(m.label) + '</span>' : '')
    else e.el.innerHTML = '<span>' + esc(nameOf(m)) + '</span>'
    e.el.classList.toggle('br-unconf', m.conf === 'unconfirmed')
    if (e.g) { e.g.classList.toggle('br-hatch', m.kind === 'area' && m.type === 'hostile'); e.g.classList.toggle('br-unconf', m.conf === 'unconfirmed') }
  }
  function show (e, on) { e.el.style.display = on ? '' : 'none'; if (e.g) e.g.style.display = on ? '' : 'none' }
  function restart (node) { node.classList.remove('in'); void (node.getBoundingClientRect && node.getBoundingClientRect()); node.classList.add('in') }

  function draw (W, H, offY) {
    var ok = A.viewReady(), seen = {}
    marks().forEach(function (m) {
      seen[m.id] = 1
      var e = ensure(m), col = colorOf(m)
      var sig = m.type + '|' + m.label + '|' + col + '|' + (m.icon || '') + '|' + (m.conf || '')
      if (e.sig !== sig) { e.sig = sig; paintEl(e, m, col) }
      if (!ok || !visible(m)) { e.on = false; show(e, false); return }
      var pts = allPts(m), sp = [], bad = false
      for (var i = 0; i < pts.length; i++) { var q = A.screenOf(pts[i], W, H, offY); if (!q) { bad = true; break } sp.push(q) }
      if (bad || !sp.length) { show(e, false); return }
      show(e, true)
      if (!e.on) { e.on = true; restart(e.el); if (e.g) restart(e.g) }
      e.el.classList.toggle('now', current(m))
      e.el.classList.toggle('sel', B.sel === m.id)
      if (e.g) { e.g.classList.toggle('now', current(m)); e.g.classList.toggle('sel', B.sel === m.id) }
      var lx, ly
      if (m.kind === 'pin') { lx = sp[0][0]; ly = sp[0][1] } else {
        var dd = 'M' + sp.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1) }).join(' L') + (m.kind === 'route' ? '' : ' Z')
        e.g.children[0].setAttribute('d', m.kind === 'route' ? '' : dd)
        e.g.children[1].setAttribute('d', dd)
        if (sp.length < 2) {
          e.g.children[1].setAttribute('d', ''); if (e.g.children[2]) e.g.children[2].setAttribute('d', '')
          lx = sp[0][0]; ly = sp[0][1]
        } else if (m.kind === 'route') {
          var a = sp[sp.length - 2], b = sp[sp.length - 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), k = 13
          var p1 = [b[0] - k * Math.cos(ang - 0.45), b[1] - k * Math.sin(ang - 0.45)], p2 = [b[0] - k * Math.cos(ang + 0.45), b[1] - k * Math.sin(ang + 0.45)]
          e.g.children[2].setAttribute('d', 'M' + p1.join(' ') + ' L' + b.join(' ') + ' L' + p2.join(' ') + ' Z')
          var mid = Math.floor((sp.length - 1) / 2), c1 = sp[mid], c2 = sp[mid + 1] || c1
          lx = (c1[0] + c2[0]) / 2; ly = (c1[1] + c2[1]) / 2
        } else if (m.kind === 'ring') {
          var cs = A.screenOf(m.pts[0], W, H, offY) || sp[0], top = sp.reduce(function (t, p) { return p[1] < t[1] ? p : t }, sp[0])
          lx = cs[0]; ly = top[1]
        } else {
          lx = sp.reduce(function (t, p) { return t + p[0] }, 0) / sp.length; ly = sp.reduce(function (t, p) { return t + p[1] }, 0) / sp.length
        }
      }
      e.el.style.transform = 'translate(' + lx.toFixed(1) + 'px,' + ly.toFixed(1) + 'px)'
    })
    Object.keys(B.els).forEach(function (id) { if (!seen[id]) drop(id) })
    placeInfo()
  }

  function attach () { A.HOOK.draw = draw; A.redraw() }
  function detach () { A.HOOK.draw = null; A.HOOK.click = null; clearLayer() }

  function openList () {
    var box = $('br-list'); box.classList.remove('os-hidden')
    $('br-list-box').innerHTML = '<div class="br-l-head"><div><div class="br-l-kicker">ARGUS</div><div class="br-l-title">Intelligence Briefings</div></div><button type="button" class="os-x" data-bl="close" aria-label="Close">×</button></div><div class="br-l-body"><div class="os-help">Loading…</div></div>'
    A.api('GET', 'brief-list').then(function (d) { B.list = d; paintList() })
      .catch(function (e) { $('br-list-box').querySelector('.br-l-body').innerHTML = '<div class="os-help">' + esc(e.message) + '</div>' })
  }
  function closeList () { $('br-list').classList.add('os-hidden') }
  function paintList () {
    var d = B.list, maker = d.level >= 2
    var h = '<div class="br-l-head"><div><div class="br-l-kicker">ARGUS</div><div class="br-l-title">Intelligence Briefings</div></div>' +
      (maker ? '<button type="button" class="os-btn os-btn-gold" data-bl="new">+ New briefing</button>' : '') +
      '<button type="button" class="os-x" data-bl="close" aria-label="Close">×</button></div><div class="br-l-body">'
    h += '<p class="os-help" style="margin:0 0 12px">Make a briefing, then send its link and access code to SWAT or anyone who needs it. They don’t need to log in.</p>'
    if (!d.briefs.length) h += '<div class="br-empty">No briefings yet.' + (maker ? ' Click “+ New briefing” to make one.' : '') + '</div>'
    d.briefs.forEach(function (b) {
      var c = CLASS[b.classification] || CLASS.restricted
      h += '<div class="br-row"><div class="br-row-main">' +
        '<div class="br-row-top"><span class="br-cls" style="--c:' + c.c + '">' + esc(c.n) + '</span><span class="br-st ' + b.status + '">' + ({ open: 'Open', closed: 'Closed', expired: 'Expired' })[b.status] + '</span></div>' +
        '<div class="br-row-title">OPERATION: ' + esc(b.title) + '</div>' +
        '<div class="br-row-meta">' + (b.op_at ? 'Operation ' + esc(fmtDate(b.op_at)) + ' · ' : '') + 'By ' + esc(b.created_by || '—') + ' · Opened ' + (b.open_count || 0) + '×' + (b.expires_at ? ' · Ends ' + esc(fmtDate(b.expires_at)) : '') + '</div></div>' +
        '<div class="br-row-act"><button type="button" class="os-btn" data-bl="watch" data-code="' + esc(b.code) + '">Watch</button>' +
        '<button type="button" class="os-btn" data-bl="copy" data-code="' + esc(b.code) + '">Copy link</button>' +
        (b.canChange ? '<button type="button" class="os-btn" data-bl="edit" data-id="' + esc(b.id) + '">Edit</button><button type="button" class="os-btn os-btn-red" data-bl="del" data-id="' + esc(b.id) + '" data-t="' + esc(b.title) + '">Delete</button>' : '') +
        '</div></div>'
    })
    $('br-list-box').innerHTML = h + '</div>'
  }
  function onList (ev) {
    var b = ev.target.closest('[data-bl]')
    if (!b) { if (ev.target === $('br-list')) closeList(); return }
    var k = b.getAttribute('data-bl')
    if (k === 'close') return closeList()
    if (k === 'new') { closeList(); return openEditor(null) }
    if (k === 'watch') return window.open('/osint?brief=' + b.getAttribute('data-code'), '_blank')
    if (k === 'copy') return copyText(link(b.getAttribute('data-code')))
    if (k === 'edit') {
      return A.busy(b, A.api('GET', 'brief-get', { query: '&id=' + encodeURIComponent(b.getAttribute('data-id')) }))
        .then(function (d) { closeList(); openEditor(d.brief) }).catch(function (e) { A.toast(e.message, true) })
    }
    if (k === 'del') {
      A.askConfirm('Delete OPERATION: ' + b.getAttribute('data-t') + '?', 'The link stops working for everyone. This cannot be undone.', 'Delete').then(function (yes) {
        if (!yes) return
        A.api('POST', 'brief-delete', { query: '&id=' + encodeURIComponent(b.getAttribute('data-id')) }).then(function () { A.toast('Briefing deleted.'); openList() }).catch(function (e) { A.toast(e.message, true) })
      })
    }
  }

  function blank () {
    return { id: null, code: '', title: '', classification: 'restricted', caveat: '', op_at: null, location: '', situation: '', radio: '',
      threat: 'medium', units: [], timeline: [], risks: [], vehicles: [],
      objectives: [{ text: '', main: true }], photos: [], people: [], phases: [], marks: [], expires_at: null, closed: false, password: '', has_password: false }
  }
  function openEditor (data) {
    var b = blank()
    if (data) Object.keys(b).forEach(function (k) { if (data[k] !== undefined) b[k] = JSON.parse(JSON.stringify(data[k])) })
    b.password = ''
    b.phases.forEach(function (p) { if (!Array.isArray(p.photos)) p.photos = [] })
    B.brief = b; B.mode = 'edit'; B.tab = 'overview'; B.sel = null; B.dirty = false; B.tool = null
    document.body.classList.add('os-bedit')
    $('br-edit').classList.remove('os-hidden')
    paintEditor(); attach()
  }
  function closeEditor (force) {
    var go = function () {
      endTool(); B.mode = ''; B.brief = null
      document.body.classList.remove('os-bedit')
      $('br-edit').classList.add('os-hidden'); detach(); A.redraw()
    }
    if (B.dirty && !force) return A.askConfirm('Leave without saving?', 'Your changes to this briefing will be lost.', 'Leave').then(function (y) { if (y) go() })
    go()
  }
  var TABS = [['overview', 'Overview'], ['people', 'People'], ['map', 'Map'], ['phases', 'Intel points'], ['access', 'Access']]
  function f (path, val, attrs, type) { return '<input ' + (type ? 'type="' + type + '" ' : '') + 'data-f="' + path + '" value="' + esc(val == null ? '' : val) + '" ' + (attrs || '') + '/>' }
  function ta (path, val, attrs) { return '<textarea data-f="' + path + '" ' + (attrs || '') + '>' + esc(val || '') + '</textarea>' }
  function sel (path, map, val, attrs) { return '<select data-f="' + path + '" ' + (attrs || '') + '>' + Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === val ? ' selected' : '') + '>' + esc(typeof map[k] === 'string' ? map[k] : map[k].n) + '</option>' }).join('') + '</select>' }
  function fld (label, inner, help) { return '<div class="os-field"><label>' + label + '</label>' + inner + (help ? '<div class="os-help">' + help + '</div>' : '') + '</div>' }
  function phaseOpts () { var o = { '': 'Start of briefing' }; (B.brief.phases || []).forEach(function (p, i) { o[p.id] = 'Intel point ' + (i + 1) + (p.title ? ' · ' + p.title : '') }); return o }

  function paintEditor () {
    var b = B.brief, keep = $('br-e-body') ? $('br-e-body').scrollTop : 0
    var h = '<div class="br-e-head"><div><div class="br-l-kicker">Intelligence briefing</div><div class="br-e-title">OPERATION: ' + esc(b.title || 'UNNAMED') + '</div></div><button type="button" class="os-x" data-be="close" aria-label="Close">×</button></div>'
    h += '<div class="br-tabs">' + TABS.map(function (t) {
      var n = t[0] === 'map' ? b.marks.length : t[0] === 'phases' ? b.phases.length : t[0] === 'people' ? b.people.length + b.vehicles.length : 0
      return '<button type="button" data-be="tab" data-t="' + t[0] + '" class="' + (B.tab === t[0] ? 'on' : '') + '">' + t[1] + (n ? '<b>' + n + '</b>' : '') + '</button>'
    }).join('') + '</div><div class="br-e-body" id="br-e-body">'
    h += ({ overview: tabOverview, people: tabPeople, map: tabMap, phases: tabPhases, access: tabAccess })[B.tab]()
    h += '</div><div class="br-e-foot"><button type="button" class="os-btn os-btn-gold" data-be="save">' + (b.id ? 'Save changes' : 'Save briefing') + '</button>' +
      (b.code ? '<button type="button" class="os-btn" data-be="watch">Watch</button>' : '') +
      '<span class="br-dirty' + (B.dirty ? '' : ' os-hidden') + '" id="br-dirty">Not saved</span></div>'
    $('br-edit').innerHTML = h
    $('br-e-body').scrollTop = keep
  }
  function optMap (map, none) { var o = { '': none || 'Not set' }; Object.keys(map).forEach(function (k) { o[k] = map[k] }); return o }
  function confRow (path, o) { return '<div class="os-row">' + fld('How sure', sel(path + '.conf', optMap(CONF), o.conf || '')) + fld('Source', sel(path + '.source', optMap(SRC), o.source || '')) + '</div>' }
  function tabOverview () {
    var b = B.brief, h = ''
    h += fld('Operation name', f('title', b.title, 'maxlength="80" placeholder="e.g. NIGHTFALL" style="text-transform:uppercase"'), 'Shown as “OPERATION: NIGHTFALL”.')
    h += '<div class="os-row">' + fld('Classification', sel('classification', CLASS, b.classification)) + fld('Handling note', f('caveat', b.caveat, 'maxlength="60" placeholder="e.g. SWAT EYES ONLY" style="text-transform:uppercase"')) + '</div>'
    h += '<div class="os-row">' + fld('Threat level', sel('threat', THREAT, b.threat || 'medium')) + fld('Operation date & time', f('op_at', localDT(b.op_at), 'data-dt="1"', 'datetime-local')) + '</div>'
    h += '<div class="os-row">' + fld('Location', f('location', b.location, 'maxlength="120" placeholder="e.g. Grove Street, Davis"')) + fld('Radio channel', f('radio', b.radio, 'maxlength="60" placeholder="e.g. TAC-2"')) + '</div>'
    h += '<div class="os-sec">Briefed units</div><div class="os-help" style="margin:-2px 0 6px">Who this briefing is for.</div><div class="br-units">'
    b.units.forEach(function (u, i) { h += '<div class="br-li"><input data-f="units.' + i + '" value="' + esc(u) + '" maxlength="60" placeholder="e.g. SWAT"/><button type="button" class="br-del" data-be="del" data-list="units" data-i="' + i + '" aria-label="Remove">×</button></div>' })
    h += '</div><button type="button" class="os-linkbtn" data-be="add" data-list="units">+ Add unit</button>'
    h += '<div class="os-sec">Situation</div>' + fld('', ta('situation', b.situation, 'rows="6" maxlength="4000" placeholder="What is going on and what we know so far."'), 'This is read first when the briefing starts.')
    h += '<div class="os-sec">Objectives</div><div class="os-help" style="margin:-2px 0 6px">The outcome CIB needs. How to get there is up to the operation commander.</div>'
    b.objectives.forEach(function (o, i) {
      h += '<div class="br-li"><input data-f="objectives.' + i + '.text" value="' + esc(o.text) + '" maxlength="200" placeholder="e.g. Mike Ross arrested alive"/>' +
        '<label class="br-chk" title="Main objective"><input type="checkbox" data-f="objectives.' + i + '.main"' + (o.main ? ' checked' : '') + '/> Main</label>' +
        '<button type="button" class="br-del" data-be="del" data-list="objectives" data-i="' + i + '" aria-label="Remove">×</button></div>'
    })
    h += '<button type="button" class="os-linkbtn" data-be="add" data-list="objectives">+ Add objective</button>'
    h += '<div class="os-sec">Timeline of events</div>'
    b.timeline.forEach(function (t, i) {
      h += '<div class="br-card br-tl-ed"><div class="os-row">' + fld('When', f('timeline.' + i + '.at', localDT(t.at), 'data-dt="1"', 'datetime-local')) + fld('Source', sel('timeline.' + i + '.source', optMap(SRC), t.source || '')) + '</div>' +
        '<div class="br-li"><input data-f="timeline.' + i + '.text" value="' + esc(t.text) + '" maxlength="300" placeholder="e.g. Store owner calls 911, two armed men inside"/><button type="button" class="br-del" data-be="del" data-list="timeline" data-i="' + i + '" aria-label="Remove">×</button></div></div>'
    })
    h += '<button type="button" class="os-linkbtn" data-be="add" data-list="timeline">+ Add event</button>'
    h += '<div class="os-sec">Known risks</div><div class="os-help" style="margin:-2px 0 6px">Facts the units should know, e.g. weapons, dogs, booby traps.</div>'
    b.risks.forEach(function (r, i) {
      h += '<div class="br-li"><input data-f="risks.' + i + '" value="' + esc(r) + '" maxlength="200" placeholder="e.g. Suspect known to carry a rifle"/><button type="button" class="br-del" data-be="del" data-list="risks" data-i="' + i + '" aria-label="Remove">×</button></div>'
    })
    h += '<button type="button" class="os-linkbtn" data-be="add" data-list="risks">+ Add risk</button>'
    h += '<div class="os-sec">Photos & intel pictures</div><div class="br-photos">'
    b.photos.forEach(function (p, i) {
      h += '<div class="br-ph"><img src="' + esc(p.url) + '" alt=""/><input data-f="photos.' + i + '.caption" value="' + esc(p.caption) + '" maxlength="120" placeholder="Caption"/><button type="button" class="br-del" data-be="del" data-list="photos" data-i="' + i + '" aria-label="Remove">×</button></div>'
    })
    h += '</div>' + upRow('photos')
    return h
  }
  function upRow (target) {
    return '<div class="br-up"><label class="os-btn">Upload pictures<input type="file" accept="image/*" multiple data-up="' + target + '" hidden/></label>' +
      '<input class="br-link-in" placeholder="…or paste a picture link (https://)" data-link-in="' + target + '"/><button type="button" class="os-btn" data-be="link" data-target="' + target + '">Add</button></div>'
  }
  function tabPeople () {
    var b = B.brief, h = '<div class="os-sec" style="margin-top:0">People</div>'
    if (!b.people.length) h += '<div class="os-help">Suspects, associates, hostages, witnesses — anyone the units must recognise.</div>'
    b.people.forEach(function (p, i) {
      var k = 'people.' + i
      h += '<div class="br-card"><div class="br-person">' +
        '<div class="br-face">' + (p.photo ? '<img src="' + esc(p.photo) + '" alt=""/>' : '<span>No photo</span>') +
        '<label class="br-face-up">Photo<input type="file" accept="image/*" data-up="' + k + '.photo" hidden/></label></div>' +
        '<div class="br-person-f"><div class="os-row">' + fld('Name', f(k + '.name', p.name, 'maxlength="80"')) + fld('Role', sel(k + '.role', ROLES, p.role)) + '</div>' +
        '<div class="os-row">' + fld('Alias', f(k + '.alias', p.alias, 'maxlength="80"')) +
        '<div class="os-field"><label>&nbsp;</label><label class="br-chk br-armed"><input type="checkbox" data-f="' + k + '.armed"' + (p.armed ? ' checked' : '') + '/> Armed / dangerous</label></div></div></div></div>' +
        '<div class="os-row">' + fld('Known weapons', f(k + '.weapons', p.weapons, 'maxlength="160" placeholder="e.g. AK rifle, pistol"')) + fld('Vehicle', f(k + '.vehicle', p.vehicle, 'maxlength="120" placeholder="e.g. Black Buffalo, 46ABC123"')) + '</div>' +
        fld('Last seen', f(k + '.last_seen', p.last_seen, 'maxlength="160" placeholder="e.g. Grove Street store, 13 Dec 21:40"')) + confRow(k, p) +
        fld('Notes', ta(k + '.note', p.note, 'rows="2" maxlength="600" placeholder="Description, habits, record…"')) +
        '<div class="br-up"><input class="br-link-in" placeholder="Paste a photo link (https://)" data-link-in="' + k + '.photo"/><button type="button" class="os-btn" data-be="link" data-target="' + k + '.photo">Use link</button>' +
        '<button type="button" class="os-btn os-btn-red" data-be="del" data-list="people" data-i="' + i + '">Remove</button></div></div>'
    })
    h += '<button type="button" class="os-linkbtn" data-be="add" data-list="people">+ Add person</button>'
    h += '<div class="os-sec">Vehicles</div>'
    if (!b.vehicles.length) h += '<div class="os-help">Cars, bikes, vans linked to the case.</div>'
    b.vehicles.forEach(function (v, i) {
      var k = 'vehicles.' + i
      h += '<div class="br-card"><div class="br-person">' +
        '<div class="br-face br-face-car">' + (v.photo ? '<img src="' + esc(v.photo) + '" alt=""/>' : '<span>No photo</span>') +
        '<label class="br-face-up">Photo<input type="file" accept="image/*" data-up="' + k + '.photo" hidden/></label></div>' +
        '<div class="br-person-f"><div class="os-row">' + fld('Model', f(k + '.model', v.model, 'maxlength="80" placeholder="e.g. Bravado Buffalo"')) + fld('Colour', f(k + '.colour', v.colour, 'maxlength="40"')) + '</div>' +
        '<div class="os-row">' + fld('Plate', f(k + '.plate', v.plate, 'maxlength="20" style="text-transform:uppercase"')) + fld('Owner', f(k + '.owner', v.owner, 'maxlength="80"')) + '</div></div></div>' +
        fld('Last seen', f(k + '.last_seen', v.last_seen, 'maxlength="160" placeholder="e.g. Parked behind the store, 21:30"')) + confRow(k, v) +
        fld('Notes', ta(k + '.note', v.note, 'rows="2" maxlength="400"')) +
        '<div class="br-up"><input class="br-link-in" placeholder="Paste a photo link (https://)" data-link-in="' + k + '.photo"/><button type="button" class="os-btn" data-be="link" data-target="' + k + '.photo">Use link</button>' +
        '<button type="button" class="os-btn os-btn-red" data-be="del" data-list="vehicles" data-i="' + i + '">Remove</button></div></div>'
    })
    h += '<button type="button" class="os-linkbtn" data-be="add" data-list="vehicles">+ Add vehicle</button>'
    return h
  }
  function tabMap () {
    var b = B.brief, h = '<p class="os-help" style="margin:0 0 10px">Show what we know and where: locations, sightings, risks. Only shows inside this briefing, never on the normal map. Works on the 3D and the Satellite view.</p>'
    h += '<div class="br-tools">' +
      '<div class="br-tool-row"><select id="br-new-pin">' + Object.keys(PIN).filter(function (k) { return k !== 'place' }).map(function (k) { return '<option value="' + k + '">' + PIN[k].n + '</option>' }).join('') + '</select><button type="button" class="os-btn os-btn-gold" data-be="tool" data-k="pin">+ Marker</button></div>' +
      '<div class="br-tool-row"><select id="br-new-area">' + Object.keys(AREA).map(function (k) { return '<option value="' + k + '">' + AREA[k].n + '</option>' }).join('') + '</select><button type="button" class="os-btn" data-be="tool" data-k="area">+ Area</button></div>' +
      '<div class="br-tool-row"><select id="br-new-route">' + Object.keys(ROUTE).map(function (k) { return '<option value="' + k + '">' + ROUTE[k].n + '</option>' }).join('') + '</select><button type="button" class="os-btn" data-be="tool" data-k="route">+ Route</button></div>' +
      '<div class="br-tool-row"><select id="br-new-ring">' + Object.keys(RING).map(function (k) { return '<option value="' + k + '">' + RING[k].n + '</option>' }).join('') + '</select><button type="button" class="os-btn" data-be="tool" data-k="ring">+ Range ring</button></div>'
    var places = (S.places || []).filter(function (p) { return p.pos }).slice().sort(function (x, y) { return String(x.name).localeCompare(String(y.name)) })
    if (places.length) h += '<div class="br-tool-row"><select id="br-new-place">' + places.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>' }).join('') + '</select><button type="button" class="os-btn" data-be="place">+ ARGUS place</button></div>'
    h += '</div><div class="os-sec">Markings (' + b.marks.length + ')</div>'
    if (!b.marks.length) h += '<div class="os-help">Nothing on the map yet.</div>'
    var po = phaseOpts()
    b.marks.forEach(function (m, i) {
      var on = B.sel === m.id
      h += '<div class="br-mk' + (on ? ' on' : '') + '" data-mk="' + esc(m.id) + '"><div class="br-mk-top" data-be="pick" data-id="' + esc(m.id) + '">' +
        '<i style="--c:' + colorOf(m) + '">' + iconOf(m) + '</i><b>' + esc(nameOf(m)) + '</b><small>' + esc(typeOf(m).n) + (m.phase ? ' · ' + esc(po[m.phase] || '') : '') + '</small></div>'
      if (on) {
        h += '<div class="br-mk-body"><div class="os-row">' +
          (m.type === 'place' ? fld('Type', '<input value="ARGUS place" disabled/>') : fld('Type', sel('marks.' + i + '.type', KIND[m.kind], m.type))) +
          fld('Shows from', sel('marks.' + i + '.phase', po, m.phase || '')) + '</div>' +
          fld('Label', f('marks.' + i + '.label', m.label, 'maxlength="80" placeholder="e.g. Grove Street store"')) + confRow('marks.' + i, m) +
          fld('As of', f('marks.' + i + '.as_of', localDT(m.as_of), 'data-dt="1"', 'datetime-local'), 'When this was true or seen.') +
          fld('Note', ta('marks.' + i + '.note', m.note, 'rows="2" maxlength="400" placeholder="Shown when someone clicks it"')) +
          '<div class="br-mk-act"><button type="button" class="os-btn" data-be="go" data-id="' + esc(m.id) + '">Go to</button>' +
          '<button type="button" class="os-btn" data-be="redo" data-id="' + esc(m.id) + '">' + (m.kind === 'pin' ? 'Move' : 'Redraw') + '</button>' +
          '<button type="button" class="os-btn os-btn-red" data-be="del" data-list="marks" data-i="' + i + '">Delete</button></div></div>'
      }
      h += '</div>'
    })
    return h
  }
  function tabPhases () {
    var b = B.brief, h = '<p class="os-help" style="margin:0 0 10px">Intel points play one after another, like chapters: background, the suspect, last known location, associates… For each one, move the map to the spot to show and click “Use this map view”. Markings set to “Shows from” an intel point appear when it starts.</p>'
    b.phases.forEach(function (p, i) {
      var n = b.marks.filter(function (m) { return m.phase === p.id }).length
      h += '<div class="br-card br-phase"><div class="br-ph-head"><span class="br-ph-n">' + (i + 1) + '</span>' + f('phases.' + i + '.title', p.title, 'maxlength="80" placeholder="e.g. Last known location"') +
        '<button type="button" class="br-mini" data-be="up" data-i="' + i + '"' + (i ? '' : ' disabled') + ' aria-label="Move up">↑</button><button type="button" class="br-mini" data-be="down" data-i="' + i + '"' + (i < b.phases.length - 1 ? '' : ' disabled') + ' aria-label="Move down">↓</button></div>' +
        fld('What the narrator says', ta('phases.' + i + '.text', p.text, 'rows="4" maxlength="1500" placeholder="Mike Ross was last seen leaving the Grove Street store at 21:40, heading north in a black Buffalo."')) +
        '<div class="br-cam"><span class="' + (p.focus ? 'ok' : 'no') + '">' + (p.focus ? '✓ Map view set' : 'Map view: shows its markings') + '</span>' +
        '<button type="button" class="os-btn" data-be="cam" data-i="' + i + '">Use this map view</button>' + (p.focus ? '<button type="button" class="os-btn" data-be="camgo" data-i="' + i + '">Go there</button><button type="button" class="br-mini" data-be="camdel" data-i="' + i + '" title="Clear">×</button>' : '') + '</div>' +
        '<div class="os-lab" style="margin-top:8px">Pictures for this point</div><div class="br-photos">' + (p.photos || []).map(function (ph, j) {
          return '<div class="br-ph"><img src="' + esc(ph.url) + '" alt="" onerror="this.classList.add(\'bad\')"/><input data-f="phases.' + i + '.photos.' + j + '.caption" value="' + esc(ph.caption) + '" maxlength="120" placeholder="Caption"/><button type="button" class="br-del" data-be="del" data-list="phases.' + i + '.photos" data-i="' + j + '" aria-label="Remove">×</button></div>'
        }).join('') + '</div>' + ((p.photos || []).length < 6 ? upRow('phases.' + i + '.photos') : '<div class="os-help">Up to 6 pictures.</div>') +
        '<div class="br-ph-foot"><small>' + n + ' marking' + (n === 1 ? '' : 's') + ' appear with this point</small><button type="button" class="os-linkbtn br-red" data-be="del" data-list="phases" data-i="' + i + '">Delete</button></div></div>'
    })
    h += '<button type="button" class="os-btn os-btn-gold" data-be="add" data-list="phases">+ Add intel point</button>'
    return h
  }
  function tabAccess () {
    var b = B.brief, h = ''
    if (b.code) h += fld('Link to send', '<div class="br-up"><input value="' + esc(link(b.code)) + '" readonly class="br-link-in"/><button type="button" class="os-btn os-btn-gold" data-be="copy">Copy</button></div>', 'Send the link and the access code separately if you can.')
    else h += '<div class="os-help" style="margin-bottom:12px">The link appears here after the first save.</div>'
    h += fld('Access code', '<div class="br-up"><input type="password" data-f="password" value="' + esc(b.password) + '" maxlength="64" autocomplete="new-password" placeholder="' + (b.has_password ? 'Leave empty to keep the current code' : 'At least 4 characters') + '" id="br-pw"/><button type="button" class="os-btn" data-be="pwshow">Show</button></div>',
      'Viewers type this to open the briefing. ' + (b.has_password ? 'Typing a new code locks out everyone using the old one.' : ''))
    h += fld('Closes on', f('expires_at', localDT(b.expires_at), 'data-dt="1"', 'datetime-local'), 'Optional. After this time nobody can open it (you still can).')
    h += '<label class="os-check"><input type="checkbox" data-f="closed"' + (b.closed ? ' checked' : '') + '/> Close the briefing now (the link stops working)</label>'
    return h
  }

  function setPath (path, val) {
    var parts = path.split('.'), o = B.brief
    for (var i = 0; i < parts.length - 1; i++) o = o[parts[i]]
    o[parts[parts.length - 1]] = val
  }
  function getPath (path) { return path.split('.').reduce(function (o, k) { return o == null ? o : o[k] }, B.brief) }
  function dirty () { B.dirty = true; var d = $('br-dirty'); if (d) d.classList.remove('os-hidden') }
  function onEditInput (ev) {
    var el = ev.target, path = el.getAttribute('data-f'); if (!path) return
    var v = el.type === 'checkbox' ? el.checked : el.getAttribute('data-dt') ? fromLocalDT(el.value) : el.value
    if (path === 'title') v = String(v).toUpperCase()
    setPath(path, v); dirty()
    if (path === 'title') { var t = document.querySelector('.br-e-title'); if (t) t.textContent = 'OPERATION: ' + (v || 'UNNAMED') }
    if (/^marks\.\d+\.(type|label|phase)$/.test(path) || /^phases\.\d+\.title$/.test(path)) {
      A.redraw()
      if (ev.type === 'change' && /^marks\.\d+\.(type|phase)$/.test(path)) paintEditor()
    }
  }
  function addPhoto (target, url) {
    var arr = getPath(target)
    if (Array.isArray(arr)) { if (arr.length < (target === 'photos' ? 12 : 6)) arr.push({ url: url, caption: '' }) }
    else setPath(target, url)
    dirty(); paintEditor()
  }
  function upload (files, target, lab) {
    var cur = getPath(target), room = Array.isArray(cur) ? (target === 'photos' ? 12 : 6) - cur.length : 1
    var list = Array.from(files || []).slice(0, Math.max(0, room))
    if (!list.length && Array.isArray(cur)) return A.toast('No room for more pictures here.', true)
    if (!list.length) return
    A.toast('Uploading…')
    A.busy(lab, list.reduce(function (pr, file) {
      return pr.then(function () { return A.shrinkImage(file).then(function (data) { return A.api('POST', 'upload', { body: { data: data } }) }).then(function (d) { addPhoto(target, d.url) }) })
    }, Promise.resolve())).then(function () { A.toast('Picture added. Remember to save.') }).catch(function (e) { A.toast(e.message, true) })
  }
  function onEditClick (ev) {
    var b = ev.target.closest('[data-be]'); if (!b) return
    var k = b.getAttribute('data-be'), i = parseInt(b.getAttribute('data-i'), 10), br = B.brief
    if (k === 'close') return closeEditor()
    if (k === 'tab') { endTool(); B.tab = b.getAttribute('data-t'); return paintEditor() }
    if (k === 'save') return save(b)
    if (k === 'watch') return window.open('/osint?brief=' + br.code, '_blank')
    if (k === 'copy') return copyText(link(br.code))
    if (k === 'pwshow') { var pw = $('br-pw'); pw.type = pw.type === 'password' ? 'text' : 'password'; b.textContent = pw.type === 'password' ? 'Show' : 'Hide'; return }
    if (k === 'add') {
      var list = b.getAttribute('data-list')
      var item = { objectives: { text: '', main: false }, risks: '', units: '', timeline: { at: null, text: '', source: '' },
        people: { name: '', alias: '', role: 'suspect', photo: '', note: '', armed: false, weapons: '', vehicle: '', last_seen: '', conf: '', source: '' },
        vehicles: { model: '', colour: '', plate: '', owner: '', last_seen: '', note: '', photo: '', conf: '', source: '' }, phases: { id: uid('p'), title: '', text: '', focus: null, photos: [] } }[list]
      br[list].push(item); dirty(); return paintEditor()
    }
    if (k === 'del') {
      var ln = b.getAttribute('data-list'), arr = getPath(ln), gone = arr[i]
      if (ln === 'phases') br.marks.forEach(function (m) { if (m.phase === gone.id) m.phase = '' })
      if (ln === 'marks' && B.sel === gone.id) B.sel = null
      arr.splice(i, 1); dirty(); paintEditor(); return A.redraw()
    }
    if (k === 'up' || k === 'down') {
      var j = k === 'up' ? i - 1 : i + 1, ps = br.phases; if (j < 0 || j >= ps.length) return
      var t = ps[i]; ps[i] = ps[j]; ps[j] = t; dirty(); return paintEditor()
    }
    if (k === 'cam') { var c = A.camNow(); if (!c || !c.t) return A.toast('Wait for the map to load.', true); br.phases[i].focus = c; dirty(); A.toast('Map view saved for intel point ' + (i + 1) + '.'); return paintEditor() }
    if (k === 'camgo') return A.flyFocus(br.phases[i].focus)
    if (k === 'camdel') { br.phases[i].focus = null; dirty(); return paintEditor() }
    if (k === 'link') {
      var target = b.getAttribute('data-target'), inp = document.querySelector('[data-link-in="' + target + '"]'), url = inp && inp.value.trim()
      if (!/^https:\/\//i.test(url || '')) return A.toast('Paste a full picture link starting with https://', true)
      A.toast('Saving a copy of the picture…')
      return A.busy(b, A.copyLink(url)).then(function (u) { addPhoto(target, u); A.toast('Picture added. Remember to save.') }).catch(function (e) { A.toast(e.message, true) })
    }
    if (k === 'tool') return startTool(b.getAttribute('data-k'), $('br-new-' + b.getAttribute('data-k')).value)
    if (k === 'place') {
      var p = (S.places || []).find(function (x) { return String(x.id) === String($('br-new-place').value) }); if (!p) return
      var c2 = A.cat(p.category_id), m = { id: uid('m'), kind: 'pin', type: 'place', label: p.name, note: '', icon: p.pin_icon || c2.icon || 'pin', color: c2.color, place_id: String(p.id), pts: [[p.pos.x, p.pos.y, p.pos.z]], phase: '' }
      br.marks.push(m); B.sel = m.id; dirty(); paintEditor(); A.redraw(); return A.flyFit(m.pts)
    }
    if (k === 'pick') { B.sel = B.sel === b.getAttribute('data-id') ? null : b.getAttribute('data-id'); paintEditor(); return A.redraw() }
    if (k === 'go') { var mk = br.marks.find(function (x) { return x.id === b.getAttribute('data-id') }); if (mk) A.flyFit(allPts(mk)); return }
    if (k === 'redo') { var mr = br.marks.find(function (x) { return x.id === b.getAttribute('data-id') }); if (mr) startTool(mr.kind, mr.type, mr); return }
  }
  function save (btn) {
    var b = B.brief
    if (!String(b.title || '').trim()) { B.tab = 'overview'; paintEditor(); return A.toast('Give the operation a name.', true) }
    if (!b.id && !b.password) { B.tab = 'access'; paintEditor(); return A.toast('Set an access code first.', true) }
    if (b.password && b.password.length < 4) { B.tab = 'access'; paintEditor(); return A.toast('The access code must be at least 4 characters.', true) }
    var body = JSON.parse(JSON.stringify(b))
    if (!body.password) delete body.password
    A.busy(btn, A.api('POST', 'brief-save', { body: body })).then(function (d) {
      var fresh = d.brief
      b.id = fresh.id; b.code = fresh.code; b.has_password = true; b.password = ''
      b.phases = fresh.phases; b.marks = fresh.marks
      B.dirty = false; paintEditor(); A.redraw()
      A.toast(body.password && !body.id ? 'Briefing saved. Copy the link from the Access tab.' : 'Briefing saved.')
    }).catch(function (e) { A.toast(e.message, true) })
  }

  function startTool (kind, type, existing) {
    if (!A.mapUsable()) return
    endTool()
    var tl = { kind: kind, type: type, existing: existing || null, draft: { id: '_draft', kind: kind, type: type, label: '', pts: [], phase: '' } }
    if (existing && existing.type === 'place') { tl.draft.icon = existing.icon; tl.draft.color = existing.color }
    B.tool = tl
    document.body.classList.add('br-tooling')
    A.HOOK.click = toolClick
    paintTool()
  }
  function endTool () {
    if (!B.tool) return
    B.tool = null; A.HOOK.click = null
    document.body.classList.remove('br-tooling')
    $('br-tool').classList.add('os-hidden')
    A.redraw()
  }
  function paintTool () {
    var t = B.tool, n = t.draft.pts.length, txt
    if (t.kind === 'pin') txt = 'Click the spot on the map for: <b>' + esc(PIN[t.type] ? PIN[t.type].n : 'the marker') + '</b>'
    else if (t.kind === 'ring') txt = n ? 'Now click the <b>edge</b> of the ring' : 'Click the <b>centre</b> of the ring'
    else txt = 'Click points on the map for the ' + (t.kind === 'area' ? 'area' : 'route') + ' · <b>' + n + '</b> point' + (n === 1 ? '' : 's')
    var can = (t.kind === 'area' && n >= 3) || (t.kind === 'route' && n >= 2)
    $('br-tool-text').innerHTML = txt
    $('br-tool-undo').classList.toggle('os-hidden', !n || t.kind === 'pin')
    $('br-tool-done').classList.toggle('os-hidden', t.kind === 'pin' || t.kind === 'ring')
    $('br-tool-done').disabled = !can
    $('br-tool').classList.remove('os-hidden')
  }
  function toolClick (sp) {
    var t = B.tool; if (!t) return false
    t.draft.pts.push(sp.slice())
    if (t.kind === 'pin' || (t.kind === 'ring' && t.draft.pts.length === 2)) finishTool()
    else { paintTool(); A.redraw() }
    return true
  }
  function finishTool () {
    var t = B.tool; if (!t) return
    var need = { pin: 1, ring: 2, area: 3, route: 2 }[t.kind]
    if (t.draft.pts.length < need) return
    var pts = t.draft.pts.slice()
    if (t.existing) { t.existing.pts = pts; B.sel = t.existing.id }
    else { var m = { id: uid('m'), kind: t.kind, type: t.type, label: '', note: '', pts: pts, phase: '' }; B.brief.marks.push(m); B.sel = m.id }
    dirty(); endTool(); B.tab = 'map'; paintEditor()
    var row = document.querySelector('.br-mk.on'); if (row) row.scrollIntoView({ block: 'nearest' })
    var lab = document.querySelector('.br-mk.on [data-f$=".label"]'); if (lab) lab.focus()
  }

  function boot (code) {
    B.mode = 'view'; B.code = code
    $('br-lock').classList.remove('os-hidden')
    $('br-lock-code').textContent = code
    var saved = ''
    try { saved = sessionStorage.getItem('argus_brief_' + code) || '' } catch (e) {}
    unlock(saved ? { pass: saved } : {}, true)
  }
  function lockMsg (t, bad) { var m = $('br-lock-msg'); m.textContent = t || ''; m.classList.toggle('bad', !!bad) }
  function unlock (body, silent) {
    var btn = $('br-lock-go')
    $('br-lock-form').classList.add('br-wait')
    return A.busy(silent ? null : btn, A.api('POST', 'brief-open', { body: Object.assign({ code: B.code }, body) })).then(function (d) {
      if (d.pass) try { sessionStorage.setItem('argus_brief_' + B.code, d.pass) } catch (e) {}
      B.brief = d.brief; B.owner = d.owner; B.status = d.status
      $('br-lock').classList.add('br-granted')
      lockMsg('Access granted')
      setTimeout(function () { $('br-lock').classList.add('os-hidden') }, 900)
      buildView()
      A.dataReady({ view: d.map.view, water: d.map.water, flat: d.map.flat })
    }).catch(function (e) {
      $('br-lock-form').classList.remove('br-wait')
      if (e.code === 'PASSWORD') { $('br-lock-form').classList.remove('os-hidden'); if (!silent) { lockMsg(e.message, true); shake() } else lockMsg(''); setTimeout(function () { $('br-lock-pw').focus() }, 50); return }
      if (e.code === 'WAIT') { $('br-lock-form').classList.remove('os-hidden'); lockMsg(e.message, true); return }
      $('br-lock-form').classList.add('os-hidden')
      lockMsg(e.message, true)
    })
  }
  function shake () { var f = $('br-lock-box'); f.classList.remove('br-shake'); void f.offsetWidth; f.classList.add('br-shake') }

  function buildSteps () {
    var b = B.brief, st = []
    st.push({ kind: 'overview', pi: -1, title: 'Situation', text: b.situation || 'No situation summary was given.' })
    ;(b.phases || []).forEach(function (p, i) { st.push({ kind: 'phase', id: p.id, pi: i, title: p.title || 'Intel point ' + (i + 1), text: p.text || '', focus: p.focus, photos: p.photos || [] }) })
    var main = (b.objectives || []).filter(function (o) { return o.main }), obj = main.length ? main : (b.objectives || [])
    st.push({ kind: 'summary', pi: 999, title: 'Objectives', text: (obj.length ? obj.map(function (o, i) { return (i + 1) + '. ' + o.text }).join('  ') + '  ' : '') + CMD })
    B.steps = st
  }
  function buildView () {
    var b = B.brief, c = CLASS[b.classification] || CLASS.restricted
    document.body.style.setProperty('--cls', c.c)
    buildSteps()
    $('br-top').innerHTML = '<div class="br-t-l"><img src="/images/idus-logo.png" alt=""/><div><b>ARGUS</b><span>Intelligence Briefing</span></div></div>' +
      '<div class="br-t-mid"><div class="br-bandrow"><div class="br-band">' + esc(c.n) + (b.caveat ? ' // ' + esc(b.caveat) : '') + '</div><div class="br-thr" style="--t:' + (THREAT[b.threat] || THREAT.medium).c + '">Threat: ' + (THREAT[b.threat] || THREAT.medium).n + '</div></div><div class="br-op">OPERATION: <b>' + esc(b.title) + '</b></div></div>' +
      '<div class="br-t-r"><div class="br-t-lab">' + (b.op_at ? 'Operation time' : 'Local time') + '</div><div class="br-t-val" id="br-clock">—</div><div class="br-t-sub" id="br-count"></div></div>'
    if (B.owner && B.status !== 'open') $('br-top').insertAdjacentHTML('beforeend', '<div class="br-owner">This briefing is ' + (B.status === 'closed' ? 'closed' : 'expired') + ' — only you can still open it.</div>')
    paintPanel('situation')
    if (window.innerWidth < 760) document.body.classList.add('br-panel-off')
    paintBar()
    tick(); setInterval(tick, 1000)
  }
  function tick () {
    var b = B.brief; if (!b) return
    var el = $('br-clock'), cnt = $('br-count'); if (!el) return
    if (b.op_at) {
      var t = new Date(b.op_at), d = t - Date.now()
      el.textContent = fmtDate(b.op_at)
      if (d > 0) { var s = Math.floor(d / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s % 3600 / 60), ss = s % 60; cnt.textContent = 'T-MINUS ' + (hh > 99 ? Math.floor(hh / 24) + 'D ' + (hh % 24) + 'H' : String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0')); cnt.className = 'br-t-sub' }
      else { cnt.textContent = d > -6 * 3600e3 ? 'IN PROGRESS' : 'CONCLUDED'; cnt.className = 'br-t-sub live' }
    } else { el.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }); cnt.textContent = b.location || '' }
  }
  var PTABS = [['situation', 'Situation'], ['objectives', 'Objectives'], ['people', 'People'], ['vehicles', 'Vehicles'], ['timeline', 'Timeline'], ['risks', 'Risks'], ['photos', 'Photos']]
  function paintPanel (tab) {
    var b = B.brief, has = { situation: true, objectives: b.objectives.length, people: b.people.length, vehicles: (b.vehicles || []).length, timeline: (b.timeline || []).length, risks: (b.risks || []).length, photos: b.photos.length }
    B.ptab = has[tab] ? tab : 'situation'
    var h = '<div class="br-p-tabs">' + PTABS.filter(function (t) { return has[t[0]] }).map(function (t) { return '<button type="button" data-pt="' + t[0] + '" class="' + (B.ptab === t[0] ? 'on' : '') + '">' + t[1] + '</button>' }).join('') +
      '<button type="button" class="br-p-hide" data-pt="hide" title="Hide panel" aria-label="Hide panel">‹</button></div><div class="br-p-body">'
    if (B.ptab === 'situation') {
      var th = THREAT[b.threat] || THREAT.medium
      h += '<div class="br-kv"><div><span>Threat level</span><b class="br-thr-t" style="--t:' + th.c + '">' + th.n + '</b></div>' + ((b.units || []).length ? '<div><span>Briefed units</span><b>' + b.units.map(esc).join(' · ') + '</b></div>' : '') + (b.location ? '<div><span>Location</span><b>' + esc(b.location) + '</b></div>' : '') + (b.op_at ? '<div><span>Date / time</span><b>' + esc(fmtDate(b.op_at)) + '</b></div>' : '') + (b.radio ? '<div><span>Radio</span><b>' + esc(b.radio) + '</b></div>' : '') + '</div>'
      h += '<div class="br-text">' + esc(b.situation || 'No situation summary was given.') + '</div><div class="br-cmd">' + CMD + '</div>'
    }
    if (B.ptab === 'objectives') h += '<div class="br-cmd" style="margin:0 0 10px">The outcome CIB needs. ' + CMD + '</div><ol class="br-obj">' + b.objectives.map(function (o) { return '<li class="' + (o.main ? 'main' : '') + '"><span>' + (o.main ? 'Main' : 'Extra') + '</span>' + esc(o.text) + '</li>' }).join('') + '</ol>'
    if (B.ptab === 'people') h += b.people.map(function (p) {
      return '<div class="br-dossier ' + esc(p.role) + '"><div class="br-d-pic">' + (p.photo ? '<img src="' + esc(p.photo) + '" alt="" data-zoom="' + esc(p.photo) + '" onerror="this.parentNode.classList.add(\'gone\');this.remove()"/>' : '') + '<span>NO PHOTO</span></div>' +
        '<div class="br-d-info"><div class="br-d-role">' + esc(ROLES[p.role] || 'Other') + (p.armed ? ' <em>Armed</em>' : '') + '</div><div class="br-d-name">' + esc(p.name) + '</div>' + (p.alias ? '<div class="br-d-alias">“' + esc(p.alias) + '”</div>' : '') + (p.weapons ? '<div class="br-d-line"><span>Weapons</span>' + esc(p.weapons) + '</div>' : '') + (p.vehicle ? '<div class="br-d-line"><span>Vehicle</span>' + esc(p.vehicle) + '</div>' : '') +
        (p.last_seen ? '<div class="br-d-line"><span>Last seen</span>' + esc(p.last_seen) + '</div>' : '') + confHtml(p) + (p.note ? '<div class="br-d-note">' + esc(p.note) + '</div>' : '') + '</div></div>'
    }).join('')
    if (B.ptab === 'vehicles') h += b.vehicles.map(function (v) {
      return '<div class="br-dossier br-veh">' + (v.photo ? '<div class="br-d-pic br-d-car"><img src="' + esc(v.photo) + '" alt="" data-zoom="' + esc(v.photo) + '" onerror="this.parentNode.remove()"/></div>' : '') +
        '<div class="br-d-info">' + (v.plate ? '<div class="br-plate">' + esc(v.plate) + '</div>' : '') + '<div class="br-d-name">' + esc([v.colour, v.model].filter(Boolean).join(' ') || 'Vehicle') + '</div>' +
        (v.owner ? '<div class="br-d-line"><span>Owner</span>' + esc(v.owner) + '</div>' : '') + (v.last_seen ? '<div class="br-d-line"><span>Last seen</span>' + esc(v.last_seen) + '</div>' : '') + confHtml(v) +
        (v.note ? '<div class="br-d-note">' + esc(v.note) + '</div>' : '') + '</div></div>'
    }).join('')
    if (B.ptab === 'timeline') h += '<ol class="br-tl">' + b.timeline.slice().sort(function (x, y) { return (x.at ? new Date(x.at) : 0) - (y.at ? new Date(y.at) : 0) }).map(function (t) {
      return '<li><time>' + esc(t.at ? fmtDate(t.at) : 'Time unknown') + '</time><div>' + esc(t.text) + '</div>' + (t.source && SRC[t.source] ? '<small>' + esc(SRC[t.source]) + '</small>' : '') + '</li>'
    }).join('') + '</ol>'
    if (B.ptab === 'risks') h += '<ul class="br-rules">' + b.risks.map(function (r) { return '<li>' + esc(r) + '</li>' }).join('') + '</ul>'
    if (B.ptab === 'photos') h += '<div class="br-gal">' + b.photos.map(function (p) { return '<figure><img src="' + esc(p.url) + '" alt="" data-zoom="' + esc(p.url) + '"/>' + (p.caption ? '<figcaption>' + esc(p.caption) + '</figcaption>' : '') + '</figure>' }).join('') + '</div>'
    $('br-panel').innerHTML = h + '</div>'
  }
  function paintBar () {
    var vs = 'M4 9v6h4l5 4V5L8 9z M16 9a4 4 0 0 1 0 6 M18.5 6.5a7.5 7.5 0 0 1 0 11', vm = 'M4 9v6h4l5 4V5L8 9z M16 9l5 6 M21 9l-5 6'
    $('br-bar').innerHTML = '<div class="br-sub"><div class="br-sub-h" id="br-sub-h"></div><div class="br-sub-t" id="br-sub-t"></div></div>' +
      '<div class="br-ctl"><button type="button" data-bc="prev" title="Back (←)" aria-label="Back">' + svg('M18 6v12 M15 6l-9 6 9 6z') + '</button>' +
      '<button type="button" data-bc="play" class="br-play" title="Play / pause (space)" aria-label="Play">' + svg('M7 5v14l11-7z') + '</button>' +
      '<button type="button" data-bc="next" title="Next (→)" aria-label="Next">' + svg('M6 6v12 M9 6l9 6-9 6z') + '</button>' +
      '<div class="br-steps" id="br-steps">' + B.steps.map(function (s, i) { return '<button type="button" data-bc="go" data-i="' + i + '" title="' + esc(s.title) + '">' + (s.kind === 'overview' ? 'S' : s.kind === 'summary' ? 'O' : (s.pi + 1)) + '</button>' }).join('') + '</div>' +
      '<div class="br-voice"><button type="button" data-bc="voice" id="br-voice" title="Narrator voice" aria-pressed="false">' + svg(vm) + '<span>Voice off</span></button>' +
      '<input type="range" min="0" max="100" value="' + Math.round(B.vol * 100) + '" id="br-vol" aria-label="Voice volume"/>' +
      '<select id="br-vname" aria-label="Narrator voice" title="Narrator voice and accent"></select></div>' +
      '<button type="button" data-bc="panel" class="br-intel-btn" title="Show the intel panel">Intel</button></div>'
    B.vs = vs; B.vm = vm
    paintVoice(); paintVoiceList()
    if (window.speechSynthesis) try { speechSynthesis.onvoiceschanged = paintVoiceList } catch (e) {}
  }
  function paintVoice () {
    var b = $('br-voice'); if (!b) return
    b.innerHTML = svg(B.voice ? B.vs : B.vm) + '<span>Voice ' + (B.voice ? 'on' : 'off') + '</span>'
    b.classList.toggle('on', B.voice); b.setAttribute('aria-pressed', B.voice ? 'true' : 'false')
    $('br-vol').disabled = !B.voice
  }
  function paintPlay () {
    var p = document.querySelector('[data-bc="play"]'); if (!p) return
    p.innerHTML = svg(B.playing ? 'M7 5h3.5v14H7z M13.5 5H17v14h-3.5z' : 'M7 5v14l11-7z')
    p.setAttribute('aria-label', B.playing ? 'Pause' : 'Play')
    Array.prototype.forEach.call(document.querySelectorAll('#br-steps button'), function (x, i) { x.classList.toggle('on', i === B.cur); x.classList.toggle('done', i < B.cur) })
  }

  function revealed () {
    if (B.mode !== 'view' || !B.brief) return
    document.body.classList.add('br-on')
    attach()
    A.HOOK.click = null
    var ua = navigator.userActivation, active = B.typed || !!(ua && ua.hasBeenActive)
    var startAll = function () { intro(function () { document.body.classList.add('br-ui'); B.playing = true; go(0) }) }
    if (B.voice && !active && window.speechSynthesis) gate(startAll)
    else startAll()
  }
  function gate (go2) {
    var b = B.brief, c = CLASS[b.classification] || CLASS.restricted, el = $('br-intro')
    el.innerHTML = '<div class="br-gate"><img src="/images/idus-logo.png" alt=""/><div class="br-i-kicker">Intelligence briefing</div>' +
      '<div class="br-i-band in">' + esc(c.n) + (b.caveat ? ' // ' + esc(b.caveat) : '') + '</div>' +
      '<div class="br-gate-op">OPERATION: <b>' + esc(b.title) + '</b></div>' +
      '<button type="button" id="br-gate-go" class="br-gate-go">' + svg('M7 5v14l11-7z') + 'Begin briefing</button><small>Sound on · you can turn the voice off at the bottom</small></div>'
    el.classList.remove('os-hidden', 'out')
    el.onclick = null
    $('br-gate-go').onclick = function (ev) {
      ev.stopPropagation()
      try { var w = new SpeechSynthesisUtterance(' '); w.volume = 0; speechSynthesis.speak(w) } catch (e) {}
      go2()
    }
    setTimeout(function () { var g = $('br-gate-go'); if (g) g.focus() }, 50)
  }
  function intro (done) {
    var b = B.brief, c = CLASS[b.classification] || CLASS.restricted, el = $('br-intro'), run = ++B.run, fin = false
    el.innerHTML = '<div class="br-i-in"><div class="br-i-line" data-l="0">ARGUS // SECURE LINK ESTABLISHED</div>' +
      '<div class="br-i-line br-i-kicker" data-l="1">Intelligence briefing</div>' +
      '<div class="br-i-band" data-l="2">' + esc(c.n) + (b.caveat ? ' // ' + esc(b.caveat) : '') + '</div>' +
      '<div class="br-i-op" data-l="3"><span>Operation</span><b data-t="' + esc(b.title) + '">' + esc(b.title) + '</b></div>' +
      '<div class="br-i-line" data-l="4">' + esc([b.op_at ? fmtDate(b.op_at) : '', b.location].filter(Boolean).join('  ·  ')) + '</div>' +
      '<div class="br-i-thr" data-l="5" style="--t:' + (THREAT[b.threat] || THREAT.medium).c + '">Threat level: <b>' + (THREAT[b.threat] || THREAT.medium).n + '</b></div>' +
      ((b.units || []).length ? '<div class="br-i-line" data-l="6">Briefed units: ' + b.units.map(esc).join(' · ') + '</div>' : '') + '</div><small class="br-i-skip">Click to skip</small>'
    el.classList.remove('os-hidden', 'out')
    if (B.voice) speak('Intelligence briefing. Operation ' + b.title.toLowerCase() + '. Threat level, ' + (THREAT[b.threat] || THREAT.medium).n.toLowerCase() + '.', run, function () {})
    var lines = el.querySelectorAll('[data-l]')
    Array.prototype.forEach.call(lines, function (l, i) { setTimeout(function () { if (run === B.run) l.classList.add('in') }, 250 + i * 650) })
    var end = function () {
      if (fin) return; fin = true
      el.classList.add('out'); setTimeout(function () { el.classList.add('os-hidden') }, 700)
      done()
    }
    el.onclick = end
    setTimeout(end, 250 + lines.length * 650 + 1500)
  }

  var typeT, nextT
  function stopNarration () { clearInterval(typeT); clearTimeout(nextT); B.run++; if (window.speechSynthesis) try { speechSynthesis.cancel() } catch (e) {} }
  function go (i) {
    if (i < 0 || i >= B.steps.length) return
    stopNarration()
    B.cur = i
    var st = step(), run = B.run
    $('br-sub-h').innerHTML = '<span>' + (st.kind === 'phase' ? 'Intel ' + (st.pi + 1) + ' / ' + (B.brief.phases.length) : st.kind === 'overview' ? 'Briefing' : 'Final') + '</span>' + esc(st.title)
    restart($('br-sub-h'))
    paintPlay()
    camFor(st)
    paintShots(st)
    A.redraw()
    var waits = 2, after = function () { if (--waits === 0 && run === B.run && B.playing) nextT = setTimeout(function () { if (run === B.run && B.playing) { if (B.cur < B.steps.length - 1) go(B.cur + 1); else { B.playing = false; paintPlay() } } }, 1400) }
    typeOut(st.text, run, function () {
      if (!B.voice) { var words = st.text.split(/\s+/).length; nextT = setTimeout(after, Math.max(2200, Math.min(9000, words * 260))) }
      after()
    })
    if (B.voice) speak(st.text, run, after)
  }
  function paintShots (st) {
    var box = $('br-shots'); if (!box) return
    var ph = (st && st.photos) || []
    if (!ph.length) { box.classList.remove('on'); box.innerHTML = ''; return }
    box.innerHTML = '<div class="br-shots-h">Intel pictures · ' + ph.length + '</div>' + ph.map(function (p, i) {
      return '<figure style="--d:' + (0.35 + i * 0.3) + 's;--r:' + (i % 2 ? 1.6 : -1.8) + 'deg"><div class="br-shot-img"><img src="' + esc(p.url) + '" alt="" data-zoom="' + esc(p.url) + '" data-cap="' + esc(p.caption) + '" onerror="this.parentNode.classList.add(\'gone\')"/><span>Picture unavailable</span></div>' +
        (p.caption ? '<figcaption>' + esc(p.caption) + '</figcaption>' : '') + '</figure>'
    }).join('')
    box.classList.remove('on'); void box.offsetWidth; box.classList.add('on')
  }
  function typeOut (text, run, done) {
    var el = $('br-sub-t'), i = 0, full = String(text || '')
    el.textContent = ''
    var speed = full.length > 600 ? 6 : full.length > 300 ? 12 : 20
    typeT = setInterval(function () {
      if (run !== B.run) return clearInterval(typeT)
      i += Math.max(1, Math.round(full.length / 400))
      el.textContent = full.slice(0, i)
      el.scrollTop = el.scrollHeight
      if (i >= full.length) { clearInterval(typeT); done() }
    }, speed)
  }
  var LANGS = { 'en-GB': 'British', 'en-US': 'American', 'en-AU': 'Australian', 'en-IE': 'Irish', 'en-IN': 'Indian', 'en-ZA': 'South African', 'en-CA': 'Canadian', 'en-NZ': 'New Zealand', 'en-SG': 'Singapore', 'en-PH': 'Philippines', 'en-NG': 'Nigerian', 'en-KE': 'Kenyan' }
  function voiceScore (v) {
    var n = v.name, l = String(v.lang || '').replace('_', '-'), sc = 0
    if (/natural|neural|online/i.test(n)) sc += 60
    if (/premium|enhanced|siri/i.test(n)) sc += 45
    if (/google/i.test(n)) sc += 35
    if (/en-GB/i.test(l)) sc += 12; else if (/en-US/i.test(l)) sc += 8; else if (/^en/i.test(l)) sc += 5
    if (/ryan|thomas|sonia|libby|maisie|andrew|brian|guy|davis|christopher|eric|daniel|arthur|oliver|william|natasha|william/i.test(n)) sc += 8
    if (/male/i.test(n) && !/female/i.test(n)) sc += 3
    if (/espeak|robot|novelty|whisper|bad news|bells|boing|bubbles|cellos|zarvox|trinoids|organ|jester|superstar|albert|fred|junior|ralph|kathy|wobble/i.test(n)) sc -= 80
    if (/microsoft (david|zira|mark|hazel|george|susan)\b/i.test(n) && !/natural|online/i.test(n)) sc -= 15
    return sc
  }
  function englishVoices () {
    var ss = window.speechSynthesis
    var vs = (ss && ss.getVoices()) || []
    return vs.filter(function (v) { return /^en/i.test(v.lang) && voiceScore(v) > -50 }).sort(function (a, b) { return voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name) })
  }
  function chosenVoice () {
    var list = englishVoices(), want = ''
    try { want = localStorage.getItem('argus_brief_voicename') || '' } catch (e) {}
    return list.find(function (v) { return v.name === want }) ||
      list.find(function (v) { return /uk english female/i.test(v.name) }) ||
      list.find(function (v) { return /en[-_]GB/i.test(v.lang) && /sonia|libby|maisie|hazel|kate|serena|female/i.test(v.name) }) ||
      list.find(function (v) { return /en[-_]GB/i.test(v.lang) }) || list[0] || null
  }
  function voiceLabel (v) {
    var l = String(v.lang || '').replace('_', '-'), acc = LANGS[l] || l
    var name = v.name.replace(/^(Microsoft|Google|Apple)\s+/i, '').replace(/\s*-\s*English.*$/i, '').replace(/\s*\(.*?\)\s*/g, ' ').replace(/Online|Natural/gi, '').trim()
    return (name || v.name) + ' · ' + acc + (/natural|neural|online|premium|enhanced/i.test(v.name) ? ' · natural' : '')
  }
  function paintVoiceList () {
    var sel = $('br-vname'); if (!sel) return
    var list = englishVoices(), cur = chosenVoice()
    if (!list.length) { sel.innerHTML = '<option>Device voice</option>'; sel.disabled = true; return }
    sel.disabled = false
    sel.innerHTML = list.map(function (v) { return '<option value="' + esc(v.name) + '"' + (cur && cur.name === v.name ? ' selected' : '') + '>' + esc(voiceLabel(v)) + '</option>' }).join('')
  }
  function speak (text, run, done) {
    var ss = window.speechSynthesis
    if (!ss || !text) return done()
    try {
      var parts = String(text).replace(/\s+/g, ' ').match(/[^.!?;:]+[.!?;:]*\s*/g) || [String(text)]
      var voice = chosenVoice(), i = 0, fin = false
      var end = function () { if (!fin) { fin = true; if (run === B.run) done() } }
      var next = function () {
        if (run !== B.run) return
        if (i >= parts.length) return end()
        var u = new SpeechSynthesisUtterance(parts[i++].trim())
        if (voice) { u.voice = voice; u.lang = voice.lang }
        u.rate = /google/i.test(voice ? voice.name : '') ? 0.95 : 1
        u.pitch = 1; u.volume = B.vol
        u.onend = function () { setTimeout(next, 180) }
        u.onerror = function () { setTimeout(next, 60) }
        ss.speak(u)
      }
      ss.cancel()
      setTimeout(next, 120)
      setTimeout(end, 5000 + text.length * 120)
    } catch (e) { done() }
  }

  function camFor (st) {
    if (st.focus) return A.flyFocus(st.focus, 1800)
    var list = (B.brief.marks || []).filter(function (m) { return st.kind === 'phase' ? m.phase === st.id : visible(m) })
    if (!list.length && st.kind === 'phase') list = (B.brief.marks || []).filter(visible)
    var pts = []
    list.forEach(function (m) { pts = pts.concat(allPts(m)) })
    if (pts.length) A.flyFit(pts, 1800)
  }
  function onBar (ev) {
    var b = ev.target.closest('[data-bc]'); if (!b) return
    var k = b.getAttribute('data-bc')
    if (k === 'play') { B.playing = !B.playing; if (B.playing) go(B.cur >= B.steps.length - 1 ? 0 : B.cur); else { stopNarration(); paintPlay() } return }
    if (k === 'prev') { B.playing = false; return go(Math.max(0, B.cur - 1)) }
    if (k === 'next') { B.playing = false; return go(Math.min(B.steps.length - 1, B.cur + 1)) }
    if (k === 'go') { B.playing = false; return go(parseInt(b.getAttribute('data-i'), 10)) }
    if (k === 'voice') {
      B.voice = !B.voice; paintVoice()
      try { localStorage.setItem('argus_brief_voice', B.voice ? '1' : '0') } catch (e) {}
      if (!B.voice) { if (window.speechSynthesis) try { speechSynthesis.cancel() } catch (e) {} }
      else if (step()) { stopNarration(); go(B.cur) }
      return
    }
    if (k === 'panel') { document.body.classList.toggle('br-panel-off') }
  }
  function onPanel (ev) {
    var t = ev.target.closest('[data-pt]')
    if (t) { if (t.getAttribute('data-pt') === 'hide') document.body.classList.add('br-panel-off'); else paintPanel(t.getAttribute('data-pt')); return }
    var z = ev.target.closest('[data-zoom]')
    if (z) { $('br-zoom-img').src = z.getAttribute('data-zoom'); $('br-zoom-cap').textContent = ''; $('br-zoom').classList.remove('os-hidden') }
  }

  function markById (id) { return ((B.brief && B.brief.marks) || []).find(function (m) { return m.id === id }) || null }
  function onMarkClick (ev) {
    var el = ev.target.closest('[data-m]'); if (!el) return
    var m = markById(el.getAttribute('data-m')); if (!m) return
    ev.stopPropagation()
    if (B.mode === 'edit') { if (B.tool) return; B.sel = m.id; B.tab = 'map'; paintEditor(); A.redraw(); var row = document.querySelector('.br-mk.on'); if (row) row.scrollIntoView({ block: 'nearest' }); return }
    B.info = B.info === m.id ? null : m.id
    placeInfo()
  }
  function placeInfo () {
    var box = $('br-info'); if (!box) return
    var m = B.info && markById(B.info), e = m && B.els[m.id]
    if (!m || !e || !e.on || e.el.style.display === 'none' || B.mode !== 'view') { box.classList.add('os-hidden'); return }
    var ph = m.phase ? phaseIdx(m.phase) : -1
    var h = '<div class="br-info-k" style="--c:' + colorOf(m) + '"><i>' + iconOf(m) + '</i>' + esc(typeOf(m).n) + '</div><b>' + esc(nameOf(m)) + '</b>' + confHtml(m, true) + (m.note ? '<p>' + esc(m.note) + '</p>' : '') + (ph >= 0 ? '<small>Intel point ' + (ph + 1) + '</small>' : '')
    if (box.getAttribute('data-for') !== m.id || box.innerHTML !== h) { box.innerHTML = h; box.setAttribute('data-for', m.id) }
    box.classList.remove('os-hidden')
    var r = e.el.getBoundingClientRect(), wr = $('os-map-wrap').getBoundingClientRect()
    box.style.transform = 'translate(' + Math.round(r.left + r.width / 2 - wr.left) + 'px,' + Math.round(r.top - wr.top - 10) + 'px)'
  }

  function bindAll () {
    $('br-list').addEventListener('click', onList)
    var ed = $('br-edit')
    ed.addEventListener('click', onEditClick)
    ed.addEventListener('input', onEditInput)
    ed.addEventListener('change', function (ev) {
      if (ev.target.getAttribute('data-f')) onEditInput(ev)
      var up = ev.target.getAttribute('data-up'); if (up) { upload(ev.target.files, up, ev.target.closest('label')); ev.target.value = '' }
    })
    $('br-pins').addEventListener('click', onMarkClick)
    $('br-tool-undo').addEventListener('click', function () { if (B.tool) { B.tool.draft.pts.pop(); paintTool(); A.redraw() } })
    $('br-tool-done').addEventListener('click', finishTool)
    $('br-tool-cancel').addEventListener('click', endTool)
    $('os-brief-btn').addEventListener('click', openList)
    $('br-lock-form').addEventListener('submit', function (ev) {
      ev.preventDefault()
      var v = $('br-lock-pw').value
      if (!v) return lockMsg('Enter the access code.', true)
      B.typed = true
      lockMsg('Checking…'); unlock({ password: v }, false)
    })
    $('br-bar').addEventListener('click', onBar)
    $('br-bar').addEventListener('change', function (ev) {
      if (ev.target.id !== 'br-vname') return
      try { localStorage.setItem('argus_brief_voicename', ev.target.value) } catch (e) {}
      if (!B.voice) { B.voice = true; paintVoice() }
      if (step()) { var keep = B.playing; stopNarration(); B.playing = keep; go(B.cur) }
    })
    $('br-bar').addEventListener('input', function (ev) {
      if (ev.target.id !== 'br-vol') return
      B.vol = ev.target.value / 100
      try { localStorage.setItem('argus_brief_vol', String(B.vol)) } catch (e) {}
    })
    $('br-panel').addEventListener('click', onPanel)
    $('br-zoom').addEventListener('click', function () { $('br-zoom').classList.add('os-hidden') })
    $('br-shots').addEventListener('click', function (ev) {
      var z = ev.target.closest('[data-zoom]'); if (!z) return
      $('br-zoom-img').src = z.getAttribute('data-zoom'); $('br-zoom-cap').textContent = z.getAttribute('data-cap') || ''
      $('br-zoom').classList.remove('os-hidden')
    })
    document.addEventListener('click', function (ev) { if (B.info && !ev.target.closest('#br-info') && !ev.target.closest('[data-m]')) { B.info = null; placeInfo() } })
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && B.tool) { ev.stopPropagation(); endTool(); return }
      if (B.mode !== 'view' || !document.body.classList.contains('br-ui')) return
      if (/input|textarea|select/i.test((ev.target.tagName || ''))) return
      if (ev.key === ' ') { ev.preventDefault(); onBar({ target: document.querySelector('[data-bc="play"]') }) }
      if (ev.key === 'ArrowRight') onBar({ target: document.querySelector('[data-bc="next"]') })
      if (ev.key === 'ArrowLeft') onBar({ target: document.querySelector('[data-bc="prev"]') })
    }, true)
    window.addEventListener('beforeunload', function (ev) { if (B.mode === 'edit' && B.dirty) { ev.preventDefault(); ev.returnValue = '' } })
  }

  window.ArgusBrief = { boot: boot, revealed: revealed, open: openList, state: B }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindAll)
  else bindAll()
})()
