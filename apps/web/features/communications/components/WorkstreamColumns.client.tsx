'use client'
// file: apps/web/features/communications/components/WorkstreamColumns.client.tsx
/**
 * The two columns of a WorkStream screen: the composer with the entries under it on the left, Entry Context on the right
 * (300px, on screens 1024px wide and more). The Workstream section (`CommunicationsPanel`) and a client's WorkStream tab
 * (`ClientWorkstreamTab`) both draw them here, so the two cannot drift apart.
 *
 * Web patch 706 (Dec 13, 2026, the requester: "We should have the client's workstream tab follow the WorkStream tab where
 * the right column is the Entry Context and the feed is below the composer"; "the composer should be the same composer").
 * Moved here from `CommunicationsPanel` with nothing changed for that screen. The screen passes its own list as
 * `children`; the state around it (the column's place, the person card, following a chip) is `useWorkstreamColumns`.
 *
 *  - **The composer** (web patch 681): working in it lets go of the selected entry, so Entry Context is its own again.
 *  - **The right column** stays in view under the filter row while the entries scroll (web patch 631): the person card
 *    when one is open (web patch 633), then what the screen adds (`selectedCard`: the client tab's one-line rows need
 *    the selected entry's card), then Entry Context for the selected entry, or for the note being written.
 *  - **Billing note** (web patches 609 and 697): from the selected entry's note, or from the composer's.
 */

import type { ComponentProps, ReactNode } from 'react'
import { useState } from 'react'
import type { WorkstreamActivity } from '@krhomebase/contracts'
import BillingNoteSuggestBlock from '@/features/billing-note/components/BillingNoteSuggestBlock.client'
import type { KRContactRecord } from '@/features/contacts/types'
import type { CommunicationsViewer, CommunicationUser } from '../communicationTypes'
import type { useWorkstreamComposer } from '../useWorkstreamComposer.client'
import type { WorkstreamColumnsState } from '../useWorkstreamColumns.client'
import { refreshWorkstreamEntry } from '../workstreamEntryNews.client'
import { activityTypesOf } from '../workstreamLedgerRows'
import { NoteTagFollowContext } from '../workstreamFollow.client'
import CommunicationAttributionPanel from './CommunicationAttributionPanel.client'
import CommunicationComposer from './CommunicationComposer.client'
import PersonCard from './PersonCard.client'

export interface WorkstreamColumnsProps {
  columns: WorkstreamColumnsState
  composer: ReturnType<typeof useWorkstreamComposer>
  /** What the composer is about: the fixed client or the one chosen in it, and its matter. */
  composing: { clientId: string | null; matterId: string | null }
  contacts: readonly KRContactRecord[]
  currentUser: CommunicationUser
  viewer: CommunicationsViewer | null
  assigneeOptions: ComponentProps<typeof CommunicationComposer>['assigneeOptions']
  /** The line under the composer, and whether it is busy. */
  statusMessage: string
  statusBusy: boolean
  /** The selected entry, or null: Entry Context is then the composer's. */
  selected: WorkstreamActivity | null
  /** Lets go of the selected entry (New entry, or working in the composer). */
  onNewEntry: () => void
  /** Drawn over Entry Context: the client tab's card of the selected entry. */
  selectedCard?: ReactNode
  /** The tour flags of the composer and of Entry Context. */
  editorTourButton?: ReactNode
  contextTourButton?: ReactNode
  /** The screen's list. */
  children: ReactNode
}

/** Structural layout: the two columns and the stacks in them. */
const LAYOUT_STYLES = {
  columns: 'p-[6px] gap-[6px] grid min-w-0 flex-1 lg:grid-cols-[minmax(0,1fr)_300px]',
  main: 'gap-[6px] flex min-w-0 flex-col self-start',
  // Entry Context needs the note's caret beside it, so it shows only where both fit side by side. The column is as tall as
  // the entries, so the panel in it stays in view while they scroll (web patch 631); the only scroll bar is the screen's.
  aside: 'min-w-0 self-stretch max-lg:hidden',
  // Stays in view under the filter bar; as tall as what is left, then it scrolls inside itself.
  asideStack: 'gap-[6px] grid sticky top-(--WorkstreamAsideTop) max-h-(--WorkstreamAsideHeight) overflow-y-auto',
  personCard: 'overflow-hidden',
} as const

const STYLES = {
  personCard: 'border border-(--kr-theme-communication-line)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Draws the composer with the list under it, and Entry Context beside them (see the file comment). */
export default function WorkstreamColumns({ assigneeOptions, children, columns, composer, composing, contacts, contextTourButton, currentUser, editorTourButton, onNewEntry, selected, selectedCard, statusBusy, statusMessage, viewer }: WorkstreamColumnsProps) {
  // Where Entry Context draws the composer's New contact box (web patch 635).
  const [newContactSlot, setNewContactSlot] = useState<HTMLElement | null>(null)
  const { closePerson, edited, followNoteTag, openPerson, person, shownContact, writerPhotos } = columns
  const billingChanged = (wsid: string): void => void refreshWorkstreamEntry(wsid)

  return (
    <div className={LAYOUT_STYLES.columns} data-kr-element="workstream-columns">
      {/* A chip pressed in the composer, an entry or the selected entry's card: see `followNoteTag` */}
      <NoteTagFollowContext.Provider value={followNoteTag}>
        <div className={LAYOUT_STYLES.main}>
          {/* Composer: above the newest entries (newest first, D10). Working in it makes Entry Context its own again. */}
          <div data-kr-element="workstream-composer-area" onFocusCapture={onNewEntry} onPointerDownCapture={onNewEntry}>
            <CommunicationComposer
              {...composer.composerProps}
              assigneeOptions={assigneeOptions}
              newContactSlot={newContactSlot}
              statusBusy={statusBusy}
              statusMessage={statusMessage}
              tourButton={editorTourButton}
              writer={writerPhotos.get(currentUser.id) ?? null}
              onOpenPerson={currentUser.id ? () => openPerson(currentUser.id, currentUser.name) : undefined}
            />
          </div>
          {/* The screen's list */}
          {children}
        </div>
        {/* Right column: the person card, the selected entry's card, Entry Context */}
        <div className={LAYOUT_STYLES.aside}>
          <div className={LAYOUT_STYLES.asideStack}>
            {/* The person card (web patch 633): over Entry Context, never over the entries; its X closes it */}
            {person ? (
              <div className={`${LAYOUT_STYLES.personCard} ${STYLES.personCard}`}>
                <PersonCard name={person.name} staffCode={writerPhotos.get(person.userId)?.staffCode ?? null} userId={person.userId} viewer={viewer} onClose={closePerson} />
              </div>
            ) : null}
            {selectedCard}
            {/* Entry Context (web patch 601): the client and what the note tags, to copy or insert */}
            <CommunicationAttributionPanel
              billingNote={
                selected ? (
                  selected.clientId ? (
                    <BillingNoteSuggestBlock key={selected.wsid} clientId={selected.clientId} matterId={selected.matterId} onBillingChanged={billingChanged} readNote={() => ({ text: selected.note, activityAt: selected.activityAt })} types={activityTypesOf(selected)} wsid={selected.wsid} />
                  ) : null
                ) : composing.clientId ? (
                  <BillingNoteSuggestBlock
                    clientId={composing.clientId}
                    matterId={composing.matterId}
                    onBillingChanged={billingChanged}
                    readNote={() => (composer.noteRef.current.text ? composer.noteRef.current : { text: composer.draft.editor.body ?? '', activityAt: null })}
                    saveNote={composer.sendForBilling}
                    types={composer.activityTypes}
                  />
                ) : null
              }
              clientId={selected ? selected.clientId : composing.clientId}
              contacts={contacts}
              entryLabel={selected?.wsid ?? null}
              matterId={selected ? selected.matterId : composing.matterId}
              newContactRef={setNewContactSlot}
              // A note being edited in place: its tags as they are typed (web patch 706).
              noteHtml={selected ? (edited?.wsid === selected.wsid ? edited.html : selected.noteHtml) : composer.composerHtml}
              shown={shownContact}
              tourButton={contextTourButton}
              onNewEntry={onNewEntry}
            />
          </div>
        </div>
      </NoteTagFollowContext.Provider>
    </div>
  )
}
