'use client'
// file: apps/web/features/tasks/components/TaskDescription.client.tsx
/**
 * A task's description, read and written (web patch 638, the requester, Dec 2, 2026: it behaves as the WorkStream composer
 * does). Written in the shared note editor (`RichNoteEditor`); kept as HTML only when it holds bold words, a link or a tag.
 * There is no Entry Context here, so a pressed tag opens the record panel.
 */

import { cleanNoteHtml, type Task } from '@krhomebase/contracts'
import { useMemo, useRef, useState, type RefObject } from 'react'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import KRCodeText from '@/components/ui/KRCodeText.client'
import RichNoteEditor, { type NoteValue, type RichNoteEditorHandle } from '@/features/communications/components/RichNoteEditor.client'
import { noteTextParts } from '@/features/communications/noteLinks'
import { useFollowNoteTag } from '@/features/communications/workstreamFollow.client'
import { linkCodesInNoteHtml, retitleWorkstreamTagChips, WORKSTREAM_TAG_CHIP_PAGE_STYLES } from '@/features/communications/workstreamTags'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import type { KRContactRecord } from '@/features/contacts/types'
import { taskDescriptionParts } from '../taskRows'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  text: `${WORKSTREAM_TAG_CHIP_PAGE_STYLES} text-[12px] leading-[1.3] whitespace-pre-wrap [overflow-wrap:anywhere] text-(color:--kr-theme-text) [&_a]:text-(color:--kr-theme-accent) [&_a]:underline`,
  empty: 'text-[12px] leading-tight text-(color:--kr-theme-text-muted)',
  link: 'text-(color:--kr-theme-accent) underline',
  // The WorkStream link inside the description: smaller than the words around it.
  entryLink: 'text-[10.5px]',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const NO_CONTACTS: readonly KRContactRecord[] = []

/** The description as it reads: its links, tags and codes can be pressed. */
export function TaskDescriptionText({ task }: { task: Pick<Task, 'description' | 'descriptionHtml'> }) {
  const follow = useFollowNoteTag()
  const contacts = useOptionalDataStore()?.contacts ?? NO_CONTACTS
  const html = useMemo(() => (task.descriptionHtml ? linkCodesInNoteHtml(retitleWorkstreamTagChips(cleanNoteHtml(task.descriptionHtml), contacts)) : ''), [contacts, task.descriptionHtml])
  if (html) return <div className={STYLES.text} dangerouslySetInnerHTML={{ __html: html }} onClick={follow} onKeyDown={follow} />
  if (!task.description) return <span className={STYLES.empty}>No task description.</span>
  return (
    <div className={STYLES.text}>
      {taskDescriptionParts(task.description).map((part, index) =>
        'wsid' in part ? (
          // A WorkStream entry named in it is a small link ("From WorkStream (#SHZ7GWE.)")
          <span className={STYLES.entryLink} key={index}>
            <KRCodeLink code={part.wsid} kind="workstream">
              {part.label}
            </KRCodeLink>
          </span>
        ) : (
          noteTextParts(part.text).map((piece, at) =>
            piece.href ? (
              <a className={STYLES.link} href={piece.href} key={`${index}-${at}`} rel="noopener noreferrer" target="_blank">
                {piece.text}
              </a>
            ) : (
              <KRCodeText key={`${index}-${at}`} text={piece.text} />
            ),
          )
        ),
      )}
    </div>
  )
}

export interface TaskDescriptionEditorProps {
  saved: Pick<Task, 'description' | 'descriptionHtml' | 'clientId'>
  disabled: boolean
  handle: RefObject<RichNoteEditorHandle | null>
  onChange: (value: NoteValue) => void
  /** The person went elsewhere and nothing had changed. */
  onLeave: () => void
  onNewContactDirtyChange: (dirty: boolean) => void
  /** Escape: put it back. */
  onPutBack: () => void
  /** Ctrl+Enter. */
  onSave: () => void
}

/** The description being written. */
export function TaskDescriptionEditor({ disabled, handle, onChange, onLeave, onNewContactDirtyChange, onPutBack, onSave, saved }: TaskDescriptionEditorProps) {
  const contacts = useOptionalDataStore()?.contacts
  // As it was when editing began, so a task read again while someone types does not replace their words.
  const [start] = useState(saved)
  const changed = useRef(false)
  const box = useRef<HTMLDivElement>(null)

  /** The keyboard left: unchanged, the editor closes. A browser question or another program is not leaving. */
  function leave(): void {
    window.setTimeout(() => {
      const element = box.current
      const page = element?.ownerDocument
      if (!element || !page || changed.current || !page.hasFocus() || element.contains(page.activeElement)) return
      onLeave()
    }, 0)
  }
  return (
    <div ref={box} onBlur={leave}>
      <RichNoteEditor
        ariaLabel="Description"
        autoFocus
        contacts={contacts}
        dataKrElement="task-card-description"
        disabled={disabled}
        guardNewContact={false}
        handle={handle}
        initialBody={start.description ?? ''}
        initialHtml={start.descriptionHtml ?? undefined}
        low
        tagClientId={saved.clientId}
        tone="page"
        onChange={(value) => {
          changed.current = value.changed
          onChange(value)
        }}
        onKey={(event) => {
          if (event.key !== 'Escape') return false
          // The description only; the panel's own Escape (close) skips a press already handled.
          event.preventDefault()
          onPutBack()
          return true
        }}
        onNewContactDirtyChange={onNewContactDirtyChange}
        onSubmit={onSave}
      />
    </div>
  )
}
