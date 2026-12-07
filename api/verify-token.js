// ============================================================
//  CIB — Token Verification  (api/verify-token.js)
//
//  Every protected page calls this on load.
//  If the token is missing, fake, or expired → 401.
//  The page then redirects to login.
//
//  This is the fix for the #1 critical vulnerability:
//  "Any user can set cib_auth=true in DevTools"
// ============================================================

import {
  allowMethods,
  applyCors,
  handlePreflight,
  rejectForeignOrigin,
} from './_lib/http.js'
import { getSupabase } from './_lib/supabase.js'
import { touchSession } from './_lib/session.js'
import { accessFor, linksFor, loadRules } from './_lib/access.js'

export default async function handler(req, res) {

  applyCors(res, {
    methods: 'GET, OPTIONS',
    headers: 'Content-Type, x-session-token',
  })
  // Never cache auth responses — a stale 304 causes the gate to hang
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
  res.setHeader('Pragma', 'no-cache')
  if (handlePreflight(req, res)) return
  if (rejectForeignOrigin(req, res)) return
  if (!allowMethods(req, res, ['GET'])) return

  // ── Get token from request header ──────────────────────────
  const token = req.headers['x-session-token']

  if (!token) {
    return res.status(401).json({ error: 'No token provided' })
  }

  try {
    const supabase = getSupabase()

    // Look up the token in the sessions table
    const { data: session, error } = await supabase
      .from('sessions')
      .select('badge, expires_at')
      .eq('token', token)
      .single()

    if (error || !session) {
      return res.status(401).json({ error: 'Invalid session' })
    }

    // Check if it has expired
    if (new Date(session.expires_at) < new Date()) {
      // Clean up the expired row
      await supabase.from('sessions').delete().eq('token', token)
      return res.status(401).json({ error: 'Session expired' })
    }

    // Fetch GIU fields + classification from users table
    // (select('*') so this keeps working before/after new columns are added)
    const { data: user } = await supabase
      .from('users')
      .select('*')
      .eq('badge', session.badge)
      .single()

    // Deactivated account → end every session of that user
    if (user && user.is_active === false) {
      await supabase.from('sessions').delete().eq('badge', session.badge)
      return res.status(401).json({ error: 'Account deactivated' })
    }

    // Still active → keep the login alive for another 2 hours
    const expiresAt = await touchSession(supabase, token, session.expires_at)
    const access = accessFor(user || {}, await loadRules(supabase))

    // ✅ Token is valid — return badge + GIU access fields + classification
    return res.status(200).json({
      success:        true,
      badge:          session.badge,
      is_giu:         user?.is_giu         || false,
      callsign:       user?.callsign        || null,
      classification: user?.classification  || null,
      super_admin:    user?.super_admin === true,
      cib:            user?.CIB === true,
      is_mi:          user?.is_mi === true,
      // What this user may open (rules in api/_lib/access.js, editable on User Management)
      access:         access,
      // Google document links — only the ones this user is allowed to see
      links:          linksFor(access),
      expiresAt:      expiresAt.getTime(),
    })

  } catch (err) {
    console.error('Verify token error:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}
