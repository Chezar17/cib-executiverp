// api/onboarding.js
// One-line route — all logic lives in hvc.js to keep the codebase consolidated.
//
// Also serves the LEO Public Personnel Roster (any logged-in user):
//   GET /api/onboarding?action=roster   → see api/_lib/roster.js
// (Kept here so no new serverless function is needed — Vercel limit is 12.)
import { handleOnboarding } from './hvc.js'
import { handleRoster } from './_lib/roster.js'
import { requireSession } from './_lib/session.js'
import { applyCors, handlePreflight, rejectForeignOrigin, allowMethods } from './_lib/http.js'

export default async function handler(req, res) {
  if (req.query?.action === 'roster') {
    applyCors(res, { methods: 'GET, OPTIONS', headers: 'Content-Type, x-session-token' })
    if (handlePreflight(req, res)) return
    if (rejectForeignOrigin(req, res)) return
    if (!allowMethods(req, res, ['GET'])) return
    const session = await requireSession(req, res)   // any classification
    if (!session) return
    return handleRoster(req, res)
  }
  return handleOnboarding(req, res)
}
