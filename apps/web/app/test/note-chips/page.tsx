'use client'
// file: apps/web/app/test/note-chips/page.tsx
/**
 * Development only (boundary rule 6; the requester, Dec 8, 2026: "Go ahead an make a test mockup for me to check
 * on"): the page `/test/note-chips`, a door to `apps/test` (its README) like `app/test/page.tsx`. Under `pnpm dev` it
 * draws the probable chip as a flag beside today's chip, and the wand's hover with the model; in a production build
 * the import is left out and the address is the 404 page.
 */

import { lazy, Suspense } from 'react'
import { notFound } from 'next/navigation'

const NoteChipsMockupPage = process.env.NODE_ENV === 'development' ? lazy(() => import('@test/note-chips/NoteChipsMockupPage.client')) : null

/**
 * Renders the note chips mockup, or the 404 page outside development.
 *
 * @returns The test page while developing.
 */
export default function TestNoteChipsPage() {
  if (!NoteChipsMockupPage) notFound()
  return (
    <Suspense fallback={null}>
      <NoteChipsMockupPage />
    </Suspense>
  )
}
