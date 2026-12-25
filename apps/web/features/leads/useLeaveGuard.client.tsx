'use client'
// file: apps/web/features/leads/useLeaveGuard.client.tsx
/**
 * Asks "Leave without saving?" before the LeadStream feed is replaced (another tab, a lead opened) while an entry open in
 * place holds changes (web patch 724; the Unsaved Changes Standard). The composer never asks: its draft is kept. The feed
 * reports through `UnsavedChangesContext`, as a page of Settings does.
 */

import { useMemo, useRef, useState, type ReactNode } from 'react'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import type { UnsavedChangesReporter } from '@/components/ui/unsavedChanges.client'

export interface LeaveGuard {
  /** Given to `UnsavedChangesContext` around what may hold changes. */
  reporter: UnsavedChangesReporter
  /** Runs the move at once, or after Leave when something is not saved. */
  leave: (move: () => void) => void
  /** The question, drawn anywhere. */
  dialog: ReactNode
}

/** @returns The reporter, the guarded move and the dialog. */
export function useLeaveGuard(): LeaveGuard {
  const unsaved = useRef(new Set<string>())
  const [pending, setPending] = useState<{ move: () => void } | null>(null)
  const reporter = useMemo<UnsavedChangesReporter>(
    () => ({
      report: (key, dirty) => {
        if (dirty) unsaved.current.add(key)
        else unsaved.current.delete(key)
      },
    }),
    [],
  )
  return {
    reporter,
    leave: (move) => (unsaved.current.size ? setPending({ move }) : move()),
    dialog: (
      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description="An entry here has changes that are not saved. Leave it and discard them?"
        krId="LeadStreamLeave"
        onCancel={() => setPending(null)}
        onConfirm={() => {
          pending?.move()
          setPending(null)
        }}
        open={Boolean(pending)}
        title="Leave without saving?"
      />
    ),
  }
}
