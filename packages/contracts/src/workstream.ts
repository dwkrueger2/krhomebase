/**
 * Communications / WorkStream (plan `docs/10_WorkStream_Leads_Publishing_Plan.md`, stage 2). One table,
 * `workstream_activity`: each entry has an activity type (`subgroup`) and belongs to a client or a lead.
 *
 * The requester's decisions (Nov 13, 2026; `docs/API/WorkStream_AsIs_Reference.md` section 8):
 * - D12: a client entry always belongs to a matter. The client is implied by the matter; with no matter chosen the
 *   entry goes to the client's `[Client Number].0`. A lead entry has no matter.
 * - D9: every staff user may read and write WorkStream for now (Favorites Lists to filter come later).
 * - D10: lists are newest first and paged; a list that has more says so (`nextCursor`).
 * - D13: email goes through the firm's Gmail mailer.
 * - FB-0016 and FB-0017 (the requester, Nov 18, 2026): one entry may have several activity types (`subgroups`: a
 *   Phone Call that is also a Task is one entry with one WSID, not one entry per type); the first is `subgroup`, the
 *   others are rows of `workstream_activity_type` (migration 002). An entry with the Task type gets a real task on the
 *   Tasks screen, kept in `taskId`, with its assignees (`assigneeUserIds`); the task's description names the entry
 *   (`WS #<wsid>`).
 * - Dec 2, 2026 (API patch 82, migration 098, the requester): an entry may have several tasks (`tasks`), and a save may
 *   write new ones (`tasks` of the create and change bodies). The link is real (`task.workstream_activity_id`).
 *
 *   GET    /v1/workstream                    entries of a client (and matter) or a lead, newest first, paged
 *   GET    /v1/workstream/feed               every entry, newest first, paged (the Communications section)
 *   GET    /v1/workstream/assignees          staff users who may be assigned
 *   GET    /v1/workstream/{wsid}             one entry
 *   POST   /v1/workstream                    create one entry
 *   PATCH  /v1/workstream/{wsid}             change one entry (only the fields sent)
 *   POST   /v1/workstream/{wsid}/move        move an entry to another client (its .0 matter)
 *   DELETE /v1/workstream/{wsid}             delete an entry (super admin)
 *   GET    /v1/workstream/{wsid}/comments    an entry's comments, oldest first (API patch 63)
 *   POST   /v1/workstream/{wsid}/comments    add a comment (a reply) to an entry
 *   PATCH  /v1/workstream/{wsid}/comments/{commentId}  change one's own comment (API patch 64)
 *   DELETE /v1/workstream/{wsid}/comments/{commentId}  delete one's own comment (API patch 64)
 *   GET    /v1/workstream/email/recipients   a client's email addresses
 *   POST   /v1/workstream/email/preview      the email as it will look; nothing is sent
 *   POST   /v1/workstream/email              send it and record an Emails entry
 *
 * Old routes: `/krhomebase/api/workstream/{subgroup}` (GET list, POST), `/{subgroup}/{wsid}` (GET, PATCH, DELETE),
 * `/workstream/assignees`, `/kr-api-v1/workstream/send-email` (GET recipients, POST preview and send).
 */

import { z } from 'zod'
import { WorkstreamAiKey } from './aiConnector.ts'
import { WorkstreamEntryLink } from './aiEntryLinks.ts'
import { PracticeRecipients } from './practice.ts'
import { Task, TaskPriority } from './tasks.ts'

/** The seven activity types (Schema 9.0 CHECK on `workstream_activity.subgroup`). */
export const WORKSTREAM_SUBGROUPS = ['PhoneCalls', 'Emails', 'Notes', 'Tasks', 'ReceivedFiles', 'SentFiles', 'WIP'] as const
export const WorkstreamSubgroup = z.enum(WORKSTREAM_SUBGROUPS).describe('Activity type.')
export type WorkstreamSubgroup = z.infer<typeof WorkstreamSubgroup>

/** Plain labels for the activity types (old screens). */
export const WORKSTREAM_SUBGROUP_LABELS: Record<WorkstreamSubgroup, string> = {
  PhoneCalls: 'Phone Call',
  Emails: 'Email',
  Notes: 'Note',
  Tasks: 'Task',
  ReceivedFiles: 'Received File',
  SentFiles: 'Sent File',
  WIP: 'WIP',
}

/** A public WorkStream id: seven characters A to Z and 0 to 9. */
export const WSID_PATTERN = /^[A-Z0-9]{7}$/

const wsid = z.string().regex(WSID_PATTERN, 'A WorkStream id is seven letters and digits.')
const id = (what: string) => z.string().trim().min(1).max(200).describe(what)

/**
 * A time entry made from a WorkStream entry (docs/21_WorkStream_WIP_Plan.md, stage B; the requester, Dec 9, 2026): the
 * entry's WIP. Only what the WIP button needs; the billing record holds the rest.
 */
export const WorkstreamLinkedTimeEntry = z.object({
  id: z.string().describe('The time entry id.'),
  bcid: z.string().nullable().describe('Its public Billing Code ID, when it has one.'),
  hours: z.number().describe('Its hours.'),
  amount: z.number().describe('Its amount in dollars.'),
  billingStatus: z.string().describe('Its billing status as stored (draft, billable, billed, not_billable, written_off, held).'),
  invoiceId: z.string().nullable().describe('The invoice it is on, if any.'),
})
export type WorkstreamLinkedTimeEntry = z.infer<typeof WorkstreamLinkedTimeEntry>

export const WorkstreamActivity = z.object({
  id: z.string().describe('Row id (`wsa_<uuid>`).'),
  wsid: z.string().describe('Public seven-character id.'),
  subgroup: WorkstreamSubgroup.describe('The main activity type (the first of `subgroups`).'),
  subgroups: z.array(WorkstreamSubgroup).describe('Every activity type of the entry, the main one first (FB-0016: a Phone Call may also be a Task).'),
  clientId: z.string().nullable().describe('Owning client account, or null for a lead entry.'),
  clientNumber: z.string().nullable().describe('That client\'s number.'),
  clientDisplayName: z.string().nullable().describe('That client\'s name.'),
  clientIsPractice: z.boolean().optional().describe('The client is a practice account (docs/19): the entry is drawn with the candy-cane stripe. Optional so a browser can read an older API.'),
  leadId: z.string().nullable().describe('Owning lead, or null for a client entry.'),
  lcid: z.string().nullable().describe('That lead\'s code.'),
  matterId: z.string().nullable().describe('The matter (always set on entries made here; older entries may lack it).'),
  matterNumber: z.string().nullable().describe('That matter\'s number.'),
  matterTitle: z.string().nullable().describe('That matter\'s title.'),
  activityAt: z.string().describe('When the activity happened (ISO time).'),
  title: z.string().describe('Subject line.'),
  note: z.string().describe('The note as plain text (tags removed from an HTML note).'),
  noteHtml: z.string().nullable().describe('The note as cleaned HTML, when it was written in the editor.'),
  nextSteps: z.array(z.string()).describe('Next steps, in order.'),
  documentRecordId: z.string().nullable().describe('A stored document this entry is about.'),
  documentUrl: z.string().nullable().describe('Link to that document.'),
  documentLabel: z.string().nullable().describe('Its label.'),
  taskId: z.string().nullable().describe('The task made for the entry\'s Task type (Tasks screen, `Task #<id>`), or null.'),
  tasks: z.array(Task).optional().describe('The tasks that belong to the entry, oldest first (API patch 82); left out by older servers, for outside tools, and after a write that did not read them.'),
  assigneeUserId: z.string().nullable().describe('Assigned staff user (the first task assignee when the entry has a task).'),
  assigneeUserIds: z.array(z.string()).describe('The task\'s current assignees, the first first, when the entry has a task; else the assigned staff user, or none.'),
  assigneeContactId: z.string().nullable().describe('Assigned contact (instead of a user).'),
  assigneeLabel: z.string().nullable().describe('Assignee as shown.'),
  performedByUserId: z.string().nullable().describe('Who recorded it.'),
  performedByLabel: z.string().nullable().describe('Their name.'),
  createdAt: z.string().describe('When it was recorded (ISO time).'),
  updatedAt: z.string().nullable().describe('When it last changed (ISO time).'),
  commentCount: z
    .number()
    .int()
    .min(0)
    .optional()
    .describe('How many comments (replies) the entry has (API patch 63); left out by older servers, which means none.'),
  timeEntries: z
    .array(WorkstreamLinkedTimeEntry)
    .optional()
    .describe('The time entries made from this entry (its WIP; docs/21 stage B, API patch 131), oldest first; left out by older servers, which means none.'),
  aiKey: WorkstreamAiKey.nullable()
    .optional()
    .describe('The AI connector key that made the entry (its badge, docs/24, API patch 135), or null; left out by older servers, which means none.'),
  aiLinks: z
    .array(WorkstreamEntryLink)
    .optional()
    .describe('The links the AI saved with the entry (docs/25, API patch 137), in its order; left out when there are none.'),
})
export type WorkstreamActivity = z.infer<typeof WorkstreamActivity>

/**
 * A comment on an entry: the reply to it (API patch 63, web patch 598, the requester, Nov 30, 2026). Stored in
 * `workstream_activity_comment`, oldest first, plain text; the writer comes from the session. Since API patch 64 its
 * writer may change or delete it (no one else may).
 */
export const WorkstreamComment = z.object({
  id: z.string().describe('Row id (`wsc_<uuid>`).'),
  userId: z.string().describe('Who wrote it.'),
  authorLabel: z.string().describe('Their name.'),
  body: z.string().describe('The comment as plain text.'),
  createdAt: z.string().describe('When it was written (ISO time).'),
  updatedAt: z.string().nullable().optional().describe('When its writer last changed it (ISO time), or null (API patch 64).'),
  byViewer: z.boolean().optional().describe('True when the signed-in person wrote it, so they may change or delete it (API patch 64).'),
})
export type WorkstreamComment = z.infer<typeof WorkstreamComment>

export const WorkstreamCommentParams = z.object({
  wsid: wsid.describe('Public seven-character id of the entry.'),
  commentId: z.string().regex(/^wsc_[A-Za-z0-9-]{1,80}$/, 'A comment id starts with wsc_.').describe('The comment (`wsc_<uuid>`).'),
})
export type WorkstreamCommentParams = z.infer<typeof WorkstreamCommentParams>

export const WorkstreamCommentDeletedData = z.object({
  wsid: z.string().describe('The entry.'),
  commentId: z.string().describe('The deleted comment.'),
  deleted: z.literal(true).describe('Always true.'),
  commentCount: z.number().int().min(0).describe('How many comments the entry has now.'),
})
export type WorkstreamCommentDeletedData = z.infer<typeof WorkstreamCommentDeletedData>

export const WorkstreamCommentsData = z.object({
  wsid: z.string().describe('The entry.'),
  comments: z.array(WorkstreamComment).describe('Every comment, oldest first.'),
})
export type WorkstreamCommentsData = z.infer<typeof WorkstreamCommentsData>

export const WorkstreamCommentBody = z.object({
  body: z.string().trim().min(1, 'Write the comment first.').max(5000).describe('The comment as plain text, 1 to 5,000 characters.'),
})
export type WorkstreamCommentBody = z.infer<typeof WorkstreamCommentBody>

export const WorkstreamCommentSavedData = z.object({
  wsid: z.string().describe('The entry.'),
  comment: WorkstreamComment.describe('The comment as saved (new or changed).'),
  commentCount: z.number().int().min(0).describe('How many comments the entry has now.'),
})
export type WorkstreamCommentSavedData = z.infer<typeof WorkstreamCommentSavedData>

/**
 * True for an entry KR Homebase wrote itself, whose date may not change (API patch 62, web patch 595, the requester,
 * Nov 25, 2026). The API refuses a date change on one (`WORKSTREAM_DATE_LOCKED`) and the editor shows its date
 * without the picker. Two kinds:
 *  - a billing document it sent (invoice, statement, payment receipt, refund notice, a re-send): the entry carries
 *    the stored copy (`documentRecordId`), which no change can remove;
 *  - an email sent from WorkStream: titled `Email to …`, its note opening with `Sent by <name> via KR Homebase.` or
 *    holding the `Gmail message id:` line the send writes. The note is read as plain text, because saving through
 *    the editor stores it as HTML.
 */
export function workstreamDateLocked(entry: Pick<WorkstreamActivity, 'documentRecordId' | 'title' | 'note'>): boolean {
  if (entry.documentRecordId) return true
  if (!entry.title.startsWith('Email to ')) return false
  return /^\s*Sent by .+ via KR Homebase\./.test(entry.note) || /\bGmail message id:/.test(entry.note)
}

/** Several activity types at once, comma-separated (`PhoneCalls,Notes`); checked by the API (WORKSTREAM_SUBGROUP_INVALID). */
const subgroupList = z.string().max(200).optional().describe('Only these activity types, comma-separated (for example `PhoneCalls,Notes`).')

const limit = z.coerce.number().int().min(1).max(100).default(50).describe('Entries per page, 1 to 100 (50 when left out).')
const cursor = z.string().max(500).optional().describe('The `nextCursor` of the previous page.')

/** Exactly one of `clientId` and `leadId` (checked by the API: WORKSTREAM_OWNER_REQUIRED). */
/** More filters (API patch 84): who, when and open tasks; each may be left out, and all that are given must fit. */
const moreFilters = {
  enteredByUserId: id('Only entries this user recorded.').optional(),
  assignedUserId: id('Only entries assigned to this user, or with a task this user is on.').optional(),
  mentionsUserId: id('Only entries whose note tags this user.').optional(),
  from: z.string().datetime({ offset: true }).optional().describe('Only entries whose activity is at or after this time (ISO).'),
  to: z.string().datetime({ offset: true }).optional().describe('Only entries whose activity is before this time (ISO).'),
  openTasks: z.enum(['true']).optional().describe('`true`: only entries with a task that is not finished.'),
}

export const WorkstreamListQuery = z.object({
  clientId: id('Client account id (or give leadId).').optional(),
  leadId: id('Lead id (or give clientId).').optional(),
  matterId: id('Only entries of this matter (a `.0` matter also shows the client\'s older entries that have no matter).').optional(),
  subgroup: WorkstreamSubgroup.optional().describe('Only this activity type.'),
  subgroups: subgroupList,
  assigneeUserId: id('Only entries assigned to this user.').optional(),
  leadStream: z
    .enum(['true'])
    .optional()
    .describe("With `clientId`, `true`: also the LeadStream, the entries written while this client was a lead (they stay on the lead: `leadId` and `lcid` are set, `clientId` is null). Not with a chosen matter, because a lead's entries have none (docs/28, API patch 154)."),
  ...moreFilters,
  limit,
  cursor,
})
export type WorkstreamListQuery = z.infer<typeof WorkstreamListQuery>

/** Whose entries the firm feed shows (API patch 121, the requester, Dec 7, 2026: the Leads button of the Workstream filters). */
export const WorkstreamFeedOwner = z
  .enum(['lead', 'client', 'leadstream'])
  .describe(
    '`lead`: only entries that belong to a lead; `client`: only entries that belong to a client account; `leadstream` (API patch 155): the firm LeadStream, every lead\'s entries with those of each account whose proposal is still open, and the notices of proposals sent, accepted and declined.',
  )
export type WorkstreamFeedOwner = z.infer<typeof WorkstreamFeedOwner>

export const WorkstreamFeedQuery = z.object({
  subgroup: WorkstreamSubgroup.optional().describe('Only this activity type.'),
  subgroups: subgroupList,
  assigneeUserId: id('Only entries assigned to this user.').optional(),
  owner: WorkstreamFeedOwner.optional(),
  practice: z.enum(['true']).optional().describe("`true`: practice accounts' entries are shown too (More filters, Practice accounts). Left out, the firm feed leaves them out (docs/19; the requester, Dec 9, 2026)."),
  proposalNotices: z.enum(['true']).optional().describe('`true`: only the notices KR Homebase writes when a proposal is sent, accepted or declined (API patch 155).'),
  hideOpenProposals: z.enum(['true']).optional().describe('`true`: leave out the entries of accounts whose proposal is still open, people who are not clients yet (API patch 155).'),
  latest: z.enum(['true']).optional().describe('`true`: only the newest entry of each client account or lead, among the entries the other filters find (Clients & Contacts, Recent activity; API patch 155).'),
  ...moreFilters,
  limit,
  cursor,
})
export type WorkstreamFeedQuery = z.infer<typeof WorkstreamFeedQuery>

export const WorkstreamListData = z.object({
  activities: z.array(WorkstreamActivity).describe('Newest first (activity time, then recorded time).'),
  nextCursor: z.string().nullable().describe('Pass as `cursor` for the next page; null when this is the last page.'),
})
export type WorkstreamListData = z.infer<typeof WorkstreamListData>

export const WorkstreamParams = z.object({ wsid: wsid.describe('Public seven-character id.') })
export type WorkstreamParams = z.infer<typeof WorkstreamParams>

const title = z.string().trim().min(1, 'A subject is required.').max(300).describe('Subject line.')
const note = z.string().max(50000).optional().describe('The note as plain text.')
const noteHtml = z.string().max(100000).optional().describe('The note as HTML from the editor; cleaned before it is stored.')
const nextSteps = z.array(z.string().trim().max(500)).max(50).optional().describe('Next steps (blank ones are dropped).')
const activityAt = z.string().datetime({ offset: true }).optional().describe('When it happened (ISO time); now when left out.')
const subgroupSet = z.array(WorkstreamSubgroup).min(1).max(7)
const taskAssignees = z.array(id('A staff user id.')).max(20)

/** The most tasks written with one save of an entry. */
export const WORKSTREAM_MAX_NEW_TASKS = 20

/** A task written together with its entry (API patch 82): the few fields of the row under the editor. */
export const WorkstreamTaskInput = z.object({
  title: z.string().trim().max(300).optional().describe("What is to be done; the entry's title when blank or left out."),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A due date is YYYY-MM-DD.').optional().describe('Due date (`YYYY-MM-DD`).'),
  priority: TaskPriority.optional().describe('Priority; Normal when left out.'),
  assigneeUserIds: taskAssignees.optional().describe("Active staff users, the first first; the entry's assignee when left out, nobody when empty."),
})
export type WorkstreamTaskInput = z.infer<typeof WorkstreamTaskInput>

const newTasks = z
  .array(WorkstreamTaskInput)
  .min(1)
  .max(WORKSTREAM_MAX_NEW_TASKS)
  .optional()
  .describe('New tasks on the entry (API patch 82); the entry gets the Task type when it lacks it. With this, no task is made for the Task type alone.')

export const WorkstreamCreateBody = z
  .object({
    subgroup: WorkstreamSubgroup.describe('The main activity type.'),
    subgroups: subgroupSet.optional().describe('Every activity type of the entry (FB-0016); `subgroup` is added first when the list leaves it out. With `Tasks` among them a task is made on the Tasks screen.'),
    assigneeUserIds: taskAssignees
      .optional()
      .describe('Who the task is assigned to, when the types include Tasks: active staff users, the first first; the first is also the entry\'s assignee. Left out: `assigneeUserId`, else the person recording it. Empty: nobody.'),
    clientId: id('Owning client account (or give leadId).').optional(),
    leadId: id('Owning lead (or give clientId).').optional(),
    matterId: id('The client\'s matter; the client\'s `.0` matter when left out (D12). Not allowed on a lead entry.').optional(),
    tasks: newTasks,
    title,
    note,
    noteHtml,
    nextSteps,
    activityAt,
    assigneeUserId: id('Assigned staff user; the person recording it when no assignee is given.').optional(),
    assigneeContactId: id('Assigned contact instead of a user.').optional(),
    assigneeLabel: z.string().trim().max(200).optional().describe('Assignee as shown (for "Other").'),
    documentRecordId: id('A stored document this entry is about.').optional(),
    documentUrl: z.string().trim().max(2000).optional().describe('Link to that document.'),
    documentLabel: z.string().trim().max(300).optional().describe('Its label.'),
  })
  .refine((value) => Boolean(value.clientId) !== Boolean(value.leadId), { message: 'Give a clientId or a leadId, not both.' })
export type WorkstreamCreateBody = z.infer<typeof WorkstreamCreateBody>

export const WorkstreamUpdateBody = z.object({
  subgroup: WorkstreamSubgroup.optional().describe('The main activity type. Sent alone, it replaces the main type and the other types stay.'),
  subgroups: subgroupSet
    .optional()
    .describe('The whole new set of activity types (FB-0016). The main type stays when it is in the set (or `subgroup` when that is), else the first. Adding Tasks makes the task on the Tasks screen; taking it away leaves the task as it is.'),
  assigneeUserIds: taskAssignees
    .optional()
    .describe('The whole new set of the task\'s assignees (the entry must have the Task type), the first first; the first is also the entry\'s assignee. Empty: nobody.'),
  tasks: newTasks,
  matterId: id('Another matter of the same client.').optional(),
  title: title.optional(),
  note,
  noteHtml: z.string().max(100000).nullable().optional().describe('HTML note; null turns the note back to plain text.'),
  nextSteps,
  activityAt,
  assigneeUserId: id('Assigned staff user; null clears it.').nullable().optional(),
})
export type WorkstreamUpdateBody = z.infer<typeof WorkstreamUpdateBody>

export const WorkstreamMoveBody = z.object({
  clientId: id('The client account the entry moves to.'),
  matterId: id('One of that client\'s matters; the client\'s `.0` matter when left out (D12). D16: an Internal entry on 050.1 is reassigned this way.').optional(),
})
export type WorkstreamMoveBody = z.infer<typeof WorkstreamMoveBody>

export const WorkstreamSavedData = z.object({
  activity: WorkstreamActivity.describe('The entry after the save.'),
  taskError: z
    .string()
    .nullable()
    .optional()
    .describe('Set only when the entry was saved but its task could not be made or reassigned: the error code (the entry stands; save it again with the Task type to try once more).'),
})
export type WorkstreamSavedData = z.infer<typeof WorkstreamSavedData>

export const WorkstreamDeletedData = z.object({
  wsid: z.string().describe('The deleted entry\'s id.'),
  deleted: z.literal(true).describe('Always true.'),
})
export type WorkstreamDeletedData = z.infer<typeof WorkstreamDeletedData>

export const WorkstreamAssignee = z.object({
  id: z.string().describe('User id.'),
  label: z.string().describe('`<staff code> - <name>` (old label).'),
  displayName: z.string().describe('Name.'),
  staffCode: z.string().nullable().describe('Staff code, when the user is an employee.'),
})
export type WorkstreamAssignee = z.infer<typeof WorkstreamAssignee>

export const WorkstreamAssigneesData = z.object({ users: z.array(WorkstreamAssignee).describe('Active staff users, by name.') })
export type WorkstreamAssigneesData = z.infer<typeof WorkstreamAssigneesData>

export const WorkstreamEmailRecipientsQuery = z.object({ clientId: id('Client account id.') })
export type WorkstreamEmailRecipientsQuery = z.infer<typeof WorkstreamEmailRecipientsQuery>

export const WorkstreamEmailRecipient = z.object({
  email: z.string().describe('Address.'),
  label: z.string().describe('Whose address it is.'),
  primary: z.boolean().describe("Suggested in To: a primary address of the account's own contact, or of a member who receives bills (API patch 116; before, any primary address)."),
  receivesBills: z.boolean().optional().describe("The account's own contact or a member marked to receive bills. API patch 116."),
  role: z.string().nullable().optional().describe("What they are to the account: 'Account', or the member's role label (Spouse, Executor). API patch 116."),
})
export type WorkstreamEmailRecipient = z.infer<typeof WorkstreamEmailRecipient>

/**
 * The words a Send dialog shows for a suggested address: the name, and the role when it is a member's
 * ("Jennifer Yeang (Spouse)", "Clint Edward Yates (Executor)"). The account's own contact shows its name alone.
 */
export function recipientSuggestionLabel(recipient: { label: string; role?: string | null }): string {
  return recipient.role && recipient.role !== 'Account' ? `${recipient.label} (${recipient.role})` : recipient.label
}

export const WorkstreamEmailRecipientsData = z.object({
  clientId: z.string().describe('Client account id.'),
  clientNumber: z.string().nullable().describe('Client number.'),
  clientDisplayName: z.string().nullable().describe('Client name.'),
  recipients: z.array(WorkstreamEmailRecipient).describe('Current addresses, primary first. Empty for a practice account: its emails go only to `practice.staff`.'),
  practice: PracticeRecipients.nullable().optional().describe('A practice account (docs/19, migration 155): the staff addresses its emails may go to; the API refuses any other. Null or left out for a real client.'),
})
export type WorkstreamEmailRecipientsData = z.infer<typeof WorkstreamEmailRecipientsData>

const addresses = z.array(z.string().trim().max(320)).max(50)

export const WorkstreamEmailBody = z.object({
  clientId: id('Client account id.'),
  matterId: id('The matter the email is about; the client\'s `.0` matter when left out.').optional(),
  to: addresses.describe('Recipients (at least one to send).'),
  cc: addresses.optional().describe('Copies.'),
  subject: z.string().trim().max(300).describe('Subject; the `[KR <matter number>]` tag is added at the end.'),
  message: z.string().max(50000).describe('The message; blank lines separate paragraphs.'),
})
export type WorkstreamEmailBody = z.infer<typeof WorkstreamEmailBody>

export const WorkstreamEmailPreviewData = z.object({
  subject: z.string().describe('The subject with its tag.'),
  html: z.string().describe('The email body as it will be sent (the logo inline as a data address, for the screen only).'),
})
export type WorkstreamEmailPreviewData = z.infer<typeof WorkstreamEmailPreviewData>

export const WorkstreamEmailSentData = z.object({
  sent: z.literal(true).describe('Always true.'),
  messageId: z.string().nullable().describe('Gmail message id.'),
  to: z.array(z.string()).describe('Recipients.'),
  cc: z.array(z.string()).describe('Copies.'),
  subject: z.string().describe('The subject with its tag.'),
  matterNumber: z.string().describe('The matter it was recorded on.'),
  workstreamWsid: z.string().nullable().describe('The Emails entry, or null if recording it failed.'),
  workstreamError: z.string().nullable().describe('Why the entry was not recorded (the email was still sent).'),
})
export type WorkstreamEmailSentData = z.infer<typeof WorkstreamEmailSentData>

/** The subject with the authoritative `[KR <matter>]` tag at the end; any KR or LN tag already there is removed. */
export function tagEmailSubject(subject: string, matterNumber: string): string {
  const stripped = subject.replace(/\s*\[(?:KR|LN)\s+[A-Za-z0-9][A-Za-z0-9.-]*\]/gi, '').replace(/\s{2,}/g, ' ').trim()
  return stripped ? `${stripped} [KR ${matterNumber}]` : `[KR ${matterNumber}]`
}
