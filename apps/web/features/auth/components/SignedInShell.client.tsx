'use client'
// file: apps/web/features/auth/components/SignedInShell.client.tsx
/**
 * The application frame for a signed-in person, with the log-out button wired.
 *
 * `app/page.tsx` is a server page and cannot hand a function to a client component, so this small wrapper
 * (a client component) supplies `onLogout`. Pressing the log-out button asks the API to close the session and
 * clear the cookie, then goes to the login page. If the API cannot be reached the person still leaves this
 * page, and the cookie ends on its own when the session expires.
 *
 * It also supplies `onIdleLogout` (Settings plan, stage 2): when the person has been idle for their auto logout time,
 * the same sign-out runs and the login page shows the `idle_timeout` notice.
 *
 * Both are forced leaves (`components/shell/forcedLeave.ts`, web patch 566): no "Leave site?" warning stops them. The
 * Log out button asks "Leave without saving?" first when something holds unsaved work (`useConfirmedLogout` in the
 * frame), so by the time `onLogout` runs the person has chosen to leave.
 *
 * Web patch 706 (Dec 13, 2026, the requester: clicking an open client in the left menu "will bring us to the client's
 * WorkStream tab"): it supplies `onOpenItemPressed`, because the shell knows no feature. A contact with no client
 * account has no WorkStream and stays on its Detail tab (`ContactDetailWorkspace`); a Billing item still opens Billing.
 *
 * @param props - The same props `ApplicationShell` takes, minus `onLogout`.
 */

import ApplicationShell, { type ApplicationShellProps } from '@/components/shell/ApplicationShell.client'
import { forcedLeave } from '@/components/shell/forcedLeave'
import { logout } from '@/features/auth/api.client'
import { requestContactView } from '@/features/contacts/contactViewRequests'

export default function SignedInShell(props: Omit<ApplicationShellProps, 'onLogout' | 'onOpenItemPressed'>) {
  return (
    <ApplicationShell
      {...props}
      onLogout={() => {
        void forcedLeave.signOutAndLeave(logout, '/login', 'logout')
      }}
      onOpenItemPressed={(item) => {
        if (item.parentId === 'contacts') requestContactView({ contactId: item.itemId, tab: 'workstream', matterId: null })
      }}
      // Idle logout (Settings plan, decision 3): the same sign-out, then the login page says why.
      onIdleLogout={() => {
        void forcedLeave.signOutAndLeave(logout, '/login?auth_error=idle_timeout', 'idle_timeout')
      }}
    />
  )
}
