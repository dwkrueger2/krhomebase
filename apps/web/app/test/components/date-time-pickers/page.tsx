'use client'
// file: apps/web/app/test/components/date-time-pickers/page.tsx
/**
 * Development only (web patch 661; boundary rule 6; the requester, Dec 6, 2026): the page
 * `/test/components/date-time-pickers`, a door to `apps/test` (its README) like `app/test/page.tsx`. Under `pnpm dev`
 * it draws the date and time picker family (`components/ui/date-time`, used on the screens since plan stages D4 to D6);
 * in a production build the import is left out and the address is the 404 page.
 */

import { lazy, Suspense } from 'react'
import { notFound } from 'next/navigation'

const DateTimePickersPage = process.env.NODE_ENV === 'development' ? lazy(() => import('@test/components/date-time-pickers/DateTimePickersPage.client')) : null

/**
 * Renders the date and time picker test page, or the 404 page outside development.
 *
 * @returns The test page while developing.
 */
export default function TestDateTimePickersPage() {
  if (!DateTimePickersPage) notFound()
  return (
    <Suspense fallback={null}>
      <DateTimePickersPage />
    </Suspense>
  )
}
