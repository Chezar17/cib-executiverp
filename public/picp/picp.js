// ══════════════════════════════════════════════════════════════
//  NEXUS — PATROL INVESTIGATOR CERTIFICATION PROGRAMME (PICP)
//  Server: /api/onboarding?action=picp-*  (api/_lib/picp.js)
//  Everyone logged in can open this page. CIB members can read but not register.
//  Super admins also get the "Registrations" tab (approve / reject).
// ══════════════════════════════════════════════════════════════
;(function () {
  'use strict'

  const API = '/api/onboarding?action='

  /** People to contact after approval (shown to the approved user) */
  const CONTACTS = [
    { name: 'Jadda Quetzalli', role: 'CIB Captain' },
    { name: 'Aiden Parker',    role: 'CIB Captain' },
    { name: 'Noel Frank',      role: 'CIB Lieutenant' },
    { name: 'Tarsha Kim',      role: 'CIB Lieutenant' },
  ]

  /** Terms & conditions shown before registering */
  const TERMS = [
    'I am an <b>active Officer or Deputy</b> of LSPD, LSCS or SASP in good standing.',
    'I am <b>physically and mentally fit</b> to carry out investigative duties.',
    'I am <b>not currently under disciplinary action</b> or internal investigation.',
    'I am willing to <b>attend all theory and practical training sessions</b> scheduled by CIB.',
    'I am willing to <b>take the theory and practical examinations</b> and accept the final assessment result.',
    'I understand that in the future <b>only PIC holders who have completed PICP may carry out interrogations and investigations</b> on the patrol side.',
    'As a PIC holder I will <b>work under Patrol Command</b>, follow patrol rules, and <b>coordinate with CIB</b> when information or assistance is needed.',
    'I will <b>report to my Patrol Captain / Lieutenant</b> if a case I lead is not solved within <b>2 weeks</b>.',
    'I will <b>keep all case information confidential</b> and handle evidence and personal data responsibly.',
    'I understand CIB may <b>reject this registration</b>, and may <b>suspend or revoke</b> the certification for misconduct or abuse of authority.',
  ]

  const state = {
    me: null,
    admin: { rows: [], counts: {}, filter: 'pending', search: '', loaded: false },
    busy: false,
    target: null,       // registration being approved / rejected
  }

  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
  const toast = (m, t) => PortalAuth.showToast(m, t || 'success', 'pc-toast')
  const fmtDate = (iso) => {
    const d = new Date(iso)
    return isNaN(d) ? '—' : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  }
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // ── Server ───────────────────────────────────────────────────
  async function api (method, action, body) {
    const opt = { method, headers: { 'x-session-token': sessionStorage.getItem('cib_token') || '' }, cache: 'no-store' }
    if (body) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body) }
    let res
    try { res = await fetch(API + action, opt) } catch (_) { throw new Error('Connection error. Please try again.') }
    const data = await res.json().catch(() => ({}))
    if (res.status === 401) {
      toast('Session expired. Please log in again.', 'error')
      setTimeout(() => PortalAuth.logout(undefined, true), 1200)
    }
    if (!res.ok) { const e = new Error(data.error || 'Something went wrong.'); e.status = res.status; throw e }
    return data
  }

  /** Button busy + locked; a second click while busy does nothing */
  async function withLoading (btn, text, fn) {
    if (!btn || btn.disabled || state.busy) return
    const html = btn.innerHTML
    state.busy = true
    btn.disabled = true; btn.classList.add('is-loading'); btn.textContent = text
    document.querySelectorAll('.pc-modal [data-close]').forEach((b) => { b.disabled = true })
    try { return await fn() } finally {
      state.busy = false
      btn.disabled = false; btn.classList.remove('is-loading'); btn.innerHTML = html
      document.querySelectorAll('.pc-modal [data-close]').forEach((b) => { b.disabled = false })
    }
  }

  // ── Modals ───────────────────────────────────────────────────
  function openModal (id) { $(id).classList.add('open'); $(id).setAttribute('aria-hidden', 'false') }
  function closeModal (id) {
    if (state.busy) return
    $(id).classList.remove('open'); $(id).setAttribute('aria-hidden', 'true')
  }

  // ══════════════ MY STATUS ══════════════
  async function loadMe () {
    try {
      state.me = await api('GET', 'picp-me')
      renderStatus()
      if (state.me.superAdmin) {
        $('pcTabs').hidden = false
        loadAdmin(true).catch(() => {})
      }
    } catch (e) {
      $('pcStatus').innerHTML = '<div class="pc-st"><div class="pc-st-icon">!</div><div class="pc-st-main">' +
        '<div class="pc-st-title">Could not load your status</div><div class="pc-st-text">' + esc(e.message) + '</div></div>' +
        '<div class="pc-st-actions"><button class="pc-btn pc-btn-ghost" type="button" id="pcRetry">↻ Try again</button></div></div>'
      $('pcRetry').onclick = () => location.reload()
    }
  }

  function heroChip (cls, text) {
    const c = $('pcHeroChip')
    c.className = 'pc-hero-chip ' + (cls || '')
    c.innerHTML = '<i></i>' + esc(text)
    c.hidden = false
  }

  function renderStatus () {
    const m = state.me
    const box = $('pcStatus')
    const reg = m.registration
    const cert = m.certificate
    const name = (m.profile && m.profile.name) || 'Officer'
    $('pcCta').hidden = !m.canRegister
    box.className = 'pc-status'

    // Certified (approved)
    if (cert) {
      box.classList.add('st-approved')
      heroChip('ok', 'Approved · ' + cert.cert_number)
      box.innerHTML =
        '<div class="pc-cert">' +
          '<div class="pc-cert-card" id="pcCertCard">' +
            '<div class="pc-cert-top"><span>Temporary Certification</span><img src="/images/cib-logo.png" alt="" onerror="this.style.display=\'none\'"/></div>' +
            '<div class="pc-cert-num">' + esc(cert.cert_number) + '</div>' +
            '<div class="pc-cert-name">' + esc(name) + '</div>' +
            '<div class="pc-cert-sub">Patrol Investigator Certification · Issued ' + esc(fmtDate(cert.issued_at).split(',')[0]) + '</div>' +
          '</div>' +
          '<div>' +
            '<div class="pc-st-kicker">Registration approved</div>' +
            '<div class="pc-st-title">Welcome to PICP, ' + esc(name) + '</div>' +
            '<div class="pc-st-text">Your registration has been <b>accepted</b>. Your Temporary Certification Number is <b>' + esc(cert.cert_number) + '</b> — it stays with you permanently.<br/>' +
            'Please <b>contact CIB as soon as possible</b> for further information about training and examinations:</div>' +
            '<div class="pc-contacts">' + CONTACTS.map((c) => '<div class="pc-contact"><b>' + esc(c.name) + '</b><span>' + esc(c.role) + '</span></div>').join('') + '</div>' +
          '</div>' +
        '</div>'
      tiltCard($('pcCertCard'))
      return
    }

    // CIB members: read only
    if (m.whyNot === 'cib') {
      heroChip('', 'CIB member · information only')
      box.innerHTML = '<div class="pc-st"><div class="pc-st-icon">i</div><div class="pc-st-main">' +
        '<div class="pc-st-kicker">CIB member</div><div class="pc-st-title">No registration needed</div>' +
        '<div class="pc-st-text">PICP is for <b>patrol Officers and Deputies</b>. As a CIB member you can read about the programme and try the case simulator, but you do not need to register.</div></div></div>'
      return
    }

    // Pending
    if (reg && reg.status === 'pending') {
      box.classList.add('st-pending')
      heroChip('wait', 'Registration under review')
      box.innerHTML = '<div class="pc-st"><div class="pc-st-icon">⧗</div><div class="pc-st-main">' +
        '<div class="pc-st-kicker">Registration complete · submitted ' + esc(fmtDate(reg.created_at)) + '</div>' +
        '<div class="pc-st-title">CIB is reviewing your registration</div>' +
        '<div class="pc-st-text">CIB is reviewing whether your registration is approved. The result will be shown <b>on this page within 1×24 hours</b> of registering, and you will also get a notification in the NEXUS bell 🔔.</div></div></div>'
      return
    }

    // Rejected → reason + register again
    if (reg && reg.status === 'rejected') {
      box.classList.add('st-rejected')
      heroChip('bad', 'Registration not approved')
      box.innerHTML = '<div class="pc-st"><div class="pc-st-icon">✕</div><div class="pc-st-main">' +
        '<div class="pc-st-kicker">Reviewed ' + esc(fmtDate(reg.reviewed_at)) + '</div>' +
        '<div class="pc-st-title">Your registration was not approved</div>' +
        '<div class="pc-st-reason"><small>Reason from CIB</small>' + esc(reg.reject_reason || '—') + '</div>' +
        '<div class="pc-st-text" style="margin-top:10px;">You can register again at any time.</div></div>' +
        '<div class="pc-st-actions"><button class="pc-btn pc-btn-primary" type="button" data-register>Register Again</button></div></div>'
      return
    }

    // Not registered
    heroChip('', 'Registration open')
    box.innerHTML = '<div class="pc-st"><div class="pc-st-icon">+</div><div class="pc-st-main">' +
      '<div class="pc-st-kicker">Not registered yet</div><div class="pc-st-title">Join the Patrol Investigator Certification Programme</div>' +
      '<div class="pc-st-text">Read about the programme below, then register. CIB reviews every registration within <b>1×24 hours</b>.</div></div>' +
      '<div class="pc-st-actions"><button class="pc-btn pc-btn-primary" type="button" data-register>Register for PICP</button></div></div>'
  }

  /** Small 3D tilt on the certificate card */
  function tiltCard (card) {
    if (!card || reduceMotion) return
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width - 0.5
      const y = (e.clientY - r.top) / r.height - 0.5
      card.style.transform = 'perspective(700px) rotateY(' + (x * 14) + 'deg) rotateX(' + (-y * 14) + 'deg)'
    })
    card.addEventListener('mouseleave', () => { card.style.transform = '' })
  }

  // ══════════════ REGISTRATION ══════════════
  function openRegister () {
    const m = state.me
    if (!m || !m.canRegister) return
    const p = m.profile || {}
    const r = p.roster || {}
    const cell = (label, v) => '<div><span>' + esc(label) + '</span><b>' + esc(v || '—') + '</b></div>'
    $('regBody').innerHTML =
      '<div class="pc-sub-h">Your details</div>' +
      '<div class="pc-prof">' +
        cell('Name', p.name) + cell('NEXUS badge', p.badge) +
        cell('Department', r.department || p.division) + cell('Rank', r.rank || p.rank) +
        cell('Badge no. (roster)', r.badge_no) + cell('Callsign', r.callsign || p.callsign) +
        cell('Position', r.position) + cell('Batch', r.batch) +
        cell('Office / Division', r.division || p.division) + cell('Assignment', r.assignment) +
      '</div>' +
      '<div class="pc-prof-note">' + (p.roster ? 'Details from your NEXUS account and the LEO Public Personnel Roster (Office of Administration).' : 'Details from your NEXUS account. Your name was not found on the LEO Public Personnel Roster.') + '</div>' +
      '<div class="pc-sub-h" style="margin-top:18px;">Terms &amp; conditions</div>' +
      '<ol class="pc-terms">' + TERMS.map((t) => '<li>' + t + '</li>').join('') + '</ol>' +
      '<label class="pc-agree"><input type="checkbox" id="regAgree"/> <span>I have read and agree to all the terms and conditions above, and confirm that my details are correct.</span></label>' +
      '<div class="pc-form-error" id="regErr" hidden></div>' +
      '<div class="pc-modal-foot">' +
        '<button class="pc-btn pc-btn-ghost" type="button" data-close>Cancel</button>' +
        '<button class="pc-btn pc-btn-primary pc-btn-wide" type="button" id="regConfirm" disabled>Confirm Registration</button>' +
      '</div>'
    $('regAgree').addEventListener('change', function () { $('regConfirm').disabled = !this.checked })
    $('regConfirm').addEventListener('click', submitRegister)
    openModal('regModal')
  }

  async function submitRegister () {
    const btn = $('regConfirm')
    if (!$('regAgree').checked) return
    $('regErr').hidden = true
    await withLoading(btn, 'Submitting…', async () => {
      try {
        const data = await api('POST', 'picp-register', { agree: true })
        state.me.registration = data.registration
        state.me.canRegister = false
        state.me.whyNot = 'pending'
        $('regBody').innerHTML =
          '<div class="pc-done">' +
            '<svg class="pc-done-check" viewBox="0 0 80 80"><circle cx="40" cy="40" r="36"/><path d="M24 41l11 11 21-23"/></svg>' +
            '<div class="pc-done-title">Registration complete</div>' +
            '<p>Thank you. <b>CIB is now reviewing</b> whether your registration is approved.<br/>The result will be shown <b>on this page within 1×24 hours</b>, and you will get a notification in the NEXUS bell 🔔.</p>' +
            '<div class="pc-modal-foot" style="justify-content:center;"><button class="pc-btn pc-btn-primary" type="button" data-close>Done</button></div>' +
          '</div>'
        renderStatus()
        window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
      } catch (e) {
        const err = $('regErr')
        if (err) { err.textContent = e.message; err.hidden = false }
        if (e.status === 409) loadMe()
      }
    })
  }

  // ══════════════ ADMIN ══════════════
  async function loadAdmin (quiet) {
    const data = await api('GET', 'picp-list')
    state.admin.rows = data.registrations || []
    state.admin.counts = data.counts || {}
    state.admin.loaded = true
    renderAdmin()
    if (!quiet) toast('Registrations refreshed.')
  }

  function renderAdmin () {
    const a = state.admin
    const c = a.counts
    $('cntPending').textContent = c.pending || 0
    $('cntApproved').textContent = c.approved || 0
    $('cntRejected').textContent = c.rejected || 0
    $('pcPendingCount').textContent = c.pending || 0
    document.querySelectorAll('.pc-chip').forEach((b) => b.classList.toggle('active', b.dataset.filter === a.filter))
    const q = a.search.trim().toLowerCase()
    const list = a.rows.filter((r) => {
      if (a.filter !== 'all' && r.status !== a.filter) return false
      if (!q) return true
      const p = r.profile || {}, ro = p.roster || {}
      return [p.name, r.badge, p.rank, p.division, ro.department, ro.rank, ro.badge_no, ro.callsign, r.cert_number]
        .some((v) => String(v || '').toLowerCase().includes(q))
    })
    $('pcEmpty').hidden = list.length > 0
    $('pcRows').innerHTML = list.map((r) => {
      const p = r.profile || {}, ro = p.roster || {}
      const dept = [ro.department, ro.rank || p.rank].filter(Boolean).join(' · ') || p.division || '—'
      const info = r.status === 'approved'
        ? '<span class="pc-certno">' + esc(r.cert_number || '—') + '</span>'
        : r.status === 'rejected' ? '<div class="pc-reason" title="' + esc(r.reject_reason) + '">' + esc(r.reject_reason || '—') + '</div>'
        : '<span class="pc-muted">—</span>'
      const actions = r.status === 'pending'
        ? '<button class="pc-btn pc-btn-sm pc-btn-green" type="button" data-act="approve" data-id="' + r.id + '">Approve</button>' +
          '<button class="pc-btn pc-btn-sm pc-btn-red" type="button" data-act="reject" data-id="' + r.id + '">Reject</button>'
        : '<span class="pc-sub">by ' + esc(r.reviewed_by || '—') + '</span>'
      return '<tr>' +
        '<td><div class="pc-name">' + esc(p.name || r.badge) + '</div><div class="pc-sub">' + esc(r.badge) + (ro.badge_no ? ' · #' + esc(ro.badge_no) : '') + '</div></td>' +
        '<td>' + esc(dept) + (ro.callsign ? '<div class="pc-sub">' + esc(ro.callsign) + '</div>' : '') + '</td>' +
        '<td class="pc-sub">' + esc(fmtDate(r.created_at)) + '</td>' +
        '<td><span class="pc-pill ' + esc(r.status) + '">' + esc(r.status) + '</span></td>' +
        '<td>' + info + '</td>' +
        '<td class="pc-td-actions"><button class="pc-btn pc-btn-sm pc-btn-ghost" type="button" data-act="view" data-id="' + r.id + '">View</button> ' + actions + '</td>' +
        '</tr>'
    }).join('')
    if (state.busy) document.querySelectorAll('#pcRows [data-act]').forEach((b) => { b.disabled = true })
  }

  function rowById (id) { return state.admin.rows.find((r) => String(r.id) === String(id)) }

  function openDetails (r) {
    const p = r.profile || {}, ro = p.roster || {}
    const cell = (label, v) => '<div><span>' + esc(label) + '</span><b>' + esc(v || '—') + '</b></div>'
    $('detBody').innerHTML =
      '<div class="pc-prof">' +
        cell('Name', p.name) + cell('NEXUS badge', r.badge) +
        cell('Department', ro.department || p.division) + cell('Rank', ro.rank || p.rank) +
        cell('Badge no. (roster)', ro.badge_no) + cell('Callsign', ro.callsign || p.callsign) +
        cell('Position', ro.position) + cell('Batch', ro.batch) +
        cell('Office / Division', ro.division || p.division) + cell('Assignment', ro.assignment) +
        cell('Roster status', ro.status) + cell('Classification', p.classification) +
        cell('Submitted', fmtDate(r.created_at)) + cell('Status', r.status) +
        (r.cert_number ? cell('Certificate', r.cert_number) : '') +
        (r.reviewed_at ? cell('Reviewed', fmtDate(r.reviewed_at) + ' by ' + (r.reviewed_by || '—')) : '') +
      '</div>' +
      (r.reject_reason ? '<div class="pc-st-reason" style="margin-top:12px;"><small>Reject reason</small>' + esc(r.reject_reason) + '</div>' : '') +
      '<div class="pc-prof-note">' + (p.roster ? 'Roster details were captured from the LEO Public Personnel Roster when the applicant registered.' : 'Applicant was not found on the LEO Public Personnel Roster when registering.') + '</div>'
    openModal('detModal')
  }

  function openApprove (r) {
    state.target = r
    $('appWho').innerHTML = 'Approve <b>' + esc((r.profile && r.profile.name) || r.badge) + '</b> (' + esc(r.badge) + ') for PICP?'
    $('appErr').hidden = true
    openModal('appModal')
  }
  function openReject (r) {
    state.target = r
    $('rejWho').innerHTML = 'Reject <b>' + esc((r.profile && r.profile.name) || r.badge) + '</b> (' + esc(r.badge) + ')? The reason below is shown to them.'
    $('rejReason').value = ''
    $('rejCount').textContent = '0'
    $('rejErr').hidden = true
    openModal('rejModal')
    setTimeout(() => $('rejReason').focus(), 50)
  }

  async function decide (decision) {
    const r = state.target
    if (!r) return
    const btn = decision === 'approve' ? $('appConfirm') : $('rejConfirm')
    const errBox = decision === 'approve' ? $('appErr') : $('rejErr')
    const reason = $('rejReason').value.trim()
    if (decision === 'reject' && reason.length < 5) {
      errBox.textContent = 'Please write a reason (at least 5 characters).'
      errBox.hidden = false
      return
    }
    errBox.hidden = true
    await withLoading(btn, decision === 'approve' ? 'Approving…' : 'Rejecting…', async () => {
      document.querySelectorAll('#pcRows [data-act]').forEach((b) => { b.disabled = true })
      try {
        const data = await api('POST', 'picp-review', { id: r.id, decision, reason: decision === 'reject' ? reason : undefined })
        const i = state.admin.rows.findIndex((x) => x.id === r.id)
        if (i !== -1 && data.registration) state.admin.rows[i] = data.registration
        state.admin.counts.pending = Math.max(0, (state.admin.counts.pending || 0) - 1)
        state.admin.counts[decision === 'approve' ? 'approved' : 'rejected'] = (state.admin.counts[decision === 'approve' ? 'approved' : 'rejected'] || 0) + 1
        toast(decision === 'approve'
          ? 'Approved — ' + ((data.registration && data.registration.cert_number) || 'certificate issued')
          : 'Registration rejected.')
        state.busy = false
        closeModal(decision === 'approve' ? 'appModal' : 'rejModal')
        state.target = null
      } catch (e) {
        errBox.textContent = e.message
        errBox.hidden = false
        if (e.status === 409) loadAdmin(true).catch(() => {})
      } finally {
        renderAdmin()
      }
    })
    renderAdmin()
  }

  // ══════════════ CASE SIMULATOR ══════════════
  const ICONS = {
    phone: '<svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>',
    car: '<svg viewBox="0 0 24 24"><path d="M18.9 6c-.2-.6-.8-1-1.4-1h-11c-.7 0-1.2.4-1.4 1L3 12v8c0 .6.4 1 1 1h1c.6 0 1-.4 1-1v-1h12v1c0 .6.4 1 1 1h1c.6 0 1-.4 1-1v-8zM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 11l1.5-4.5h11L19 11z"/></svg>',
    clip: '<svg viewBox="0 0 24 24"><path d="M19 3h-4.2A3 3 0 0 0 12 1a3 3 0 0 0-2.8 2H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-7 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm2 14H7v-2h7zm3-4H7v-2h10zm0-4H7V7h10z"/></svg>',
    siren: '<svg viewBox="0 0 24 24"><path d="M12 6a6 6 0 0 0-6 6v5h12v-5a6 6 0 0 0-6-6zM4 19h16v2H4zM11 1h2v3h-2zM3.5 4.9l1.4-1.4 2.1 2.1-1.4 1.4zM17 5.6l2.1-2.1 1.4 1.4-2.1 2.1z"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 9.5 16a6.5 6.5 0 0 0 4.2-1.6l.3.3v.8l5 5 1.5-1.5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z"/></svg>',
    shield: '<svg viewBox="0 0 24 24"><path d="M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-1.2 15.2-3.6-3.6 1.4-1.4 2.2 2.2 5.2-5.2 1.4 1.4-6.6 6.6z"/></svg>',
    board: '<svg viewBox="0 0 24 24"><path d="M3 3h18v14H3zm2 2v10h14V5zm2 2h4v2H7zm0 4h6v2H7zM8 19h8v2H8z"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 10.4 3.5 2.1-.8 1.3L11 13V7h2z"/></svg>',
    gavel: '<svg viewBox="0 0 24 24"><path d="M1 21h12v2H1zM5.2 8.2l2.8-2.8 14.1 14.1-2.8 2.8zM12.3 1.1l5.6 5.6-2.8 2.8-5.6-5.6zM3.8 9.6l5.6 5.6-2.8 2.8L1 12.4z"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M12 4 4 12h5v8h6v-8h5z"/></svg>',
  }

  /** The PIC duty flow. END nodes have an outcome (5 in total). */
  const NODES = {
    call: { icon: 'phone', urgent: true, title: '911 call / crime report', short: '911 Call',
      text: 'Dispatch receives a 911 call or a report of a criminal act.',
      log: [['DISPATCH', 'All units — 10-31 reported. LEO property theft at the Mission Row vehicle lot. Third report this week.', 'alert']],
      next: 'respond' },
    respond: { icon: 'car', title: 'Officer / Deputy responds', short: 'Respond',
      text: 'The nearest Officer or Deputy responds to the scene.',
      log: [['2-ADAM-14', 'Copy dispatch, 2-Adam-14 responding. ETA two minutes.']],
      next: 'assess' },
    assess: { icon: 'clip', title: 'Assess the incident & create an MDW report', short: 'Assess + MDW',
      text: 'The Officer / Deputy assesses the incident and writes an MDW report.',
      log: [['2-ADAM-14', 'On scene. Pattern matches the previous thefts. Writing the MDW report now.'], ['MDW', 'Report #MDW-4471 created.', 'sys']],
      q: 'Does the incident need fast action or immediate attention?',
      choices: [{ label: 'Yes — urgent', hint: 'Needs action now', to: 'callcib' }, { label: 'No — can wait', hint: 'No instant attention needed', to: 'captain' }] },
    callcib: { icon: 'siren', urgent: true, title: 'Call a CIB Detective', short: 'Call CIB',
      text: 'An urgent case goes to an available CIB Detective first.',
      log: [['2-ADAM-14', 'Dispatch, requesting a CIB Detective to my location — urgent.']],
      q: 'Is a CIB Detective available?',
      choices: [{ label: 'Yes — Detective available', to: 'end_cib' }, { label: 'No one available', to: 'piccommand' }] },
    piccommand: { icon: 'shield', title: 'PIC takes full command', short: 'PIC Command',
      text: 'No Detective is available — the Officer / Deputy holding the PIC takes full command of the case until the action is resolved.',
      log: [['DISPATCH', 'No Detectives available. 2-Adam-14, you have command of the scene.', 'sys'], ['2-ADAM-14', 'Copy. PIC taking command.']],
      next: 'end_resolved' },
    captain: { icon: 'board', title: 'Report to Patrol Captain / Lieutenant', short: 'Report to LT',
      text: 'The Officer / Deputy tells their Patrol Captain / Lieutenant they have a case, and adds it to the CIB Case Board.',
      log: [['2-ADAM-14', 'Lieutenant, I have a case — pattern of LEO property theft. Added to the CIB Case Board.'], ['CASE BOARD', 'Case CB-0219 created · status TO DO.', 'sys']],
      q: 'The Patrol Captain / Lieutenant assesses: can the patrol PIC handle this case?',
      choices: [{ label: 'Yes — assign the PIC', to: 'assigned' }, { label: 'No — too complex', to: 'end_escalate' }] },
    assigned: { icon: 'shield', title: 'PIC assigned — full authority', short: 'PIC Assigned',
      text: 'The PIC has full authority to solve the case under Patrol Command, follows patrol rules, and may ask CIB for any information or assistance needed.',
      log: [['LIEUTENANT', '2-Adam-14, the case is yours. Patrol Command, patrol rules.'], ['CIB', 'Standing by for intel requests on CB-0219.', 'sys']],
      next: 'investigate' },
    investigate: { icon: 'clock', title: 'Investigation — the 2-week clock', short: 'Investigate', clock: true,
      text: 'The PIC works the case. A case is complete when justice is served — the suspect is arrested or the crime is solved.',
      log: [['2-ADAM-14', 'Interviewing witnesses, pulling camera footage, requesting plate history from CIB.']],
      q: 'Was the case solved within 2 weeks?',
      choices: [{ label: 'Yes — suspect arrested', hint: 'Justice served / crime solved', to: 'end_complete' }, { label: 'No — 2 weeks passed', hint: 'Must report upward', to: 'end_takeover' }] },

    end_cib: { end: true, icon: 'eye', title: 'CIB Detective takes the case', short: 'CIB Takes It', stamp: 'Handed to CIB', stampCls: 'cib',
      text: 'An available CIB Detective takes over the urgent case. The Officer / Deputy supports as needed.',
      log: [['CIB DET.', 'Detective on scene. Taking over from 2-Adam-14.', 'sys']] },
    end_resolved: { end: true, icon: 'gavel', title: 'Action resolved by the PIC', short: 'Resolved', stamp: 'Resolved',
      text: 'The PIC held full command until the action was resolved.',
      log: [['2-ADAM-14', 'Scene secure. Suspects detained. Action resolved — Code 4.']] },
    end_escalate: { end: true, icon: 'up', title: 'Followed up to CIB Captain / Lieutenant', short: 'To CIB Command', stamp: 'Escalated to CIB', stampCls: 'esc',
      text: 'The Patrol Captain / Lieutenant follows the case up to the CIB Captain / Lieutenant, and CIB works the case.',
      log: [['LIEUTENANT', 'CIB Command, forwarding CB-0219 — beyond patrol scope.'], ['CIB', 'Received. CIB will work the case.', 'sys']] },
    end_complete: { end: true, icon: 'gavel', title: 'Case complete — justice served', short: 'Case Closed', stamp: 'Case Closed',
      text: 'The PIC believes justice has been served: the suspect is arrested and the crime is solved. The case is marked complete.',
      log: [['2-ADAM-14', 'Suspect in custody. Recovered two badges and a patrol rifle. Marking CB-0219 complete.'], ['CASE BOARD', 'CB-0219 → COMPLETED.', 'sys']] },
    end_takeover: { end: true, icon: 'up', title: 'Reported upward — CIB takes over', short: 'CIB Takeover', stamp: 'CIB Takeover', stampCls: 'esc',
      text: 'After 2 weeks without a solution, the PIC must report to their Captain / Lieutenant, who communicates with CIB to take over or assess the case.',
      log: [['2-ADAM-14', 'Lieutenant, 14 days — case not solved. Reporting as required.'], ['LIEUTENANT', 'CIB, requesting takeover / assessment of CB-0219.'], ['CIB', 'Acknowledged. Assessing now.', 'sys']] },
  }
  const ENDINGS = ['end_cib', 'end_resolved', 'end_escalate', 'end_complete', 'end_takeover']

  const sim = { path: [], found: new Set(), timers: [], run: 0, step: 0 }

  function simClearTimers () { sim.timers.forEach(clearTimeout); sim.timers = [] }
  function later (fn, ms) { const r = sim.run; sim.timers.push(setTimeout(() => { if (r === sim.run) fn() }, reduceMotion ? 0 : ms)) }

  function simClock () {
    const d = new Date(Date.UTC(2026, 10, 29, 14, 2 + sim.step * 3))
    return d.toISOString().slice(11, 16)
  }

  /** Type log lines one after another, then call done() */
  function typeLog (lines, done) {
    const host = $('simLog')
    let i = 0
    const nextLine = () => {
      if (i >= lines.length) { done && done(); return }
      const [who, text, kind] = lines[i++]
      const div = document.createElement('div')
      div.className = 'sim-line' + (kind ? ' ' + kind : '')
      div.innerHTML = '<span class="t">' + simClock() + '</span><span class="who">' + esc(who) + ':</span> <span class="msg"></span><span class="sim-caret"></span>'
      host.appendChild(div)
      host.scrollTop = host.scrollHeight
      const msg = div.querySelector('.msg')
      if (reduceMotion) { msg.textContent = text; div.querySelector('.sim-caret').remove(); nextLine(); return }
      let k = 0
      const r = sim.run
      const tick = () => {
        if (r !== sim.run) return
        k += 2
        msg.textContent = text.slice(0, k)
        host.scrollTop = host.scrollHeight
        if (k < text.length) sim.timers.push(setTimeout(tick, 14))
        else { const c = div.querySelector('.sim-caret'); if (c) c.remove(); sim.timers.push(setTimeout(nextLine, 260)) }
      }
      tick()
    }
    nextLine()
  }

  function renderTrack () {
    const t = $('simTrack')
    t.innerHTML = sim.path.map((id, i) => {
      const n = NODES[id]
      const cls = 'sim-chip' + (i === sim.path.length - 1 ? ' current' : '') + (n.end ? ' end' : '')
      return (i ? '<span class="sim-link" style="animation-delay:' + (i === sim.path.length - 1 ? '0s' : '0s') + '"></span>' : '') +
        '<span class="' + cls + '" data-i="' + i + '"><b>' + String(i + 1).padStart(2, '0') + '</b>' + esc(n.short) + '</span>'
    }).join('')
    t.scrollLeft = t.scrollWidth
  }

  /** Fly the CASE token from an element to the newest chip on the track */
  function flyToken (fromEl, done) {
    const tok = $('simToken')
    const box = $('sim').getBoundingClientRect()
    const chips = $('simTrack').querySelectorAll('.sim-chip')
    const toEl = chips[chips.length - 1]
    if (!fromEl || !toEl || reduceMotion) { done(); return }
    const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect()
    tok.classList.remove('fly')
    tok.style.transform = 'translate(' + (a.left - box.left + a.width / 2 - 20) + 'px,' + (a.top - box.top + a.height / 2 - 10) + 'px)'
    tok.style.opacity = '1'
    void tok.offsetWidth
    tok.classList.add('fly')
    tok.style.transform = 'translate(' + (b.left - box.left + b.width / 2 - 20) + 'px,' + (b.top - box.top + b.height / 2 - 10) + 'px) scale(.8)'
    later(() => { tok.style.opacity = '0'; done() }, 650)
  }

  function showNode (id, fromEl) {
    sim.path.push(id)
    sim.step++
    renderTrack()
    flyToken(fromEl, () => drawNode(id))
  }

  function drawNode (id) {
    const n = NODES[id]
    const card = $('simCard')
    $('simStamp').hidden = true
    const iconCls = 'sim-node-icon' + (n.end ? ' end' : n.urgent ? ' urgent' : '')
    let html = '<div class="' + iconCls + '">' + ICONS[n.icon] + '</div>' +
      '<div class="sim-step-no">' + (n.end ? 'Outcome' : 'Step ' + String(sim.path.length).padStart(2, '0')) + '</div>' +
      '<div class="sim-node-title">' + esc(n.title) + '</div>' +
      '<div class="sim-node-text">' + esc(n.text) + '</div>'
    if (n.clock) {
      html += '<div class="sim-clock"><div class="sim-ring"><svg viewBox="0 0 90 90"><circle class="bg" cx="45" cy="45" r="38"/>' +
        '<circle class="fg" id="simRingFg" cx="45" cy="45" r="38" stroke-dasharray="238.8" stroke-dashoffset="238.8"/></svg>' +
        '<div class="sim-ring-num"><span id="simDay">0</span><small>DAYS</small></div></div>' +
        '<div class="sim-clock-txt">Deadline: <b>14 days</b><br/>Not solved by then →<br/>report to Captain / LT</div></div>'
    }
    html += '<div id="simAction"></div>'
    card.innerHTML = html
    card.classList.remove('enter'); void card.offsetWidth; card.classList.add('enter')

    typeLog(n.log || [], () => {
      if (n.clock) runClock(() => showChoices(n))
      else if (n.choices) showChoices(n)
      else if (n.end) showEnd(id)
      else autoNext(n)
    })
  }

  function runClock (done) {
    const fg = $('simRingFg'), day = $('simDay')
    let d = 0
    const step = () => {
      d++
      if (day) day.textContent = d
      if (fg) { fg.style.strokeDashoffset = String(238.8 * (1 - d / 14)); if (d >= 12) fg.classList.add('late') }
      if (d < 14) later(step, 150)
      else later(done, 350)
    }
    later(step, 300)
  }

  function showChoices (n) {
    const box = $('simAction')
    box.innerHTML = '<div class="sim-q">' + esc(n.q) + '</div><div class="sim-choices">' +
      n.choices.map((c, i) => '<button class="sim-choice" type="button" data-i="' + i + '">' + esc(c.label) + (c.hint ? '<small>' + esc(c.hint) + '</small>' : '') + '</button>').join('') +
      '</div>'
    box.querySelectorAll('.sim-choice').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (btn.disabled) return
        const c = n.choices[Number(btn.dataset.i)]
        // ripple
        const r = btn.getBoundingClientRect()
        const rip = document.createElement('span')
        rip.className = 'rip'
        const size = Math.max(r.width, r.height)
        rip.style.width = rip.style.height = size + 'px'
        rip.style.left = (e.clientX - r.left - size / 2) + 'px'
        rip.style.top = (e.clientY - r.top - size / 2) + 'px'
        btn.appendChild(rip)
        box.querySelectorAll('.sim-choice').forEach((b) => { b.disabled = true; b.classList.add(b === btn ? 'picked' : 'dropped') })
        logChoice(c.label)
        later(() => showNode(c.to, btn), 380)
      })
    })
  }

  function logChoice (label) {
    const host = $('simLog')
    const div = document.createElement('div')
    div.className = 'sim-line sys'
    div.innerHTML = '<span class="t">' + simClock() + '</span><span class="who">DECISION:</span> ' + esc(label)
    host.appendChild(div)
    host.scrollTop = host.scrollHeight
  }

  function autoNext (n) {
    const box = $('simAction')
    box.innerHTML = '<div class="sim-auto run" style="--dur:1.9s"><i></i></div>' +
      '<div class="sim-next"><button class="pc-btn pc-btn-ghost pc-btn-sm" type="button" id="simSkip">Continue ›</button></div>'
    let gone = false
    const go = (from) => { if (gone) return; gone = true; showNode(n.next, from) }
    $('simSkip').addEventListener('click', function () { go(this) })
    later(() => go($('simSkip')), 1900)
  }

  function showEnd (id) {
    const n = NODES[id]
    const isNew = !sim.found.has(id)
    sim.found.add(id)
    $('simOutcomes').textContent = 'Outcomes found: ' + sim.found.size + ' / ' + ENDINGS.length
    const st = $('simStamp')
    st.className = 'sim-stamp' + (n.stampCls ? ' ' + n.stampCls : '')
    st.textContent = n.stamp
    st.hidden = false
    const all = sim.found.size === ENDINGS.length
    $('simAction').innerHTML =
      '<div class="sim-found">' + ENDINGS.map((e) => '<span class="' + (sim.found.has(e) ? 'got' : '') + '">' + esc(sim.found.has(e) ? NODES[e].short : '???') + '</span>').join('') + '</div>' +
      (all ? '<div class="sim-q" style="color:var(--green);">All five outcomes found — you know the PIC duty flow.</div>' : isNew ? '<div class="sim-q">New outcome discovered!</div>' : '') +
      '<div class="sim-end-actions"><button class="pc-btn pc-btn-primary pc-btn-sm" type="button" id="simAgain">↻ Try another path</button></div>'
    $('simAgain').addEventListener('click', simStart)
  }

  function simStart () {
    simClearTimers()
    sim.run++
    sim.path = []
    sim.step = 0
    $('simLog').innerHTML = ''
    $('simStamp').hidden = true
    $('simToken').style.opacity = '0'
    showNode('call', null)
  }

  /** Start the simulator only when it scrolls into view */
  function simInit () {
    $('simRestart').addEventListener('click', simStart)
    const el = $('sim')
    if (!('IntersectionObserver' in window)) { simStart(); return }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); simStart() }
    }, { threshold: 0.25 })
    io.observe(el)
  }

  // ══════════════ EVENTS ══════════════
  function bind () {
    $('logoutBtn').addEventListener('click', function () { this.disabled = true; PortalAuth.logout() })

    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-register]')) openRegister()
    })

    document.querySelectorAll('.pc-modal').forEach((m) => {
      m.addEventListener('click', (e) => {
        if (e.target === m || e.target.closest('[data-close]')) closeModal(m.id)
      })
    })
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') document.querySelectorAll('.pc-modal.open').forEach((m) => closeModal(m.id))
    })

    $('pcTabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-view]')
      if (!b) return
      document.querySelectorAll('.pc-tab').forEach((t) => {
        const on = t === b
        t.classList.toggle('active', on)
        t.setAttribute('aria-selected', on ? 'true' : 'false')
      })
      $('viewProgramme').hidden = b.dataset.view !== 'programme'
      $('viewAdmin').hidden = b.dataset.view !== 'admin'
    })

    $('pcFilters').addEventListener('click', (e) => {
      const b = e.target.closest('[data-filter]')
      if (!b) return
      state.admin.filter = b.dataset.filter
      renderAdmin()
    })
    $('pcSearch').addEventListener('input', function () { state.admin.search = this.value; renderAdmin() })
    $('pcRefresh').addEventListener('click', function () {
      withLoading(this, 'Loading…', () => loadAdmin(false).catch((e) => toast(e.message, 'error')))
    })

    $('pcRows').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]')
      if (!b || b.disabled || state.busy) return
      const r = rowById(b.dataset.id)
      if (!r) return
      if (b.dataset.act === 'view') openDetails(r)
      else if (b.dataset.act === 'approve') openApprove(r)
      else if (b.dataset.act === 'reject') openReject(r)
    })

    $('appConfirm').addEventListener('click', () => decide('approve'))
    $('rejConfirm').addEventListener('click', () => decide('reject'))
    $('rejReason').addEventListener('input', function () { $('rejCount').textContent = this.value.length })
  }

  bind()
  simInit()

  PortalAuth.init({
    badgeEls: [],
    nameEls: ['badgeDisplay'],
    clockEl: 'liveClock',
    onReady: function () { loadMe() },
  })
})()
