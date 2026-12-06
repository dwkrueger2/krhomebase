// file: apps/test/client-editor-dialog/personDuplicates.ts
/**
 * Which saved contacts to warn about before a person found in the pasted text is created (web patch 662; the
 * requester, Dec 6, 2026: "if the user hits save and there is a > 80% probability of match or the phone or email
 * match, then prompt the user for confirmation ... List 2-4 high probable hits").
 *
 *  - Every exact match is a warning: the same email, the same phone or the same whole name.
 *  - A similar name is a warning only above 80% (`matchEvidenceLabel` words: "82% name match"), or when its evidence is
 *    an exact email or phone.
 *  - Email and phone come first, then names; at most four, each contact once.
 *
 * Pure, so `personDuplicates.test.ts` checks it without a screen.
 */

import { duplicateReasonWords, type PossibleDuplicate } from '@/features/contacts/newContactForm'
import type { KRContactRecord } from '@/features/contacts/types'

/** One saved contact the new person may be, and why in a few words ("Same email", "86% name match"). */
export interface DuplicateWarning {
  contact: KRContactRecord
  why: string
  /** The email or the phone is the same (shown first). */
  strong: boolean
}

/** A similar name is a warning above this percentage (the requester: "> 80%"). */
export const DUPLICATE_WARNING_PERCENT = 80

/** At most this many warnings (the requester: "2-4", drawn as a 2 by 2 grid). */
export const DUPLICATE_WARNING_LIMIT = 4

/** The percentage in "82% name match"; null for other words. */
export function similarPercent(evidence: string | undefined): number | null {
  const found = /^(\d{1,3})%/.exec(evidence ?? '')
  return found ? Number(found[1]) : null
}

/** See the file comment. */
export function duplicateWarnings(exact: readonly PossibleDuplicate[], similar: readonly PossibleDuplicate[], limit = DUPLICATE_WARNING_LIMIT): DuplicateWarning[] {
  const warnings: DuplicateWarning[] = []
  const seen = new Set<string>()
  const add = (warning: DuplicateWarning): void => {
    if (seen.has(warning.contact.id)) return
    seen.add(warning.contact.id)
    warnings.push(warning)
  }
  for (const match of exact) {
    if (!match.reasons.length) continue
    add({ contact: match.contact, why: duplicateReasonWords(match.reasons), strong: match.reasons.includes('email') || match.reasons.includes('phone') })
  }
  for (const match of similar) {
    const evidence = match.evidence ?? ''
    if (/^Exact (?:email|phone)$/.test(evidence)) add({ contact: match.contact, why: evidence, strong: true })
    else if ((similarPercent(evidence) ?? 0) > DUPLICATE_WARNING_PERCENT) add({ contact: match.contact, why: evidence, strong: false })
  }
  // Email and phone first; the order found is kept inside each group.
  return [...warnings.filter((warning) => warning.strong), ...warnings.filter((warning) => !warning.strong)].slice(0, limit)
}
