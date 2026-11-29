import { getSupabase } from './supabase.js'
import { SESSION_MINS, SESSION_EXTEND_WHEN_LEFT_MINS } from './config.js'
import { ACCESS_DENIED_MSG, BUDGET_DENIED_MSG, accessFor } from './access.js'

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

  return {
    badge: session.badge,
    name: user?.name || null,
    classification: user?.classification || null,
    cib: user?.CIB === true,
    isGiu: user?.is_giu === true,
    superAdmin: user?.super_admin === true,
    access: accessFor(user || {}),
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
 * Logged in AND allowed into the portal sections
 * (CIB member, or Secret / Top Secret). See api/_lib/access.js.
 */
export async function requirePortalSession(req, res) {
  const session = await requireSession(req, res)
  if (!session) return null
  if (!session.access.portal) {
    res.status(403).json({ error: ACCESS_DENIED_MSG, code: 'NO_PORTAL_ACCESS' })
    return null
  }
  return session
}

/** Logged in AND Secret / Top Secret (Budget Ledger). */
export async function requireBudgetSession(req, res) {
  const session = await requireSession(req, res)
  if (!session) return null
  if (!session.access.budget) {
    res.status(403).json({ error: BUDGET_DENIED_MSG, code: 'NO_BUDGET_ACCESS' })
    return null
  }
  return session
}
