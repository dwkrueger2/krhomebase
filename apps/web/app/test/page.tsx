'use client'
// file: apps/web/app/test/page.tsx
/**
 * Development only (web patch 660; boundary rule 6): the `/test` page, the door to `apps/test` (its README). Under
 * `pnpm dev` it draws the test index; in a production build the import is left out and `/test` is the 404 page.
 */

import { lazy, Suspense } from 'react'
import { notFound } from 'next/navigation'

const TestIndex = process.env.NODE_ENV === 'development' ? lazy(() => import('@test/route/TestIndex.client')) : null

/**
 * Renders the test index, or the 404 page outside development.
 *
 * @returns The test index while developing.
 */
export default function TestPage() {
  if (!TestIndex) notFound()
  return (
    <Suspense fallback={null}>
      <TestIndex />
    </Suspense>
  )
}
