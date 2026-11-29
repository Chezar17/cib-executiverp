// api/onboarding.js
// One-line route — all logic lives in hvc.js to keep the codebase consolidated.
//
// Also serves (any logged-in user; kept here so no new serverless function
// is needed — Vercel limit is 12):
//   GET  /api/onboarding?action=roster    → LEO Public Personnel Roster (api/_lib/roster.js)
//   GET/POST /api/onboarding?action=picp-* → Patrol Investigator Certification Programme (api/_lib/picp.js)
import { handleOnboarding } from './hvc.js'
import { handleRoster } from './_lib/roster.js'
import { handlePicp } from './_lib/picp.js'
import { requireSession } from './_lib/session.js'
import { getSupabase } from './_lib/supabase.js'
import { applyCors, handlePreflight, rejectForeignOrigin, allowMethods } from './_lib/http.js'

export default async function handler(req, res) {
  const action = typeof req.query?.action === 'string' ? req.query.action : ''

  if (action === 'roster') {
    applyCors(res, { methods: 'GET, OPTIONS', headers: 'Content-Type, x-session-token' })
    if (handlePreflight(req, res)) return
    if (rejectForeignOrigin(req, res)) return
    if (!allowMethods(req, res, ['GET'])) return
    const session = await requireSession(req, res)   // any classification
    if (!session) return
    return handleRoster(req, res)
  }

  if (action.startsWith('picp-')) {
    applyCors(res, { methods: 'GET, POST, OPTIONS', headers: 'Content-Type, x-session-token' })
    if (handlePreflight(req, res)) return
    if (rejectForeignOrigin(req, res)) return
    if (!allowMethods(req, res, ['GET', 'POST'])) return
    const session = await requireSession(req, res)   // any classification; super admin checked inside
    if (!session) return
    return handlePicp(req, res, getSupabase(), session, action)
  }

  return handleOnboarding(req, res)
}
