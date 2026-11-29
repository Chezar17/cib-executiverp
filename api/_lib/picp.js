// ============================================================
//  CIB — Patrol Investigator Certification Programme (PICP)
//  Served through api/onboarding.js (no new serverless function):
//
//    GET  /api/onboarding?action=picp-me       → my profile, my latest registration, my certificate
//    POST /api/onboarding?action=picp-register → register { agree: true }
//    GET  /api/onboarding?action=picp-list     → all registrations   [super admin]
//    POST /api/onboarding?action=picp-review   → { id, decision: 'approve'|'reject', reason } [super admin]
//    POST /api/onboarding?action=picp-delete   → { id }  delete a registration (any status) [super admin]
//         Deleting an APPROVED registration also deletes that person's TPIC number.
//         The number is never given to anyone again (the counter keeps going).
//
//  Rules:
//    - Anyone logged in can open the page.
//    - CIB members (CIB = true) can read it but cannot register.
//    - One pending registration at a time; after a rejection you may register again.
//    - Approved → a number TPIC-0001… (picp_certificates, locked in the database —
//      only the super admin Delete on the PICP page can remove it).
//    - Approve / reject sends a notification to the bell 🔔 and is recorded in
//      User Management → Activity History.
//  Database: docs/sql/picp.sql
// ============================================================

import { getRosterData } from './roster.js'

const REG = 'picp_registrations'
const CERT = 'picp_certificates'
const PICP_LINK = '/picp/picp.html'
const MAX_REASON = 1000
const MIN_REASON = 5

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')

class InputError extends Error {}

function tableMissing(error) {
  const m = String(error?.message || '') + ' ' + String(error?.code || '')
  return /picp_|relation .* does not exist|42P01|PGRST205|schema cache/i.test(m)
}
function sqlHint(res) {
  return res.status(500).json({ error: 'PICP is not set up yet. Run docs/sql/picp.sql in the Supabase SQL Editor.' })
}

async function loadUser(supabase, badge) {
  const { data } = await supabase.from('users').select('*').eq('badge', badge).maybeSingle()
  return data
}

/** Find this person on the LEO Public Personnel Roster (by name). Never fails the request. */
async function rosterMatch(name) {
  try {
    const roster = await getRosterData()
    const key = norm(name)
    if (!key) return null
    const p = (roster.personnel || []).find((x) => norm(x.name) === key)
    if (!p) return null
    return {
      department: p.dept, badge_no: p.badge, rank: p.rank, position: p.group,
      batch: p.batch, division: p.division, assignment: p.assignment,
      callsign: p.callsign, status: p.status,
    }
  } catch (_) {
    return null
  }
}

function profileOf(user, roster) {
  return {
    name: user.name || user.badge,
    badge: user.badge,
    rank: user.rank || null,
    division: user.division || null,
    callsign: user.callsign || null,
    classification: user.classification || null,
    cib: user.CIB === true,
    roster: roster || null,
  }
}

async function latestRegistration(supabase, badge) {
  const { data, error } = await supabase
    .from(REG)
    .select('id,badge,status,profile,cert_number,reject_reason,reviewed_by,reviewed_at,created_at')
    .eq('badge', badge)
    .order('created_at', { ascending: false })
    .limit(1)
  if (error) throw error
  return (data && data[0]) || null
}

async function certificateOf(supabase, badge) {
  const { data, error } = await supabase.from(CERT).select('cert_number,issued_at').eq('badge', badge).maybeSingle()
  if (error) throw error
  return data || null
}

/** Bell notification (cb_notifications). Never blocks the decision itself. */
async function notify(supabase, badge, text, actorName) {
  try {
    const now = new Date().toISOString()
    const { error } = await supabase.from('cb_notifications').insert({
      recipient_badge: badge, case_id: null, case_no: null, case_title: 'PICP — Patrol Investigator Certification',
      kind: 'picp', count: 1, lines: [{ text, at: now }], actor_name: actorName || 'CIB Command',
      is_read: false, created_at: now, updated_at: now,
    })
    if (error) console.warn('[picp] notification failed:', error.message)
  } catch (e) {
    console.warn('[picp] notification failed:', e?.message || e)
  }
}

async function logActivity(supabase, actor, action, target, details) {
  try {
    await supabase.from('user_activity_log').insert([{
      actor_badge: actor.badge, actor_name: actor.name || null, action,
      target_badge: target.badge || null, target_name: target.name || null, details: details || {},
    }])
  } catch (_) { /* log problems never block the decision */ }
}

// ── Routes ────────────────────────────────────────────────────

async function getMe(supabase, session, res) {
  const user = await loadUser(supabase, session.badge)
  if (!user) return res.status(401).json({ error: 'Unauthorized' })
  const [registration, certificate, roster] = await Promise.all([
    latestRegistration(supabase, user.badge),
    certificateOf(supabase, user.badge),
    rosterMatch(user.name),
  ])
  const isCib = user.CIB === true
  const pending = registration && registration.status === 'pending'
  return res.status(200).json({
    profile: profileOf(user, roster),
    registration,
    certificate,
    canRegister: !isCib && !pending && !certificate,
    whyNot: isCib ? 'cib' : certificate ? 'certified' : pending ? 'pending' : null,
    superAdmin: user.super_admin === true,
  })
}

async function register(supabase, session, body, res) {
  if (body.agree !== true) throw new InputError('You must agree to the terms and conditions.')
  const user = await loadUser(supabase, session.badge)
  if (!user || user.is_active === false) return res.status(401).json({ error: 'Unauthorized' })
  if (user.CIB === true) return res.status(403).json({ error: 'CIB members do not need to register for PICP.' })

  const [registration, certificate] = await Promise.all([
    latestRegistration(supabase, user.badge),
    certificateOf(supabase, user.badge),
  ])
  if (certificate) return res.status(409).json({ error: `You already hold certificate ${certificate.cert_number}.` })
  if (registration && registration.status === 'pending') return res.status(409).json({ error: 'Your registration is already being reviewed.' })

  const profile = profileOf(user, await rosterMatch(user.name))
  const { data, error } = await supabase
    .from(REG)
    .insert([{ badge: user.badge, status: 'pending', profile, agreed_terms: true }])
    .select('id,badge,status,profile,cert_number,reject_reason,reviewed_by,reviewed_at,created_at')
    .single()
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Your registration is already being reviewed.' })
    throw error
  }
  return res.status(201).json({ registration: data })
}

async function requireSuperAdmin(supabase, session, res) {
  const user = await loadUser(supabase, session.badge)
  if (!user || user.is_active === false) { res.status(401).json({ error: 'Unauthorized' }); return null }
  if (user.super_admin !== true) { res.status(403).json({ error: 'Super admin access required.' }); return null }
  return user
}

async function list(supabase, session, res) {
  const admin = await requireSuperAdmin(supabase, session, res)
  if (!admin) return
  const { data, error } = await supabase
    .from(REG)
    .select('id,badge,status,profile,cert_number,reject_reason,reviewed_by,reviewed_at,created_at')
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) throw error
  const counts = { pending: 0, approved: 0, rejected: 0 }
  for (const r of data || []) counts[r.status] = (counts[r.status] || 0) + 1
  return res.status(200).json({ registrations: data || [], counts })
}

async function review(supabase, session, body, res) {
  const admin = await requireSuperAdmin(supabase, session, res)
  if (!admin) return
  const id = Number(body.id)
  if (!Number.isInteger(id) || id <= 0) throw new InputError('Invalid registration id.')
  const decision = body.decision
  if (decision !== 'approve' && decision !== 'reject') throw new InputError('Decision must be approve or reject.')

  const { data: reg, error: findErr } = await supabase.from(REG).select('*').eq('id', id).maybeSingle()
  if (findErr) throw findErr
  if (!reg) return res.status(404).json({ error: 'Registration not found.' })
  if (reg.status !== 'pending') return res.status(409).json({ error: `This registration was already ${reg.status}.` })

  const now = new Date().toISOString()
  const who = { badge: reg.badge, name: reg.profile?.name || reg.badge }

  if (decision === 'reject') {
    const reason = typeof body.reason === 'string' ? body.reason.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : ''
    if (reason.length < MIN_REASON) throw new InputError(`Please write a reason (at least ${MIN_REASON} characters).`)
    if (reason.length > MAX_REASON) throw new InputError(`Reason is too long (max ${MAX_REASON} characters).`)
    const { data, error } = await supabase
      .from(REG)
      .update({ status: 'rejected', reject_reason: reason, reviewed_by: admin.badge, reviewed_at: now })
      .eq('id', id).eq('status', 'pending')
      .select('*').maybeSingle()
    if (error) throw error
    if (!data) return res.status(409).json({ error: 'This registration was just reviewed by someone else.' })
    await notify(supabase, reg.badge, 'Your PICP registration was not approved. Open the PICP page to see the reason — you can register again.', admin.name)
    await logActivity(supabase, admin, 'picp_reject', who, { reason })
    return res.status(200).json({ registration: data })
  }

  // approve → permanent certificate number (database function keeps numbering safe)
  const { data: certNo, error: certErr } = await supabase.rpc('picp_issue_certificate', { p_badge: reg.badge, p_issued_by: admin.badge })
  if (certErr || !certNo) {
    console.error('picp_issue_certificate error:', certErr)
    return res.status(500).json({ error: 'Could not issue the certificate number. Has docs/sql/picp.sql been run?' })
  }
  const { data, error } = await supabase
    .from(REG)
    .update({ status: 'approved', cert_number: certNo, reviewed_by: admin.badge, reviewed_at: now })
    .eq('id', id).eq('status', 'pending')
    .select('*').maybeSingle()
  if (error) throw error
  if (!data) return res.status(409).json({ error: 'This registration was just reviewed by someone else.' })
  await notify(supabase, reg.badge, `Your PICP registration was approved — temporary certificate ${certNo}. Contact CIB Command for next steps.`, admin.name)
  await logActivity(supabase, admin, 'picp_approve', who, { cert_number: certNo })
  return res.status(200).json({ registration: data })
}

async function remove(supabase, session, body, res) {
  const admin = await requireSuperAdmin(supabase, session, res)
  if (!admin) return
  const id = Number(body.id)
  if (!Number.isInteger(id) || id <= 0) throw new InputError('Invalid registration id.')

  const { data: reg, error: findErr } = await supabase.from(REG).select('*').eq('id', id).maybeSingle()
  if (findErr) throw findErr
  if (!reg) return res.status(404).json({ error: 'This registration was already deleted.' })

  // Approved → remove the certificate number first, so a half-finished delete
  // never leaves someone "certified" without a registration behind it.
  let removedCert = null
  if (reg.status === 'approved') {
    const { data: certNo, error: certErr } = await supabase.rpc('picp_delete_certificate', { p_badge: reg.badge })
    if (certErr) {
      console.error('picp_delete_certificate error:', certErr)
      return res.status(500).json({ error: 'Could not delete the certificate number. Has docs/sql/picp-delete.sql been run?' })
    }
    removedCert = certNo || reg.cert_number || null
  }

  const { error } = await supabase.from(REG).delete().eq('id', id)
  if (error) throw error

  await logActivity(supabase, admin, 'picp_delete', { badge: reg.badge, name: reg.profile?.name || reg.badge },
    { status: reg.status, cert_number: removedCert || undefined })
  return res.status(200).json({ deleted: id, status: reg.status, cert_number: removedCert })
}

/** Entry point (called from api/onboarding.js after the login check). */
export async function handlePicp(req, res, supabase, session, action) {
  res.setHeader('Cache-Control', 'no-store')
  const READ = { 'picp-me': 1, 'picp-list': 1 }
  const WRITE = { 'picp-register': 1, 'picp-review': 1, 'picp-delete': 1 }
  if (!READ[action] && !WRITE[action]) return res.status(404).json({ error: 'Not found' })
  if (READ[action] && req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  if (WRITE[action] && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const body = req.body && typeof req.body === 'object' ? req.body : {}
  try {
    if (action === 'picp-me') return await getMe(supabase, session, res)
    if (action === 'picp-register') return await register(supabase, session, body, res)
    if (action === 'picp-list') return await list(supabase, session, res)
    if (action === 'picp-review') return await review(supabase, session, body, res)
    if (action === 'picp-delete') return await remove(supabase, session, body, res)
  } catch (err) {
    if (err instanceof InputError) return res.status(400).json({ error: err.message })
    if (tableMissing(err)) return sqlHint(res)
    console.error('PICP error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
