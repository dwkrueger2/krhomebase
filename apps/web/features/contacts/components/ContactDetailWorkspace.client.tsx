'use client'
// file: apps/web/features/contacts/components/ContactDetailWorkspace.client.tsx
/**
 * An open contact: Menu Style One with the contact's tabs above the chosen card. Ported from the old
 * `modules/contacts/components/ContactDetailWorkspace.client.tsx`; tab names, order and markers unchanged.
 *
 * Tabs, and when each gets its real screen:
 *  - Detail: `ContactDetailCard`, ported now (plan stage 1d-2).
 *  - WorkStream: the client's activity ledger, `ClientWorkstreamTab` from `features/communications` (plan 10, stage 4),
 *    given the loaded matters and the signed-in `viewer`; a contact with no client account shows a holding card.
 *  - Tasks: the client's tasks, `TasksPanel` from `features/tasks` (web patch 634, the requester, Dec 2, 2026).
 *  - Projects & Matters: the client's matters, `ClientMattersCard` from `features/matters` (plan 10, stage 1). The
 *    workspace loads the matters once (`useClientMatters`) and shares them with the Detail tab's ASSOCIATED MATTERS
 *    box, as the old workspace did; a contact with no client account shows a holding card.
 *  - Documents: was already a "Coming soon" card in the old app.
 *  - Danger Zone (super admin only): contact maintenance, `ContactMaintenanceCard` (stage 1d-4).
 *
 * Choosing a matter in the Detail tab opens Projects & Matters with that matter selected, as before.
 *
 * Nov 18, 2026 (web patch 571, "Following a code"): a followed matter number from another screen does the same
 * (`useContactViewRequest`, `contactViewRequests.ts`).
 *
 * Dec 7, 2026 (web patch 679): the Detail tab's **Create Lead** (a person, for someone who may create contacts) opens
 * Create Lead (`LeadCreateDialog` from `features/leads`) for this person; the saved lead, or the open lead they already
 * had, opens in Leads.
 *
 * Dec 4, 2026 (FB-0030, web patch 649): a request for the WorkStream tab with a matter (Entry Context's matter code, in a
 * new tab) opens the WorkStream filtered to that matter (`requestedMatter`).
 *
 * Dec 24, 2026 (docs/28, web patch 723): the proposal buttons (`contactProposalTarget`); a client in Proposal Sent shows its
 * LeadStream entries at first.
 */

import { requestWorkspaceLeave } from '@/components/shell/workspaceLeave.client'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import LeadCreateDialog from '@/features/leads/components/LeadCreateDialog.client'
import { useContactCapabilities } from '../useContactCapabilities.client'
import { useMemo, useState } from 'react'
import MenuStyleOne, { type MenuStyleOneItem } from '@/components/ui/MenuStyleOne.client'
import ClientWorkstreamTab from '@/features/communications/components/ClientWorkstreamTab.client'
import type { CommunicationsViewer } from '@/features/communications/communicationTypes'
import ClientMattersCard from '@/features/matters/components/ClientMattersCard.client'
import { useClientMatters } from '@/features/matters/useClientMatters.client'
import TasksPanel from '@/features/tasks/components/TasksPanel.client'
import { useContactViewRequest } from '../contactViewRequests'
import type { KRContactRecord } from '../types'
import ContactAccountsHelp from './ContactAccountsHelp.client'
import ContactDetailCard from './ContactDetailCard.client'
import ProposalActions from '@/features/proposals/components/ProposalActions.client'
import { contactProposalTarget } from '@/features/proposals/proposalWords'
import { useOptionalDataStore } from '../DataStoreProvider.client'
import type { ContactNotesRevert } from './ContactNotesInline.client'
import ContactDetailPlaceholder from './ContactDetailPlaceholder.client'
import ContactMaintenanceCard from './ContactMaintenanceCard.client'

export interface ContactDetailWorkspaceProps {
  contact: KRContactRecord
  /** Opens the editor. Absent: no pencil (editing arrives in stage 1d-3). */
  onEdit?: () => void
  /** Closes this open contact. */
  onClose?: () => void
  /** Opens a related contact. */
  onOpenContact?: (contactId: string) => void
  /** Opens Billing for this client account. */
  onOpenBilling?: (clientId: string) => void
  /** Shows the Danger Zone tab (super admin). */
  canMaintain?: boolean
  /** Called after a merge, copy-and-inactivate, delete or inactivate of this contact. */
  onResolved?: () => void
  /** The signed-in person, for the WorkStream tab (default assignee, super admin's Delete entry). */
  viewer?: CommunicationsViewer | null
}

const LAYOUT_STYLES = {
  workspace: 'w-full min-w-0 p-[8px]',
} as const

export default function ContactDetailWorkspace({ contact, onEdit, onClose, onOpenContact, onOpenBilling, canMaintain = false, onResolved, viewer = null }: ContactDetailWorkspaceProps) {
  const [activeMenuItemId, setActiveMenuItemId] = useState('detail')
  const navigation = useShellNavigation()
  const capabilities = useContactCapabilities()
  // Create Lead for this person (web patch 679).
  const [leadOpen, setLeadOpen] = useState(false)
  // Proposal Sent (docs/28, web patch 723): the buttons for this contact, and what the last one saved.
  const dataStore = useOptionalDataStore()
  const proposal = contactProposalTarget(contact)
  const [proposalMessage, setProposalMessage] = useState<{ contactId: string; text: string } | null>(null)
  // The inline notes' Revert (web patch 696): kept here so it lasts across this contact's tabs; the card shows it only
  // for the contact it was made for, so it goes when another contact is shown here or this one is closed.
  const [notesRevert, setNotesRevert] = useState<ContactNotesRevert | null>(null)
  const [requestedMatterId, setRequestedMatterId] = useState<string | null>(null)
  // A page asked for by address (the record panel's jumps): Projects & Matters with that matter selected, or WorkStream.
  // FB-0030 (web patch 649): WorkStream with a matter opens the WorkStream filtered to it; `count` asks again for a repeat.
  const [workstreamMatter, setWorkstreamMatter] = useState<{ matterId: string; count: number } | null>(null)
  useContactViewRequest(contact.id, (request) => {
    // Only a client account has a WorkStream tab to show (the left menu asks for it for any open contact, web patch 706).
    if (request.tab === 'workstream' && !contact.isClient) return
    if (request.tab === 'workstream') {
      if (request.matterId) setWorkstreamMatter((current) => ({ matterId: request.matterId!, count: (current?.count ?? 0) + 1 }))
    } else if (request.matterId) setRequestedMatterId(request.matterId)
    setActiveMenuItemId(request.tab)
  })
  const clientMatters = useClientMatters(contact.isClient ? contact.clientId : null)
  // The Detail tab reads the loaded matters as the contact's related matters (the contacts list carries none).
  const contactWithMatters = useMemo<KRContactRecord>(
    () =>
      clientMatters.data
        ? {
            ...contact,
            relatedMatters: clientMatters.data.matters.map((matter) => ({ id: matter.id, matterNumber: matter.matterNumber, title: matter.title, role: 'primary client', status: matter.statusLabel ?? matter.statusLookupId })),
          }
        : contact,
    [clientMatters.data, contact],
  )
  const menuItems: MenuStyleOneItem[] = [
    {
      id: 'detail',
      label: 'Detail',
      card: (
        <ContactDetailCard
          contact={contactWithMatters}
          onClose={onClose}
          onEdit={onEdit}
          onOpenBilling={onOpenBilling}
          onOpenContact={onOpenContact}
          onCreateLead={contact.kind === 'individual' && capabilities.canCreate ? () => setLeadOpen(true) : undefined}
          proposalActions={capabilities.canCreate && proposal ? (buttonClassName) => <ProposalActions buttonClassName={buttonClassName} target={proposal} onSaved={(message) => { setProposalMessage({ contactId: contact.id, text: message }); void dataStore?.refresh() }} /> : undefined}
          actionMessage={proposalMessage?.contactId === contact.id ? proposalMessage.text : ''}
          canEditNotes={Boolean(onEdit)}
          notesRevert={notesRevert}
          onNotesRevertChange={setNotesRevert}
          onOpenMatter={(matterId) => {
            setRequestedMatterId(matterId)
            setActiveMenuItemId('projects-matters')
          }}
        />
      ),
    },
    {
      id: 'workstream',
      label: 'WorkStream',
      card:
        contact.isClient && contact.clientId ? (
          <ClientWorkstreamTab
            clientId={contact.clientId}
            clientNumber={clientMatters.data?.clientNumber ?? contact.clientNumber}
            displayName={contact.clientDisplayName || contact.displayName}
            isPractice={contact.clientIsPractice === true}
            leadStreamShown={contact.clientStage === 'proposal_sent'}
            matters={clientMatters.data?.matters ?? []}
            requestedMatter={workstreamMatter}
            viewer={viewer}
          />
        ) : (
          <ContactDetailPlaceholder title="WorkStream" description="This contact has no client account. WorkStream opens when a proposal is sent or the contact becomes a client. A lead's notes are in its LeadStream, on the Leads screen." />
        ),
    },
    {
      id: 'tasks',
      label: 'Tasks',
      card:
        contact.isClient && contact.clientId ? (
          <TasksPanel
            client={{ clientId: contact.clientId, clientNumber: clientMatters.data?.clientNumber ?? contact.clientNumber ?? null, displayName: contact.clientDisplayName || contact.displayName }}
            key={contact.clientId}
            viewer={viewer}
          />
        ) : (
          <ContactDetailPlaceholder title="Tasks" description="This contact has no client account. Make the contact a client to keep its tasks here." />
        ),
    },
    {
      id: 'projects-matters',
      label: 'Projects & Matters',
      card:
        contact.isClient && contact.clientId ? (
          <ClientMattersCard
            clientId={contact.clientId}
            clientNumber={clientMatters.data?.clientNumber ?? contact.clientNumber}
            displayName={contact.clientDisplayName || contact.displayName}
            requestedMatterId={requestedMatterId}
            state={clientMatters}
          />
        ) : (
          <ContactDetailPlaceholder title="Projects & Matters" description="This contact has no client account. Matters belong to a client; make the contact a client to add matters." />
        ),
    },
    {
      id: 'documents',
      label: 'Documents',
      card: <ContactDetailPlaceholder title="Documents" description="Contact documents and document relationships will be connected here." />,
    },
    // Help (web patch 673): the four kinds of client account and their people, from the help document.
    { id: 'help', label: 'Help', card: <ContactAccountsHelp /> },
    ...(canMaintain ? [{ id: 'danger-zone', label: 'Danger Zone', tone: 'orange' as const, card: <ContactMaintenanceCard contact={contact} onResolved={onResolved} /> }] : []),
  ]

  const workspaceLabel = `[${contact.clientNumber ?? 'NoNumber'}]-${contact.displayName}`
  return (
    <div className={LAYOUT_STYLES.workspace} data-kr-id={`ContactDetailWorkspace-${workspaceLabel}`}>
      <MenuStyleOne
        key={contact.id}
        props={{
          ariaLabel: `Contact Detail sections for ${contact.displayName}`,
          activeItemId: activeMenuItemId,
          idPrefix: `contact-detail-${contact.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
          items: menuItems,
          menuKrId: `Contact-Detail-Menu-${contact.clientNumber ?? contact.displayName}`,
          // A WorkStream entry being changed asks before its tab goes (web patch 631).
          onActiveItemChange: (id: string) => requestWorkspaceLeave(() => setActiveMenuItemId(id)),
        }}
      />
      {/* Create Lead for this person (web patch 679): the lead opens in Leads */}
      <LeadCreateDialog
        contact={leadOpen ? contact : null}
        onClose={() => setLeadOpen(false)}
        onCreated={(saved) => {
          setLeadOpen(false)
          navigation.openSection('leads', saved.lead.lcid ?? saved.lead.id)
        }}
        open={leadOpen}
      />
    </div>
  )
}
