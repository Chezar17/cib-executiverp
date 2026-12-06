/* ============================================================
   reports.js – Investigation Reports landing page
   ============================================================ */
;(function () {
  'use strict'

  let allReports = []
  let pendingDeleteId = null

  // ── Bootstrap ───────────────────────────────────────────
  PortalAuth.init({
    requireAccess: 'reports',  // server decides (api/_lib/access.js)
    loginHref:        '/Page_Login.html',
    badgeEls:  ['badgeDisplay'],
    clockEl:   'liveClock',
    gateElementId:    'access-gate',
    onReady: function () {
      document.getElementById('portalContent').style.display = 'block'
      // "New Report" needs at least Contribute (User Management → Access Control)
      if (PortalAuth.level('reports') < 2) {
        const nb = document.querySelector('.btn-primary[onclick*="report-form.html"]')
        if (nb) nb.style.display = 'none'
      }
      loadReports()
    }
  })

  // ── Loading overlay helpers ──────────────────────────────
  function showLoad(label) {
    const el = document.getElementById('api-loading')
    const lb = document.getElementById('api-loading-label')
    if (el) el.style.display = 'flex'
    if (lb) lb.textContent = label || 'LOADING...'
  }
  function hideLoad() {
    const el = document.getElementById('api-loading')
    if (el) el.style.display = 'none'
  }

  // ── Load reports ────────────────────────────────────────
  async function loadReports() {
    showLoad('LOADING REPORTS...')
    setTableBody('<tr><td colspan="8" class="loading-row">Loading reports...</td></tr>')
    try {
      const token = sessionStorage.getItem('cib_token')
      const res   = await fetch('/api/reports', {
        headers: { 'x-session-token': token }
      })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const json = await res.json()
      allReports = json.reports || []
      renderStats(allReports)
      renderTable(allReports)
    } catch (e) {
      setTableBody('<tr><td colspan="8" class="loading-row">Failed to load reports. Please try again.</td></tr>')
      PortalAuth.showToast('Failed to load reports: ' + e.message, 'error', 'toast-container')
    } finally {
      hideLoad()
    }
  }

  // ── Stats ────────────────────────────────────────────────
  function renderStats(rows) {
    document.getElementById('statTotal').textContent  = rows.length
    document.getElementById('statOpen').textContent   = rows.filter(r => r.case_status === 'OPEN').length
    document.getElementById('statClosed').textContent = rows.filter(r => r.case_status === 'CLOSED').length
    document.getElementById('statCold').textContent   = rows.filter(r => r.case_status === 'COLD').length
  }

  // ── Render table ────────────────────────────────────────
  function renderTable(rows) {
    if (!rows.length) {
      setTableBody('<tr><td colspan="8" class="loading-row">No investigation reports found.</td></tr>')
      document.getElementById('rowCount').textContent = '0 records'
      return
    }
    const html = rows.map(r => {
      const dateStr = r.date_of_offense ? formatDate(r.date_of_offense) : '&ndash;'
      const status  = r.case_status || 'OPEN'
      return `<tr>
        <td><span style="font-family:'Roboto Mono',monospace;color:var(--gold)">${esc(r.case_number || '&ndash;')}</span></td>
        <td>${esc(r.case_title || '&ndash;')}</td>
        <td>${r.public_key ? `<button class="btn-icon view" title="Copy the court report link" onclick="copyCourtLink('${esc(r.public_key)}')">&#128279; Copy</button> <a class="btn-icon view" style="text-decoration:none" href="/report?k=${esc(r.public_key)}" target="_blank" rel="noopener" title="Open the court report">&#8599;</a>` : '<span style="color:var(--muted);font-size:11px">Open the report once</span>'}</td>
        <td>${esc(r.offense_type || '&ndash;')}</td>
        <td style="font-family:'Roboto Mono',monospace;font-size:12px">${dateStr}</td>
        <td>${esc(r.lead_investigators || '&ndash;')}</td>
        <td><span class="badge badge-${status.toLowerCase()}">${status}</span></td>
        <td>
          <div class="action-btns">
            <button class="btn-icon view" title="${PortalAuth.canModify('reports', r.created_by) ? 'View / Edit' : 'View'}" onclick="editReport('${r.id}')">${PortalAuth.canModify('reports', r.created_by) ? '&#9998; Edit' : '&#128065; View'}</button>
            ${PortalAuth.canModify('reports', r.created_by) ? `<button class="btn-icon del"  title="Delete"      onclick="openDeleteModal('${r.id}')">&#128465;</button>` : ''}
          </div>
        </td>
      </tr>`
    }).join('')
    setTableBody(html)
    document.getElementById('rowCount').textContent = rows.length + ' record' + (rows.length !== 1 ? 's' : '')
  }

  // ── Filter ───────────────────────────────────────────────
  window.filterTable = function () {
    const q      = (document.getElementById('searchInput').value || '').toLowerCase()
    const status = document.getElementById('statusFilter').value
    const filtered = allReports.filter(r => {
      const matchSearch = !q ||
        (r.case_number       || '').toLowerCase().includes(q) ||
        (r.case_title        || '').toLowerCase().includes(q) ||
        (r.offense_type      || '').toLowerCase().includes(q) ||
        (r.lead_investigators|| '').toLowerCase().includes(q)
      const matchStatus = !status || r.case_status === status
      return matchSearch && matchStatus
    })
    renderTable(filtered)
  }

  // ── Court report link ────────────────────────────────────
  window.copyCourtLink = async function (key) {
    if (!/^[a-f0-9]+$/i.test(key)) return
    const url = location.origin + '/report?k=' + key
    try { await navigator.clipboard.writeText(url) }
    catch (_) {
      const t = document.createElement('textarea'); t.value = url; document.body.appendChild(t); t.select()
      try { document.execCommand('copy') } catch (__) {} t.remove()
    }
    PortalAuth.showToast('Court report link copied', 'success', 'toast-container')
  }

  // ── Navigation ───────────────────────────────────────────
  window.editReport = function (id) {
    window.location.href = 'form/report-form.html?id=' + id
  }

  // ── Delete modal ────────────────────────────────────────
  window.openDeleteModal = function (id) {
    pendingDeleteId = id
    document.getElementById('deleteModal').style.display = 'flex'
  }
  window.closeDeleteModal = function () {
    pendingDeleteId = null
    document.getElementById('deleteModal').style.display = 'none'
  }
  window.confirmDelete = async function () {
    if (!pendingDeleteId) return
    showLoad('DELETING...')
    try {
      const token = sessionStorage.getItem('cib_token')
      const res = await fetch('/api/reports/' + pendingDeleteId, {
        method: 'DELETE',
        headers: { 'x-session-token': token }
      })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      closeDeleteModal()
      PortalAuth.showToast('Report deleted.', 'success', 'toast-container')
      loadReports()
    } catch (e) {
      hideLoad()
      PortalAuth.showToast('Delete failed: ' + e.message, 'error', 'toast-container')
    }
  }

  // ── Helpers ──────────────────────────────────────────────
  function setTableBody(html) { document.getElementById('tableBody').innerHTML = html }

  function formatDate(d) {
    if (!d) return '&ndash;'
    const parts = d.split('-')
    if (parts.length !== 3) return d
    return parts[2] + '/' + parts[1] + '/' + parts[0]
  }

  function esc(s) {
    if (s === null || s === undefined) return ''
    return String(s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&#039;')
  }
})()
