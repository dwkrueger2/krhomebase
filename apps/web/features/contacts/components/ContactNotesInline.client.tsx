'use client'
// file: apps/web/features/contacts/components/ContactNotesInline.client.tsx
/**
 * The Detail tab's Contact notes, edited in place (web patch 696; needs API patch 130; B005, the requester, Dec 9, 2026:
 * "Allow the user to edit the notes inline without opening the full Edit Client view ... On blur, display a saving
 * spinner and save the changes to the database ... provide a temporary Revert option").
 *
 *  - **Open:** a click on the notes (not on a link in them) or the pencil opens a box with the notes. Escape puts them
 *    back and closes it without saving.
 *  - **Save:** leaving the box saves the notes alone (`saveContactNotes`, `PATCH /v1/contacts/{id}/notes`) when they
 *    differ from the saved ones, with the busy spinner beside the title. The contact's `updatedAt` goes with it, so a
 *    save by someone else since is refused and said; the box then stays open with the words typed.
 *  - **Revert:** after a save, **Revert** puts back the notes as they were before the first save of this visit. The
 *    owner (`ContactDetailWorkspace`) keeps it, so it lasts while the contact stays open (other tabs too) and goes when
 *    another contact is shown or this one is closed.
 *  - A reader (no `contacts.update`, not their own contact) sees the notes only.
 *
 * Density Contract; the card's own colors (`ContactDetailCard`).
 */

import { useState, type KeyboardEvent, type MouseEvent } from 'react'
import KRCodeText from '@/components/ui/KRCodeText.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { L } from '@/lib/KRUtilities'
import { ContactApiError, fetchContactDetail, saveContactNotes } from '../contactEdits.client'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import type { KRContactRecord } from '../types'

/** The notes as they were before the first save of this visit, for Revert. */
export interface ContactNotesRevert {
  contactId: string
  previous: string | null
}

export interface ContactNotesInlineProps {
  contact: KRContactRecord
  /** The saved notes (null: none), once read. */
  notes: string | null
  /** Whether the notes are read yet (`loading`), could not be read (`failed`) or are here (`ready`). */
  state: 'loading' | 'failed' | 'ready'
  /** True when the person may change the contact. */
  canEdit: boolean
  /** Revert for this contact, or null (none yet, or another contact's). */
  revert: ContactNotesRevert | null
  onRevertChange: (revert: ContactNotesRevert | null) => void
}

const NOTES_LOADING = 'Loading notes...'
const NOTES_FAILED = 'The notes could not be loaded. Reopen the contact to try again.'
const NOTES_NONE = 'No notes recorded for this contact.'
const NOTES_MAX = 4000

const LAYOUT_STYLES = {
  card: 'min-w-0 px-[10px] py-[7px]',
  head: 'mb-[4px] gap-[6px] flex items-center',
  grow: 'flex-1',
  iconButton: 'size-[20px] shrink-0 inline-flex items-center justify-center',
  textButton: 'h-[20px] px-[6px] inline-flex items-center',
  text: 'm-0',
  box: 'w-full min-w-0 px-[6px] py-[4px] block',
} as const

const STYLES = {
  card: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-shell-surface)',
  title: 'm-0 text-[12px] font-extrabold uppercase tracking-[0.08em] text-(color:--kr-theme-text)',
  text: 'whitespace-pre-wrap text-[12px] leading-[1.4] text-(color:--kr-theme-text-muted)',
  // The notes open on a click: the pointer says so, and a faint wash on hover.
  editableText: 'cursor-text rounded-[2px] hover:bg-(--kr-theme-card-surface)',
  box: 'rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-(--kr-theme-card-surface) text-[12px] leading-[1.4] text-(color:--kr-theme-text) outline-none resize-y',
  iconButton: 'rounded-[2px] border border-transparent bg-transparent cursor-pointer text-(color:--kr-theme-text-muted) hover:border-(--kr-theme-line) hover:text-(color:--kr-theme-brand-primary-active)',
  icon: 'size-[12px]',
  textButton: 'rounded-[2px] border border-(--kr-theme-line) bg-transparent cursor-pointer text-[11px] font-bold text-(color:--kr-theme-text) hover:border-(--kr-theme-orange) hover:text-(color:--kr-theme-orange) disabled:cursor-wait disabled:opacity-60',
  status: 'text-[11px] leading-tight text-(color:--kr-theme-text-muted)',
  error: 'mt-[3px] text-[11px] leading-tight text-(color:--kr-theme-danger)',
} as const

/** Rows for the box: the notes' lines and one more, between 3 and 14. */
function boxRows(text: string): number {
  return Math.min(14, Math.max(3, text.split('\n').length + 1))
}

/** See the file comment. */
export default function ContactNotesInline({ canEdit, contact, notes, onRevertChange, revert, state }: ContactNotesInlineProps) {
  const dataStore = useOptionalDataStore()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState<'save' | 'revert' | null>(null)
  const [error, setError] = useState('')
  const [savedNote, setSavedNote] = useState('')
  const saved = notes ?? ''
  const editable = canEdit && state === 'ready'
  // Leaving the box saves; the report covers closing the browser tab while typing.
  useReportUnsavedChanges('contact-notes', editing && saving === null && draft.trim() !== saved.trim())

  function open(): void {
    if (!editable || saving) return
    setDraft(saved)
    setError('')
    setSavedNote('')
    setEditing(true)
  }

  /** Saves `next` as the notes; `mode` says whether this is Revert (which ends the Revert offer). */
  async function save(next: string, mode: 'save' | 'revert'): Promise<boolean> {
    setSaving(mode)
    setError('')
    try {
      // The list copy always has updatedAt; read the contact if it somehow does not.
      const expectedUpdatedAt = contact.updatedAt || (await fetchContactDetail(contact.id)).updatedAt || ''
      const result = await saveContactNotes(contact.id, { kind: contact.kind, notes: next, expectedUpdatedAt })
      const kept: KRContactRecord = result.contact ? { ...result.contact, detailsLoaded: false } : { ...contact, notes: result.notes, updatedAt: result.updatedAt }
      await dataStore?.upsertContact({ ...kept, ssn: null, dob: null })
      if (mode === 'revert') onRevertChange(null)
      else if (!revert) onRevertChange({ contactId: contact.id, previous: notes })
      setSavedNote(mode === 'revert' ? 'Notes put back.' : 'Notes saved.')
      L(`[CONTACT_NOTES:118] ${mode} contactId=${contact.id} length=${result.notes?.length ?? 0}`)
      return true
    } catch (caught) {
      L(`[CONTACT_NOTES:121] ${mode} failed contactId=${contact.id} error=${caught instanceof Error ? caught.message : String(caught)}`)
      setError(caught instanceof ContactApiError ? caught.message : 'The notes could not be saved. Try again.')
      return false
    } finally {
      setSaving(null)
    }
  }

  async function leave(): Promise<void> {
    if (!editing || saving) return
    if (draft.trim() === saved.trim()) {
      setEditing(false)
      return
    }
    // A refusal keeps the box open with the words typed.
    if (await save(draft, 'save')) setEditing(false)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key !== 'Escape') return
    // Escape puts the notes back and closes the box; nothing is saved.
    event.preventDefault()
    event.stopPropagation()
    setDraft(saved)
    setError('')
    setEditing(false)
  }

  function onTextClick(event: MouseEvent<HTMLParagraphElement>): void {
    // A lead named in the notes is a link: following it does not open the box.
    if ((event.target as HTMLElement).closest('a,button')) return
    open()
  }

  const shown = state === 'loading' ? NOTES_LOADING : state === 'failed' ? NOTES_FAILED : saved || NOTES_NONE
  const revertOffered = Boolean(revert && revert.contactId === contact.id && !editing)

  return (
    <article className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element="contact-detail-notes-card">
      {/* Title, the pencil, and the save state with Revert */}
      <div className={LAYOUT_STYLES.head}>
        <h3 className={STYLES.title}>Contact notes</h3>
        {editable && !editing ? (
          <button aria-label="Edit the notes" className={`${LAYOUT_STYLES.iconButton} ${STYLES.iconButton}`} data-kr-action="contact-notes-edit" onClick={open} title="Edit the notes here (they save when you leave the box; Escape puts them back)" type="button">
            <KRHomebaseIcon className={STYLES.icon} name="pencil" />
          </button>
        ) : null}
        <span className={LAYOUT_STYLES.grow} />
        {saving ? (
          <RainbowBusySpinner busy hideWhenIdle={false} label={saving === 'revert' ? 'Putting back...' : 'Saving...'} size={12} />
        ) : savedNote ? (
          <span className={STYLES.status} data-kr-element="contact-notes-status" role="status">
            {savedNote}
          </span>
        ) : null}
        {revertOffered && !saving ? (
          <button
            className={`${LAYOUT_STYLES.textButton} ${STYLES.textButton}`}
            data-kr-action="contact-notes-revert"
            onClick={() => void save(revert?.previous ?? '', 'revert')}
            title="Put back the notes as they were before your first save while this contact is open"
            type="button"
          >
            Revert
          </button>
        ) : null}
      </div>

      {editing ? (
        <textarea
          aria-label="Contact notes"
          autoFocus
          className={`${LAYOUT_STYLES.box} ${STYLES.box}`}
          data-kr-element="contact-notes-box"
          disabled={saving !== null}
          maxLength={NOTES_MAX}
          onBlur={() => void leave()}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          rows={boxRows(draft)}
          value={draft}
        />
      ) : (
        // A lead named in the notes ("See Lead L012", web patch 669) is a link
        <p
          className={`${LAYOUT_STYLES.text} ${STYLES.text} ${editable ? STYLES.editableText : ''}`}
          data-kr-element="contact-detail-notes"
          onClick={editable ? onTextClick : undefined}
          title={editable ? 'Click to edit the notes' : undefined}
        >
          <KRCodeText text={shown} />
        </p>
      )}
      {error ? (
        <p className={STYLES.error} data-kr-element="contact-notes-error" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  )
}
