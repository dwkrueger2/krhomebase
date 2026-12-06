'use client'
// file: apps/web/features/contacts/useNewContactSave.client.ts
/**
 * Saves one New contact form (web patch 657; moved out of `WorkstreamNewContact`, which saved it alone before, so the
 * contact editor's "people in the text" saves the same way).
 *
 *  - Checks the form first (`newContactProblem`, `newContactDraft.ts` since web patch 667); a lead goes to `POST /v1/leads`, anything else to `POST /v1/contacts`
 *    (`createClient` only for the Client type).
 *  - The saved contact is read back into the browser's list; a failure there only delays it until the next refresh.
 *  - A duplicate the API found that the browser's list did not have is read and kept in `apiMatches`; nothing is saved
 *    and the caller shows it with the other matches.
 */

import { useRef, useState } from 'react'
import type { ContactCreateData, LeadSavedData } from '@krhomebase/contracts'
import { L } from '@/lib/KRUtilities'
import { createLead, LeadsApiError } from '@/features/leads/api.client'
import { useOptionalDataStore } from './DataStoreProvider.client'
import { ContactApiError, createContact, fetchContactDetail } from './contactEdits.client'
import { refusedDuplicates, refusedDuplicateWords, withoutPrivateNumbers } from './duplicateMatches.client'
import { newContactBody, newContactProblem, newLeadBody } from './newContactDraft'
import type { NewContactForm, PossibleDuplicate } from './newContactForm'
import type { KRContactRecord } from './types'

/** What a save made: a lead, or a contact (with its client account when it is a client). */
export type NewContactSaved = { kind: 'lead'; lead: LeadSavedData['lead']; contact: KRContactRecord | null } | { kind: 'contact'; saved: ContactCreateData; contact: KRContactRecord | null }

const NO_MATCHES: readonly PossibleDuplicate[] = []

/**
 * See the file comment.
 *
 * @param area - The log area name, for example `WORKSTREAM_NEW_CONTACT`.
 */
export function useNewContactSave(area: string) {
  const store = useOptionalDataStore()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [apiMatches, setApiMatches] = useState<readonly PossibleDuplicate[]>(NO_MATCHES)
  const savingRef = useRef(false)

  /** The last refusal is out of date (the form changed). */
  const clear = (): void => {
    setError('')
    setApiMatches(NO_MATCHES)
  }

  const readBack = async (contactId: string): Promise<KRContactRecord | null> => {
    try {
      const contact = withoutPrivateNumbers(await fetchContactDetail(contactId))
      await store?.upsertContact(contact).catch(() => undefined)
      return contact
    } catch {
      L(`[${area}:52] created, not read back`)
      void store?.refresh()
      return null
    }
  }

  /**
   * Saves the form.
   *
   * @param form - The form.
   * @param exact - The exact matches shown: the person chose to create anyway, so the API is told they were seen.
   * @returns What was made, or null when it was not (the reason is in `error`).
   */
  const save = async (form: NewContactForm, exact: readonly PossibleDuplicate[]): Promise<NewContactSaved | null> => {
    if (savingRef.current) return null
    const problem = newContactProblem(form)
    if (problem) {
      setError(problem)
      return null
    }
    savingRef.current = true
    setBusy(true)
    setError('')
    const approved = exact.map((match) => match.contact.id)
    L(`[${area}:76] create type=${form.type} approved=${approved.length}`)
    try {
      if (form.type === 'lead') {
        const { lead } = await createLead(newLeadBody(form, approved))
        L(`[${area}:80] created type=lead`)
        return { kind: 'lead', lead, contact: await readBack(lead.individualId) }
      }
      const saved = await createContact(newContactBody(form, approved))
      L(`[${area}:84] created type=${form.type}`)
      return { kind: 'contact', saved, contact: await readBack(saved.contactId) }
    } catch (failure) {
      const refused = failure instanceof ContactApiError || failure instanceof LeadsApiError ? failure : null
      L(`[${area}:88] not created code=${refused?.code ?? 'NETWORK_ERROR'}`)
      const matches = await refusedDuplicates(failure, store?.contacts ?? [])
      if (matches) {
        setApiMatches(matches)
        void store?.refresh()
        setError(refusedDuplicateWords(matches.length))
      } else setError(refused ? refused.message : 'KR Homebase could not be reached. Check the connection and try again.')
      return null
    } finally {
      savingRef.current = false
      setBusy(false)
    }
  }

  return { apiMatches, busy, clear, error, save, setError, savingRef }
}
