import { getSupabase } from './supabase.js'
import { SESSION_MINS, SESSION_EXTEND_WHEN_LEFT_MINS } from './config.js'
import { accessFor, loadRules, deniedMessage, levelMessage } from './access.js'

/**
 * Sliding session: while the user is active, push `expires_at` back to
 * now + SESSION_MINS. Only writes when less than SESSION_EXTEND_WHEN_LEFT_MINS is left.
 * Returns the (possibly new) expiry as a Date.
 */
export async function touchSession(supabase, token, expiresAt) {
  const current = new Date(expiresAt)
  const left = current.getTime() - Date.now()
  if (left > SESSION_EXTEND_WHEN_LEFT_MINS * 60 * 1000) return current
  const next = new Date(Date.now() + SESSION_MINS * 60 * 1000)
  try {
    await supabase.from('sessions').update({ expires_at: next.toISOString() }).eq('token', token)
    return next
  } catch (_) {
    return current
  }
}

export function getSessionToken(req) {
  return req.headers['x-session-token']
}

export async function getSessionFromToken(token) {
  if (!token) return null

  const supabase = getSupabase()
  const { data: session } = await supabase
    .from('sessions')
    .select('badge, expires_at')
    .eq('token', token)
    .single()

  if (!session || new Date(session.expires_at) < new Date()) return null

  // select('*') so this keeps working before/after new columns are added
  const { data: user } = await supabase
    .from('users')
    .select('*')
    .eq('badge', session.badge)
    .single()

  // Deactivated accounts lose access immediately
  if (user && user.is_active === false) {
    await supabase.from('sessions').delete().eq('badge', session.badge)
    return null
  }

  const expiresAt = await touchSession(supabase, token, session.expires_at)
  const rules = await loadRules(supabase)   // editable on User Management → Access Control

  return {
    badge: session.badge,
    name: user?.name || null,
    classification: user?.classification || null,
    cib: user?.CIB === true,
    mi: user?.is_mi === true,
    isGiu: user?.is_giu === true,
    superAdmin: user?.super_admin === true,
    access: accessFor(user || {}, rules),
    expiresAt: expiresAt.getTime(),
  }
}

export async function requireSession(req, res) {
  const session = await getSessionFromToken(getSessionToken(req))
  if (!session) {
    res.status(401).json({ error: 'Unauthorized' })
    return null
  }
  return session
}

/**
 * Logged in AND at least `minLevel` in a section (0 none · 1 view · 2 contribute · 3 manage).
 * Rules: api/_lib/access.js (editable on User Management → Access Control).
 */
export async function requireSection(req, res, section, minLevel = 1) {
  const session = await requireSession(req, res)
  if (!session) return null
  const lvl = session.access.sections[section] || 0
  if (lvl < minLevel) {
    res.status(403).json({
      error: lvl === 0 ? deniedMessage(section) : levelMessage(section, minLevel),
      code: 'NO_SECTION_ACCESS',
    })
    return null
  }
  session.level = lvl
  return session
}

/** Fixed rule for the GIU directive / member / map pages: CIB member, or Secret / Top Secret. */
export async function requireGiuArea(req, res) {
  const session = await requireSession(req, res)
  if (!session) return null
  if (!session.access.giuArea) {
    res.status(403).json({ error: 'Access denied. CIB members or Secret / Top Secret clearance only.' })
    return null
  }
  return session
}
