'use client'
// file: apps/web/app/test/ai-entry-links/page.tsx
/**
 * Development only (boundary rule 6; the requester, Dec 11, 2026: "Maybe build a prototype on the test route to give me
 * a mock-up of what that would look like"): the page `/test/ai-entry-links`, a door to `apps/test` (its README) like
 * `app/test/page.tsx`. Under `pnpm dev` it draws one AI WorkStream entry with its links shown four ways (plan
 * `docs/25_AI_Entry_Chips_And_Links_Plan.md`, section 10); in a production build the import is left out and the address
 * is the 404 page.
 */

import { lazy, Suspense } from 'react'
import { notFound } from 'next/navigation'

const AiEntryLinksMockupPage = process.env.NODE_ENV === 'development' ? lazy(() => import('@test/ai-entry-links/AiEntryLinksMockupPage.client')) : null

/**
 * Renders the AI entry links mockup, or the 404 page outside development.
 *
 * @returns The test page while developing.
 */
export default function TestAiEntryLinksPage() {
  if (!AiEntryLinksMockupPage) notFound()
  return (
    <Suspense fallback={null}>
      <AiEntryLinksMockupPage />
    </Suspense>
  )
}
