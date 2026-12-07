/* ══════════════════════════════════════════════════════════════
   POST-MORTEM EXAMINATIONS — list of autopsy reports
   ══════════════════════════════════════════════════════════════ */
;(function () {
  'use strict'
  const $ = (id) => document.getElementById(id)
  const esc = ML.esc
  const MANNERS = ['Homicide', 'Suicide', 'Accident', 'Natural', 'Judicial Execution', 'Undetermined']
  const state = { list: [], q: '', manner: 'all', level: 0 }

  function filtered () {
    const q = state.q.trim().toLowerCase()
    return state.list.filter(function (r) {
      if (state.manner !== 'all') {
        const m = String(r.manner_of_death || '').toLowerCase()
        if (state.manner === 'other' ? MANNERS.some((x) => x.toLowerCase() === m) : m !== state.manner) return false
      }
      if (!q) return true
      return [r.patient_name, r.file_number, r.linked_case_number, r.linked_case_title, r.linked_victim, r.created_by_name, r.updated_by_name, r.manner_of_death]
        .some((v) => String(v || '').toLowerCase().includes(q))
    })
  }

  function renderFilters () {
    const counts = {}
    state.list.forEach(function (r) { const m = String(r.manner_of_death || '').toLowerCase(); counts[m] = (counts[m] || 0) + 1 })
    const chips = [['all', 'All', state.list.length]]
      .concat(MANNERS.filter((m) => counts[m.toLowerCase()]).map((m) => [m.toLowerCase(), m, counts[m.toLowerCase()]]))
    const other = state.list.filter((r) => !MANNERS.some((m) => m.toLowerCase() === String(r.manner_of_death || '').toLowerCase())).length
    if (other && other !== state.list.length) chips.push(['other', 'Other / not set', other])
    $('alFilters').innerHTML = chips.map(function (c) {
      return '<button type="button" class="al-chip' + (state.manner === c[0] ? ' on' : '') + '" data-m="' + esc(c[0]) + '">' +
        esc(c[1]) + ' <span>' + c[2] + '</span></button>'
    }).join('')
  }

  function render () {
    renderFilters()
    const rows = filtered()
    $('alEmpty').hidden = rows.length > 0
    if (!rows.length) {
      const none = state.list.length === 0
      $('alEmptyTitle').textContent = none ? 'No autopsy reports yet' : 'No reports match'
      $('alEmptyText').textContent = none
        ? (state.level >= 2 ? 'Use “New autopsy report” to write the first one.' : 'Reports written by the Medicolegal Investigation Division will appear here.')
        : 'Try another search word or filter.'
    }
    $('alRows').innerHTML = rows.map(function (r) {
      const m = r.manner_of_death
      const caseCell = r.linked_case_number
        ? '<span class="al-case">' + esc(r.linked_case_number) + '</span>' + (r.linked_victim ? '<div class="al-sub">' + esc(r.linked_victim) + '</div>' : '')
        : '<span class="al-muted">—</span>'
      return '<tr data-id="' + esc(r.id) + '" tabindex="0">' +
        '<td class="al-file">' + esc(r.file_number || '—') + '</td>' +
        '<td><div class="al-patient">' + esc(r.patient_name || 'Unnamed patient') + '</div>' +
          '<div class="al-sub">by ' + esc(r.created_by_name || r.created_by || '—') + '</div></td>' +
        '<td>' + (m ? '<span class="ml-tag ' + ML.mannerClass(m) + '">' + esc(m) + '</span>' : '<span class="al-muted">Not set</span>') + '</td>' +
        '<td>' + (r.exam_date ? esc(ML.fmtDate(r.exam_date)) : '<span class="al-muted">—</span>') + '</td>' +
        '<td>' + caseCell + '</td>' +
        '<td><div>' + esc(ML.ago(r.updated_at)) + '</div><div class="al-sub">' + esc(r.updated_by_name || r.updated_by || '') + '</div></td>' +
        '<td class="al-actions">' +
          '<button type="button" class="ml-btn ml-btn-sm ml-btn-ghost" data-copy="' + esc(r.public_key || '') + '" title="Copy share link">&#128279; Link</button>' +
          '<a class="ml-btn ml-btn-sm" href="/medicolegal/autopsy/form?id=' + encodeURIComponent(r.id) + '">' + (r.can_edit ? 'Open' : 'View') + '</a>' +
        '</td></tr>'
    }).join('')
  }

  $('alSearch').addEventListener('input', function (e) { state.q = e.target.value; render() })
  $('alFilters').addEventListener('click', function (e) {
    const b = e.target.closest('.al-chip'); if (!b) return
    state.manner = b.dataset.m; render()
  })
  $('alRows').addEventListener('click', async function (e) {
    const c = e.target.closest('[data-copy]')
    if (c) {
      e.stopPropagation()
      if (!c.dataset.copy) return ML.toast('This report has no link yet — open it once.', 'error')
      const ok = await ML.copy(ML.shareUrl(c.dataset.copy))
      ML.toast(ok ? 'Share link copied' : 'Could not copy the link', ok ? '' : 'error')
      return
    }
    if (e.target.closest('a')) return
    const tr = e.target.closest('tr[data-id]')
    if (tr) location.href = '/medicolegal/autopsy/form?id=' + encodeURIComponent(tr.dataset.id)
  })
  $('alRows').addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return
    const tr = e.target.closest('tr[data-id]')
    if (tr && e.target === tr) location.href = '/medicolegal/autopsy/form?id=' + encodeURIComponent(tr.dataset.id)
  })

  ML.start({
    onReady: async function (lvl) {
      state.level = lvl
      $('alNew').hidden = lvl < 2
      try {
        const data = await ML.api('GET', 'list')
        state.list = data.reports || []
        render()
      } catch (e) {
        $('alRows').innerHTML = '<tr><td colspan="7"><div class="ml-loading">' + esc(e.message) + '</div></td></tr>'
      }
    },
  })
})()
