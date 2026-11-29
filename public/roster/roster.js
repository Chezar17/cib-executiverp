// ══════════════════════════════════════════════════════════════
//  NEXUS — LEO PUBLIC PERSONNEL ROSTER
//  Data: Office of Administration — "Public Roster | EXEPOLICE" sheet,
//  read by the server (api/_lib/roster.js) via /api/onboarding?action=roster.
//  Nothing here is typed by hand: every change in the sheet shows up here.
//  Open to every logged-in user (all classifications).
// ══════════════════════════════════════════════════════════════
;(function () {
  'use strict'

  const API = '/api/onboarding?action=roster'
  const AUTO_REFRESH_MS = 5 * 60 * 1000
  const DEPTS = ['LSPD', 'LSCS', 'SASP']
  const STATUS_LABEL = { Active: 'Active', OnLeave: 'On Leave', InActive: 'Inactive' }

  const state = {
    data: null,
    tab: 'ALL',
    search: '',
    f: { status: '', group: '', division: '', unit: '' },
    showInactive: false,
    sort: { key: '', dir: 1 },     // '' = order of the sheet
    loading: false,
  }

  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  const norm = (s) => String(s || '').toLowerCase()
  const unitClass = (u) => 'u-' + String(u).replace(/[^A-Za-z0-9]+/g, '-')
  const toast = (m, t) => PortalAuth.showToast(m, t || 'success', 'rs-toast')

  // ── Highlight search words safely ────────────────────────────
  function hl (text) {
    const raw = String(text == null ? '' : text)
    const words = state.search.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length || !raw) return esc(raw)
    const lower = raw.toLowerCase()
    const marks = new Array(raw.length).fill(false)
    words.forEach(function (w) {
      let i = lower.indexOf(w)
      while (i !== -1) { for (let k = i; k < i + w.length; k++) marks[k] = true; i = lower.indexOf(w, i + w.length) }
    })
    let out = '', open = false
    for (let i = 0; i < raw.length; i++) {
      if (marks[i] && !open) { out += '<mark>'; open = true }
      if (!marks[i] && open) { out += '</mark>'; open = false }
      out += esc(raw[i])
    }
    return open ? out + '</mark>' : out
  }

  // ── Load ─────────────────────────────────────────────────────
  async function load (fresh) {
    if (state.loading) return
    state.loading = true
    try {
      const token = sessionStorage.getItem('cib_token') || ''
      const res = await fetch(API + (fresh ? '&fresh=1' : ''), { headers: { 'x-session-token': token }, cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (res.status === 401) {
        toast('Session expired. Please log in again.', 'error')
        setTimeout(() => PortalAuth.logout(undefined, true), 1200)
        throw new Error('Session expired')
      }
      if (!res.ok) throw new Error(data.error || 'Could not load the roster.')
      // keep each person's position in the sheet for the default order
      ;(data.personnel || []).forEach((p, i) => { p._i = i })
      state.data = data
      $('rsState').hidden = true
      $('rsApp').hidden = false
      buildFilterOptions()
      renderAll()
      return data
    } finally {
      state.loading = false
    }
  }

  function showLoadError (msg) {
    const box = $('rsState')
    box.hidden = false
    box.className = 'rs-state err'
    box.innerHTML = '<div class="rs-state-text">' + esc(msg) + '</div>' +
      '<button class="rs-btn rs-btn-gold" type="button" id="rsRetry">↻ Try Again</button>'
    $('rsRetry').addEventListener('click', function () {
      box.className = 'rs-state'
      box.innerHTML = '<div class="rs-spinner"></div><div class="rs-state-text">Loading roster from the Office of Administration…</div>'
      load(true).catch((e) => showLoadError(e.message))
    })
    $('rsSyncDot').className = 'rs-source-dot err'
    $('rsSyncText').textContent = 'Could not reach the roster sheet.'
  }

  // ── Source / sync info ───────────────────────────────────────
  function renderSource () {
    const d = state.data
    const src = d.source || {}
    $('rsSheetTitle').textContent = src.title || 'Public Roster'
    $('rsOpenSheet').href = src.url || '#'
    const synced = d.syncedAt ? new Date(d.syncedAt) : null
    const when = synced && !isNaN(synced)
      ? synced.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
      : '—'
    const updates = DEPTS.filter((k) => d.departments && d.departments[k] && d.departments[k].lastUpdate)
      .map((k) => k + ' ' + d.departments[k].lastUpdate)
    $('rsSyncText').innerHTML =
      'Synced automatically · last read ' + esc(when) +
      (updates.length ? ' · Roster last updated: ' + esc(updates.join(' · ')) : '')
    $('rsSyncDot').className = 'rs-source-dot ' + (d.stale ? 'warn' : 'ok')

    const warns = []
    if (d.stale) warns.push('Showing the last saved copy — the sheet could not be read just now (' + (d.staleReason || 'unknown error') + ').')
    ;(d.warnings || []).forEach((w) => warns.push(w))
    $('rsWarn').hidden = !warns.length
    $('rsWarn').innerHTML = warns.map((w) => '⚠ ' + esc(w)).join('<br/>')
  }

  // ── Overview ─────────────────────────────────────────────────
  function renderOverview () {
    const d = state.data
    const ov = (d.overview && d.overview.departments) || {}
    const counted = (k) => {
      const list = d.personnel.filter((p) => k === 'TOTAL' || p.dept === k)
      const inact = d.inactive.filter((p) => k === 'TOTAL' || p.dept === k).length
      return {
        active: list.filter((p) => p.status === 'Active').length,
        onleave: list.filter((p) => p.status === 'OnLeave').length,
        inactive: inact,
        total: list.length + inact,
      }
    }
    $('rsOvCards').innerHTML = DEPTS.concat(['TOTAL']).map(function (k) {
      const o = ov[k] && ov[k].total != null ? ov[k] : counted(k)
      const name = k === 'TOTAL' ? 'All Departments' : ((d.departments[k] && d.departments[k].name) || k)
      return '<div class="rs-ov-card' + (k === 'TOTAL' ? ' total' : '') + '">' +
        '<div class="rs-ov-card-head"><span class="rs-ov-dept">' + esc(k) + '</span><span class="rs-ov-total">' + esc(o.total ?? '—') + '</span></div>' +
        '<div class="rs-ov-label">' + esc(name) + '</div>' +
        '<div class="rs-ov-rows">' +
          '<span class="a">Active <b>' + esc(o.active ?? '—') + '</b></span>' +
          '<span class="l">Leave <b>' + esc(o.onleave ?? '—') + '</b></span>' +
          '<span class="i">Inactive <b>' + esc(o.inactive ?? '—') + '</b></span>' +
        '</div></div>'
    }).join('')

    const top = (d.overview && d.overview.topHours) || []
    $('rsTopTitle').textContent = (d.overview && d.overview.topHoursTitle) || 'Top Hours'
    $('rsTop').innerHTML = top.length
      ? top.map((t) => '<li><span class="n">' + esc(t.rank) + '</span><span class="nm">' + esc(t.name) + '</span><span class="h">' + esc(t.hours) + '</span></li>').join('')
      : '<li class="rs-muted">No data</li>'
  }

  // ── Tabs + filters ───────────────────────────────────────────
  function inTab (p) { return state.tab === 'ALL' || p.dept === state.tab }

  function renderTabs () {
    const d = state.data
    const tabs = [{ k: 'ALL', label: 'All' }].concat(DEPTS.filter((k) => d.departments[k]).map((k) => ({ k: k, label: k })))
    $('rsTabs').innerHTML = tabs.map(function (t) {
      const n = d.personnel.filter((p) => t.k === 'ALL' || p.dept === t.k).length
      return '<button class="rs-tab' + (t.k === state.tab ? ' active' : '') + '" type="button" role="tab" aria-selected="' + (t.k === state.tab) + '" data-tab="' + t.k + '">' +
        esc(t.label) + '<span class="rs-tab-count">' + n + '</span></button>'
    }).join('')
  }

  function fillSelect (id, values, allLabel, current) {
    const sel = $(id)
    sel.innerHTML = '<option value="">' + esc(allLabel) + '</option>' +
      values.map((v) => '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(v) + '</option>').join('')
    if (current && !values.includes(current)) sel.value = ''
  }

  function buildFilterOptions () {
    const list = state.data.personnel.filter(inTab)
    const uniq = (arr) => [...new Set(arr.filter(Boolean))]
    // positions keep the sheet's order (Chief Office → … → Staff)
    fillSelect('fGroup', uniq(list.map((p) => p.group)), 'All positions', state.f.group)
    fillSelect('fDivision', uniq(list.map((p) => p.division)).sort(), 'All offices / divisions', state.f.division)
    fillSelect('fUnit', uniq([].concat(...list.map((p) => p.units.map((u) => u.unit)))).sort(), 'All units', state.f.unit)
    state.f.group = $('fGroup').value
    state.f.division = $('fDivision').value
    state.f.unit = $('fUnit').value
    ;['fStatus', 'fGroup', 'fDivision', 'fUnit'].forEach((id) => $(id).classList.toggle('on', !!$(id).value))
  }

  // ── Search ───────────────────────────────────────────────────
  function matchesSearch (fields) {
    const words = state.search.trim().toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return true
    const hay = norm(fields.join(' | '))
    return words.every((w) => hay.includes(w))
  }

  function personFields (p) {
    return [p.name, p.badge, p.callsign, p.rank, p.group, p.division, p.assignment, p.dept, p.batch]
      .concat(p.units.map((u) => u.unit + ' ' + u.section + ' ' + u.assignment + ' ' + u.callsign))
  }

  function filtered () {
    const f = state.f
    return state.data.personnel.filter(function (p) {
      if (!inTab(p)) return false
      if (f.status && p.status !== f.status) return false
      if (f.group && p.group !== f.group) return false
      if (f.division && p.division !== f.division) return false
      if (f.unit && !p.units.some((u) => u.unit === f.unit)) return false
      return matchesSearch(personFields(p))
    })
  }

  function sortList (list) {
    const k = state.sort.key, d = state.sort.dir
    if (!k) return list.slice().sort((a, b) => a._i - b._i)
    return list.slice().sort(function (a, b) {
      let x = a[k] || '', y = b[k] || ''
      if (k === 'badge') { x = parseInt(x, 10) || 0; y = parseInt(y, 10) || 0 }
      else { x = norm(x); y = norm(y) }
      if (x < y) return -d
      if (x > y) return d
      return a._i - b._i
    })
  }

  // ── Table ────────────────────────────────────────────────────
  function renderTable () {
    const all = state.data.personnel.filter(inTab).length
    const list = sortList(filtered())

    document.querySelectorAll('.rs-table th.sortable').forEach(function (th) {
      const on = th.dataset.sort === state.sort.key
      th.classList.toggle('sorted', on)
      th.classList.toggle('desc', on && state.sort.dir === -1)
    })

    let html = ''
    let lastGroup = null
    const showGroups = !state.sort.key
    list.forEach(function (p) {
      const g = (state.tab === 'ALL' ? p.dept + ' · ' : '') + (p.group || '—')
      if (showGroups && g !== lastGroup) {
        html += '<tr class="rs-group-row"><td colspan="8">' + esc(g) + '</td></tr>'
        lastGroup = g
      }
      const units = p.units.length
        ? '<div class="rs-units">' + [...new Set(p.units.map((u) => u.unit))].map((u) => '<span class="rs-unit ' + unitClass(u) + '">' + esc(u) + '</span>').join('') + '</div>'
        : ''
      html += '<tr class="rs-person" tabindex="0" data-i="' + p._i + '">' +
        '<td><span class="rs-badge">' + hl(p.badge || '—') + '</span>' + (p.badge ? copyBtn(p.badge, 'badge') : '') + '</td>' +
        '<td><div class="rs-name">' + hl(p.name) + '</div>' + units + '</td>' +
        '<td><div class="rs-rank">' + hl(p.rank || '—') + '</div>' + (!showGroups && p.group ? '<div class="rs-group">' + esc(p.group) + '</div>' : '') + '</td>' +
        '<td><span class="rs-dept d-' + esc(p.dept) + '">' + esc(p.dept) + '</span></td>' +
        '<td class="rs-sub">' + hl(p.division || '—') + '</td>' +
        '<td class="rs-sub">' + hl(p.assignment || '—') + '</td>' +
        '<td>' + (p.callsign ? '<span class="rs-callsign">' + hl(p.callsign) + '</span>' + copyBtn(p.callsign, 'callsign') : '<span class="rs-muted">—</span>') + '</td>' +
        '<td><span class="rs-status st-' + esc(p.status) + '">' + esc(STATUS_LABEL[p.status] || p.status || '—') + '</span></td>' +
        '</tr>'
    })
    $('rsRows').innerHTML = html
    $('rsEmpty').hidden = list.length > 0
    $('rsCount').textContent = 'Showing ' + list.length + ' of ' + all + ' personnel' + (state.tab === 'ALL' ? '' : ' · ' + state.tab)
  }

  function copyBtn (value, what) {
    return '<button class="rs-copy" type="button" data-copy="' + esc(value) + '" title="Copy ' + what + '" aria-label="Copy ' + what + '">⧉</button>'
  }

  function renderInactive () {
    const sec = $('rsInactiveSection')
    sec.hidden = !state.showInactive
    if (!state.showInactive) return
    const list = state.data.inactive.filter(function (p) {
      if (state.tab !== 'ALL' && p.dept !== state.tab) return false
      return matchesSearch([p.name, p.batch, p.dept, p.status, p.date])
    })
    $('rsInactiveCount').textContent = '(' + list.length + ')'
    $('rsInactiveRows').innerHTML = list.map(function (p) {
      return '<tr><td><span class="rs-name">' + hl(p.name) + '</span></td>' +
        '<td>' + (p.dept ? '<span class="rs-dept d-' + esc(p.dept) + '">' + esc(p.dept) + '</span>' : '<span class="rs-muted">—</span>') + '</td>' +
        '<td class="rs-sub">' + hl(p.batch || '—') + '</td>' +
        '<td class="rs-sub">' + esc(p.date || '—') + '</td>' +
        '<td><span class="rs-status st-' + esc(p.status) + '">' + esc(STATUS_LABEL[p.status] || p.status || '—') + '</span></td></tr>'
    }).join('')
    $('rsInactiveEmpty').hidden = list.length > 0
  }

  function renderAll () {
    renderSource()
    renderOverview()
    renderTabs()
    renderTable()
    renderInactive()
  }

  // ── Person detail ────────────────────────────────────────────
  function openPerson (p) {
    const cell = (label, value, opts) => {
      const o = opts || {}
      return '<div class="rs-d-cell' + (o.full ? ' full' : '') + '"><div class="rs-d-label">' + esc(label) + '</div>' +
        '<div class="rs-d-val">' + (value ? (o.html ? value : esc(value)) : '<span class="rs-muted">—</span>') +
        (o.copy && value ? copyBtn(o.copy, label.toLowerCase()) : '') + '</div></div>'
    }
    $('rsDEyebrow').textContent = [p.dept, p.rank].filter(Boolean).join(' · ')
    $('rsDName').textContent = p.name
    let html = '<div class="rs-d-grid">' +
      cell('Badge No.', p.badge, { copy: p.badge }) +
      cell('Callsign', p.callsign, { copy: p.callsign }) +
      cell('Department', ((state.data.departments[p.dept] || {}).name || p.dept)) +
      cell('Status', '<span class="rs-status st-' + esc(p.status) + '">' + esc(STATUS_LABEL[p.status] || p.status || '—') + '</span>', { html: true }) +
      cell('Position', p.group) +
      cell('Rank', p.rank) +
      cell('Batch', p.batch) +
      cell('Office / Division', p.division) +
      cell('Assignment', p.assignment, { full: true }) +
      '</div>'
    if (p.units.length) {
      html += '<div class="rs-d-sub">Units</div><div class="rs-d-units">' + p.units.map(function (u) {
        const unitName = (state.data.units[u.unit] || {}).name || u.unit
        return '<div class="rs-d-unit"><div><div class="rs-d-unit-name"><span class="rs-unit ' + unitClass(u.unit) + '">' + esc(u.unit) + '</span> ' + esc(unitName) + '</div>' +
          '<div class="rs-d-unit-sub">' + esc([u.section, u.assignment].filter(Boolean).join(' · ') || '—') + '</div></div>' +
          (u.callsign && u.callsign !== '-' ? '<span class="rs-callsign">' + esc(u.callsign) + '</span>' : '') + '</div>'
      }).join('') + '</div>'
    }
    $('rsDBody').innerHTML = html
    $('rsModal').classList.add('open')
    $('rsModal').setAttribute('aria-hidden', 'false')
    $('rsModal').querySelector('[data-close]').focus()
  }

  function closePerson () {
    $('rsModal').classList.remove('open')
    $('rsModal').setAttribute('aria-hidden', 'true')
  }

  async function copyText (text) {
    try {
      await navigator.clipboard.writeText(text)
    } catch (_) {
      const ta = document.createElement('textarea')
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'
      document.body.appendChild(ta); ta.select()
      try { document.execCommand('copy') } catch (__) {}
      ta.remove()
    }
    toast('Copied: ' + text)
  }

  // ── Events ───────────────────────────────────────────────────
  function bind () {
    $('logoutBtn').addEventListener('click', function () { this.disabled = true; PortalAuth.logout() })

    let t
    $('rsSearch').addEventListener('input', function () {
      clearTimeout(t)
      const v = this.value
      $('rsSearchClear').hidden = !v
      t = setTimeout(function () { state.search = v; renderTable(); renderInactive() }, 120)
    })
    $('rsSearchClear').addEventListener('click', function () {
      $('rsSearch').value = ''; this.hidden = true; state.search = ''
      renderTable(); renderInactive(); $('rsSearch').focus()
    })

    const filterMap = { fStatus: 'status', fGroup: 'group', fDivision: 'division', fUnit: 'unit' }
    Object.keys(filterMap).forEach(function (id) {
      $(id).addEventListener('change', function () {
        state.f[filterMap[id]] = this.value
        this.classList.toggle('on', !!this.value)
        renderTable()
      })
    })

    $('rsReset').addEventListener('click', function () {
      state.f = { status: '', group: '', division: '', unit: '' }
      state.search = ''; state.sort = { key: '', dir: 1 }
      $('rsSearch').value = ''; $('rsSearchClear').hidden = true
      $('fStatus').value = ''
      buildFilterOptions(); renderTable(); renderInactive()
    })

    $('rsShowInactive').addEventListener('change', function () { state.showInactive = this.checked; renderInactive() })

    $('rsTabs').addEventListener('click', function (e) {
      const b = e.target.closest('[data-tab]')
      if (!b || b.dataset.tab === state.tab) return
      state.tab = b.dataset.tab
      buildFilterOptions(); renderTabs(); renderTable(); renderInactive()
    })

    document.querySelector('.rs-table thead').addEventListener('click', function (e) {
      const th = e.target.closest('th.sortable')
      if (!th) return
      const k = th.dataset.sort
      if (state.sort.key !== k) state.sort = { key: k, dir: 1 }
      else if (state.sort.dir === 1) state.sort = { key: k, dir: -1 }
      else state.sort = { key: '', dir: 1 }            // third click → back to sheet order
      renderTable()
    })

    $('rsRows').addEventListener('click', function (e) {
      const c = e.target.closest('[data-copy]')
      if (c) { e.stopPropagation(); copyText(c.dataset.copy); return }
      const tr = e.target.closest('tr.rs-person')
      if (!tr) return
      const p = state.data.personnel.find((x) => String(x._i) === tr.dataset.i)
      if (p) openPerson(p)
    })
    $('rsRows').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return
      const tr = e.target.closest('tr.rs-person')
      if (tr) tr.click()
    })

    $('rsModal').addEventListener('click', function (e) {
      const c = e.target.closest('[data-copy]')
      if (c) { copyText(c.dataset.copy); return }
      if (e.target === this || e.target.closest('[data-close]')) closePerson()
    })
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePerson() })

    $('rsRefresh').addEventListener('click', async function () {
      const btn = this
      if (btn.disabled) return
      const label = btn.innerHTML
      btn.disabled = true; btn.classList.add('is-loading'); btn.textContent = 'Syncing…'
      try {
        const d = await load(true)
        if (d) toast(d.cached ? 'Already up to date (synced less than a minute ago).' : 'Roster synced with the Office of Administration.')
      } catch (err) {
        toast(err.message, 'error')
      } finally {
        btn.disabled = false; btn.classList.remove('is-loading'); btn.innerHTML = label
      }
    })

    // Quietly re-read every 5 minutes while the page is open and visible
    setInterval(function () {
      if (document.visibilityState === 'visible' && state.data) load(false).catch(() => {})
    }, AUTO_REFRESH_MS)
  }

  bind()

  PortalAuth.init({
    badgeEls: [],
    nameEls: ['badgeDisplay'],
    clockEl: 'liveClock',
    onReady: function () {
      load(false).catch((e) => showLoadError(e.message || 'Could not load the roster.'))
    },
  })
})()
