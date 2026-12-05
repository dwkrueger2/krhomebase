// file: apps/web/app/not-found.tsx
/**
 * The not-found route: shown for any address KR Homebase does not have, and wherever a page calls `notFound()`
 * (the print page does for an unknown document). It only places the screen from `features/not-found`.
 */

import type { Metadata } from 'next'
import NotFoundScreen from '@/features/not-found/components/NotFoundScreen.client'

export const metadata: Metadata = {
  title: 'Page not found · KR Homebase',
}

/**
 * Renders the standalone 404 page.
 *
 * @returns The not-found screen.
 */
export default function NotFound() {
  return <NotFoundScreen />
}
