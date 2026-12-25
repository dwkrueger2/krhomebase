'use client'
// file: apps/web/features/contacts/components/ContactsPanel.client.tsx
/**
 * Clients & Contacts (menu id `contacts`): Contacts Manager. Ported from the old
 * `modules/contacts/ContactsManagerPanel.client.tsx` (plan stage 1d).
 *
 * Unchanged from the old screen:
 *  - The hero "People, Entities, and Trusts" with four filter cards (Clients, People, Entities, Trusts). Filters
 *    combine; Clients is on at first. Counts and the ledger leave out inactive clients.
 *  - The contact ledger (`ContactLedger`), from the shared data store: no request of its own.
 *  - The status line: loading, cached while checking, synchronized, or the sync error.
 *  - Choosing a contact remembers it in the recent-lookups list (`../openContact.ts`).
 *
 * Choosing a contact opens it as an open contact (stage 1d-2): it is listed under Clients & Contacts in the menu
 * (up to five) and shown by `ContactDetailPanel` in its own section, `contact:<id>`, which can be popped out. The old
 * address form `?section=contacts&contactId=<id>` (bookmarks) still works: the contact is opened once the list loads.
 *
 * Add contact and the pencil (stage 1d-3): shown when the person may create or edit contacts
 * (`useContactCapabilities`). Add contact opens the contact editor for a new contact (`ContactCreateEditorDialog`, web
 * patch 668, docs/17 stage 4; it replaced `ContactCreateDialog`); the new contact is loaded into the data store and
 * opened. A likely duplicate the person chose to open instead is opened (with the Lead type, and from its search for a
 * person already saved, Create Lead opens for that person instead: web patch 679). The pencil opens the contact and its
 * editor.
 *
 * Dec 24, 2026 (docs/28, web patch 723): Sort relationships, under the list, names the links saved only as Related contact
 * (`SortRelationshipsDialog`), for whoever may change contacts.
 *
 * Dec 24, 2026 (docs/30, web patch 724, the requester): two tabs. **Recent activity** (`ContactsRecentActivity`) is where
 * people land; **Show all** is the screen described above, "a useful tool", with a fifth box, Proposal Sent, after Clients.
 * Clients leaves out the accounts whose proposal is still open; an accepted one is a client. The open tab is in the
 * address (`?contactsView=all`).
 */

import { useEffect, useMemo, useState } from 'react'
import { L } from '@/lib/KRUtilities'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import { useScreenTour } from '@/components/trainer/useScreenTour.client'
import { useSectionSubPage, type SectionSubPage } from '@/components/shell/useSectionSubPage.client'
import { KRModuleHero } from '@/components/ui/KRModuleHero.client'
import MenuStyleOne from '@/components/ui/MenuStyleOne.client'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import { requestContactEdit } from '../contactEditRequests'
import { openContact } from '../openContact'
import { CONTACTS_RECENT_TOUR_ID } from '../trainer/contactsRecentTour'
import type { KRContactRecord } from '../types'
import { useContactCapabilities } from '../useContactCapabilities.client'
import SortRelationshipsDialog from './SortRelationshipsDialog.client'
import LeadCreateDialog from '@/features/leads/components/LeadCreateDialog.client'
import ContactCreateEditorDialog from './ContactCreateEditorDialog.client'
import ContactLedger from './ContactLedger.client'
import ContactsRecentActivity from './ContactsRecentActivity.client'

type ContactLedgerFilter = 'clients' | 'proposals' | 'people' | 'entities' | 'trusts'

/** The section's tabs; the first is where people land. */
type ContactsView = 'recent' | 'all'
const CONTACTS_VIEWS: readonly SectionSubPage<ContactsView>[] = [
  { id: 'recent', label: 'Recent activity' },
  { id: 'all', label: 'Show all' },
]

const LAYOUT_STYLES = {
  panel: 'grid min-w-0',
  directory: 'gap-[8px] grid min-w-0',
  status: 'px-[8px] pb-[8px]',
  tools: 'flex items-center',
  tool: 'px-[10px] min-h-[24px]',
} as const

const STYLES = {
  tool: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[11px] font-extrabold text-(color:--kr-theme-text) hover:border-(--kr-theme-brand-primary-active)',
  status: 'm-0 text-[11px] leading-[1.35] text-(color:--kr-theme-text-muted)',
  statusSuccess: 'text-(color:--kr-theme-success)',
  statusError: 'text-(color:--kr-theme-danger)',
} as const

/** A client account whose proposal is not open: signed, or with no stage from an older API (web patch 724). */
export function isSignedClient(contact: Pick<KRContactRecord, 'isClient' | 'clientStage'>): boolean {
  return contact.isClient && (contact.clientStage ?? 'client') === 'client'
}

function contactMatchesFilter(contact: KRContactRecord, filters: readonly ContactLedgerFilter[]): boolean {
  if (!filters.length) return true
  return filters.some((filter) => {
    if (filter === 'clients') return isSignedClient(contact)
    if (filter === 'proposals') return contact.clientStage === 'proposal_sent'
    if (filter === 'people') return contact.kind === 'individual'
    if (filter === 'entities') return contact.kind === 'entity'
    return contact.typeLabel.trim().toLowerCase() === 'trust'
  })
}

/** Keeps inactive client records out of normal search and recent lookup surfaces (unchanged). */
function isSearchVisibleContact(contact: KRContactRecord): boolean {
  return contact.clientStatus !== 'inactive'
}

export interface ContactsPanelProps {
  /** The signed-in person, for Recent activity's Mine. */
  viewer?: { userId: string } | null
}

/** Renders the section: its two tabs, the status line and the dialogs that add a contact or a lead. */
export default function ContactsPanel({ viewer }: ContactsPanelProps = {}) {
  const [view = 'recent', setView] = useSectionSubPage({ pages: CONTACTS_VIEWS })
  const [host, setHost] = useState<HTMLElement | null>(null)
  const tour = useScreenTour(CONTACTS_RECENT_TOUR_ID, host, view === 'recent')
  const dataStore = useOptionalDataStore()
  const navigation = useShellNavigation()
  const contacts = useMemo(() => dataStore?.contacts ?? [], [dataStore?.contacts])
  const [activeFilters, setActiveFilters] = useState<ContactLedgerFilter[]>(['clients'])
  const capabilities = useContactCapabilities()
  const [createOpen, setCreateOpen] = useState(false)
  // A saved person chosen for a lead in the editor's Lead type (web patch 679): Create Lead for them.
  const [leadPerson, setLeadPerson] = useState<KRContactRecord | null>(null)
  // Sort relationships (docs/28, web patch 723): the links that have no type yet.
  const [sortOpen, setSortOpen] = useState(false)
  const [createStatus, setCreateStatus] = useState('')
  const [createError, setCreateError] = useState('')

  const searchVisibleContacts = useMemo(() => contacts.filter(isSearchVisibleContact), [contacts])
  const peopleCount = useMemo(() => searchVisibleContacts.filter((contact) => contact.kind === 'individual').length, [searchVisibleContacts])
  const entityCount = useMemo(() => searchVisibleContacts.filter((contact) => contact.kind === 'entity').length, [searchVisibleContacts])
  const trustCount = useMemo(() => searchVisibleContacts.filter((contact) => contact.typeLabel.toLowerCase() === 'trust').length, [searchVisibleContacts])
  const clientCount = useMemo(() => searchVisibleContacts.filter(isSignedClient).length, [searchVisibleContacts])
  const proposalCount = useMemo(() => searchVisibleContacts.filter((contact) => contact.clientStage === 'proposal_sent').length, [searchVisibleContacts])
  const filteredContacts = useMemo(() => searchVisibleContacts.filter((contact) => contactMatchesFilter(contact, activeFilters)), [activeFilters, searchVisibleContacts])

  // Status line, from the data store's state (old wording).
  let status = ''
  let error = ''
  if (!dataStore) status = 'Contacts are not available here.'
  else if (dataStore.syncState === 'updating') status = dataStore.contacts.length ? `Loaded ${dataStore.contacts.length} cached contacts; checking for updates...` : 'Loading contacts...'
  else if (dataStore.syncState === 'current') status = dataStore.contacts.length ? `Loaded ${dataStore.contacts.length} synchronized contacts.` : 'No contacts returned from the KR API.'
  else {
    status = dataStore.contacts.length ? `Showing ${dataStore.contacts.length} cached contacts while synchronization recovers.` : ''
    error = dataStore.syncError || 'Contact list synchronization failed.'
  }

  // Old bookmarks: `?section=contacts&contactId=<id>` opens that contact once the list has it, then the address drops it.
  useEffect(() => {
    const url = new URL(window.location.href)
    const contactId = url.searchParams.get('contactId')
    if (!contactId) return
    const contact = contacts.find((candidate) => candidate.id === contactId)
    if (!contact && dataStore?.syncState === 'updating') return
    url.searchParams.delete('contactId')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
    if (contact) openContact(navigation, contact)
  }, [contacts, dataStore?.syncState, navigation])

  /** Loads the new contact into the data store and opens it (with the editor when asked). */
  /** The editor read the new contact back; it goes into the data store without its SSN and date of birth, and opens. */
  async function handleContactCreated(created: KRContactRecord): Promise<void> {
    setCreateError('')
    try {
      const listForm = { ...created, ssn: null, dob: null, detailsLoaded: false }
      await dataStore?.upsertContact(listForm)
      openContact(navigation, listForm)
      setCreateStatus(`Created ${created.displayName}${created.clientNumber ? ` as client ${created.clientNumber}` : ''}.`)
    } catch (caught) {
      L(`[CONTACTS:240] new contact could not be loaded: ${caught instanceof Error ? caught.message : 'unknown'}`)
      setCreateStatus('Contact was created, but the new record could not be loaded into the ledger.')
      setCreateError(caught instanceof Error ? caught.message : 'CONTACT_CREATE_REFRESH_FAILED')
    }
  }

  function selectLedgerFilter(filter: ContactLedgerFilter): void {
    setActiveFilters((current) => (current.includes(filter) ? current.filter((activeFilter) => activeFilter !== filter) : [...current, filter]))
  }

  // Show all: the full list with its five boxes.
  const directory = (
    <div className={LAYOUT_STYLES.directory} data-kr-element="contacts-directory">
      <KRModuleHero
        data_kr_id="ContactsManagerPanel-hero"
        stats={[
          { ariaLabel: `Filter contacts to ${clientCount} clients`, id: 'clients', label: 'Clients', onClick: () => selectLedgerFilter('clients'), active: activeFilters.includes('clients'), value: clientCount },
          { ariaLabel: `Filter contacts to ${proposalCount} with a proposal sent`, id: 'proposals', label: 'Proposal Sent', onClick: () => selectLedgerFilter('proposals'), active: activeFilters.includes('proposals'), value: proposalCount },
          { ariaLabel: `Filter contacts to ${peopleCount} people`, id: 'people', label: 'People', onClick: () => selectLedgerFilter('people'), active: activeFilters.includes('people'), value: peopleCount },
          { ariaLabel: `Filter contacts to ${entityCount} entities`, id: 'entities', label: 'Entities', onClick: () => selectLedgerFilter('entities'), active: activeFilters.includes('entities'), value: entityCount },
          { ariaLabel: `Filter contacts to ${trustCount} trusts`, id: 'trusts', label: 'Trusts', onClick: () => selectLedgerFilter('trusts'), active: activeFilters.includes('trusts'), value: trustCount },
        ]}
        title="People, Entities, and Trusts"
      />
      <ContactLedger
        canAddContact={capabilities.canCreate}
        rows={filteredContacts}
        selectedContactId={null}
        onAddContact={() => setCreateOpen(true)}
        onEditContact={
          capabilities.canUpdate
            ? (contact) => {
                requestContactEdit(contact.id)
                openContact(navigation, contact)
              }
            : undefined
        }
        onSelectContact={(contact) => openContact(navigation, contact)}
      />
      {capabilities.canUpdate ? (
        <div className={LAYOUT_STYLES.tools}>
          <button className={`${LAYOUT_STYLES.tool} ${STYLES.tool}`} data-kr-action="sort-relationships" title="Name the links saved only as Related contact" type="button" onClick={() => setSortOpen(true)}>Sort relationships</button>
        </div>
      ) : null}
    </div>
  )

  return (
    <section ref={setHost} className={LAYOUT_STYLES.panel} aria-label="Contacts management" data-kr-id="ContactsPanel" data-kr-element="contacts-management-panel">
      {/* The two tabs */}
      <MenuStyleOne
        props={{
          activeItemId: view,
          ariaLabel: 'Clients & Contacts',
          idPrefix: 'contacts',
          menuKrId: 'contacts-tabs',
          trailing: tour.button,
          onActiveItemChange: (itemId) => setView(itemId === 'all' ? 'all' : 'recent'),
          items: [
            {
              id: 'recent',
              label: 'Recent activity',
              card: <ContactsRecentActivity canAddContact={capabilities.canCreate} contacts={contacts} onAddContact={() => setCreateOpen(true)} onSelectContact={(contact) => openContact(navigation, contact)} viewerUserId={viewer?.userId ?? null} />,
            },
            { id: 'all', label: 'Show all', card: directory },
          ],
        }}
      />
      {sortOpen ? <SortRelationshipsDialog onClose={() => setSortOpen(false)} onSaved={() => void dataStore?.refresh()} /> : null}
      <p className={`${LAYOUT_STYLES.status} ${STYLES.status} ${error || createError ? STYLES.statusError : status ? STYLES.statusSuccess : ''}`}>{error || createError || createStatus || status}</p>
      <ContactCreateEditorDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={handleContactCreated}
        onUseExisting={(contact, type) => {
          if (type === 'lead' && contact.kind === 'individual') setLeadPerson(contact)
          else openContact(navigation, contact)
        }}
        useLabel={(type) => (type === 'lead' ? 'Use this person' : 'Open')}
      />
      {/* Use this person, or the Lead type's search: Create Lead for a person already saved (web patch 679) */}
      <LeadCreateDialog
        contact={leadPerson}
        onClose={() => setLeadPerson(null)}
        onCreated={(saved) => {
          setLeadPerson(null)
          navigation.openSection('leads', saved.lead.lcid ?? saved.lead.id)
        }}
        open={Boolean(leadPerson)}
      />
      {tour.overlay}
    </section>
  )
}
