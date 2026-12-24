'use client'
// file: apps/web/app/test/leadstream/page.tsx
/**
 * Development only (web patch 723; docs/28_Relationships_Proposal_LeadStream_Plan.md): the page `/test/leadstream`, a
 * door to `apps/test` (its README) like `app/test/page.tsx`. Under `pnpm dev` it draws LeadStream, Proposal Sent and the
 * relationships with sample data, so they can be seen before migration 183; in a production build the import is left out
 * and the address is the 404 page.
 */

import { lazy, Suspense } from 'react'
import { notFound } from 'next/navigation'

const LeadStreamPage = process.env.NODE_ENV === 'development' ? lazy(() => import('@test/leadstream/LeadStreamPage.client')) : null

/**
 * Renders the LeadStream page, or the 404 page outside development.
 *
 * @returns The test page while developing.
 */
export default function TestLeadStreamPage() {
  if (!LeadStreamPage) notFound()
  return (
    <Suspense fallback={null}>
      <LeadStreamPage />
    </Suspense>
  )
}
