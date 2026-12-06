'use client'
// file: apps/test/route/useTestFavicon.client.ts
/**
 * Development only (web patch 661; the requester, Dec 6, 2026: every `/test` page shows an orange T in the browser tab,
 * so the tab says it is a test). The icon is the one the requester used before: the tool sandbox's tab icon (an orange
 * diamond with a white T, `TAB_ICON` in `apps/sandbox-api/src/hostPage.ts`), copied here because `apps/test` may not
 * import `apps/sandbox-api`. It is set from this folder, so nothing new is built into the deployed app.
 */

import { useEffect } from 'react'

/** The orange T, as a data address (Signal Orange `#e45e25`, the theme's `--kr-theme-orange`). */
export const TEST_TAB_ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="10" y="10" width="44" height="44" rx="4" transform="rotate(45 32 32)" fill="#e45e25"/><path d="M16 18h32v9H36v22h-8V27H16z" fill="#fff"/></svg>')}`

/**
 * Shows the orange T as the tab's icon while the page is drawn, and puts the app's own icon back when it goes. The
 * page's own `<link rel="icon">` elements get the T (their addresses are kept and restored), and one more link is added
 * last, which the browser prefers when the page has none of its own.
 */
export function useTestFavicon(): void {
  useEffect(() => {
    const head = document.head
    const own = Array.from(head.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'))
    const saved = own.map((link) => ({ link, href: link.getAttribute('href'), type: link.getAttribute('type') }))
    for (const link of own) {
      link.setAttribute('href', TEST_TAB_ICON)
      link.setAttribute('type', 'image/svg+xml')
    }
    const added = document.createElement('link')
    added.rel = 'icon'
    added.type = 'image/svg+xml'
    added.href = TEST_TAB_ICON
    added.dataset.krTestFavicon = 'true'
    head.appendChild(added)
    return () => {
      added.remove()
      for (const { href, link, type } of saved) {
        if (href === null) link.removeAttribute('href')
        else link.setAttribute('href', href)
        if (type === null) link.removeAttribute('type')
        else link.setAttribute('type', type)
      }
    }
  }, [])
}
