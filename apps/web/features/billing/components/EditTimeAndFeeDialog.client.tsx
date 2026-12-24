'use client'
// file: apps/web/features/billing/components/EditTimeAndFeeDialog.client.tsx
// Ported unchanged from the old app (hb-components/KR-Billing/EditTimeAndFeeDialog.client.tsx) with Billing (plan stages 2 to 4).
// Web patch 711 (the requester, Dec 22, 2026: the Fee field "is not intuitive"): Flat Fee Work's fee list is labeled
// **Assigned FFS** (Flat Fee Service) with an info mark explaining it, and spans two columns; the Client matter list
// moved into the header, on the "Matter-based billing" row at the right, under Pop out. The dialog has a help tour
// (`../trainer/timeEntryTour.tsx`), whose flag sits before Pop out.
// Web patch 712 (the requester, Dec 22, 2026: "Flat Fee Work entries do need to be different"; plan approved):
//  - Flat Fee Work has a pale Sea Teal banner with a teal left bar and "- FFW" after the title.
//  - The Assigned FFS info mark opens a box on click (its tip only says so: the pointer covered a hover tip), and no
//    longer moves the select (it was inside the select's label).
//  - A lock beside the entry's id shows whenever the entry is on an invoice (Flat Fee Work: when its fee is), naming
//    the invoice; a click opens it. Attached: Move and Delete are off. On a locked invoice the fields are read only and
//    Cancel reads Close. An X closes the dialog as Cancel does.
//  - `openPoppedOut` (the invoice editor's double-click) opens the dialog in its own window; when the browser blocks
//    it, the dialog is drawn over the whole page (a portal), never inside the invoice dialog.
// Web patch 713 (the requester, Dec 22, 2026; plan approved):
//  - Entry type adds **Expense Recovery**: a cost the client repays. Quantity × Unit cost (saved in hours and rate),
//    its own categories (`EXPENSE_CATEGORIES`, Filing fees first, then Type your own), no rate class, and its own
//    banner (`STYLES.headerExpense`) with "- Expense" after the title. It locks on an invoice as time does.
//  - Flat Fee Work is free again when its fee is invoiced ("I need flexibility with those work"): it is never on an
//    invoice itself, so its lock is an open padlock that only says where its fee is; Move, Delete and the fields stay on.
// Web patch 715 (docs/26 stage A5; the requester, Dec 23, 2026: "use your recommendation to Use Expense Recovery"):
//  - An Expense Recovery whose matter has a flat fee shows **Covered by FFS**: Not covered (billed, as before) or one of
//    the matter's fees. Covered, it is 0.00 to the client and Not Billable, its quantity × unit cost kept and shown as
//    "$45.00 cost, not billed"; it is saved with `includedIn`, as Flat Fee Work is. Changing the matter uncovers it.
// Web patch 719 (the requester, Dec 23, 2026): Entry type adds **No Charge** and **Pro Bono**: time that keeps its hours
// and standard rate, bills $0.00 and may go on an invoice (`noChargeReason`; rules in `../noCharge.ts`). The rate reads
// "Value (not billed)" with the value beside 0.00, the Billing status stays the person's choice (Bill Next Invoice at
// first), and Save waits for the hours.
// Billing part 7f (Nov 16, 2026, audit item 5): `readOnly` (a billing reader) shows the entry with every field off and
// only a Close button: no Move, Copy, Delete or Save.
// FB-0009 (the requester, Nov 16, 2026): the Billing description box is taller (about seven lines), and Pop out moves
// the dialog into its own browser window to the right of the main window, 30% taller than the dialog, which the person
// can resize; the description box grows with it. It is the same component, so the draft carries over, and closing the
// window brings the dialog back over the page. Saving or cancelling closes the window.
// The requester, Nov 16, 2026: the Client matter list (and Move/Copy's) names each matter, "107.1 · Estate plan", not
// only its number (`matterTitles`, `matterOptionLabel`), and no field can widen the dialog: the three columns are
// `minmax(0,1fr)` and a long title is shortened in the list.
// FB-0007 and FB-0008 (the requester, Nov 17, 2026; web patch 565; rules in `../timeEntryChoices.ts`):
//  - Activity category is a list ending in "Type your own" (which opens a text box), not a text box whose browser
//    suggestions showed only matches of what was typed. Save waits for a category; the field turns red with
//    "Select a category, or type your own." once the person has worked on the entry.
//  - Rate ($/hour) is a list of the firm's billing rate classes (Firm Settings → Billing Rates) and Custom rate. A new
//    entry starts with the signed-in person as staff and their default class (Users, Individual tab); another staff
//    member moves the rate to theirs until a rate is chosen by hand. A saved entry keeps its rate.
//  - Hours and rate show their decimals once the field is left (2 reads 2.0; 380 reads 380.00). "Time" is "Hours"
//    and "Billing per hour" is "Rate ($/hour)", so the two cannot be confused.
//  - Unsaved Changes Standard (root AGENTS.md): Save Changes keeps its place but shows, in Signal Orange, only while
//    the entry differs from what it started as (or a move or copy is open); Cancel, and the browser's Back or Forward,
//    ask "Leave without saving?" (Leave, Stay) while it does.
//  - Flat fees (the requester, Dec 4, 2026; web patch 653): a flat fee is saved with rate 0 and with hours only when its
//    time is tracked, and changing a Time entry to Flat Fee Service starts the Flat Fee Amount at 0 (`chooseKind`).
//  - Web patch 686 (the requester, Dec 8, 2026): a new entry's Billing status starts as "Bill Next Invoice", not
//    "Delay Bill". A saved entry keeps its own status.
//  - Web patch 697 (docs/21 stage B; B002 and B003, the requester, Dec 9, 2026): one dialog for a billing entry, from
//    Entry Context (linked to the note's WSID) or from Time & Fees (not linked). Beside "Billing description" are the
//    microphone, **Tidy** (the AI billing note, with Past billing and Notes beside it; `BillingDescriptionTools`) and
//    the fields Tidy changed (description, hours, category) are marked with an orange dashed border and blue text until
//    the person changes them (`tidyBillingEntry.ts`). A linked entry names its WSID under the title (a link that opens
//    the note in the record panel beside the dialog), and **Read only** sits in the header between the title and Pop out (the requester: "I
//    would like that in the Top area").
//  - Flat Fee Work (docs/26 stage A1, the requester, Dec 21, 2026; web patch 709): the Entry type list adds **Flat Fee
//    Work**, time worked under a flat fee. It is saved as a Time entry with `includedIn` (the fee) at $0.00: the hours
//    and the standard rate are kept, the Rate list reads "Value (not billed)", the amount is 0.00, and the Billing
//    status is fixed (the fee is what is billed). The **Fee** list in place of Track Time names the matter's flat fees,
//    newest first (`flatFees`); a matter with none says so and Save waits. Track Time (internal) is no longer offered on
//    a new flat fee (decision D5): a flat fee saved with tracked time keeps the box.

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { billingRateClassLabel, TIME_ENTRY_ACTIVITY_CATEGORY_MEANINGS, type BillingRateClass, type NoChargeReason } from '@krhomebase/contracts'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { addShellLeaveGuard } from '@/components/shell/shellHistory'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import PopOutBrowserWindow, { openPopoutBrowserWindow } from '@/components/shell/PopOutBrowserWindow.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import type { BillingNoteSimilarEntry, BillingNoteSuggestionData } from '@krhomebase/contracts'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import { tidyResult, workDateForTidy, type TidyField } from '../tidyBillingEntry'
import BillingDescriptionTools, { type BillingTidyTarget } from './BillingDescriptionTools.client'
import { roundMinutesToTenths } from '../timeRounding'
import AccountingDatePicker, { parseAccountingDate } from './AccountingDatePicker.client'
import U6CurrencyInput from '@/components/ui/U6CurrencyInput.client'
import { formatAccountingAmount } from '../formatAccountingAmount'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import type { BillingEntryKind, BillingInvoice, BillingStatus, BillingTimeEntry } from '../types'
import { FLAT_FEE_WORK, feeForMatter, feeOptionLabel, flatFeesOfMatter } from '../flatFeeWork'
import { isNoChargeReason, NO_CHARGE_REASONS, noChargeReasonOf } from '../noCharge'
import { TIME_ENTRY_TOUR_ID } from '../trainer/timeEntryTour'
import { useBillingTour } from '../useBillingTour.client'
import {
  ACTIVITY_CATEGORIES,
  EXPENSE_CATEGORIES,
  CATEGORY_PROBLEM,
  categoryChoiceOf,
  categoryProblem,
  categoryValue,
  CUSTOM_RATE,
  defaultRateClass,
  formatHours,
  formatRate,
  rateChoiceFor,
  startingStaff,
  TYPE_OWN_CATEGORY,
  type CategoryChoice,
} from '../timeEntryChoices'

/**
 * Web patch 711: the box of the info mark beside Assigned FFS (the requester's words, Dec 22, 2026; web patch 712 uses them
 * as given, with "an hourly").
 */
export const ASSIGNED_FFS_HELP =
  'Flat Fee Work must be attached to a Flat Fee Service. Flat Fee Work allows work entries to be recorded that demonstrate time or energy that has been worked on a project but does not have an hourly fee rate associated with the work. Time is still required.'

/** Web patch 719: what each reason means, the tip of its choice in the Entry type list. */
const NO_CHARGE_MEANINGS: Record<NoChargeReason, string> = {
  'No Charge': 'A courtesy on a paying matter: the hours show on the invoice at $0.00.',
  'Pro Bono': 'As No Charge, but saved apart so pro bono hours can be totaled on their own.',
}

/** Hover text on the entry-status info icon. */
export const TIME_FEE_LOCK_HELP =
  'Time and fee entries stay editable until they are attached to a locked invoice. An invoice locks when it is emailed to the client, when it is printed for sending, or when someone locks it by hand. A Super Admin can unlock it.'

export interface EditTimeAndFeeDialogProps {
  entry?: BillingTimeEntry
  /** Invoice the entry is attached to (from entry.invoiceId), if any. A locked one makes the whole entry read-only. */
  attachedInvoice?: Pick<BillingInvoice, 'id' | 'invoiceNumber' | 'locked' | 'status'> | null
  /** Web patch 712: the client's invoices, to find the invoice of a Flat Fee Work entry's fee. */
  invoices?: readonly Pick<BillingInvoice, 'id' | 'invoiceNumber' | 'locked' | 'status'>[]
  /** Web patch 712: open in its own window at once (the invoice editor's double-click); over the page if blocked. */
  openPoppedOut?: boolean
  /** Closes this dialog and opens the invoice editor for the attached invoice. */
  onOpenInvoice?: (invoiceId: string) => void
  matterNumbers: readonly string[]
  /** Each matter's title by its number, so the lists read "107.1 · Estate plan". Absent: the number alone. */
  matterTitles?: Readonly<Record<string, string>>
  staffOptions: readonly { id: string; label: string; defaultRateClassId?: string | null }[]
  /** FB-0008: the firm's active billing rate classes, and who is signed in (a new entry starts with them as staff). */
  billingRates?: BillingRatesForEntry
  onCancel: () => void
  onDelete?: (id: string) => Promise<void>
  onSave: (entry: BillingTimeEntry) => Promise<void>
  /** Part 7f: a billing reader. Every field is off and the footer has only Close. */
  readOnly?: boolean
  /**
   * A new entry's best-guess values (web patch 609, the AI billing note's "Create Billing Entry"): laid over the blank
   * entry, so the form opens dirty and Save Changes shows at once. Ignored when `entry` is given. Web patch 714 (docs/26
   * stage A3): a fee row's + Work gives `kind` Time and `includedIn` (the fee) with its matter, so the dialog opens as
   * Flat Fee Work with that fee chosen.
   */
  prefill?: Partial<Pick<BillingTimeEntry, 'matterNumber' | 'date' | 'description' | 'activityCategory' | 'hours' | 'wsid' | 'kind' | 'includedIn'>>
  /** Web patch 697: the client, for Tidy (the AI billing note). Left out, only the microphone shows. */
  tidy?: BillingTidyTarget
  /**
   * Web patch 709 (docs/26 stage A1): the client's time and fee entries, from which the Fee list takes the matter's flat
   * fees. Left out, Flat Fee Work is offered only for an entry that already is some.
   */
  flatFees?: readonly BillingTimeEntry[]
}

/** The Entry type list's choices: the kinds, Flat Fee Work (a Time entry with a fee), and No Charge and Pro Bono (a Time entry with a reason). */
type EntryTypeChoice = BillingEntryKind | typeof FLAT_FEE_WORK | NoChargeReason

/** FB-0008: what the dialog needs from the billing record to fill a rate. */
export interface BillingRatesForEntry {
  classes: readonly BillingRateClass[]
  viewerUserId?: string
}

const STYLES = {
  backdrop: 'bg-slate-950/40',
  dialog:
    'w-full max-w-3xl overflow-hidden rounded border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) shadow-2xl',
  // In its own window (FB-0009): the whole window, no frame or shadow.
  dialogPopped: 'w-full bg-(--kr-theme-card-surface)',
  popOutButton:
    'px-[6px] py-[2px] gap-[4px] inline-flex shrink-0 items-center rounded-[2px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[9pt] font-semibold text-[var(--kr-theme-text,#243142)] cursor-pointer hover:border-(--kr-theme-accent)',
  popOutIcon: 'size-[12px]',
  // About seven lines in the dialog (FB-0009); in its own window it takes what the window gives it.
  description: 'min-h-[112px] resize-y',
  descriptionPopped: 'min-h-[max(112px,calc(100vh-430px))] resize-y',
  header:
    'border-b border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#eef3f7)]',
  title: 'text-[12pt] font-semibold text-[var(--kr-theme-text,#243142)]',
  intro: 'text-[9pt] text-[var(--kr-theme-text-muted,#526172)]',
  // Web patch 711: the Client matter list in the header: the field's look at a fixed width (no w-full).
  headerMatter:
    'px-1.5 py-1 rounded border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[10pt] text-[var(--kr-theme-text,#243142)] outline-none focus:border-[var(--kr-theme-brand-primary,#21394f)] focus:ring-1 focus:ring-[var(--kr-theme-brand-primary,#21394f)]',
  // Web patch 711: the info mark beside Assigned FFS; web patch 712: a press opens its box.
  infoMark: 'size-[13px] shrink-0 cursor-pointer rounded-full focus:outline-none focus-visible:ring-1 focus-visible:ring-(--kr-theme-accent)',
  infoBox:
    'rounded-[3px] border border-(--kr-theme-teal) bg-(--kr-theme-card-surface) text-[9pt] font-normal leading-[1.3] text-[var(--kr-theme-text,#243142)] shadow-md',
  infoClose: 'size-[12px] shrink-0 cursor-pointer text-[var(--kr-theme-text-muted,#526172)]',
  // Web patch 712: Flat Fee Work's banner, pale Sea Teal with a teal bar on the left (padding cut by 3px for the bar).
  headerWork:
    'border-b border-l-[3px] border-[var(--kr-theme-line,#d7dee5)] border-l-(--kr-theme-teal) bg-[color-mix(in_srgb,var(--kr-theme-teal)_16%,var(--kr-theme-card-surface))] pl-[9px]',
  // Web patch 713: Expense Recovery's banner. THE COLOR TO CHANGE: the token named twice below (now Identifier Blue,
  // --kr-theme-accent2), in border-l-(...) and in the color-mix(...) fill; the 16% is how strong the fill is.
  headerExpense:
    'border-b border-l-[3px] border-[var(--kr-theme-line,#d7dee5)] border-l-(--kr-theme-accent2) bg-[color-mix(in_srgb,var(--kr-theme-accent2)_16%,var(--kr-theme-card-surface))] pl-[9px]',
    //   'border-b border-l-[3px] border-[var(--kr-theme-line,#d7dee5)] border-l-(--kr-theme-danger) bg-[color-mix(in_srgb,var(--kr-theme-danger)_16%,var(--kr-theme-card-surface))] pl-[9px]',
  // Web patch 712: the lock beside the entry's id: muted while the invoice is a draft, amber once it is locked.
  lockButton: 'rounded-[2px] border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[var(--kr-theme-text-muted,#526172)] enabled:cursor-pointer enabled:hover:border-(--kr-theme-accent)',
  lockButtonLocked: 'rounded-[2px] border border-amber-400 bg-amber-50 text-amber-900 enabled:cursor-pointer enabled:hover:border-amber-600',
  closeButton: 'size-[20px] inline-flex shrink-0 items-center justify-center rounded-[2px] text-[var(--kr-theme-text,#243142)] cursor-pointer hover:bg-[var(--kr-theme-line,#d7dee5)]',
  // Public record code: muted monospace, never competes with the surrounding text.
  publicCode: 'font-mono text-[8.5pt] tracking-[0.04em] text-[var(--kr-theme-text-muted,#526172)] opacity-80',
  field:
    'px-1.5 py-1 w-full rounded border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[10pt] text-[var(--kr-theme-text,#243142)] outline-none focus:border-[var(--kr-theme-brand-primary,#21394f)] focus:ring-1 focus:ring-[var(--kr-theme-brand-primary,#21394f)]',
  // FB-0007: the same field in red while it holds no category.
  fieldInvalid:
    'px-1.5 py-1 w-full rounded border border-(--kr-theme-danger) bg-(--kr-theme-card-surface) text-[10pt] text-[var(--kr-theme-text,#243142)] outline-none ring-1 ring-(--kr-theme-danger)',
  // min-w-0: a long choice in a select never widens its column past the dialog.
  label: 'gap-1 grid min-w-0 text-[9pt] font-semibold text-[var(--kr-theme-text-muted,#526172)]',
  button:
    'px-2 py-1 rounded border border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[10pt] font-semibold',
  // Unsaved Changes Standard: Save Changes in Signal Orange with white text, the brightest button on the form.
  saveChanges:
    'px-2 py-1 rounded border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[10pt] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50',
  deleteButton:
    'px-2 py-1 rounded bg-red-700 text-[10pt] font-semibold text-white disabled:opacity-50',
  calculated:
    'px-2 py-1 flex min-h-[42px] items-center justify-between border-2 border-[var(--kr-theme-brand-primary,#21394f)] bg-[var(--kr-theme-muted-surface,#f7f9fb)] text-[10pt]',
  // Entry status: quieter than the calculated box (thin dashed rule, muted text); amber when the invoice is locked.
  entryStatus:
    'px-2 py-1 gap-2 flex min-h-[42px] items-center rounded border border-dashed border-[var(--kr-theme-line,#b8c3cd)] bg-(--kr-theme-card-surface) text-[9pt] text-[var(--kr-theme-text-muted,#526172)]',
  entryStatusLocked:
    'px-2 py-1 gap-2 flex min-h-[42px] items-center rounded border border-amber-400 bg-amber-50 text-[9pt] text-amber-900',
  entryStatusIcon: 'h-4 w-4 shrink-0 cursor-help',
  entryStatusLink: 'font-semibold text-[var(--kr-theme-brand-primary,#21394f)] underline underline-offset-2',
  actionPanel:
    'p-2 gap-2 grid rounded border border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#f7f9fb)]',
  validation: 'font-normal text-red-700',
  // Web patch 709: Flat Fee Work's fixed Billing status, a field that cannot be changed, and its value beside 0.00.
  fixedValue: 'bg-[var(--kr-theme-muted-surface,#eef3f7)] text-[var(--kr-theme-text-muted,#526172)]',
  workValue: 'text-[9pt] text-[var(--kr-theme-text-muted,#526172)]',
  // Web patch 697: a field Tidy changed, as the contact editor marks what the AI read: orange dashed, blue text.
  tidied: 'border-2! border-dashed! border-(--kr-theme-orange)! text-(color:--kr-theme-accent2)!',
  // Read only, in the header (the requester, Dec 9, 2026)
  readOnlyBadge: 'rounded-[2px] border border-amber-400 bg-amber-50 text-[9pt] font-bold text-amber-900',
  similar: 'm-0 text-[9pt] font-normal leading-[1.3] text-(color:--kr-theme-warning)',
  tidyProblem: 'm-0 text-[9pt] font-bold leading-[1.3] text-(color:--kr-theme-danger)',
  tidyNote: 'm-0 text-[9pt] font-normal leading-[1.3] text-(color:--kr-theme-accent2)',
} as const

const LAYOUT_STYLES = {
  // Centered over the working area (right of the left panel, below the title bar), not the whole viewport.
  backdrop: 'p-4 fixed right-0 bottom-0 left-[var(--kr-shell-work-left,0px)] top-[var(--kr-shell-work-top,0px)] flex items-center justify-center',
  backdropLayer: 'z-50',
  // Web patch 711: title and actions on the first row; "Matter-based billing" and the Client matter list on the second.
  // Web patch 712: over the invoice editor (z 50), as Add Open Time & Fees is.
  backdropOverDialog: 'z-[60]',
  header: 'px-3 py-2 gap-x-[8px] gap-y-[3px] grid grid-cols-[minmax(0,1fr)_auto] items-center',
  headerActions: 'gap-[6px] flex items-center justify-end',
  headerMatter: 'w-[260px] max-w-full justify-self-end',
  // The label with its info mark on one line
  labelHead: 'gap-[3px] flex items-center',
  // Web patch 711: Assigned FFS takes the second and third columns.
  wideField: 'sm:col-span-2',
  // Web patch 712: the Assigned FFS box sits under its label row, over the fields below.
  infoAnchor: 'relative',
  infoBox: 'p-[6px] gap-[6px] absolute top-[18px] left-0 z-10 flex max-w-[420px] items-start',
  lockButton: 'ml-[4px] px-[3px] py-[1px] inline-flex align-[-2px] items-center',
  // Three columns that never grow past their share (minmax(0,1fr)), whatever a select holds.
  form: 'p-3 gap-2 grid sm:grid-cols-[repeat(3,minmax(0,1fr))]',
  formRow: 'gap-2 grid sm:grid-cols-[repeat(3,minmax(0,1fr))] sm:col-span-3',
  checkboxColumn: 'gap-1 grid text-[9pt] font-semibold text-[var(--kr-theme-text-muted,#526172)]',
  checkbox: 'gap-2 flex h-[30px] items-center',
  descriptionRow: 'gap-1 grid sm:col-span-3',
  // The label with the microphone and Tidy on its line
  descriptionHead: 'gap-[6px] flex flex-wrap items-center',
  readOnlyBadge: 'px-[6px] py-[2px] gap-[4px] self-center inline-flex shrink-0 items-center',
  // FB-0008: the rate class list, with the Custom rate box beside it when chosen.
  rateRow: 'gap-1 grid grid-cols-[minmax(0,1fr)_88px]',
  // Calculated amount left, entry status right, on one full-width row.
  summaryRow: 'gap-2 flex flex-wrap items-stretch justify-between sm:col-span-3',
  // display:contents so the fieldset's disabled state reaches every field without changing the grid.
  fieldset: 'contents min-w-0 border-0 p-0 m-0',
  actionRow:
    'p-3 flex items-center justify-between gap-2 border-t border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-muted-surface,#f7f9fb)]',
  actionGroup: 'gap-2 flex',
  // Web patch 709: Flat Fee Work's value sits just left of the 0.00.
  workValue: 'mr-[8px] ml-auto pl-[8px]',
  destinationGroup: 'gap-2 flex items-center',
} as const

const STATUSES: BillingStatus[] = ['Delay Bill', 'Bill Next Invoice', 'Billed', 'Not Billable']

/** The longest title shown in a matter list; a longer one ends in "...", so the open list stays near the dialog's width. */
const MATTER_TITLE_MAX = 40

/**
 * A matter as the lists show it: "107.1 · Estate plan" (title shortened to MATTER_TITLE_MAX), or the number alone.
 *
 * @param matterNumber - The matter number, the option's value.
 * @param matterTitles - Titles by number.
 */
export function matterOptionLabel(matterNumber: string, matterTitles?: Readonly<Record<string, string>>): string {
  const title = (matterTitles?.[matterNumber] ?? '').trim()
  if (!title) return matterNumber
  const short = title.length > MATTER_TITLE_MAX ? `${title.slice(0, MATTER_TITLE_MAX - 3).trimEnd()}...` : title
  return `${matterNumber} · ${short}`
}

function currentDisplayDate(): string {
  const date = new Date()
  return [date.getMonth() + 1, date.getDate(), date.getFullYear()]
    .map((part, index) => (index === 2 ? String(part) : String(part).padStart(2, '0')))
    .join('/')
}

function initialEntry(
  entry: BillingTimeEntry | undefined,
  matterNumbers: readonly string[],
  staffOptions: readonly { id: string; label: string; defaultRateClassId?: string | null }[],
  billingRates: BillingRatesForEntry | undefined,
): BillingTimeEntry {
  // FB-0008: a new entry is the signed-in person's, at their default class's rate.
  const staff = startingStaff(staffOptions, billingRates?.viewerUserId)
  const ownClass = staff ? defaultRateClass(staff.id, staffOptions, billingRates?.classes ?? []) : null
  return (
    entry ?? {
      id: `time_${Date.now()}`,
      matterId: '',
      date: currentDisplayDate(),
      matterNumber: matterNumbers[0] ?? '',
      description: '',
      activityCategory: '',
      kind: 'Time',
      hours: 0,
      rate: ownClass?.rate ?? 0,
      amount: 0,
      // A new entry is billed on the next invoice unless the person chooses otherwise (web patch 686, the requester).
      billingStatus: 'Bill Next Invoice',
      staffId: staff?.id ?? '',
      staff: staff?.label ?? '',
      invoiceId: null,
    }
  )
}

/** Compact production add/edit dialog for persisted time and flat-fee entries. */
export default function EditTimeAndFeeDialog({
  entry,
  attachedInvoice,
  invoices,
  openPoppedOut = false,
  onOpenInvoice,
  matterNumbers,
  matterTitles,
  staffOptions,
  billingRates,
  onCancel,
  onDelete,
  onSave,
  readOnly = false,
  prefill,
  tidy,
  flatFees,
}: EditTimeAndFeeDialogProps) {
  // What the entry started as: the form is dirty while it differs (Unsaved Changes Standard).
  const [initial] = useState(() => initialEntry(entry, matterNumbers, staffOptions, billingRates))
  // A prefilled new entry (web patch 609) starts as the blank entry with the suggestion on top, so it is dirty at once.
  const [draft, setDraft] = useState(() => (entry || !prefill ? initial : { ...initial, ...Object.fromEntries(Object.entries(prefill).filter(([, value]) => value !== undefined && value !== null && value !== '')) }))
  const rateClasses = billingRates?.classes ?? []
  // FB-0007: the category list's choice and the "Type your own" words; red only once the person has worked on it.
  // Web patch 713: an Expense Recovery reads its category against the expense list.
  const listOf = (kind: string): readonly CategoryChoice[] => (kind === 'Expense Recovery' ? EXPENSE_CATEGORIES : ACTIVITY_CATEGORIES)
  const [categoryChoice, setCategoryChoice] = useState<CategoryChoice>(() => categoryChoiceOf(draft.activityCategory, listOf(draft.kind)))
  const [ownCategory, setOwnCategory] = useState(() => (categoryChoiceOf(draft.activityCategory, listOf(draft.kind)) === TYPE_OWN_CATEGORY ? draft.activityCategory : ''))
  const [categoryTouched, setCategoryTouched] = useState(false)
  // FB-0008: the rate list's choice; once a rate is chosen by hand (or the entry is saved), staff changes leave it.
  const [rateChoice, setRateChoice] = useState(() => rateChoiceFor(initial.rate, initial.staffId, staffOptions, rateClasses))
  const [rateChosen, setRateChosen] = useState(Boolean(entry))
  // FB-0007: what the hours and rate boxes show; their decimals are written out when the box is left.
  const [hoursText, setHoursText] = useState(() => formatHours(draft.hours))
  const [rateText, setRateText] = useState(() => formatRate(initial.rate))
  // "Leave without saving?": what happens on Leave, while the dialog asks.
  const [leaveTo, setLeaveTo] = useState<(() => void) | null>(null)
  const [dateValid, setDateValid] = useState(() => Boolean(parseAccountingDate(draft.date)))
  const [action, setAction] = useState<'move' | 'copy' | null>(null)
  const [destinationMatter, setDestinationMatter] = useState(draft.matterNumber)
  const [busy, setBusy] = useState(false)
  // FB-0009: the browser window the dialog was popped out into, if it was.
  const [popup, setPopup] = useState<Window | null>(null)
  const formRef = useRef<HTMLFormElement | null>(null)
  // Web patch 711: the help tour greys only this form; it opens by itself only while nothing is changed.
  const [tourHost, setTourHost] = useState<HTMLElement | null>(null)
  // Web patch 697: the description box (the microphone types into it), the line under it, and what Tidy changed.
  const descriptionRef = useRef<HTMLTextAreaElement | null>(null)
  const [dictationLine, setDictationLine] = useState<HTMLDivElement | null>(null)
  const [tidied, setTidied] = useState<ReadonlySet<TidyField>>(() => new Set())
  const [tidyProblem, setTidyProblem] = useState<string | null>(null)
  const [similar, setSimilar] = useState<readonly BillingNoteSimilarEntry[]>([])
  const popupRef = useRef<Window | null>(null)
  popupRef.current = popup
  // Saving, cancelling or closing the billing screen unmounts the dialog: its window goes with it.
  useEffect(() => {
    return () => {
      const open = popupRef.current
      if (open && !open.closed) open.close()
    }
  }, [])
  const isFlatFee = draft.kind === 'Flat Fee Service'
  // Web patch 709: work under a flat fee (a Time entry with its fee); `includedIn` '' means Flat Fee Work, no fee yet.
  const isWork = draft.kind === 'Time' && draft.includedIn != null
  // Web patch 719: No Charge or Pro Bono, 0.00 to the client with its hours and rate kept; null for any other entry.
  const noCharge = noChargeReasonOf(draft)
  // Web patch 713: a cost the client repays, quantity (hours) × unit cost (rate).
  const isExpense = draft.kind === 'Expense Recovery'
  // Web patch 715 (docs/26 stage A5): an expense its flat fee covers, 0.00 to the client, its cost kept.
  const isCoveredExpense = isExpense && Boolean(draft.includedIn)
  // Web patch 712: the invoice the entry is on, or, for saved Flat Fee Work, the invoice its fee is on.
  const savedFee = entry?.includedIn ? (flatFees ?? []).find((fee) => fee.id === entry.includedIn) : undefined
  const feeInvoice = !attachedInvoice && savedFee?.invoiceId ? (invoices ?? []).find((invoice) => invoice.id === savedFee.invoiceId) ?? null : null
  const attached = entry ? attachedInvoice ?? feeInvoice ?? null : null
  const throughFee = Boolean(attached && !attachedInvoice)
  // Web patch 713: only the entry's own invoice holds it; Flat Fee Work whose fee is invoiced stays free.
  const onInvoice = Boolean(entry && attachedInvoice)
  /** On a locked invoice: every field and Save are off, Cancel reads Close; Copy stays available. */
  const locked = Boolean(onInvoice && attachedInvoice?.locked)
  // On an invoice at all: Move and Delete are off (take it off the invoice first).
  const moveDeleteHelp = onInvoice ? `Take it off invoice #${attachedInvoice?.invoiceNumber || 'draft'} first.` : undefined
  const [infoOpen, setInfoOpen] = useState(false)
  const matterFees = useMemo(() => flatFeesOfMatter(flatFees ?? [], draft.matterNumber), [draft.matterNumber, flatFees])
  // Flat Fee Work is offered when there are fees to choose from, or the entry already is some.
  const offerWork = Boolean(flatFees) || isWork
  const effectiveHours = isFlatFee && !draft.internalTimeTracked ? 0 : draft.hours
  // The work's standard value (hours × rate), shown and kept, never billed.
  const workValue = isWork || isCoveredExpense || noCharge ? effectiveHours * draft.rate : 0
  const total = useMemo(
    () => (isFlatFee ? draft.amount : isWork || isCoveredExpense || noCharge ? 0 : effectiveHours * draft.rate),
    [draft.amount, draft.rate, effectiveHours, isFlatFee, isWork, isCoveredExpense, noCharge],
  )
  // Track Time (internal) shows only on a flat fee saved with tracked time (decision D5).
  const showTrackTime = isFlatFee && Boolean(initial.kind === 'Flat Fee Service' && initial.internalTimeTracked)
  const timeValid = isExpense || !effectiveHours || roundMinutesToTenths(effectiveHours * 60) === effectiveHours
  const categoryIssue = categoryProblem(categoryChoice, ownCategory)
  const showCategoryIssue = Boolean(categoryIssue) && !readOnly && !locked && (categoryTouched || Boolean(draft.description.trim()) || draft.hours > 0)
  // Unsaved Changes Standard: dirty while the entry differs from what it started as, or a move or copy is open.
  const dirty = !readOnly && (JSON.stringify(draft) !== JSON.stringify(initial) || action !== null)
  const tour = useBillingTour(TIME_ENTRY_TOUR_ID, tourHost, true, !dirty)
  const canSave =
    dateValid &&
    !categoryIssue &&
    Boolean(draft.matterNumber) &&
    Boolean(draft.description.trim()) &&
    timeValid &&
    // Flat Fee Work needs its fee and its hours (the API checks again).
    (!isWork || (Boolean(draft.includedIn) && draft.hours > 0)) &&
    // No Charge and Pro Bono need the hours worked.
    (!noCharge || draft.hours > 0) &&
    // An Expense Recovery needs a quantity and a unit cost.
    (!isExpense || (draft.hours > 0 && draft.rate > 0)) &&
    draft.rate >= 0 &&
    total >= 0 &&
    !busy &&
    // A locked entry cannot be saved or moved, but a copy of it is a new entry and may be.
    (!locked || action === 'copy') &&
    !readOnly
  function update(patch: Partial<BillingTimeEntry>): void {
    setDraft((current) => ({ ...current, ...patch }))
    // A field the person changes is theirs again: its Tidy mark goes.
    const touched = (Object.keys(patch) as string[]).filter((key): key is TidyField => key === 'description' || key === 'hours' || key === 'activityCategory')
    if (touched.length) setTidied((current) => (touched.some((key) => current.has(key)) ? new Set([...current].filter((key) => !touched.includes(key))) : current))
  }
  /** Tidy's answer (web patch 697): laid over the entry, each changed field marked. */
  function applyTidy(answer: BillingNoteSuggestionData): void {
    const { patch, changed } = tidyResult(draft, answer)
    setDraft((current) => ({ ...current, ...patch }))
    if (patch.hours !== undefined) setHoursText(formatHours(patch.hours))
    if (patch.activityCategory !== undefined) {
      const list = listOf(draft.kind)
      setCategoryChoice(categoryChoiceOf(patch.activityCategory, list))
      if (categoryChoiceOf(patch.activityCategory, list) === TYPE_OWN_CATEGORY) setOwnCategory(patch.activityCategory)
    }
    setTidied(new Set(changed))
    setSimilar(answer.similarEntries)
    setTidyProblem(changed.length ? null : 'Tidy found nothing to change.')
  }
  /** The look of a field Tidy may mark. */
  const markOf = (field: TidyField, base: string) => (tidied.has(field) ? `${base} ${STYLES.tidied}` : base)
  /**
   * Entry type. Changing a Time entry to Flat Fee Service starts the Flat Fee Amount at 0: the time entry's amount
   * (hours × rate) is not a flat fee, and before web patch 653 it stayed in the box and digits typed there were added to
   * it (the requester, Dec 4, 2026: "the Rate ... had been added to the flat fee"). The rate stays in the draft only so
   * that changing back to Time keeps it; a flat fee is saved with no rate.
   */
  function chooseKind(choice: EntryTypeChoice): void {
    // Null takes a saved reason off; an entry that never had one keeps its own value, so changing back is not a change.
    const noReason = initial.noChargeReason ? null : initial.noChargeReason
    // Web patch 709: Flat Fee Work is a Time entry with its fee, the matter's newest at first; leaving it drops the fee.
    if (choice === FLAT_FEE_WORK) {
      if (!isWork) update({ kind: 'Time', includedIn: feeForMatter(null, matterFees), amount: 0, noChargeReason: noReason })
      return
    }
    // Web patch 719: No Charge and Pro Bono are a Time entry with a reason; every other choice takes the reason off.
    const reason = isNoChargeReason(choice) ? choice : null
    const kind: BillingEntryKind = isNoChargeReason(choice) ? 'Time' : choice
    if (kind === draft.kind && !isWork && reason === noCharge) return
    const noChargeReason = reason ?? noReason
    // Work under a fee is Not Billable; time with a reason goes on the next invoice unless the person says otherwise.
    const status = reason && (isWork || isCoveredExpense) ? { billingStatus: 'Bill Next Invoice' as BillingStatus } : {}
    // Web patch 713: into or out of Expense Recovery the category list changes, so the category starts again; an
    // expense starts at 1 × $0.00, and time going back takes the person's default rate.
    if (kind === 'Expense Recovery' || draft.kind === 'Expense Recovery') {
      setCategoryTouched(false)
      setCategoryChoice('')
      setOwnCategory('')
      if (kind === 'Expense Recovery') {
        setRateText(formatRate(0))
        update({ kind, includedIn: null, noChargeReason, hours: 1, rate: 0, amount: 0, activityCategory: '', internalTimeTracked: false })
        return
      }
      const theirs = defaultRateClass(draft.staffId, staffOptions, rateClasses)
      if (theirs) {
        setRateChoice(theirs.id)
        setRateText(formatRate(theirs.rate))
      }
      update({ kind, includedIn: null, noChargeReason, hours: 0, amount: 0, activityCategory: '', ...status, ...(theirs ? { rate: theirs.rate } : {}) })
      return
    }
    update(kind === 'Flat Fee Service' ? { kind, amount: 0, includedIn: null, noChargeReason } : { kind, includedIn: null, noChargeReason, ...status })
  }
  /** The entry type the list shows. */
  const entryType: EntryTypeChoice = isWork ? FLAT_FEE_WORK : noCharge ?? draft.kind
  /** FB-0007: a category chosen from the list, or "Type your own" (the typed words are the category). */
  function chooseCategory(choice: CategoryChoice): void {
    setCategoryChoice(choice)
    setCategoryTouched(true)
    update({ activityCategory: categoryValue(choice, ownCategory) })
  }
  /** FB-0008: a class's rate, or Custom rate (the box keeps the rate the entry has). */
  function chooseRate(choice: string): void {
    setRateChoice(choice)
    setRateChosen(true)
    const chosen = rateClasses.find((item) => item.id === choice)
    if (chosen) {
      update({ rate: chosen.rate })
      setRateText(formatRate(chosen.rate))
    }
  }
  /** Cancel, Back or Forward: at once when nothing changed, else after "Leave without saving?". */
  function leave(then: () => void): void {
    if (dirty) setLeaveTo(() => then)
    else then()
  }
  // While the entry is dirty, the browser's Back and Forward ask first too (the shell's leave guard).
  const leaveRef = useRef(leave)
  leaveRef.current = leave
  useEffect(() => {
    if (!dirty) return
    return addShellLeaveGuard({ blocks: () => true, ask: (proceed) => leaveRef.current(() => { onCancel(); proceed() }) })
  }, [dirty, onCancel])
  // The Log out button asks "Leave without saving?" while the entry is dirty (web patch 566).
  useReportUnsavedChanges('time-entry', dirty)
  /**
   * Pops the dialog out into its own window, to the right of the main window when the screen has room, 30% taller
   * than the dialog is now. Opened here, in the click, or the browser blocks it.
   */
  function popOut(): void {
    const rect = formRef.current?.getBoundingClientRect()
    const height = Math.round((rect?.height ?? 560) * 1.3) + 60
    const width = Math.round(rect?.width ?? 768) + 24
    const opened = openPopoutBrowserWindow(0, { width, height, side: 'beside' })
    if (opened) setPopup(opened)
  }
  // Web patch 712: the invoice editor's double-click opens the entry in its own window at once (the double-click is
  // still the person's press, so the browser allows it); a blocked window leaves the dialog over the page.
  const poppedOnce = useRef(false)
  useEffect(() => {
    if (!openPoppedOut || poppedOnce.current) return
    poppedOnce.current = true
    popOut()
    // popOut reads only the form's size; it runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openPoppedOut])
  async function submitEntry(): Promise<void> {
    setBusy(true)
    try {
      await onSave({
        ...draft,
        id: action === 'copy' ? `${draft.id}-copy-${Date.now()}` : draft.id,
        matterNumber: action === 'move' ? destinationMatter : draft.matterNumber,
        // A flat fee carries no rate, and no hours unless its time is tracked (web patch 653): a rate left over from
        // the person's default class used to reach the invoice.
        hours: effectiveHours,
        rate: isFlatFee ? 0 : draft.rate,
        amount: total,
        // Web patch 709: an ordinary entry carries no fee; Flat Fee Work keeps its own, and (web patch 715) so does an
        // expense its fee covers.
        includedIn: isWork || isCoveredExpense ? draft.includedIn : null,
        // Web patch 719: why the time bills nothing, or null for every other entry.
        noChargeReason: noCharge,
        ...(isCoveredExpense ? { billingStatus: 'Not Billable' as BillingStatus } : {}),
      })
    } finally {
      setBusy(false)
    }
  }
  const form = (
      <form
        ref={(node) => {
          formRef.current = node
          setTourHost(node)
        }}
        aria-label={entry ? 'Edit time and fee entry' : 'Add time and fee entry'}
        className={popup ? STYLES.dialogPopped : STYLES.dialog}
        data-kr-id="edit-time-and-fee-dialog"
        onSubmit={(event) => {
          event.preventDefault()
          if (canSave) void submitEntry()
        }}
      >
        {/* Entry dialog header: identify the persisted client-matter billing context. */}
        <header className={`${LAYOUT_STYLES.header} ${isWork ? STYLES.headerWork : isExpense ? STYLES.headerExpense : STYLES.header}`} data-kr-element="edit-time-fee-header">
          <h2 className={STYLES.title} data-kr-element="edit-time-fee-title">
            {entry ? (readOnly ? 'Time and fee entry (read only)' : 'Edit time and fee entry') : 'Add billing entry'}
            {/* Web patch 712: Flat Fee Work says so in its title */}
            {isWork ? ' - FFW' : isExpense ? ' - Expense' : noCharge ? ` - ${noCharge}` : ''}
          </h2>
          <div className={LAYOUT_STYLES.headerActions}>
            {/* Read only, between the title and Pop out (web patch 697) */}
            {readOnly && !onInvoice ? (
              <span className={`${LAYOUT_STYLES.readOnlyBadge} ${STYLES.readOnlyBadge}`} data-kr-element="edit-time-fee-read-only" title={locked ? TIME_FEE_LOCK_HELP : 'You may read billing entries, not change them.'}>
                <KRHomebaseIcon className={STYLES.popOutIcon} name="lock" />
                Read only
              </span>
            ) : null}
            {/* Web patch 711: the help tour's flag */}
            {tour.button}
            {/* FB-0009: move the dialog into its own resizable window (not shown once it is in one) */}
            {popup ? null : (
              <button className={STYLES.popOutButton} data-kr-action="edit-time-fee-pop-out" title="Pop out into its own window (to the right; resize it as you like)" type="button" onClick={popOut}>
                <KRHomebaseIcon className={STYLES.popOutIcon} name="external-link" />
                Pop out
              </button>
            )}
            {/* Web patch 712: close, as Cancel or Close does */}
            <button aria-label="Close" className={STYLES.closeButton} data-kr-action="edit-time-fee-close" title="Close" type="button" onClick={() => (readOnly || locked ? onCancel() : leave(onCancel))}>
              <KRHomebaseIcon className={STYLES.popOutIcon} name="close" />
            </button>
          </div>
          <p className={STYLES.intro}>
            Matter-based billing
            {entry?.bcid ? <span className={STYLES.publicCode} data-kr-element="edit-time-fee-bcid" title="Billing Code ID (bcid)"> · #{entry.bcid}</span> : null}
            {/* Web patch 712: on an invoice (Flat Fee Work: its fee is); a click opens the invoice. */}
            {attached ? (
              <button
                aria-label={attachedLockText(attached, throughFee, savedFee?.bcid ?? undefined)}
                className={`${LAYOUT_STYLES.lockButton} ${attached.locked && !throughFee ? STYLES.lockButtonLocked : STYLES.lockButton}`}
                data-kr-action="edit-time-fee-lock"
                aria-disabled={!onOpenInvoice}
                title={`${attachedLockText(attached, throughFee, savedFee?.bcid ?? undefined)}${onOpenInvoice ? ' Click to open the invoice.' : ''}`}
                type="button"
                onClick={() => onOpenInvoice?.(attached.id)}
              >
                {/* Web patch 713: an open padlock for Flat Fee Work, which its fee's invoice does not hold. */}
                <KRHomebaseIcon className={STYLES.popOutIcon} name={throughFee ? 'unlock' : 'lock'} />
              </button>
            ) : null}
            {/* Web patch 697: the WorkStream note this entry was made from, opened in the record panel to read */}
            {draft.wsid ? (
              <span data-kr-element="edit-time-fee-wsid">
                {' · From note '}
                <KRCodeLink code={draft.wsid} kind="workstream" title={`Read WorkStream entry ${draft.wsid} (opens beside the dialog)`} />
              </span>
            ) : null}
          </p>
          {/* Web patch 711: the Client matter list, at the right of the "Matter-based billing" row. Outside the
              fieldset, so it is switched off here the same way. */}
          <select
            aria-label="Client matter"
            className={`${LAYOUT_STYLES.headerMatter} ${STYLES.headerMatter}`}
            data-kr-element="edit-time-fee-client-matter"
            disabled={locked || busy || readOnly}
            title={`Client matter: ${matterOptionLabel(draft.matterNumber, matterTitles)}`}
            value={draft.matterNumber}
            onChange={(event) =>
              update(
                // Web patch 709: Flat Fee Work follows its matter to that matter's newest fee.
                isWork
                  ? { matterNumber: event.target.value, includedIn: feeForMatter(draft.includedIn, flatFeesOfMatter(flatFees ?? [], event.target.value)) }
                  : // Web patch 715: a covered expense's fee is of the old matter, so it is billed again until one is chosen.
                    isCoveredExpense
                    ? { matterNumber: event.target.value, includedIn: null }
                    : { matterNumber: event.target.value },
              )
            }
          >
            {matterNumbers.map((matter) => (
              <option key={matter} value={matter}>
                {matterOptionLabel(matter, matterTitles)}
              </option>
            ))}
          </select>
        </header>
        {/* Entry fields: explicit rows preserve the three-column form rhythm. */}
        <div className={LAYOUT_STYLES.form}>
          <fieldset className={LAYOUT_STYLES.fieldset} data-kr-element="edit-time-fee-fields" disabled={locked || busy || readOnly}>
          <div className={LAYOUT_STYLES.formRow} data-kr-element="edit-time-fee-entry-type-row">
            <label className={STYLES.label}>
              Entry type
              <select
                className={STYLES.field}
                data-kr-element="edit-time-fee-entry-type"
                value={entryType}
                onChange={(event) => chooseKind(event.target.value as EntryTypeChoice)}
              >
                <option>Time</option>
                {/* Web patch 719: time that bills nothing, with its hours and rate kept */}
                {NO_CHARGE_REASONS.map((reason) => (
                  <option key={reason} title={NO_CHARGE_MEANINGS[reason]} value={reason}>
                    {reason}
                  </option>
                ))}
                <option>Flat Fee Service</option>
                {offerWork ? <option value={FLAT_FEE_WORK}>{FLAT_FEE_WORK}</option> : null}
                <option>Expense Recovery</option>
              </select>
            </label>
            {/* Web patch 709: Flat Fee Work chooses its fee here; a flat fee saved with tracked time keeps Track Time. */}
            {isWork ? (
              <label className={`${STYLES.label} ${LAYOUT_STYLES.wideField} ${LAYOUT_STYLES.infoAnchor}`}>
                <span className={LAYOUT_STYLES.labelHead}>
                  Assigned FFS
                  {/* Web patch 712: a press opens the box. A span, not a button: the fieldset switches buttons off, and
                      the box should open on a locked entry too. preventDefault keeps the press from the select. */}
                  <span
                    aria-expanded={infoOpen}
                    aria-label="About Assigned FFS"
                    className={STYLES.infoMark}
                    data-kr-action="edit-time-fee-included-in-info"
                    role="button"
                    tabIndex={0}
                    title="Click for more information"
                    onClick={(event) => {
                      event.preventDefault()
                      event.stopPropagation()
                      setInfoOpen((open) => !open)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        setInfoOpen((open) => !open)
                      } else if (event.key === 'Escape' && infoOpen) {
                        event.preventDefault()
                        setInfoOpen(false)
                      }
                    }}
                  >
                    <KRHomebaseIcon className="size-full" name="info-dark" />
                  </span>
                </span>
                {infoOpen ? (
                  <span className={`${LAYOUT_STYLES.infoBox} ${STYLES.infoBox}`} data-kr-element="edit-time-fee-included-in-info-box" role="note" onClick={(event) => event.preventDefault()}>
                    <span>{ASSIGNED_FFS_HELP}</span>
                    <span aria-label="Close" className={STYLES.infoClose} role="button" tabIndex={0} title="Close" onClick={() => setInfoOpen(false)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') { event.preventDefault(); setInfoOpen(false) } }}>
                      <KRHomebaseIcon className="size-full" name="close" />
                    </span>
                  </span>
                ) : null}
                {matterFees.length || draft.includedIn ? (
                  <select
                    className={STYLES.field}
                    data-kr-element="edit-time-fee-included-in"
                    title="The Flat Fee Service (FFS) this work is included in. Its value is shown on the fee, never billed."
                    value={draft.includedIn ?? ''}
                    onChange={(event) => update({ includedIn: event.target.value })}
                  >
                    {matterFees.some((fee) => fee.id === draft.includedIn) || !draft.includedIn ? null : (
                      <option value={draft.includedIn}>The fee saved with this work</option>
                    )}
                    {matterFees.map((fee) => (
                      <option key={fee.id} value={fee.id}>
                        {feeOptionLabel(fee)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className={STYLES.validation} data-kr-element="edit-time-fee-no-fee" role="alert">
                    This matter has no flat fee. Add the fee first.
                  </span>
                )}
              </label>
            ) : isExpense && (matterFees.length || draft.includedIn) ? (
              // Web patch 715 (docs/26 stage A5): an expense may be covered by a flat fee of the matter (0.00 to the
              // client, its cost kept and shown under the fee), or billed as usual.
              <label className={`${STYLES.label} ${LAYOUT_STYLES.wideField}`}>
                Covered by FFS
                <select
                  className={STYLES.field}
                  data-kr-element="edit-time-fee-expense-included-in"
                  title="Choose the Flat Fee Service (FFS) that covers this expense: the client is not charged for it, and its cost shows under the fee. Not covered: billed to the client as quantity × unit cost."
                  value={draft.includedIn ?? ''}
                  onChange={(event) => update({ includedIn: event.target.value || null, billingStatus: (event.target.value ? 'Not Billable' : 'Bill Next Invoice') as BillingStatus })}
                >
                  <option value="">Not covered (billed to the client)</option>
                  {matterFees.some((fee) => fee.id === draft.includedIn) || !draft.includedIn ? null : (
                    <option value={draft.includedIn}>The fee saved with this expense</option>
                  )}
                  {matterFees.map((fee) => (
                    <option key={fee.id} value={fee.id}>
                      {feeOptionLabel(fee)}
                    </option>
                  ))}
                </select>
              </label>
            ) : showTrackTime ? (
              <div className={LAYOUT_STYLES.checkboxColumn}>
                <span className="h-[13px]" aria-hidden="true">
                  &nbsp;
                </span>
                <label className={LAYOUT_STYLES.checkbox}>
                  <input
                    aria-label="Track Time (internal)"
                    checked={Boolean(draft.internalTimeTracked)}
                    type="checkbox"
                    onChange={(event) => update({ internalTimeTracked: event.target.checked })}
                  />
                  Track Time (internal)
                </label>
              </div>
            ) : (
              <span aria-hidden="true" />
            )}
          </div>
          <div className={LAYOUT_STYLES.formRow} data-kr-element="edit-time-fee-details-row">
            {/* FB-0007: the category list; "Type your own" opens a box for the person's own words. */}
            <div className={STYLES.label} data-kr-element="edit-time-fee-category">
              <label htmlFor="edit-time-fee-category-choice">{isExpense ? 'Expense category' : 'Activity category'}</label>
              <select
                aria-describedby={showCategoryIssue ? 'edit-time-fee-category-problem' : undefined}
                aria-invalid={showCategoryIssue}
                className={showCategoryIssue && categoryChoice !== TYPE_OWN_CATEGORY ? STYLES.fieldInvalid : markOf('activityCategory', STYLES.field)}
                data-kr-element="edit-time-fee-category-choice"
                id="edit-time-fee-category-choice"
                value={categoryChoice}
                onBlur={() => setCategoryTouched(true)}
                onChange={(event) => chooseCategory(event.target.value as CategoryChoice)}
              >
                <option value="">Select a category</option>
                {isExpense
                  ? EXPENSE_CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))
                  : ACTIVITY_CATEGORIES.map((category) => (
                      <option key={category} value={category} title={TIME_ENTRY_ACTIVITY_CATEGORY_MEANINGS[category]}>
                        {category}
                      </option>
                    ))}
                <option value={TYPE_OWN_CATEGORY}>Type your own</option>
              </select>
              {categoryChoice === TYPE_OWN_CATEGORY ? (
                <input
                  aria-invalid={showCategoryIssue}
                  aria-label="Your own category"
                  className={showCategoryIssue ? STYLES.fieldInvalid : markOf('activityCategory', STYLES.field)}
                  data-kr-element="edit-time-fee-category-own"
                  maxLength={80}
                  placeholder="Type your own category"
                  value={ownCategory}
                  onBlur={() => setCategoryTouched(true)}
                  onChange={(event) => {
                    setOwnCategory(event.target.value)
                    update({ activityCategory: event.target.value.trim() })
                  }}
                />
              ) : null}
              {showCategoryIssue ? (
                <span className={STYLES.validation} id="edit-time-fee-category-problem" role="alert">
                  {CATEGORY_PROBLEM}
                </span>
              ) : null}
            </div>
            <label className={STYLES.label}>
              Transaction date
              <AccountingDatePicker
                className={STYLES.field}
                dataKrElement="billing-time-fee-date"
                value={draft.date}
                onChange={(value) => update({ date: value })}
                onValidationChange={setDateValid}
              />
            </label>
            <label className={STYLES.label}>
              Billing status
              {/* Web patch 709: Flat Fee Work is never billed; its fee is. */}
              {isWork || isCoveredExpense ? (
                <span className={`${STYLES.field} ${STYLES.fixedValue}`} data-kr-element="edit-time-fee-work-status" title={isWork ? 'Flat Fee Work is never billed on its own: it shows under its fee.' : 'A covered expense is never billed on its own: its cost shows under its fee.'}>
                  Included in the fee
                </span>
              ) : (
                <select
                  className={STYLES.field}
                  value={draft.billingStatus}
                  onChange={(event) => update({ billingStatus: event.target.value as BillingStatus })}
                >
                  {STATUSES.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              )}
            </label>
          </div>
          <div className={LAYOUT_STYLES.formRow} data-kr-element="edit-time-fee-amount-row">
            <label className={STYLES.label}>
              {isExpense ? 'Quantity' : 'Hours'}
              <input
                className={`${markOf('hours', STYLES.field)} disabled:bg-slate-100`}
                data-kr-element={isExpense ? 'edit-time-fee-quantity' : 'edit-time-fee-hours'}
                disabled={isFlatFee && !draft.internalTimeTracked}
                min="0"
                step={isExpense ? '0.01' : '0.1'}
                type="number"
                value={hoursText}
                onBlur={() => setHoursText(isExpense ? (draft.hours > 0 ? String(draft.hours) : '') : formatHours(draft.hours))}
                onChange={(event) => {
                  setHoursText(event.target.value)
                  update({ hours: Number(event.target.value) || 0 })
                }}
              />
              {!timeValid ? (
                <span className={STYLES.validation}>
                  Time must use six-minute increments (0.1 hour).
                </span>
              ) : null}
            </label>
            {/* Flat fee: cents-shift entry (1 2 4 5 6 → $124.56); hourly: plain rate. */}
            <label className={STYLES.label}>
              {isFlatFee ? 'Flat Fee Amount' : isWork || noCharge ? 'Value (not billed)' : isExpense ? 'Unit cost ($)' : 'Rate ($/hour)'}
              {isExpense ? (
                // Web patch 713: an expense has a unit cost of its own, never a rate class.
                <input
                  aria-label="Unit cost ($)"
                  className={STYLES.field}
                  data-kr-element="edit-time-fee-unit-cost"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  type="number"
                  value={rateText}
                  onBlur={() => setRateText(formatRate(draft.rate))}
                  onChange={(event) => {
                    setRateText(event.target.value)
                    update({ rate: Number(event.target.value) || 0 })
                  }}
                />
              ) : isFlatFee ? (
                <U6CurrencyInput
                  aria-label="Flat Fee Amount"
                  className={STYLES.field}
                  data-kr-element="edit-time-fee-flat-amount"
                  value={draft.amount}
                  onChange={(dollars) => update({ amount: dollars })}
                />
              ) : (
                // FB-0008: the firm's rate classes and Custom rate; the box for a custom rate sits beside the list.
                <span className={rateChoice === CUSTOM_RATE ? LAYOUT_STYLES.rateRow : undefined}>
                  {rateClasses.length ? (
                    <select
                      aria-label="Rate class"
                      className={STYLES.field}
                      data-kr-element="edit-time-fee-rate-class"
                      title={rateChoice === CUSTOM_RATE ? 'Custom rate' : billingRateClassLabel(rateClasses.find((item) => item.id === rateChoice) ?? { label: '', rate: draft.rate })}
                      value={rateChoice}
                      onChange={(event) => chooseRate(event.target.value)}
                    >
                      {rateClasses.map((item) => (
                        <option key={item.id} value={item.id}>
                          {billingRateClassLabel(item)}
                        </option>
                      ))}
                      <option value={CUSTOM_RATE}>Custom rate</option>
                    </select>
                  ) : null}
                  {rateChoice === CUSTOM_RATE || !rateClasses.length ? (
                    <input
                      aria-label="Rate ($/hour)"
                      className={STYLES.field}
                      data-kr-element="edit-time-fee-rate"
                      inputMode="decimal"
                      min="0"
                      step="0.01"
                      type="number"
                      value={rateText}
                      onBlur={() => setRateText(formatRate(draft.rate))}
                      onChange={(event) => {
                        setRateText(event.target.value)
                        setRateChosen(true)
                        update({ rate: Number(event.target.value) || 0 })
                      }}
                    />
                  ) : null}
                </span>
              )}
            </label>
            <label className={STYLES.label}>
              Staff
              <select
                className={STYLES.field}
                value={draft.staffId}
                onChange={(event) => {
                  const selected = staffOptions.find((option) => option.id === event.target.value)
                  // FB-0008: a new entry's rate follows the staff member's default class until one is chosen by hand.
                  const theirs = !rateChosen && !isFlatFee && !isExpense ? defaultRateClass(event.target.value, staffOptions, rateClasses) : null
                  if (theirs) {
                    setRateChoice(theirs.id)
                    setRateText(formatRate(theirs.rate))
                  }
                  update({
                    staffId: event.target.value,
                    staff: selected?.label ?? event.target.value,
                    ...(theirs ? { rate: theirs.rate } : {}),
                  })
                }}
              >
                {staffOptions.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div
            className={`${STYLES.label} ${LAYOUT_STYLES.descriptionRow}`}
            data-kr-element="edit-time-fee-description-row"
          >
            {/* Web patch 697: the microphone and Tidy beside the label */}
            <span className={LAYOUT_STYLES.descriptionHead}>
              <label htmlFor="edit-time-fee-description">Billing description</label>
              <BillingDescriptionTools
                description={draft.description}
                disabled={locked || busy || readOnly}
                line={dictationLine}
                matterNumber={draft.matterNumber}
                onProblem={setTidyProblem}
                onTidied={applyTidy}
                textRef={descriptionRef}
                tidy={tidy}
                workDate={workDateForTidy(draft.date)}
              />
            </span>
            <textarea
              ref={descriptionRef}
              className={`${markOf('description', STYLES.field)} ${popup ? STYLES.descriptionPopped : STYLES.description}`}
              data-kr-element="edit-time-fee-description"
              id="edit-time-fee-description"
              rows={7}
              value={draft.description}
              onChange={(event) => update({ description: event.target.value })}
            />
            <div ref={setDictationLine} />
            {tidied.size ? <p className={STYLES.tidyNote} data-kr-element="edit-time-fee-tidied">Tidy changed the marked fields. Change one to keep your own.</p> : null}
            {similar.map((item, index) => (
              <p className={STYLES.similar} data-kr-element="edit-time-fee-similar" key={index}>
                {`Similar: the entry on ${item.date}${item.matterNumber ? ` (${item.matterNumber})` : ''} sounds like this one${item.reason ? `: ${item.reason}` : ''}. Please review.`}
              </p>
            ))}
            {tidyProblem ? <p className={STYLES.tidyProblem} role="alert">{tidyProblem}</p> : null}
          </div>
          </fieldset>
          <div className={LAYOUT_STYLES.summaryRow}>
            <div className={`${STYLES.calculated}`} data-kr-element="edit-time-fee-calculated-amount">
              <span>Calculated amount</span>
              {/* Web patch 709: Flat Fee Work is 0.00, with its standard value beside it (web patch 719: No Charge and Pro Bono too) */}
              {isWork || isCoveredExpense || noCharge ? (
                <span className={`${LAYOUT_STYLES.workValue} ${STYLES.workValue}`} data-kr-element="edit-time-fee-work-value">
                  {`${formatAccountingAmount(workValue)} ${isCoveredExpense ? 'cost' : 'value'}, not billed`}
                </span>
              ) : null}
              <strong>{formatAccountingAmount(total)}</strong>
            </div>
            <EntryStatus attachedInvoice={attached} locked={locked && !throughFee} onOpenInvoice={onOpenInvoice} throughFee={throughFee} />
          </div>
          {action ? (
            <div
              className={`${STYLES.actionPanel} sm:col-span-3`}
              data-kr-element="edit-time-fee-move-copy-panel"
            >
              <strong className="text-[9pt]">
                {action === 'move'
                  ? 'Move entry to another client matter'
                  : 'Make a copy and move to another client matter.'}
              </strong>
              <div className={LAYOUT_STYLES.destinationGroup}>
                <select
                  aria-label="Destination client matter"
                  className={`${STYLES.field} max-w-xs`}
                  value={destinationMatter}
                  onChange={(event) => setDestinationMatter(event.target.value)}
                >
                  {matterNumbers.map((matter) => (
                    <option key={matter} value={matter}>
                      {matterOptionLabel(matter, matterTitles)}
                    </option>
                  ))}
                </select>
                <button className={STYLES.button} type="button" onClick={() => setAction(null)}>
                  Close
                </button>
              </div>
            </div>
          ) : null}
        </div>
        {/* Entry actions: destructive action stays left; save/cancel remain grouped right. */}
        <footer className={LAYOUT_STYLES.actionRow} data-kr-element="edit-time-fee-footer">
          {/* Part 7f: a reader gets no Move, Copy or Delete (an empty group keeps Close on the right). */}
          {readOnly ? <div className={LAYOUT_STYLES.actionGroup} /> : <div className={LAYOUT_STYLES.actionGroup}>
            <button
              className={STYLES.button}
              disabled={!entry || busy || onInvoice}
              title={moveDeleteHelp}
              type="button"
              onClick={() => setAction('move')}
            >
              Move Entry
            </button>
            <button
              className={STYLES.button}
              disabled={!entry || busy}
              type="button"
              onClick={() => setAction('copy')}
            >
              Copy Entry
            </button>
            <button
              className={STYLES.deleteButton}
              disabled={!entry || !onDelete || busy || onInvoice}
              title={moveDeleteHelp}
              type="button"
              onClick={() => {
                if (entry && onDelete) {
                  setBusy(true)
                  void onDelete(entry.id).finally(() => setBusy(false))
                }
              }}
            >
              Delete
            </button>
          </div>}
          <div className={LAYOUT_STYLES.actionGroup}>
            <button className={STYLES.button} data-kr-action="edit-time-fee-cancel" type="button" onClick={() => (readOnly || locked ? onCancel() : leave(onCancel))}>
              {readOnly || locked ? 'Close' : 'Cancel'}
            </button>
            {readOnly ? null : (
              // Unsaved Changes Standard: the place is kept; the button shows only while the entry has changes.
              <button aria-hidden={!dirty} className={`${STYLES.saveChanges}${dirty ? '' : ' invisible'}`} data-kr-action="edit-time-fee-save" disabled={!canSave || !dirty} type="submit">
                {busy ? 'Saving…' : 'Save Changes'}
              </button>
            )}
          </div>
        </footer>
        <U6ConfirmationDialog
          cancelLabel="Stay"
          confirmLabel="Leave"
          description="This entry has changes that are not saved. Leave throws them away."
          onCancel={() => setLeaveTo(null)}
          onConfirm={() => {
            const go = leaveTo
            setLeaveTo(null)
            go?.()
          }}
          open={leaveTo !== null}
          title="Leave without saving?"
        />
        {/* Web patch 711: the open help tour */}
        {tour.overlay}
      </form>
  )
  // In its own window: the form alone fills it. Closing the window brings the dialog back over the page.
  if (popup) {
    return (
      <PopOutBrowserWindow popupWindow={popup} title={entry ? 'Edit time and fee entry' : 'Add billing entry'} onClose={() => setPopup(null)}>
        {form}
      </PopOutBrowserWindow>
    )
  }
  const overlay = (
    <div
      className={`${LAYOUT_STYLES.backdrop} ${openPoppedOut ? LAYOUT_STYLES.backdropOverDialog : LAYOUT_STYLES.backdropLayer} ${STYLES.backdrop}`}
      data-kr-element="edit-time-fee-backdrop"
    >
      {form}
    </div>
  )
  // Web patch 712: opened from the invoice editor, it is drawn into the page body, so the editor's transform cannot
  // hold it inside the invoice dialog.
  return openPoppedOut && typeof document !== 'undefined' ? createPortal(overlay, document.body) : overlay
}

/**
 * Web patch 712: the words of the lock beside the entry's id.
 * @param invoice - The invoice the entry (or its fee) is on.
 * @param throughFee - Flat Fee Work whose fee is on the invoice.
 * @param feeBcid - The fee's code, when known.
 */
export function attachedLockText(invoice: Pick<BillingInvoice, 'invoiceNumber' | 'locked'>, throughFee: boolean, feeBcid?: string): string {
  const name = `invoice #${invoice.invoiceNumber || 'draft'}, ${invoice.locked ? 'locked' : 'draft'}`
  return throughFee ? `Included in fee${feeBcid ? ` #${feeBcid}` : ''} on ${name}.` : `Attached to ${name}.`
}

interface EntryStatusProps {
  attachedInvoice?: EditTimeAndFeeDialogProps['attachedInvoice']
  locked: boolean
  onOpenInvoice?: (invoiceId: string) => void
  /** Web patch 712: Flat Fee Work whose fee is on the invoice. */
  throughFee?: boolean
}

/**
 * EntryStatus — the box opposite "Calculated amount": whether the entry is
 * attached to an invoice, whether that invoice is locked (which makes the
 * entry read-only), a link that closes this dialog and opens the invoice, and
 * an info icon whose hover text explains the rule (TIME_FEE_LOCK_HELP).
 */
function EntryStatus({ attachedInvoice, locked, onOpenInvoice, throughFee = false }: EntryStatusProps) {
  const invoice = attachedInvoice ?? null
  const label = invoice ? `Invoice #${invoice.invoiceNumber || 'draft'}` : null
  return (
    <div
      className={locked ? STYLES.entryStatusLocked : STYLES.entryStatus}
      data-kr-element="edit-time-fee-entry-status"
    >
      {invoice ? (
        <span>
          {throughFee ? (locked ? 'Its fee is on locked ' : 'Its fee is on ') : locked ? 'Attached to locked ' : 'Attached to '}
          {onOpenInvoice ? (
            <button
              className={STYLES.entryStatusLink}
              data-kr-action="edit-time-fee-open-invoice"
              title="Close this entry and open the invoice"
              type="button"
              onClick={() => onOpenInvoice(invoice.id)}
            >
              {label}
            </button>
          ) : (
            <strong>{label}</strong>
          )}
          {invoice.status === 'Void' ? ' (void)' : locked ? '' : ' (unlocked)'}
        </span>
      ) : (
        <span>Editable until invoiced</span>
      )}
      <KRHomebaseIcons.InfoDark className={STYLES.entryStatusIcon} title={TIME_FEE_LOCK_HELP} />
    </div>
  )
}

