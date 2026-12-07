'use client'
// file: apps/web/features/contacts/components/ClientReleaseSection.client.tsx
/**
 * The Danger Zone's "Client account" section (FB-0028, web patch 600; the requester, Nov 30, 2026): a client account
 * made by mistake is released, so the contact becomes a Non Client and the number can be used again. Before this, the
 * only way out was "Past Client", which kept the number and blocked deleting the contact.
 *
 * Staged, as the requester asked:
 * 1. **Check client account** reads the account's history (`clientReleasePreflight`): other matters, WorkStream,
 *    billing, tasks, documents, other parties or members, a converted lead. Nothing is written.
 * 2. **No history:** **Release client <number>** asks first (`U6ConfirmationDialog`), then removes the account and its
 *    General Matter (`releaseClientAccount`) and reloads the contact list in full, so every screen shows the change.
 * 3. **History:** each kind of record is listed with its count, so it can be moved (Reassign) or removed first and
 *    the account checked again. A forced release over history is a later stage.
 *
 * Super admin only (inside `ContactMaintenanceCard`; the API refuses anyone else). Drawn only for a contact with a
 * client account.
 */

import { useState } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { L } from '@/lib/KRUtilities'
import type { ClientReleasePreflightData } from '@krhomebase/contracts'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import { ContactApiError, clientReleasePreflight, releaseClientAccount } from '../contactEdits.client'
import type { KRContactRecord } from '../types'

const LAYOUT_STYLES = {
  section: 'gap-1.5 grid min-w-0',
  actionRow: 'gap-1.5 flex flex-wrap items-center',
  list: 'gap-[2px] grid',
  item: 'gap-[6px] flex items-baseline',
} as const

const STYLES = {
  title: 'm-0 text-[13px] font-extrabold text-(color:--kr-theme-text)',
  // Web patch 674: the body text color at weight 500, as the Danger Zone card around it.
  description: 'm-0 text-[12px] font-[500] leading-[1.4] text-(color:--kr-theme-text)',
  muted: 'm-0 text-[12px] font-[500] text-(color:--kr-theme-text)',
  count: 'min-w-[24px] text-right text-[11px] font-extrabold tabular-nums text-(color:--kr-theme-text)',
  error: 'm-0 text-[11px] text-(color:--kr-theme-danger)',
  safe: 'm-0 text-[11px] font-semibold text-(color:--kr-theme-success)',
  ghostButton: 'min-h-[26px] rounded-[2px] border border-(--kr-theme-line) bg-transparent px-2.5 py-1 text-[11px] font-extrabold text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-50',
  dangerButton: 'min-h-[26px] rounded-[2px] border border-(--kr-theme-danger) bg-transparent px-2.5 py-1 text-[11px] font-extrabold text-(color:--kr-theme-danger) disabled:cursor-not-allowed disabled:opacity-50',
} as const

/** A failure in plain words. */
function failureSentence(error: unknown): string {
  const code = error instanceof ContactApiError ? error.code : ''
  if (code === 'CONTACT_MAINTENANCE_CLIENT_NOT_FOUND') return 'This contact has no client account any more. Refresh Data to update the screen.'
  if (code === 'CONTACT_MAINTENANCE_CLIENT_RELEASE_BLOCKED' || code === 'CONTACT_MAINTENANCE_ELIGIBILITY_CHANGED') return 'Something was added to this account since the check. Check it again.'
  return 'The client account could not be checked or released. Try again.'
}

export interface ClientReleaseSectionProps {
  contact: KRContactRecord
}

/** See the file comment. */
export default function ClientReleaseSection({ contact }: ClientReleaseSectionProps) {
  const store = useOptionalDataStore()
  const [check, setCheck] = useState<ClientReleasePreflightData | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [asking, setAsking] = useState(false)
  const [released, setReleased] = useState<string | null>(null)
  if (!contact.clientId && !released) return null

  async function runCheck(): Promise<void> {
    setBusy(true)
    setError('')
    setCheck(null)
    try {
      setCheck(await clientReleasePreflight({ sourceKind: contact.kind, sourceContactId: contact.id }))
    } catch (caught) {
      L(`[CLIENT_RELEASE:64] check failed code=${caught instanceof ContactApiError ? caught.code : 'unknown'}`)
      setError(failureSentence(caught))
    } finally {
      setBusy(false)
    }
  }

  async function release(): Promise<void> {
    if (!check) return
    setBusy(true)
    setError('')
    try {
      const result = await releaseClientAccount({ sourceKind: contact.kind, sourceContactId: contact.id, confirmationPhrase: `RELEASE ${check.clientNumber}` })
      setAsking(false)
      setCheck(null)
      setReleased(result.clientNumber)
      await store?.refreshFull()
    } catch (caught) {
      L(`[CLIENT_RELEASE:81] release failed code=${caught instanceof ContactApiError ? caught.code : 'unknown'}`)
      setAsking(false)
      setError(failureSentence(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={LAYOUT_STYLES.section} data-kr-element="contact-client-release">
      <h3 className={STYLES.title}>Release client account</h3>
      <p className={STYLES.description}>
        For an account made by mistake. With no history, the account and its General Matter are removed: the contact
        becomes a Non Client and the client number can be used again. Marking a client Non Client in the editor only
        makes it a Past Client and keeps the number.
      </p>
      {released ? <p className={STYLES.safe} role="status">Client {released} was released. The contact is a Non Client and the number is free.</p> : null}
      {check ? (
        <div className={LAYOUT_STYLES.section} role="status" data-kr-element="contact-client-release-result">
          {check.releaseAllowed ? (
            <p className={STYLES.safe}>Client {check.clientNumber} has no history. It can be released.</p>
          ) : (
            <>
              <p className={STYLES.muted}>Client {check.clientNumber} has history. Move or remove these first, then check again:</p>
              <ul className={LAYOUT_STYLES.list} data-kr-element="contact-client-release-history">
                {check.history.map((item) => (
                  <li className={LAYOUT_STYLES.item} key={`${item.code}-${item.label}`}>
                    <span className={STYLES.count}>{item.count}</span>
                    <span className={STYLES.muted}>{item.label}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}
      {error ? <p className={STYLES.error} role="alert">{error}</p> : null}
      {!released ? (
        <div className={LAYOUT_STYLES.actionRow}>
          <button className={STYLES.ghostButton} data-kr-action="check-client-release" disabled={busy} onClick={() => void runCheck()} type="button">
            {busy && !asking ? 'Checking...' : 'Check client account'}
          </button>
          {check?.releaseAllowed ? (
            <button className={STYLES.dangerButton} data-kr-action="release-client-account" disabled={busy} onClick={() => setAsking(true)} type="button">
              Release client {check.clientNumber}
            </button>
          ) : null}
        </div>
      ) : null}
      <U6ConfirmationDialog
        open={asking}
        title={`Release client ${check?.clientNumber ?? ''}?`}
        description={`The client account "${check?.displayName ?? ''}" and its General Matter ${check?.clientNumber ?? ''}.0 are removed. The contact stays, as a Non Client, and number ${check?.clientNumber ?? ''} can be given to another client. This cannot be undone.`}
        confirmLabel="Release"
        cancelLabel="Keep"
        busy={busy}
        error=""
        onCancel={() => setAsking(false)}
        onConfirm={() => void release()}
      />
    </div>
  )
}
