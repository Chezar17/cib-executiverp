/* ══════════════════════════════════════════════════════════════
   LAB ANALYSIS REPORTS — list (Register 02)
   ══════════════════════════════════════════════════════════════ */
;(function () {
  'use strict'
  ML.setRegister('lab')
  const $ = (id) => document.getElementById(id)
  const esc = ML.esc
  const TYPES = { dna: 'DNA', fingerprint: 'Fingerprint', blood: 'Blood', hair: 'Hair & Fibre', saliva: 'Saliva', weapon: 'Weapon & Ballistics', toxicology: 'Toxicology', other: 'Other' }
  const state = { list: [], q: '', type: 'all', level: 0 }
  const typesOf = (r) => String(r.analysis_types || '').split(',').filter((t) => TYPES[t])

  function filtered () {
    const q = state.q.trim().toLowerCase()
    return state.list.filter(function (r) {
      if (state.type !== 'all' && typesOf(r).indexOf(state.type) < 0) return false
      if (!q) return true
      return [r.title, r.file_number, r.evidence_names, r.subjects, r.linked_case_number, r.linked_case_title, r.linked_autopsy_patient, r.linked_autopsy_file, r.created_by_name, r.updated_by_name]
        .some((v) => String(v || '').toLowerCase().includes(q))
    })
  }
  function renderFilters () {
    const counts = {}
    state.list.forEach((r) => typesOf(r).forEach((t) => { counts[t] = (counts[t] || 0) + 1 }))
    const chips = [['all', 'All', state.list.length]].concat(Object.keys(TYPES).filter((t) => counts[t]).map((t) => [t, TYPES[t], counts[t]]))
    $('alFilters').innerHTML = chips.map((c) => '<button type="button" class="al-chip' + (state.type === c[0] ? ' on' : '') + '" data-m="' + c[0] + '">' + esc(c[1]) + ' <span>' + c[2] + '</span></button>').join('')
  }
  function resultChips (s) {
    if (!s) return '<span class="al-muted">—</span>'
    return s.split(' · ').map(function (x) {
      const k = /^Match/.test(x) ? 'match' : /^(No match|Excluded)/.test(x) ? 'no' : 'maybe'
      return '<span class="lb-res ' + k + '">' + esc(x) + '</span>'
    }).join('')
  }
  function render () {
    renderFilters()
    const rows = filtered()
    $('alEmpty').hidden = rows.length > 0
    if (!rows.length) {
      const none = state.list.length === 0
      $('alEmptyTitle').textContent = none ? 'No lab reports yet' : 'No reports match'
      $('alEmptyText').textContent = none ? (state.level >= 2 ? 'Use “New lab report” to write the first one.' : 'Lab reports written by the Medicolegal Investigation Division will appear here.') : 'Try another search word or filter.'
    }
    $('alRows').innerHTML = rows.map(function (r) {
      const links = []
      if (r.linked_case_number) links.push('<span class="al-case">' + esc(r.linked_case_number) + '</span>')
      if (r.linked_autopsy_file) links.push('<span class="lb-au" title="' + esc(r.linked_autopsy_patient || '') + '">Autopsy · ' + esc(r.linked_autopsy_patient || r.linked_autopsy_file) + '</span>')
      return '<tr data-id="' + esc(r.id) + '" tabindex="0">' +
        '<td class="al-file">' + esc(r.file_number || '—') + '</td>' +
        '<td><div class="al-patient">' + esc(r.title || 'Lab report') + '</div><div class="al-sub">' + esc(r.evidence_names || 'No evidence listed') + '</div></td>' +
        '<td class="lb-res-cell">' + resultChips(r.subjects) + '</td>' +
        '<td>' + (r.report_date ? esc(ML.fmtDate(r.report_date)) : '<span class="al-muted">—</span>') + '</td>' +
        '<td>' + (links.length ? links.join('<br>') : '<span class="al-muted">—</span>') + '</td>' +
        '<td><div>' + esc(ML.ago(r.updated_at)) + '</div><div class="al-sub">' + esc(r.updated_by_name || r.updated_by || '') + '</div></td>' +
        '<td class="al-actions"><button type="button" class="ml-btn ml-btn-sm ml-btn-ghost" data-copy="' + esc(r.public_key || '') + '" title="Copy share link">&#128279; Link</button>' +
        '<a class="ml-btn ml-btn-sm" href="/medicolegal/lab/form?id=' + encodeURIComponent(r.id) + '">' + (r.can_edit ? 'Open' : 'View') + '</a></td></tr>'
    }).join('')
  }
  $('alSearch').addEventListener('input', function (e) { state.q = e.target.value; render() })
  $('alFilters').addEventListener('click', function (e) { const b = e.target.closest('.al-chip'); if (b) { state.type = b.dataset.m; render() } })
  $('alRows').addEventListener('click', async function (e) {
    const c = e.target.closest('[data-copy]')
    if (c) {
      e.stopPropagation()
      if (!c.dataset.copy) return ML.toast('This report has no link yet — open it once.', 'error')
      const ok = await ML.copy(ML.shareUrl(c.dataset.copy))
      return ML.toast(ok ? 'Share link copied' : 'Could not copy the link', ok ? '' : 'error')
    }
    if (e.target.closest('a')) return
    const tr = e.target.closest('tr[data-id]')
    if (tr) location.href = '/medicolegal/lab/form?id=' + encodeURIComponent(tr.dataset.id)
  })
  $('alRows').addEventListener('keydown', function (e) {
    const tr = e.target.closest('tr[data-id]')
    if (e.key === 'Enter' && tr && e.target === tr) location.href = '/medicolegal/lab/form?id=' + encodeURIComponent(tr.dataset.id)
  })
  ML.start({
    onReady: async function (lvl) {
      state.level = lvl
      $('alNew').hidden = lvl < 2
      try { state.list = (await ML.api('GET', 'list')).reports || []; render() }
      catch (e) { $('alRows').innerHTML = '<tr><td colspan="7"><div class="ml-loading">' + esc(e.message) + '</div></td></tr>' }
    },
  })
})()
