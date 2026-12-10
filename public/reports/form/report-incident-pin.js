// ============================================================
//  Investigation Report form → "Location of death" pin on the ARGUS map
//  Shown only when "Highest Type of Offense" says homicide or murder.
//  "Pin on map" opens the ARGUS map in a small window; you click the
//  spot and it comes back here. The pin is saved with the report
//  (after the report itself is saved), with an Everyone / Restricted switch.
//  Server: /api/reports?osint=incident-for | incident-save | incident-delete
// ============================================================
(function () {
  'use strict'
  var HOMICIDE = /homicide|murder/i
  var P = { pos: null, eye: null, visibility: 'restricted', saved: null, dirty: false, removed: false, loadedFor: null }

  function token () { try { return sessionStorage.getItem('cib_token') || '' } catch (e) { return '' } }
  function api (method, action, body, query) {
    return fetch('/api/reports?osint=' + action + (query || ''), {
      method: method, headers: { 'Content-Type': 'application/json', 'x-session-token': token() },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json().catch(function () { return {} }).then(function (d) { if (!r.ok) throw new Error(d.error || 'Something went wrong'); return d }) })
  }
  function toast (msg, kind) { try { window.PortalAuth.showToast(msg, kind || 'success') } catch (e) {} }
  function currentId () { try { return typeof reportId !== 'undefined' ? reportId : null } catch (e) { return null } }   // eslint-disable-line no-undef

  // ── The block under "Location of Incident" ──
  function build () {
    var loc = document.getElementById('specific_location'); if (!loc) return null
    var host = loc.closest('.form-group') || loc.parentElement
    var box = document.createElement('div')
    box.id = 'irPinBox'
    box.className = 'ir-pin-box'
    box.style.display = 'none'
    box.innerHTML =
      '<div class="ir-pin-row">' +
        '<span class="ir-pin-title">Location of death on the ARGUS map <span class="hint">(Optional)</span></span>' +
        '<span class="ir-pin-status" id="irPinStatus">Not pinned</span>' +
      '</div>' +
      '<div class="ir-pin-row">' +
        '<button type="button" class="btn btn-ghost ir-pin-btn" id="irPinPick">📍 Pin on map</button>' +
        '<button type="button" class="btn btn-ghost ir-pin-btn" id="irPinRemove" style="display:none">Remove pin</button>' +
        '<span class="ir-pin-vis">Who can see it: ' +
          '<label class="check-item"><input type="radio" name="irPinVis" value="restricted" checked/> <span>RESTRICTED</span></label>' +
          '<label class="check-item"><input type="radio" name="irPinVis" value="public"/> <span>EVERYONE</span></label>' +
        '</span>' +
      '</div>' +
      '<div class="ir-pin-note">The pin is saved when you save the report. EVERYONE: anyone who opens the map sees the case details (victims, suspects, status, incident report…). RESTRICTED: only people with restricted-places access see it.</div>'
    host.after(box)
    var st = document.createElement('style')
    st.textContent = '.ir-pin-box{margin:-4px 0 14px;padding:10px 12px;border:1px solid rgba(158,43,58,.45);border-radius:6px;background:rgba(158,43,58,.07)}' +
      '.ir-pin-row{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:6px}' +
      '.ir-pin-title{font-family:Oswald,sans-serif;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#E8A0A8}' +
      '.ir-pin-status{font-family:"Share Tech Mono",monospace;font-size:11px;color:#6B7E9B;margin-left:auto}' +
      '.ir-pin-status.ok{color:#8FD08A}.ir-pin-status.wait{color:#E8C97A}' +
      '.ir-pin-btn{padding:6px 12px;font-size:11px}' +
      '.ir-pin-vis{display:flex;align-items:center;gap:10px;font-family:"Share Tech Mono",monospace;font-size:10px;color:#6B7E9B;letter-spacing:1px}' +
      '.ir-pin-note{font-size:11px;color:#6B7E9B}'
    document.head.appendChild(st)
    return box
  }

  function paint () {
    var box = document.getElementById('irPinBox'); if (!box) return
    var off = document.getElementById('offense_type')
    var show = !!(off && HOMICIDE.test(off.value || ''))
    box.style.display = show ? '' : 'none'
    var st = document.getElementById('irPinStatus')
    var has = !!P.pos && !P.removed
    st.className = 'ir-pin-status ' + (has ? (P.dirty ? 'wait' : 'ok') : '')
    st.textContent = has ? (P.dirty ? '📍 Pinned — save the report to keep it' : '📍 Pinned on the map') : 'Not pinned'
    document.getElementById('irPinPick').textContent = has ? '📍 Move pin' : '📍 Pin on map'
    document.getElementById('irPinRemove').style.display = has ? '' : 'none'
    Array.prototype.forEach.call(document.querySelectorAll('input[name="irPinVis"]'), function (r) { r.checked = r.value === P.visibility })
  }

  function openPicker () {
    var w = window.open('/osint?pick=incident', 'argusPick', 'width=1200,height=800')
    if (!w) { toast('Your browser blocked the map window. Allow pop-ups for this site and try again.', 'error'); return }
    try { w.focus() } catch (e) {}
  }

  window.addEventListener('message', function (ev) {
    if (ev.origin !== location.origin || !ev.data || ev.data.type !== 'argus-pick' || !ev.data.pos) return
    P.pos = ev.data.pos; P.eye = ev.data.eye || null; P.removed = false; P.dirty = true
    paint(); toast('Location pinned. Save the report to keep it.')
  })

  // existing report: load its pin
  function loadExisting () {
    var id = currentId(); if (!id || P.loadedFor === String(id)) return
    P.loadedFor = String(id)
    api('GET', 'incident-for', null, '&report=' + encodeURIComponent(id)).then(function (d) {
      if (d.place && !P.dirty) { P.pos = d.place.pos; P.eye = d.place.eye; P.visibility = d.place.visibility || 'restricted'; P.saved = d.place.id; paint() }
    }).catch(function () {})
  }

  // after the report is saved, save (or remove) the pin
  function syncPin () {
    var id = currentId(); if (!id || !P.dirty) return Promise.resolve()
    var off = document.getElementById('offense_type')
    var homicide = !!(off && HOMICIDE.test(off.value || ''))
    var req = (P.removed || !homicide)
      ? (P.saved ? api('POST', 'incident-delete', { report_id: id }) : Promise.resolve({}))
      : api('POST', 'incident-save', { report_id: id, pos: P.pos, eye: P.eye, visibility: P.visibility })
    return req.then(function (d) {
      P.dirty = false
      if (P.removed || !homicide) { P.saved = null; P.pos = null; P.removed = false; if (homicide) toast('Map pin removed.') }
      else { P.saved = d.place && d.place.id; toast('Location of death saved on the ARGUS map.') }
      paint()
    }).catch(function (e) { toast('The report was saved, but the map pin was not: ' + e.message, 'error') })
  }

  function hookSave () {
    var orig = window.saveReport
    if (typeof orig !== 'function' || orig.__pinHooked) return
    var wrapped = async function () {
      var before = currentId()
      await orig.apply(this, arguments)
      if (currentId()) { if (!before) P.loadedFor = String(currentId()); await syncPin() }
    }
    wrapped.__pinHooked = true
    window.saveReport = wrapped
  }

  function init () {
    if (!build()) return
    hookSave()
    var off = document.getElementById('offense_type')
    if (off) { off.addEventListener('input', paint); off.addEventListener('change', paint) }
    document.getElementById('irPinPick').addEventListener('click', openPicker)
    document.getElementById('irPinRemove').addEventListener('click', function () { P.removed = true; P.dirty = true; paint() })
    Array.prototype.forEach.call(document.querySelectorAll('input[name="irPinVis"]'), function (r) {
      r.addEventListener('change', function () { if (r.checked) { P.visibility = r.value; if (P.pos) P.dirty = true; paint() } })
    })
    paint()
    // the report loads after the page: check a few times for its id and offense
    var tries = 0
    var t = setInterval(function () { paint(); if (currentId()) loadExisting(); if (++tries > 40) clearInterval(t) }, 500)
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()
})()
