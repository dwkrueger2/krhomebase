'use client'
// file: apps/web/features/contacts/components/useClientNumberCheck.client.ts
/**
 * The client number beside **Is Client**, for the contact editor and its create mode (web patch 669; the requester,
 * Dec 6, 2026: "the New Client -> Is Client > Number is not auto populating with the next number. We had a check there
 * before that checked for valid number and auto populated with the next available number").
 *
 *  - **The next number:** a client with no number, and no saved number, gets the next free one
 *    (`GET /v1/clients/next-number`), written into the draft only while the box is still empty.
 *  - **The check:** a number that differs from the saved one is looked up 250 ms after typing stops
 *    (`GET /v1/clients?clientNumber=`): available, assigned to someone else, or not a positive whole number.
 *  - **Before saving:** `clientNumberProblem` names what stops the save.
 *
 * Moved here from `ContactEditDialog` so the editor and its create mode share one rule (it was the edit dialog's own).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { lookupClientNumber, suggestClientNumber } from '../contactEdits.client'
import type { ClientNumberAvailability } from './ContactEditParts.client'

/** What the check said, for the number it checked. */
export type ClientNumberAvailabilityState = {
  state: ClientNumberAvailability
  number?: string
  assignedTo?: string | null
}

/** A positive whole number with at least three digits, for lookups (moved from `ContactEditDialog`, unchanged). */
export function normalizeClientNumberForLookup(value: string): string | null {
  const digits = value.trim()
  if (!/^\d+$/.test(digits)) return null
  const significant = digits.replace(/^0+/, '')
  if (!significant) return null
  return significant.padStart(3, '0')
}

/**
 * What stops a save because of the client number, or null (the edit dialog's sentences, unchanged).
 *
 * @param isClient - The Is Client box.
 * @param rawClientNumber - The number as typed.
 * @param availability - What the check said.
 */
export function clientNumberProblem(isClient: boolean, rawClientNumber: string, availability: ClientNumberAvailabilityState): string | null {
  if (!isClient) return null
  const raw = rawClientNumber.trim()
  const normalized = raw ? normalizeClientNumberForLookup(raw) : null
  if (raw && !normalized) return 'Client Number must be a positive whole number.'
  if (availability.state === 'checking') return 'Checking client number availability. Try again in a moment.'
  if (availability.state === 'assigned' && availability.number === normalized) return `Client Number ${normalized} is already assigned to ${availability.assignedTo ?? 'another contact'}.`
  return null
}

export interface ClientNumberCheckOptions {
  /** The editor is open. */
  open: boolean
  /** The contact is loaded (an existing one) or new: nothing is suggested or checked before. */
  ready: boolean
  isClient: boolean
  /** The number in the draft. */
  clientNumber: string | null | undefined
  /** The saved number (none for a new contact). */
  savedClientNumber: string | null | undefined
  /** The contact's own client account, which may keep its number (none for a new contact). */
  clientId: string | null | undefined
  /** Writes a suggested number into the draft (only while its box is still empty). */
  onSuggested: (clientNumber: string) => void
}

/** See the file comment. */
export function useClientNumberCheck({ clientId, clientNumber, isClient, onSuggested, open, ready, savedClientNumber }: ClientNumberCheckOptions) {
  const [availability, setAvailability] = useState<ClientNumberAvailabilityState>({ state: 'idle' })
  const [suggestionLoading, setSuggestionLoading] = useState(false)
  const requestRef = useRef(0)
  const suggestedRef = useRef(onSuggested)
  useEffect(() => {
    suggestedRef.current = onSuggested
  })
  const changed = (clientNumber?.trim() ?? '') !== (savedClientNumber?.trim() ?? '')

  const check = useCallback(async (): Promise<void> => {
    const rawNumber = clientNumber?.trim() ?? ''
    const normalized = normalizeClientNumberForLookup(rawNumber)
    if (!isClient || !rawNumber) return setAvailability({ state: 'idle' })
    if (!normalized) return setAvailability({ state: 'invalid', number: rawNumber })
    const sequence = requestRef.current + 1
    requestRef.current = sequence
    setAvailability({ state: 'checking', number: normalized })
    try {
      const data = await lookupClientNumber(normalized)
      if (sequence !== requestRef.current) return
      const match = data.clients[0]
      if (!match || (clientId && match.id === clientId)) setAvailability({ state: 'available', number: normalized })
      else setAvailability({ state: 'assigned', number: normalized, assignedTo: match.displayName })
    } catch {
      if (sequence === requestRef.current) setAvailability({ state: 'idle', number: normalized })
    }
  }, [clientId, clientNumber, isClient])

  // A changed client number is checked 250 ms after typing stops.
  useEffect(() => {
    if (!open || !ready || !changed || !isClient || !clientNumber?.trim()) {
      setAvailability({ state: 'idle' })
      return
    }
    const timer = window.setTimeout(() => void check(), 250)
    return () => window.clearTimeout(timer)
  }, [changed, check, clientNumber, isClient, open, ready])

  // A new client with no number gets the next free one suggested.
  useEffect(() => {
    if (!open || !ready || !isClient || clientNumber?.trim() || savedClientNumber) {
      setSuggestionLoading(false)
      return
    }
    let cancelled = false
    setSuggestionLoading(true)
    suggestClientNumber()
      .then((data) => {
        if (cancelled) return
        suggestedRef.current(data.suggestedClientNumber)
        setAvailability({ state: 'available', number: data.suggestedClientNumber })
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setSuggestionLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [clientNumber, isClient, open, ready, savedClientNumber])

  return { availability, changed, check, suggestionLoading }
}
