'use client'
// file: apps/web/app/test/user-settings/page.tsx
/**
 * Development only (boundary rule 6; the requester, Dec 8, 2026: "Propose a mockup design and put it on the test
 * route"): the page `/test/user-settings`, a door to `apps/test` (its README) like `app/test/page.tsx`. Under
 * `pnpm dev` it draws the User Settings mockup (`apps/test/user-settings`: the Preferences section nav, the new Task
 * defaults section and Time Card on the Employee File contact card; nothing saves); in a production build the import is
 * left out and the address is the 404 page.
 */

import { lazy, Suspense } from 'react'
import { notFound } from 'next/navigation'

const UserSettingsMockupPage = process.env.NODE_ENV === 'development' ? lazy(() => import('@test/user-settings/UserSettingsMockupPage.client')) : null

/**
 * Renders the User Settings mockup, or the 404 page outside development.
 *
 * @returns The test page while developing.
 */
export default function TestUserSettingsPage() {
  if (!UserSettingsMockupPage) notFound()
  return (
    <Suspense fallback={null}>
      <UserSettingsMockupPage />
    </Suspense>
  )
}
