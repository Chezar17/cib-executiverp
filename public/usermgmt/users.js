// ══════════════════════════════════════════════════════════════
//  NEXUS — USER MANAGEMENT (super admin only)
//  Talks to /api/login?action=um-*  (see api/_lib/user-management.js)
//  The server checks super admin on EVERY request — hiding things
//  here is only for looks, not for security.
// ══════════════════════════════════════════════════════════════
;(function () {
  'use strict'

  const API = '/api/login'

  // ── Tabs ─────────────────────────────────────────────────────
  // To add a new tab later, add one line here:
  //   { id: 'giu', label: 'GIU', kind: 'users', filter: u => u.is_giu === true, cibDefault: true }
  const TABS = [
    { id: 'cib',      label: 'CIB Detectives',   kind: 'users',    filter: (u) => u.CIB === true,  cibDefault: true  },
    { id: 'mi',       label: 'Medicolegal (MI)', kind: 'users',    filter: (u) => u.is_mi === true, cibDefault: false, miDefault: true },
    { id: 'noncib',   label: 'Non-CIB',          kind: 'users',    filter: (u) => u.CIB !== true && u.is_mi !== true, cibDefault: false },
    { id: 'access',   label: 'Access Control',   kind: 'access' },
    { id: 'activity', label: 'Activity History', kind: 'activity' },
  ]

  const CLASS_ORDER = ['top_secret', 'secret', 'confidential', 'classified', 'unclassified']
  const CLASS_LABEL = {
    top_secret: 'Top Secret', secret: 'Secret', confidential: 'Confidential',
    classified: 'Classified', unclassified: 'Unclassified',
  }
  const FIELD_LABEL = {
    badge: 'Badge', name: 'Name', rank: 'Rank', division: 'Division', classification: 'Classification',
    must_change_password: 'Must change password', is_giu: 'GIU', callsign: 'Callsign',
    has_onboarded: 'Has onboarded', CIB: 'CIB', is_mi: 'MI (Medicolegal)', super_admin: 'Super admin', is_active: 'Active',
  }
  const ACTION_LABEL = {
    update_access_rules: 'Access Rules', reset_access_rules: 'Rules Reset',
    create_user: 'Registered', update_user: 'Edited',
    deactivate_user: 'Deactivated', reactivate_user: 'Reactivated',
    picp_approve: 'PICP Approved', picp_reject: 'PICP Rejected', picp_delete: 'PICP Deleted',
  }
  const ACCESS_FIELDS = ['classification', 'is_giu', 'is_mi', 'must_change_password']
  const YESNO_FIELDS = ['CIB', 'is_mi', 'is_giu', 'must_change_password', 'has_onboarded']

  const state = {
    ac: { loaded: false, data: null, draft: null },   // Access Control tab
    users: [],
    me: null,
    tab: 'cib',
    sort: { key: 'classification', dir: 1 },
    search: '',
    showInactive: false,
    act: { items: [], hasMore: false, loaded: false },
    writing: false,          // true while any change is being saved
    modal: null,             // { mode: 'create' | 'edit', user }
    yesno: {},               // current toggle values in the form
  }

  const $ = (id) => document.getElementById(id)

  // ── Small helpers ────────────────────────────────────────────
  function esc (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  }
  function toast (msg, type) { PortalAuth.showToast(msg, type || 'success', 'um-toast') }
  function classLabel (c) { return CLASS_LABEL[c] || (c ? String(c) : '—') }
  function classRank (c) { const i = CLASS_ORDER.indexOf(c); return i === -1 ? 99 : i }
  function yn (v) { return v === true ? 'Yes' : v === false ? 'No' : '—' }
  function fmtValue (field, v) {
    if (v === null || v === undefined || v === '') return '—'
    if (typeof v === 'boolean') return v ? 'Yes' : 'No'
    if (field === 'classification') return classLabel(v)
    return String(v)
  }

  // ── Server calls ─────────────────────────────────────────────
  class ApiError extends Error { constructor (msg, status) { super(msg); this.status = status } }

  async function api (method, action, body, query) {
    const token = sessionStorage.getItem('cib_token') || ''
    const params = new URLSearchParams(Object.assign({ action: action }, query || {}))
    const opts = { method: method, headers: { 'x-session-token': token }, cache: 'no-store' }
    if (body) {
      opts.headers['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(body)
    }
    let res
    try {
      res = await fetch(API + '?' + params.toString(), opts)
    } catch (_) {
      throw new ApiError('Connection error. Check your network and try again.', 0)
    }
    let data = {}
    try { data = await res.json() } catch (_) {}

    if (res.status === 401) {
      toast('Session expired. Please log in again.', 'error')
      setTimeout(function () { PortalAuth.logout(undefined, true) }, 1200)
      throw new ApiError(data.error || 'Unauthorized', 401)
    }
    if (res.status === 403) {
      showDenied()
      throw new ApiError(data.error || 'Super admin access required.', 403)
    }
    if (!res.ok) throw new ApiError(data.error || 'Something went wrong.', res.status)
    return data
  }

  /** Runs fn with the button locked + spinner. A second click while busy does nothing. */
  async function withLoading (btn, busyText, fn) {
    if (!btn || btn.disabled || btn.dataset.loading === '1') return
    const original = btn.innerHTML
    btn.dataset.loading = '1'
    btn.disabled = true
    btn.classList.add('is-loading')
    btn.textContent = busyText
    try {
      return await fn()
    } finally {
      btn.dataset.loading = ''
      btn.disabled = false
      btn.classList.remove('is-loading')
      btn.innerHTML = original
    }
  }

  /** While a change is saving, lock every action button on the page. */
  function setWriting (on) {
    state.writing = on
    document.querySelectorAll('[data-act], #umAddBtn, #umRefresh, #umActRefresh, #acSave, #acReset, #acDiscard, .ac-sel').forEach(function (b) {
      if (b.dataset.loading === '1') return
      if (on) {
        if (b.dataset.wl === '1') return            // already locked by us
        b.dataset.wl = '1'
        b.dataset.wasDisabled = b.disabled ? '1' : ''
        b.disabled = true
      } else if (b.dataset.wl === '1') {
        b.disabled = b.dataset.wasDisabled === '1'
        b.dataset.wl = ''
        b.dataset.wasDisabled = ''
      }
    })
    document.querySelectorAll('.um-modal [data-close]').forEach(function (b) { b.disabled = on })
  }

  // ── Access states ────────────────────────────────────────────
  function showDenied () {
    $('umApp').hidden = true
    $('umState').hidden = false
    $('umStateBox').className = 'um-state-box denied'
    $('umStateBox').innerHTML =
      '<div class="um-state-title">Access Denied</div>' +
      '<div class="um-state-text">This page is only for super admins.<br/>Returning you to NEXUS…</div>' +
      '<a class="um-btn um-btn-gold" href="/nexus.html">‹ Back to Nexus</a>'
    closeAllModals(true)
    setTimeout(function () { window.location.assign('/nexus.html') }, 4000)
  }

  function showLoadError (msg) {
    $('umStateBox').className = 'um-state-box denied'
    $('umStateBox').innerHTML =
      '<div class="um-state-title">Could Not Load</div>' +
      '<div class="um-state-text">' + esc(msg) + '</div>' +
      '<button class="um-btn um-btn-gold" type="button" id="umRetry">↻ Try Again</button>'
    $('umRetry').addEventListener('click', function () { window.location.reload() })
  }

  // ── Load users ───────────────────────────────────────────────
  async function loadUsers () {
    const data = await api('GET', 'um-list')
    state.users = Array.isArray(data.users) ? data.users : []
    state.me = data.me || null
    fillSuggestions()
    renderAll()
  }

  function fillSuggestions () {
    const ranks = new Set(), divs = new Set()
    state.users.forEach(function (u) { if (u.rank) ranks.add(u.rank); if (u.division) divs.add(u.division) })
    $('rankList').innerHTML = [...ranks].sort().map((r) => '<option value="' + esc(r) + '"></option>').join('')
    $('divisionList').innerHTML = [...divs].sort().map((d) => '<option value="' + esc(d) + '"></option>').join('')
  }

  function isMe (u) { return !!state.me && (u.id === state.me.id || u.badge === state.me.badge) }
  function isActive (u) { return u.is_active !== false }

  // ── Render: tabs + stats ─────────────────────────────────────
  function visibleFor (tab) {
    return state.users.filter(function (u) {
      if (!tab.filter(u)) return false
      if (!state.showInactive && !isActive(u)) return false
      return true
    })
  }

  function renderTabs () {
    $('umTabs').innerHTML = TABS.map(function (t) {
      const count = t.kind === 'users' ? '<span class="um-tab-count">' + visibleFor(t).length + '</span>' : ''
      return '<button class="um-tab' + (t.id === state.tab ? ' active' : '') + '" type="button" role="tab" ' +
        'aria-selected="' + (t.id === state.tab) + '" data-tab="' + esc(t.id) + '">' + esc(t.label) + count + '</button>'
    }).join('')
  }

  function renderStats () {
    $('statTotal').textContent = state.users.length
    $('statCib').textContent = state.users.filter((u) => u.CIB === true && isActive(u)).length
    $('statMi').textContent = state.users.filter((u) => u.is_mi === true && isActive(u)).length
    $('statNonCib').textContent = state.users.filter((u) => u.CIB !== true && u.is_mi !== true && isActive(u)).length
    $('statInactive').textContent = state.users.filter((u) => !isActive(u)).length
  }

  // ── Render: users table ──────────────────────────────────────
  function sortUsers (list) {
    const k = state.sort.key, d = state.sort.dir
    return list.slice().sort(function (a, b) {
      let x, y
      if (k === 'classification') { x = classRank(a.classification); y = classRank(b.classification) }
      else if (k === 'status') { x = isActive(a) ? 0 : 1; y = isActive(b) ? 0 : 1 }
      else { x = String(a[k] || '').toLowerCase(); y = String(b[k] || '').toLowerCase() }
      if (x < y) return -1 * d
      if (x > y) return 1 * d
      return String(a.name || '').localeCompare(String(b.name || ''))
    })
  }

  function renderUsers () {
    const tab = TABS.find((t) => t.id === state.tab)
    if (!tab || tab.kind !== 'users') return
    const q = state.search.trim().toLowerCase()
    let list = visibleFor(tab)
    if (q) {
      list = list.filter(function (u) {
        return [u.name, u.badge, u.rank, u.division, u.callsign, classLabel(u.classification)]
          .some((v) => String(v || '').toLowerCase().includes(q))
      })
    }
    list = sortUsers(list)

    document.querySelectorAll('.um-table th.sortable').forEach(function (th) {
      const on = th.dataset.sort === state.sort.key
      th.classList.toggle('sorted', on)
      th.classList.toggle('desc', on && state.sort.dir === -1)
    })

    $('umEmpty').hidden = list.length > 0
    $('umRows').innerHTML = list.map(function (u) {
      const active = isActive(u)
      const me = isMe(u)
      const tags = (me ? '<span class="um-tag um-tag-you">You</span>' : '') +
                   (u.super_admin ? '<span class="um-tag um-tag-admin">Super Admin</span>' : '')
      const cls = CLASS_ORDER.includes(u.classification) ? u.classification : 'none'
      const giu = u.is_giu
        ? '<span class="um-yes">Yes</span>' + (u.callsign ? '<span class="um-callsign">' + esc(u.callsign) + '</span>' : '')
        : '<span class="um-no">No</span>' + (u.callsign ? '<span class="um-callsign um-muted">' + esc(u.callsign) + '</span>' : '')
      const ynCell = (v) => '<span class="' + (v ? 'um-yes' : 'um-no') + '">' + yn(!!v) + '</span>'

      let toggleBtn
      if (active) {
        const blocked = me || u.super_admin
        const why = me ? 'You cannot deactivate your own account' : u.super_admin ? 'Super admins cannot be deactivated here' : ''
        toggleBtn = '<button class="um-btn um-btn-sm um-btn-red" type="button" data-act="deactivate" data-id="' + u.id + '"' +
          (blocked ? ' disabled title="' + esc(why) + '"' : '') + '>Deactivate</button>'
      } else {
        toggleBtn = '<button class="um-btn um-btn-sm um-btn-green" type="button" data-act="reactivate" data-id="' + u.id + '">Reactivate</button>'
      }

      return '<tr class="' + (active ? '' : 'inactive') + '">' +
        '<td><div class="um-person-name">' + esc(u.name || '—') + tags + '</div><div class="um-person-badge">' + esc(u.badge) + '</div></td>' +
        '<td>' + (u.rank ? esc(u.rank) : '<span class="um-muted">—</span>') + '</td>' +
        '<td>' + (u.division ? esc(u.division) : '<span class="um-muted">—</span>') + '</td>' +
        '<td><span class="um-pill cl-' + cls + '">' + esc(classLabel(u.classification)) + '</span></td>' +
        '<td>' + giu + '</td>' +
        '<td>' + ynCell(u.CIB) + '</td>' +
        '<td>' + ynCell(u.is_mi) + '</td>' +
        '<td>' + ynCell(u.has_onboarded) + '</td>' +
        '<td>' + ynCell(u.must_change_password) + '</td>' +
        '<td><span class="um-status ' + (active ? 'on' : 'off') + '">' + (active ? 'Active' : 'Deactivated') + '</span></td>' +
        '<td class="um-td-actions">' +
          '<button class="um-btn um-btn-sm um-btn-gold" type="button" data-act="edit" data-id="' + u.id + '">Edit</button>' +
          toggleBtn +
        '</td></tr>'
    }).join('')

    if (state.writing) setWriting(true)
  }

  function renderAll () {
    renderTabs()
    renderStats()
    const tab = TABS.find((t) => t.id === state.tab)
    $('viewUsers').hidden = tab.kind !== 'users'
    $('viewActivity').hidden = tab.kind !== 'activity'
    $('viewAccess').hidden = tab.kind !== 'access'
    if (tab.kind === 'users') renderUsers()
    if (tab.kind === 'access') renderAccess()
  }

  // ── Access Control ───────────────────────────────────────────
  const LVL_SHORT = ['No access', 'View', 'Contribute', 'Manage']

  function acChanges () {
    const d = state.ac.data
    if (!d || !state.ac.draft) return []
    const out = []
    d.sections.forEach(function (sec) {
      d.groups.forEach(function (g) {
        if (state.ac.draft[sec.key][g] !== d.rules[sec.key][g]) out.push({ section: sec.key, group: g })
      })
    })
    return out
  }

  function groupLabel (g) {
    const d = state.ac.data
    const parts = String(g).split('.')
    const cls = (d && d.classLabels && d.classLabels[parts[0]]) || CLASS_LABEL[parts[0]] || parts[0]
    return cls + ' · ' + sideLabel(parts[1])
  }
  const SIDE_LABEL = { cib: 'CIB', mi: 'MI (Medicolegal)', noncib: 'Non-CIB' }
  function sideLabel (side) {
    const d = state.ac.data
    return (d && d.sideLabels && d.sideLabels[side]) || SIDE_LABEL[side] || side
  }
  function sidesOf () {
    const d = state.ac.data
    return (d && Array.isArray(d.sides) && d.sides.length) ? d.sides : ['cib', 'noncib']
  }
  const SECTION_LABELS = {
    directory: 'Main Directory', weekly_cib: 'Weekly Report (CIB)', weapons: 'Weapons Tracker',
    gang: 'Gang Intel', informant: 'Informant Registry', hvc: 'High Value Criminals',
    budget: 'Budget Ledger', announcements: 'Public Announcements', reports: 'Investigation Reports',
    caseboard: 'Case Board', autopsy: 'Medicolegal · Autopsy Reports', lab: 'Medicolegal · Lab Analysis Reports',
    osint: 'ARGUS · State of San Andreas map', osint_restricted: 'ARGUS · Restricted places (who can see them)', briefing: 'ARGUS · Intelligence Briefings',
  }
  function sectionLabel (key) {
    const d = state.ac.data
    const sec = d && d.sections.find((x) => x.key === key)
    return sec ? sec.label : (SECTION_LABELS[key] || key)
  }

  async function loadRulesTab () {
    const data = await api('GET', 'um-rules')
    state.ac.data = data
    state.ac.draft = JSON.parse(JSON.stringify(data.rules))
    state.ac.loaded = true
    renderAccess()
  }

  function renderAccess () {
    const d = state.ac.data
    if (!d) {
      $('acTable').innerHTML = '<tbody><tr><td><div class="um-empty">Loading rules…</div></td></tr></tbody>'
      return
    }
    const classes = d.classifications
    const short = { top_secret: 'Top Secret', secret: 'Secret', confidential: 'Confidential', classified: 'Classified', unclassified: 'Unclass.' }
    const sides = sidesOf()
    let html = '<thead><tr><th class="ac-first" rowspan="2">Section</th>'
    sides.forEach(function (side) {
      html += '<th class="ac-side' + (side === 'noncib' ? ' non' : side === 'mi' ? ' mi' : '') + '" colspan="' + classes.length + '">' + esc(sideLabel(side)) + '</th>'
    })
    html += '</tr><tr>'
    sides.forEach(function (side) {
      classes.forEach(function (c, i) { html += '<th class="' + (i === 0 ? 'ac-gstart' : '') + '">' + esc(short[c] || c) + '</th>' })
    })
    html += '</tr></thead><tbody>'
    d.sections.forEach(function (sec) {
      const desc = sec.kind === 'doc'
        ? 'Google document — View or No access'
        : 'Contribute: ' + (sec.contribute || '') + '<br/>Manage: ' + (sec.manage || '')
      html += '<tr><td class="ac-first"><div class="ac-sec-name">' + esc(sec.label) +
        (sec.kind === 'doc' ? '<span class="ac-doc">DOC</span>' : '') + '</div>' +
        '<div class="ac-sec-desc">' + (sec.kind === 'doc' ? esc(desc) : 'Contribute: ' + esc(sec.contribute || '') + '<br/>Manage: ' + esc(sec.manage || '')) + '</div></td>'
      sides.forEach(function (side) {
        classes.forEach(function (c, i) {
          const g = c + '.' + side
          const v = state.ac.draft[sec.key][g]
          const changed = v !== d.rules[sec.key][g]
          const max = sec.kind === 'doc' ? 1 : 3
          let opts = ''
          for (let l = 0; l <= max; l++) opts += '<option value="' + l + '"' + (l === v ? ' selected' : '') + '>' + LVL_SHORT[l] + '</option>'
          html += '<td class="' + (i === 0 ? 'ac-gstart' : '') + '"><select class="ac-sel lvl-' + v + (changed ? ' changed' : '') + '" data-sec="' + esc(sec.key) + '" data-g="' + esc(g) + '" title="' + esc(sec.label + ' — ' + groupLabel(g)) + '"' + (state.writing ? ' disabled' : '') + '>' + opts + '</select></td>'
        })
      })
      html += '</tr>'
    })
    html += '</tbody>'
    $('acTable').innerHTML = html
    renderAccessMeta()
  }

  function renderAccessMeta () {
    const d = state.ac.data
    if (!d) return
    const n = acChanges().length
    const m = d.meta || {}
    let txt
    if (m.source === 'database') {
      const when = m.updated_at ? new Date(m.updated_at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '—'
      txt = 'Saved rules · last changed <b>' + esc(when) + '</b> by <b>' + esc(m.updated_by || '—') + '</b>'
    } else if (m.source === 'default-table-missing') {
      txt = 'Using the <b>default rules</b>. To save changes, first run <b>docs/sql/access-rules.sql</b> in Supabase.'
    } else {
      txt = 'Using the <b>default rules</b> (nothing saved yet).'
    }
    if (n) txt += ' · <span class="ac-unsaved">' + n + ' unsaved change' + (n === 1 ? '' : 's') + '</span>'
    $('acMeta').innerHTML = txt
    if (!state.writing) {
      $('acSave').disabled = n === 0
      $('acDiscard').disabled = n === 0
    }
    $('acSave').textContent = n ? 'Save Changes (' + n + ')' : 'Save Changes'
  }

  function onAccessChange (e) {
    const sel = e.target.closest('.ac-sel')
    if (!sel || state.writing) return
    const v = Number(sel.value)
    state.ac.draft[sel.dataset.sec][sel.dataset.g] = v
    sel.className = 'ac-sel lvl-' + v + (v !== state.ac.data.rules[sel.dataset.sec][sel.dataset.g] ? ' changed' : '')
    renderAccessMeta()
  }

  function confirmSaveRules () {
    const list = acChanges()
    if (!list.length || state.writing) return
    const d = state.ac.data
    const items = list.slice(0, 12).map(function (c) {
      return '<li><b>' + esc(sectionLabel(c.section)) + '</b> · ' + esc(groupLabel(c.group)) + ': ' +
        esc(LVL_SHORT[d.rules[c.section][c.group]]) + ' → ' + esc(LVL_SHORT[state.ac.draft[c.section][c.group]]) + '</li>'
    }).join('')
    openConfirmAction({
      title: 'Save Access Rules',
      html: 'Save <b>' + list.length + '</b> change' + (list.length === 1 ? '' : 's') + '? They apply to everyone within about a minute.' +
        '<ul class="um-act-changes" style="margin-top:10px;">' + items + (list.length > 12 ? '<li>…and ' + (list.length - 12) + ' more</li>' : '') + '</ul>',
      btnClass: 'um-btn-gold', btnText: 'Save Rules', busyText: 'Saving…',
      run: async function () {
        const data = await api('POST', 'um-rules-save', { rules: state.ac.draft })
        state.ac.data.rules = data.rules
        state.ac.data.meta = data.meta || state.ac.data.meta
        state.ac.draft = JSON.parse(JSON.stringify(data.rules))
        state.act.loaded = false
        toast(data.unchanged ? 'No changes to save.' : 'Access rules saved.')
      },
    })
  }

  function confirmResetRules () {
    if (state.writing) return
    openConfirmAction({
      title: 'Reset to Default',
      html: 'Put every section back to the <b>default rules</b> (CIB members or Secret / Top Secret, as before)? Unsaved changes are lost too.',
      btnClass: 'um-btn-red', btnText: 'Reset Rules', busyText: 'Resetting…',
      run: async function () {
        const data = await api('POST', 'um-rules-reset', {})
        state.ac.data.rules = data.rules
        state.ac.data.meta = data.meta || state.ac.data.meta
        state.ac.draft = JSON.parse(JSON.stringify(data.rules))
        state.act.loaded = false
        toast('Access rules reset to default.')
      },
    })
  }

  // ── Activity history ─────────────────────────────────────────
  function detailsHtml (item) {
    const d = item.details || {}
    if ((item.action === 'update_access_rules' || item.action === 'reset_access_rules') && Array.isArray(d.rule_changes)) {
      const lis = d.rule_changes.slice(0, 8).map(function (c) {
        return '<li><b>' + esc(sectionLabel(c.section)) + '</b> · ' + esc(groupLabel(c.group)) + ': <span class="um-act-from">' +
          esc(LVL_SHORT[c.from] || c.from) + '</span> → <span class="um-act-to">' + esc(LVL_SHORT[c.to] || c.to) + '</span></li>'
      })
      if (d.rule_changes.length > 8) lis.push('<li>…and ' + (d.rule_changes.length - 8) + ' more</li>')
      return '<ul class="um-act-changes">' + lis.join('') + '</ul>'
    }
    if (item.action === 'update_user' && d.changes) {
      const lis = Object.keys(d.changes).map(function (f) {
        const c = d.changes[f] || {}
        return '<li><b>' + esc(FIELD_LABEL[f] || f) + ':</b> <span class="um-act-from">' + esc(fmtValue(f, c.from)) +
          '</span> → <span class="um-act-to">' + esc(fmtValue(f, c.to)) + '</span></li>'
      })
      if (d.logged_out) lis.push('<li>User was logged out</li>')
      return '<ul class="um-act-changes">' + lis.join('') + '</ul>'
    }
    if (item.action === 'create_user' && d.values) {
      const v = d.values
      const parts = ['rank', 'division', 'classification', 'CIB', 'is_mi', 'is_giu', 'callsign']
        .filter((f) => v[f] !== null && v[f] !== undefined && v[f] !== '')
        .map((f) => '<li><b>' + esc(FIELD_LABEL[f]) + ':</b> ' + esc(fmtValue(f, v[f])) + '</li>')
      return '<ul class="um-act-changes">' + parts.join('') + '</ul>'
    }
    if (item.action === 'deactivate_user') return '<span class="um-muted">Account deactivated · user logged out</span>'
    if (item.action === 'reactivate_user') return '<span class="um-muted">Account reactivated</span>'
    if (item.action === 'picp_approve') return '<span class="um-muted">Certificate</span> <b>' + esc(d.cert_number || '—') + '</b>'
    if (item.action === 'picp_reject') return '<span class="um-muted">Reason:</span> ' + esc(d.reason || '—')
    if (item.action === 'picp_delete') {
      return '<span class="um-muted">Deleted a ' + esc(d.status || '') + ' registration</span>' +
        (d.cert_number ? ' · <span class="um-act-from">' + esc(d.cert_number) + ' removed</span>' : '')
    }
    return '<span class="um-muted">—</span>'
  }

  function renderActivity () {
    const items = state.act.items
    $('umActEmpty').hidden = items.length > 0
    $('umActMore').hidden = !state.act.hasMore
    $('umActRows').innerHTML = items.map(function (it) {
      const dt = new Date(it.created_at)
      const date = isNaN(dt) ? '—' : dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      const time = isNaN(dt) ? '—' : dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
      return '<tr>' +
        '<td class="um-act-date">' + esc(date) + '</td>' +
        '<td class="um-act-time">' + esc(time) + '</td>' +
        '<td><span class="um-act-badge act-' + esc(it.action) + '">' + esc(ACTION_LABEL[it.action] || it.action) + '</span></td>' +
        '<td><div class="um-act-who">' + esc(it.actor_name || '—') + '</div><div class="um-act-sub">' + esc(it.actor_badge) + '</div></td>' +
        '<td><div class="um-act-who">' + esc(it.target_name || '—') + '</div><div class="um-act-sub">' + esc(it.target_badge || '') + '</div></td>' +
        '<td>' + detailsHtml(it) + '</td></tr>'
    }).join('')
  }

  async function loadActivity (more) {
    const query = {}
    if (more && state.act.items.length) query.before = String(state.act.items[state.act.items.length - 1].id)
    const data = await api('GET', 'um-activity', null, query)
    const items = Array.isArray(data.items) ? data.items : []
    state.act.items = more ? state.act.items.concat(items) : items
    state.act.hasMore = !!data.hasMore
    state.act.loaded = true
    renderActivity()
  }

  // ── Yes / No toggles in the form ─────────────────────────────
  function buildYesNo (field, value, lockedText) {
    const box = document.querySelector('.um-yesno[data-field="' + field + '"]')
    state.yesno[field] = value
    box.classList.toggle('locked', !!lockedText)
    box.innerHTML =
      '<button type="button" data-v="yes" class="' + (value === true ? 'on-yes' : '') + '"' + (lockedText ? ' disabled' : '') + '>Yes</button>' +
      '<button type="button" data-v="no" class="' + (value === false ? 'on-no' : '') + '"' + (lockedText ? ' disabled' : '') + '>No</button>'
    const old = box.parentElement.querySelector('.um-yesno-lock')
    if (old) old.remove()
    if (lockedText) {
      const n = document.createElement('div')
      n.className = 'um-yesno-lock'
      n.textContent = '🔒 ' + lockedText
      box.after(n)
    }
  }

  function onYesNoClick (e) {
    const btn = e.target.closest('.um-yesno button')
    if (!btn || btn.disabled) return
    const field = btn.parentElement.dataset.field
    buildYesNo(field, btn.dataset.v === 'yes', null)
    if (field === 'is_giu') syncCallsign()
    if (field === 'must_change_password') syncResetHint()
    syncAccessNote()
  }

  // Turning "Must change password" on for an existing user resets their password to 12345678
  function syncResetHint () {
    const box = document.querySelector('.um-yesno[data-field="must_change_password"]')
    if (!box) return
    let n = box.parentElement.querySelector('.um-reset-hint')
    const m = state.modal
    const show = m && m.mode !== 'create' && m.user && m.user.must_change_password !== true && state.yesno.must_change_password === true
    if (!show) { if (n) n.remove(); return }
    if (!n) {
      n = document.createElement('div')
      n.className = 'um-reset-hint'
      n.style.cssText = 'margin-top:6px;padding:7px 9px;border:1px solid rgba(201,168,76,.35);border-radius:6px;background:rgba(201,168,76,.08);font-size:12px;color:#E8C97A;line-height:1.45'
      box.after(n)
    }
    n.textContent = '🔑 When you save, their password becomes 12345678 and they are logged out. They log in with 12345678 and must then choose a new password.'
  }

  function syncCallsign () {
    const input = $('fCallsign')
    if (state.modal && state.modal.mode === 'create') {
      const giu = state.yesno.is_giu === true
      input.disabled = !giu
      if (!giu) input.value = ''
      input.placeholder = giu ? 'e.g. GHOST-12' : 'Only for GIU members'
    } else {
      input.disabled = false
      input.placeholder = 'e.g. GHOST-12'
    }
  }

  function syncAccessNote () {
    const m = state.modal
    if (!m || m.mode !== 'edit' || isMe(m.user)) { $('fAccessNote').hidden = true; return }
    const changed = ACCESS_FIELDS.some(function (f) {
      if (f === 'classification') return $('fClassification').value !== (m.user.classification || '')
      return state.yesno[f] !== (m.user[f] === true)
    })
    $('fAccessNote').hidden = !changed
  }

  // ── Modals ───────────────────────────────────────────────────
  function openModal (id) {
    const m = $(id)
    m.classList.add('open')
    m.setAttribute('aria-hidden', 'false')
  }
  function closeModal (id, force) {
    if (state.writing && !force) return
    const m = $(id)
    m.classList.remove('open')
    m.setAttribute('aria-hidden', 'true')
    if (id === 'umUserModal') state.modal = null
  }
  function closeAllModals (force) { ['umUserModal', 'umConfirmModal'].forEach((id) => closeModal(id, force)) }

  function setFormError (msg) {
    const box = $('umFormError')
    box.textContent = msg || ''
    box.hidden = !msg
  }

  function openCreate () {
    const tab = TABS.find((t) => t.id === state.tab) || TABS[0]
    state.modal = { mode: 'create', user: null }
    $('umUserModalTitle').textContent = 'Register New User'
    $('umSaveBtn').textContent = 'Register User'
    $('fBadge').value = ''
    $('fBadge').readOnly = false
    $('fBadgeLock').hidden = true
    $('fBadgeHint').textContent = 'Used to log in. Saved in lowercase. Cannot be changed later.'
    $('fName').value = ''
    $('fPassword').value = ''
    $('fPassword').type = 'password'
    $('fPasswordToggle').textContent = 'Show'
    $('fPasswordGroup').hidden = false
    $('fRank').value = ''
    $('fDivision').value = ''
    $('fClassification').value = 'confidential'
    $('fCallsign').value = ''
    buildYesNo('CIB', tab.cibDefault !== false, null)
    buildYesNo('is_mi', tab.miDefault === true, null)
    buildYesNo('is_giu', false, null)
    buildYesNo('must_change_password', true, 'Always yes for new users')
    buildYesNo('has_onboarded', false, 'Always no for new users')
    syncCallsign()
    $('fAccessNote').hidden = true
    document.querySelectorAll('#umUserForm .invalid').forEach((el) => el.classList.remove('invalid'))
    setFormError('')
    syncResetHint()
    openModal('umUserModal')
    setTimeout(() => $('fBadge').focus(), 50)
  }

  function openEdit (user) {
    state.modal = { mode: 'edit', user: user }
    $('umUserModalTitle').textContent = 'Edit User'
    $('umSaveBtn').textContent = 'Save Changes'
    $('fBadge').value = user.badge || ''
    $('fBadge').readOnly = true
    $('fBadgeLock').hidden = false
    $('fBadgeHint').textContent = 'Badge is locked and cannot be changed.'
    $('fName').value = user.name || ''
    $('fPasswordGroup').hidden = true
    $('fPassword').value = ''
    $('fRank').value = user.rank || ''
    $('fDivision').value = user.division || ''
    $('fClassification').value = CLASS_ORDER.includes(user.classification) ? user.classification : 'unclassified'
    $('fCallsign').value = user.callsign || ''
    YESNO_FIELDS.forEach((f) => buildYesNo(f, user[f] === true, null))
    syncCallsign()
    syncAccessNote()
    document.querySelectorAll('#umUserForm .invalid').forEach((el) => el.classList.remove('invalid'))
    setFormError('')
    syncResetHint()
    openModal('umUserModal')
    setTimeout(() => $('fName').focus(), 50)
  }

  const textOrNull = (v) => { const t = String(v || '').trim(); return t ? t : null }

  function validate (mode) {
    const problems = []
    const mark = (id, bad) => $(id).classList.toggle('invalid', bad)
    if (mode === 'create') {
      const badge = $('fBadge').value.trim().toLowerCase()
      const badBadge = !/^[a-z0-9._@+-]{3,100}$/.test(badge)
      mark('fBadge', badBadge)
      if (badBadge) problems.push('Badge must be 3–100 characters: letters, numbers, and . _ @ + - only (no spaces).')
      const pw = $('fPassword').value
      const badPw = pw.length < 6 || pw.length > 128
      mark('fPassword', badPw)
      if (badPw) problems.push('Password must be 6–128 characters.')
    }
    const name = $('fName').value.trim()
    const badName = name.length < 2 || name.length > 80
    mark('fName', badName)
    if (badName) problems.push('Name must be 2–80 characters.')
    if (!CLASS_ORDER.includes($('fClassification').value)) problems.push('Pick a classification.')
    return problems
  }

  async function submitUserForm (e) {
    e.preventDefault()
    const m = state.modal
    if (!m || state.writing) return
    setFormError('')
    const problems = validate(m.mode)
    if (problems.length) { setFormError(problems[0]); return }

    const btn = $('umSaveBtn')
    await withLoading(btn, m.mode === 'create' ? 'Registering…' : 'Saving…', async function () {
      setWriting(true)
      try {
        if (m.mode === 'create') {
          const payload = {
            badge: $('fBadge').value.trim().toLowerCase(),
            name: $('fName').value.trim(),
            password: $('fPassword').value,
            rank: textOrNull($('fRank').value),
            division: textOrNull($('fDivision').value),
            classification: $('fClassification').value,
            is_giu: state.yesno.is_giu === true,
            callsign: state.yesno.is_giu === true ? textOrNull($('fCallsign').value) : null,
            CIB: state.yesno.CIB === true,
            is_mi: state.yesno.is_mi === true,
          }
          const data = await api('POST', 'um-create', payload)
          if (data.user) state.users.push(data.user)
          $('fPassword').value = ''
          toast('User ' + (data.user ? data.user.name : '') + ' registered.')
        } else {
          const u = m.user
          const next = {
            name: $('fName').value.trim(),
            rank: textOrNull($('fRank').value),
            division: textOrNull($('fDivision').value),
            classification: $('fClassification').value,
            callsign: textOrNull($('fCallsign').value),
          }
          YESNO_FIELDS.forEach((f) => { next[f] = state.yesno[f] === true })
          const changes = {}
          Object.keys(next).forEach(function (f) {
            const before = u[f] === undefined ? null : u[f]
            const beforeNorm = typeof next[f] === 'boolean' ? before === true : before
            if (next[f] !== beforeNorm) changes[f] = next[f]
          })
          if (!Object.keys(changes).length) {
            setWriting(false)
            closeModal('umUserModal')
            toast('No changes to save.')
            return
          }
          const data = await api('POST', 'um-update', { id: u.id, changes: changes })
          if (data.user) {
            const i = state.users.findIndex((x) => x.id === u.id)
            if (i !== -1) state.users[i] = data.user
          }
          if (data.passwordReset) toast('Saved. ' + u.name + '’s password is now ' + (data.tempPassword || '12345678') + '. They must change it when they log in.')
          else toast(data.loggedOut ? 'Saved. ' + u.name + ' has been logged out.' : 'Changes saved.')
        }
        state.act.loaded = false
        fillSuggestions()
        setWriting(false)
        closeModal('umUserModal')
        renderAll()
      } catch (err) {
        setWriting(false)
        if (err.status !== 401 && err.status !== 403) setFormError(err.message)
      }
    })
  }

  // ── Deactivate / reactivate ──────────────────────────────────
  let pendingToggle = null
  let pendingAction = null   // { run, busyText } for Access Control confirms

  function openConfirmAction (opt) {
    pendingToggle = null
    pendingAction = opt
    const btn = $('umConfirmBtn')
    $('umConfirmTitle').textContent = opt.title
    btn.className = 'um-btn um-btn-wide ' + opt.btnClass
    btn.textContent = opt.btnText
    $('umConfirmMsg').innerHTML = opt.html
    openModal('umConfirmModal')
  }

  function openConfirm (user, activate) {
    pendingAction = null
    pendingToggle = { user: user, activate: activate }
    const btn = $('umConfirmBtn')
    $('umConfirmTitle').textContent = activate ? 'Reactivate User' : 'Deactivate User'
    btn.className = 'um-btn um-btn-wide ' + (activate ? 'um-btn-green' : 'um-btn-red')
    btn.textContent = activate ? 'Reactivate' : 'Deactivate'
    $('umConfirmMsg').innerHTML = activate
      ? 'Reactivate <b>' + esc(user.name) + '</b> (' + esc(user.badge) + ')? They will be able to log in again.'
      : 'Deactivate <b>' + esc(user.name) + '</b> (' + esc(user.badge) + ')?<br/>They will be logged out right away and cannot log in until reactivated. Their records stay untouched.'
    openModal('umConfirmModal')
  }

  async function confirmToggle () {
    if (pendingAction) {
      const a = pendingAction
      if (state.writing) return
      await withLoading($('umConfirmBtn'), a.busyText || 'Working…', async function () {
        setWriting(true)
        try {
          await a.run()
          setWriting(false)
          closeModal('umConfirmModal')
          pendingAction = null
          renderAll()
        } catch (err) {
          setWriting(false)
          if (err.status !== 401 && err.status !== 403) toast(err.message, 'error')
          renderAll()
        }
      })
      return
    }
    const p = pendingToggle
    if (!p || state.writing) return
    await withLoading($('umConfirmBtn'), p.activate ? 'Reactivating…' : 'Deactivating…', async function () {
      setWriting(true)
      try {
        const data = await api('POST', 'um-set-active', { id: p.user.id, active: p.activate })
        if (data.user) {
          const i = state.users.findIndex((x) => x.id === p.user.id)
          if (i !== -1) state.users[i] = data.user
        }
        state.act.loaded = false
        toast(p.user.name + (p.activate ? ' reactivated.' : ' deactivated.'))
        setWriting(false)
        closeModal('umConfirmModal')
        pendingToggle = null
        renderAll()
      } catch (err) {
        setWriting(false)
        if (err.status !== 401 && err.status !== 403) toast(err.message, 'error')
      }
    })
  }

  // ── Events ───────────────────────────────────────────────────
  function bindEvents () {
    $('logoutBtn').addEventListener('click', function () {
      this.disabled = true
      PortalAuth.logout()
    })

    $('umTabs').addEventListener('click', async function (e) {
      const b = e.target.closest('[data-tab]')
      if (!b || b.dataset.tab === state.tab) return
      state.tab = b.dataset.tab
      renderAll()
      const tab = TABS.find((t) => t.id === state.tab)
      if (tab.kind === 'access' && !state.ac.loaded) {
        try { await loadRulesTab() } catch (err) { if (err.status !== 401 && err.status !== 403) toast(err.message, 'error') }
      }
      if (tab.kind === 'activity' && !state.act.loaded) {
        $('umActRows').innerHTML = '<tr><td colspan="6"><div class="um-empty">Loading…</div></td></tr>'
        $('umActEmpty').hidden = true
        try { await loadActivity(false) } catch (err) { if (err.status !== 401 && err.status !== 403) toast(err.message, 'error') }
      }
    })

    $('umSearch').addEventListener('input', function () { state.search = this.value; renderUsers() })
    $('umShowInactive').addEventListener('change', function () { state.showInactive = this.checked; renderAll() })

    document.querySelector('.um-table thead').addEventListener('click', function (e) {
      const th = e.target.closest('th.sortable')
      if (!th) return
      const k = th.dataset.sort
      state.sort = state.sort.key === k ? { key: k, dir: -state.sort.dir } : { key: k, dir: 1 }
      renderUsers()
    })

    $('umRows').addEventListener('click', function (e) {
      const b = e.target.closest('[data-act]')
      if (!b || b.disabled || state.writing) return
      const user = state.users.find((u) => String(u.id) === b.dataset.id)
      if (!user) return
      if (b.dataset.act === 'edit') openEdit(user)
      else if (b.dataset.act === 'deactivate') openConfirm(user, false)
      else if (b.dataset.act === 'reactivate') openConfirm(user, true)
    })

    $('umAddBtn').addEventListener('click', function () { if (!state.writing) openCreate() })

    $('umRefresh').addEventListener('click', function () {
      withLoading(this, 'Loading…', async function () {
        try { await loadUsers(); toast('User list refreshed.') }
        catch (err) { if (err.status !== 401 && err.status !== 403) toast(err.message, 'error') }
      })
    })

    $('umActRefresh').addEventListener('click', function () {
      withLoading(this, 'Loading…', async function () {
        try { await loadActivity(false) } catch (err) { if (err.status !== 401 && err.status !== 403) toast(err.message, 'error') }
      })
    })

    $('umActMore').addEventListener('click', function () {
      withLoading(this, 'Loading…', async function () {
        try { await loadActivity(true) } catch (err) { if (err.status !== 401 && err.status !== 403) toast(err.message, 'error') }
      })
    })

    $('umUserForm').addEventListener('submit', submitUserForm)
    $('umUserForm').addEventListener('click', onYesNoClick)
    $('fClassification').addEventListener('change', syncAccessNote)
    $('fPasswordToggle').addEventListener('click', function () {
      const show = $('fPassword').type === 'password'
      $('fPassword').type = show ? 'text' : 'password'
      this.textContent = show ? 'Hide' : 'Show'
    })

    $('umConfirmBtn').addEventListener('click', confirmToggle)

    // Access Control
    $('acTable').addEventListener('change', onAccessChange)
    $('acSave').addEventListener('click', confirmSaveRules)
    $('acReset').addEventListener('click', confirmResetRules)
    $('acDiscard').addEventListener('click', function () {
      if (state.writing || !state.ac.data) return
      state.ac.draft = JSON.parse(JSON.stringify(state.ac.data.rules))
      renderAccess()
      toast('Changes discarded.')
    })
    window.addEventListener('beforeunload', function (e) {
      if (acChanges().length) { e.preventDefault(); e.returnValue = '' }
    })

    document.querySelectorAll('.um-modal').forEach(function (m) {
      m.addEventListener('click', function (e) {
        if (e.target.closest('[data-close]') || e.target === m) closeModal(m.id)
      })
    })
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAllModals(false)
    })
  }

  // ── Start ────────────────────────────────────────────────────
  bindEvents()

  PortalAuth.init({
    requireAccess: 'superAdmin',  // server decides (api/_lib/access.js)
    badgeEls: [],
    nameEls: ['badgeDisplay'],
    clockEl: 'liveClock',
    onReady: async function () {
      try {
        await loadUsers()
        $('umState').hidden = true
        $('umApp').hidden = false
      } catch (err) {
        if (err.status === 401 || err.status === 403) return
        showLoadError(err.message)
      }
    },
  })
})()
