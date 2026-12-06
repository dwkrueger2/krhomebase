'use client'
// file: apps/web/features/timers/components/CreateNewMenu.client.tsx
/**
 * The top bar's Create new button (FB-0018, web patch 613; the requester, Dec 2, 2026: "not to redesign what we have
 * but ... a quick action shortcut"). Every choice opens a screen that already exists:
 *
 *  - **Client or contact:** the contact editor for a new contact (`ContactCreateEditorDialog`, Non-client chosen), with
 *    its question about people already here. Shown only to people who may add contacts.
 *  - **Matter:** asks for the client, then opens Add Matter (`MatterEditCard`). The saved matter opens on the client.
 *  - **Lead:** the same editor with Lead chosen; the new lead opens in Leads. **Use this person** on a likely duplicate
 *    opens Create Lead for that person (`LeadCreateDialog`), which opens a lead they already have.
 *  - **Workstream note:** opens Workstream, where the note box is.
 *
 * Web patch 668 (docs/17 stage 4; the requester, Dec 6, 2026: "Start stage 4"): Client or contact and Lead open the
 * contact editor, which replaced `ContactCreateDialog` and Create Lead's form for a new person. The development-only
 * "Contact (new editor)" choice of web patch 667 is gone.
 *
 * The API decides what a person may do; a refusal is shown as one sentence.
 */

import type { ContactCreateData, MatterChoice } from '@krhomebase/contracts'
import { useRef, useState } from 'react'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import { useDismissablePopup } from '@/components/ui/useDismissablePopup.client'
import ContactCreateEditorDialog from '@/features/contacts/components/ContactCreateEditorDialog.client'
import { requestContactView } from '@/features/contacts/contactViewRequests'
import { useOptionalDataStore } from '@/features/contacts/DataStoreProvider.client'
import { openContact } from '@/features/contacts/openContact'
import type { KRContactRecord } from '@/features/contacts/types'
import { useContactCapabilities } from '@/features/contacts/useContactCapabilities.client'
import { fetchLeads } from '@/features/leads/api.client'
import LeadCreateDialog from '@/features/leads/components/LeadCreateDialog.client'
import { directoryRows, type KRLeadContact } from '@/features/leads/leadRows'
import { fetchClientMatters } from '@/features/matters/api.client'
import MatterEditCard from '@/features/matters/components/MatterEditCard.client'
import { L } from '@/lib/KRUtilities'
import ClientMatterDialog from './ClientMatterDialog.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  button: 'rounded-[2px] border border-white/[.12] bg-(--kr-theme-brand-secondary)/[.34] text-[12px] font-bold text-white cursor-pointer hover:bg-white/[.12] focus-visible:outline-2 focus-visible:outline-white/70',
  panel: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text) shadow-[0_4px_12px_rgba(0,30,58,.25)]',
  choice: 'rounded-[2px] border-0 bg-transparent text-left text-[12px] font-semibold text-(color:--kr-theme-text) cursor-pointer hover:bg-(--kr-theme-table-row-hover) focus-visible:outline-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
  error: 'text-[12px] font-[600] text-(color:--kr-theme-danger)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  wrap: 'relative hidden md:block',
  button: 'min-h-[32px] gap-[6px] px-[10px] inline-flex items-center',
  panel: 'p-[3px] absolute top-[38px] right-0 z-[200] w-[190px] grid',
  choice: 'px-[8px] py-[3px] min-h-[26px] w-full',
  error: 'm-0 px-[8px] py-[4px]',
} as const

type CreateChoice = 'contact' | 'matter' | 'lead' | 'note'

const CHOICES: readonly { id: CreateChoice; label: string }[] = [
  { id: 'contact', label: 'Client or contact' },
  { id: 'matter', label: 'Matter' },
  { id: 'lead', label: 'Lead' },
  { id: 'note', label: 'Workstream note' },
]

/** The choices a person sees: a contact only when they may add one. */
export function createChoices(canCreateContact: boolean): readonly { id: CreateChoice; label: string }[] {
  return CHOICES.filter((choice) => choice.id !== 'contact' || canCreateContact)
}

const NO_CONTACTS: readonly KRContactRecord[] = []
/** Leads read for the "already a lead" check. */
const LEADS_READ = 100

/** The button, its menu and the dialogs it opens. */
export default function CreateNewMenu() {
  const navigation = useShellNavigation()
  const dataStore = useOptionalDataStore()
  const contacts = dataStore?.contacts ?? NO_CONTACTS
  const { canCreate } = useContactCapabilities()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [dialog, setDialog] = useState<'contact' | 'lead' | 'lead-person' | 'matter-client' | null>(null)
  // Use this person (a lead): the person Create Lead is opened for
  const [leadPerson, setLeadPerson] = useState<KRContactRecord | null>(null)
  const [leadRows, setLeadRows] = useState<KRLeadContact[]>([])
  const [matter, setMatter] = useState<{ clientId: string; clientNumber: string | null; statuses: readonly MatterChoice[] } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  useDismissablePopup(open, rootRef, () => setOpen(false), 30_000)

  function fail(caught: unknown, words: string): void {
    L(`[CREATE_NEW:103] ${words} error=${caught instanceof Error ? caught.message.slice(0, 80) : 'unknown'}`)
    setError(caught instanceof Error ? caught.message : words)
    setOpen(true)
  }

  async function choose(choice: CreateChoice): Promise<void> {
    setError('')
    setOpen(false)
    if (choice === 'note') navigation.openSection('communications')
    else if (choice === 'contact') setDialog('contact')
    else if (choice === 'matter') setDialog('matter-client')
    else {
      try {
        const data = await fetchLeads({ includeConverted: false, limit: LEADS_READ })
        if (!data.viewer.canCreate) throw new Error('Your role cannot create Leads.')
        setLeadRows(directoryRows(data.leads, contacts, false).leadRows)
        setDialog('lead')
      } catch (caught) {
        fail(caught, 'Leads could not be read.')
      }
    }
  }

  /**
   * The editor read the new contact back: it goes into the data store without its SSN and date of birth, then a new
   * lead opens in Leads and any other contact opens as Clients & Contacts opens one.
   */
  async function contactCreated(created: KRContactRecord, saved: ContactCreateData): Promise<void> {
    setDialog(null)
    try {
      const listForm = { ...created, ssn: null, dob: null, detailsLoaded: false }
      await dataStore?.upsertContact(listForm)
      if (saved.lcid || saved.leadId) {
        navigation.openSection('leads', saved.lcid ?? saved.leadId ?? undefined)
        return
      }
      openContact(navigation, listForm)
    } catch (caught) {
      fail(caught, 'The contact was created, but could not be opened.')
    }
  }

  return (
    <div className={LAYOUT_STYLES.wrap} data-kr-element="top-bar-create-new" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        className={`${LAYOUT_STYLES.button} ${STYLES.button}`}
        data-kr-action="create-new"
        onClick={() => {
          setError('')
          setOpen((current) => !current)
        }}
        type="button"
      >
        Create new <span aria-hidden="true">+</span>
      </button>
      {open ? (
        <div aria-label="Create new" className={`${LAYOUT_STYLES.panel} ${STYLES.panel}`} data-kr-element="create-new-menu" role="menu">
          {createChoices(canCreate).map((choice) => (
            <button className={`${LAYOUT_STYLES.choice} ${STYLES.choice}`} data-kr-action={`create-new-${choice.id}`} key={choice.id} onClick={() => void choose(choice.id)} role="menuitem" type="button">
              {choice.label}
            </button>
          ))}
          {error ? <p className={`${LAYOUT_STYLES.error} ${STYLES.error}`} role="alert">{error}</p> : null}
        </div>
      ) : null}

      {/* Contact or lead: the contact editor for a new contact */}
      {dialog === 'contact' || dialog === 'lead' ? (
        <ContactCreateEditorDialog
          initialType={dialog === 'lead' ? 'lead' : 'person'}
          open
          onClose={() => setDialog(null)}
          onCreated={contactCreated}
          onUseExisting={(contact, type) => {
            if (type === 'lead' && contact.kind === 'individual' && !contact.isClient) {
              setLeadPerson(contact)
              setDialog('lead-person')
              return
            }
            setDialog(null)
            openContact(navigation, contact)
          }}
          useLabel={(type) => (type === 'lead' ? 'Use this person' : 'Open')}
        />
      ) : null}

      {/* Use this person: Create Lead for a person already here */}
      <LeadCreateDialog
        contact={leadPerson}
        onClose={() => setDialog(null)}
        onCreated={(saved) => {
          setDialog(null)
          navigation.openSection('leads', saved.lead.lcid ?? saved.lead.id)
        }}
        onSelectExistingLead={(lead) => {
          setDialog(null)
          navigation.openSection('leads', lead.lcid ?? lead.id)
        }}
        open={dialog === 'lead-person' && Boolean(leadPerson)}
        potentialLeads={leadRows}
      />

      {/* Matter: the client first, then Add Matter */}
      {dialog === 'matter-client' ? (
        <ClientMatterDialog
          clientOnly
          clientRequired
          confirmLabel="Continue"
          onCancel={() => setDialog(null)}
          onConfirm={async ({ clientId }) => {
            const data = await fetchClientMatters(clientId!)
            if (!data.viewer.canWrite) throw new Error('You may not add matters for this client.')
            setMatter({ clientId: clientId!, clientNumber: contacts.find((contact) => contact.clientId === clientId)?.clientNumber ?? null, statuses: data.statuses })
            setDialog(null)
          }}
          title="New matter: which client?"
        />
      ) : null}
      {matter ? (
        <MatterEditCard
          clientId={matter.clientId}
          clientNumber={matter.clientNumber}
          clientName={contacts.find((row) => row.clientId === matter.clientId)?.clientDisplayName ?? contacts.find((row) => row.clientId === matter.clientId)?.displayName ?? null}
          matter={null}
          onClose={() => setMatter(null)}
          onDeleted={() => setMatter(null)}
          onSaved={(saved) => {
            const contact = contacts.find((row) => row.clientId === matter.clientId && row.isClient) ?? contacts.find((row) => row.clientId === matter.clientId)
            setMatter(null)
            if (!contact) return
            requestContactView({ contactId: contact.id, tab: 'projects-matters', matterId: saved.id })
            openContact(navigation, contact)
          }}
          open
          statuses={matter.statuses}
        />
      ) : null}
    </div>
  )
}
