// file: apps/web/features/billing/billingAddress.ts
/**
 * The address that opens one client's billing at its Time & Fees (the requester, Dec 3, 2026), for a link from outside
 * the frame, such as an outside tool's "Open in Billing" in a new tab:
 *
 *   https://krhomebase.com/?section=billing:<clientId>&billingTab=time-fees
 *
 * The frame opens the client (`ApplicationShell`, first draw); this file reads the tab. The tab is read once and then
 * taken out of the address, so it never applies to a client opened later.
 */

export const BILLING_TAB_PARAM = 'billingTab'

/** The tabs a link may open. */
const LINKED_TABS = ['billing-overview', 'time-fees', 'invoices', 'billing-plans', 'payments', 'trust'] as const

/**
 * The tab the address asks for, when it names this client.
 *
 * @param search - `window.location.search`.
 * @param clientId - The client whose billing is opening.
 * @returns A tab id, or null when the address names no tab, an unknown tab or another client.
 */
export function billingTabFromAddress(search: string, clientId: string | null): string | null {
  const params = new URLSearchParams(search)
  const tab = params.get(BILLING_TAB_PARAM)
  if (!clientId || params.get('section') !== `billing:${clientId}`) return null
  return (LINKED_TABS as readonly string[]).includes(tab ?? '') ? tab : null
}
