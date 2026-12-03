'use client'
// file: apps/web/features/communications/components/WorkstreamEntryLoader.client.tsx
/**
 * Opens one WorkStream entry by its WSID, from any screen (web patch 571, "Following a code"; drawn in the record panel since
 * web patch 625, in place with `inline`): reads the entry and the staff list, then shows `WorkstreamEntryDialog` with its
 * full view, Edit note, Reassign and (super admin) Delete entry, saving through this feature's calls. A screen that lists the entry shows the
 * change on its next load.
 *
 * While the entry loads nothing is drawn; a failure goes to `onFailed` with a plain sentence (the host says it).
 */

import type { WorkstreamActivity, WorkstreamAssignee } from '@krhomebase/contracts'
import { useEffect, useState } from 'react'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { withTaskChange } from '@/features/tasks/entryTasks'
import { onTaskChanged } from '@/features/tasks/taskChanges'
import { L } from '@/lib/KRUtilities'
import { deleteWorkstreamEntry, fetchWorkstreamAssignees, fetchWorkstreamEntry, updateWorkstreamEntry } from '../api.client'
import WorkstreamEntryDialog, { type WorkstreamSummaryUpdate } from './WorkstreamEntryDialog.client'

const NO_CONTACTS: readonly KRContactRecord[] = []

export interface WorkstreamEntryLoaderProps {
  wsid: string
  /** The signed-in person's role: a super admin may delete. */
  viewerRole?: string | null
  /** Drawn in place instead of as a pop-up (the record panel). */
  inline?: boolean
  /** Starts in Edit (the task card's entry text, web patch 627), and is told when that edit ends. */
  startEditing?: boolean
  onEditingEnd?: () => void
  /** Told when the entry was read or changed, with the staff list (for the panel's jumps). */
  onLoaded?: (activity: WorkstreamActivity, staff: readonly WorkstreamAssignee[]) => void
  /** Told while an edit or a comment is not saved. */
  onDirtyChange?: (dirty: boolean) => void
  onClose: () => void
  /** The entry could not be read: the sentence to show. */
  onFailed: (message: string) => void
}

/** Reads the entry, then draws its dialog. */
export default function WorkstreamEntryLoader({ inline = false, onClose, onDirtyChange, onEditingEnd, onFailed, onLoaded, startEditing = false, viewerRole = null, wsid }: WorkstreamEntryLoaderProps) {
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS
  const [activity, setActivity] = useState<WorkstreamActivity | null>(null)
  const [assignees, setAssignees] = useState<WorkstreamAssignee[]>([])

  useEffect(() => {
    let cancelled = false
    fetchWorkstreamEntry(wsid)
      .then(({ activity: entry }) => {
        if (!cancelled) setActivity(entry)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        L(`[WORKSTREAM_ENTRY_LOADER:42] entry failed wsid=${wsid}`)
        onFailed(error instanceof Error && error.message ? error.message : `WorkStream entry ${wsid} could not be read.`)
      })
    fetchWorkstreamAssignees()
      .then((data) => {
        if (!cancelled) setAssignees(data.users)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // onFailed is the host's; a new one must not read the entry again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsid])

  // A task saved anywhere in this window shows under the entry (web patch 630).
  useEffect(() => onTaskChanged((task) => setActivity((current) => (current ? withTaskChange(current, task) : current))), [])

  useEffect(() => {
    if (activity) onLoaded?.(activity, assignees)
    // Told about the record, not about the parent's new function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity, assignees])

  async function update(entryWsid: string, change: WorkstreamSummaryUpdate): Promise<void> {
    const { activity: saved, taskError } = await updateWorkstreamEntry(entryWsid, change)
    setActivity(saved)
    // At once: the caller may take this away when the edit ends (the task card's box).
    onLoaded?.(saved, assignees)
    if (taskError) throw new Error(`The entry was saved, but its task on the Tasks screen was not (${taskError}). Save it again to try once more.`)
  }

  if (!activity) return null
  return (
    <WorkstreamEntryDialog
      activity={activity}
      assigneeOptions={assignees.map((user) => ({ id: user.id, label: user.label }))}
      canDelete={viewerRole === 'super_admin'}
      clientNumber={activity.clientNumber}
      contacts={contacts}
      inline={inline}
      onClose={onClose}
      onCommentsChange={setActivity}
      onDirtyChange={onDirtyChange}
      onDelete={async (entryWsid) => {
        await deleteWorkstreamEntry(entryWsid)
      }}
      onEditingEnd={onEditingEnd}
      onReassigned={setActivity}
      showClose={!inline}
      onUpdate={update}
      startEditing={startEditing}
    />
  )
}
