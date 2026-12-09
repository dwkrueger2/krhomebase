// file: packages/contracts/src/preferences.ts
/**
 * User preferences: the choices every person makes for themselves in Settings → User Settings → Preferences
 * (plan `docs/08_Settings_Dashboard_Plan.md`, decisions 1 to 3, stage 2).
 *
 *   GET /v1/me/preferences   the signed-in person's preferences, each missing or unreadable one replaced by its default
 *   PUT /v1/me/preferences   change one or more of them; the reply is the whole set after the change
 *
 * The old app kept these only in the browser (`localStorage` key `kr_homebase_user_settings_v1`), so they did not
 * follow a person to another computer. They now live in the table `user_preference` (one row per person and key,
 * JSON value; migration `docs/Schema_9.0/migrations/Migration_Patch026_11_11_user_preference.sql`). On the wire they
 * are one flat object; the API stores them under these keys:
 *
 *   appearance   {"theme": "light" | "dark"}
 *   session      {"autoLogoutMinutes": 15 | 30 | 60 | 120 | 480}
 *   navigation   {"startingSection": "<menu id>"}
 *   dashboard    {"dashboardWidgets": {"<widget id>": {"enabled": true, "order": 5}, ...}}   (stage 3)
 *   team-status-roster   {"teamStatusRoster": ["<employee id>", ...]}   (Team Status widget roster)
 *   workstream   {"workstreamTypes": ["PhoneCalls", "Notes"]}   (plan 10, Nov 13, 2026; empty means All)
 *   workstream-tags   {"workstreamTagPrefixes": {"client": "@@", "entity": "$$", "person": "!!", "matter": "##"}}   (FB-0027, Nov 24, 2026; ## and $$ swapped in web patch 591)
 *   workstream-contact-tags   {"workstreamContactTags": {"contact": "++", "newContact": "+++"}}   (web patch 637)
 *   tasks        {"assignCreatorByDefault": true}   (plan 10, stage 5, decision D20 of Nov 13, 2026)
 *   task-defaults {"suggestedTaskDefaults": {"assignWhenNoStaff": "me", "assignUserIds": [], "dueInBusinessDays": 2}}   (suggested tasks, voice notes V3d; Dec 8, 2026)
 *   timers       {"timerAutoPause": {"afterHours": 8, "atClock": "02:30", "onSignOut": false}}   (top bar timers, docs/22_Top_Bar_Timer_Plan.md; Dec 9, 2026)
 *   ai           {"aiModelCode": "ABC1234" | null}   (the billing note, Dec 1, 2026; null means the firm default model)
 *   billing-note {"billingNoteContext": {"pastBilling": true, "workstreamMonths": "none"}}   (the billing note's last context choice)
 *   trainer      {"trainer": {"enabled": null, "skipHintSeen": false, "tours": {...}}}   (help tours, docs/15_Trainer_Help_Tours_Plan.md)
 *   theme        {"personalTheme": {"themeId": "firm-default", "density": "compact", "light": {...}, "dark": {...}}}   (stage 2b, themes.ts)
 *
 * Changes from the old Preferences card: the theme is light or dark (the old list of administrator themes stays with
 * Application Settings → Other Configuration); the starting page is now used when the app opens; the feedback button
 * is not ported until the feedback feature is (decision 8).
 */

import { z } from 'zod'
import { DEFAULT_PERSONAL_THEME, PersonalTheme } from './themes.ts'
import { DEFAULT_TIMER_AUTO_PAUSE, TimerAutoPausePreference } from './timers.ts'
import { WorkstreamSubgroup } from './workstream.ts'

/** The two themes (decision 2). */
export const ThemeName = z.enum(['light', 'dark']).describe('Color theme: light (the standard look) or dark.')
export type ThemeName = z.infer<typeof ThemeName>

/** The auto logout choices, in minutes, as in the old app (decision 3). */
export const AUTO_LOGOUT_MINUTE_CHOICES = [15, 30, 60, 120, 480] as const

export const AutoLogoutMinutes = z
  .union([z.literal(15), z.literal(30), z.literal(60), z.literal(120), z.literal(480)])
  .describe('Minutes without activity before KR Homebase signs the person out: 15, 30, 60, 120 or 480. A warning shows 5 minutes before.')
export type AutoLogoutMinutes = z.infer<typeof AutoLogoutMinutes>

/** Menu sections a person may choose to open first. Ids are the menu's section ids. */
export const STARTING_SECTION_IDS = [
  'dashboard',
  'contacts',
  'leads',
  'communications',
  'tasks',
  'timekeeping',
  'billing',
  'reports',
  'settings',
] as const

export const StartingSection = z.enum(STARTING_SECTION_IDS).describe('Menu section opened when KR Homebase opens without a section in the address.')
export type StartingSection = z.infer<typeof StartingSection>

/** One person's choice for one Dashboard widget (stage 3; the old `kr_homebase_dashboard_widgets_v1` record). */
export const DashboardWidgetChoice = z.object({
  enabled: z.boolean().describe('True to show the widget on the Dashboard.'),
  order: z.number().int().min(0).max(1000).describe('Place on the Dashboard; lower comes first.'),
})
export type DashboardWidgetChoice = z.infer<typeof DashboardWidgetChoice>

/**
 * The person's Dashboard widget choices, by widget id. A widget missing here uses its own defaults
 * (`defaultEnabled`, `defaultOrder`); a choice for a widget that no longer exists is ignored.
 */
export const DashboardWidgetChoices = z
  .record(z.string().regex(/^[a-z][a-z0-9-]{1,47}$/), DashboardWidgetChoice)
  .refine((choices) => Object.keys(choices).length <= 50, { message: 'At most 50 widget choices.' })
  .describe('Dashboard widget choices by widget id: shown or hidden, and order.')
export type DashboardWidgetChoices = z.infer<typeof DashboardWidgetChoices>

/** The employee roster shown in this person's Team Status Dashboard widget. */
export const TeamStatusRoster = z
  .array(z.string().trim().min(1).max(120))
  .max(50)
  .refine((employeeIds) => new Set(employeeIds).size === employeeIds.length, { message: 'Choose each employee once.' })
  .describe('Employee ids this person chose to show in the Team Status Dashboard widget.')
export type TeamStatusRoster = z.infer<typeof TeamStatusRoster>

/** The activity types WorkStream lists show when they open (the requester, Nov 13, 2026). Empty means All. */
export const WorkstreamTypesPreference = z
  .array(WorkstreamSubgroup)
  .max(7)
  .describe('Activity types WorkStream shows when it opens; an empty list shows All.')
export type WorkstreamTypesPreference = z.infer<typeof WorkstreamTypesPreference>

/** The symbols a tag prefix may use (FB-0027): the four above the number keys and a few more, never a letter or digit. */
export const WORKSTREAM_TAG_SYMBOLS = '!@#$%^&*~+='

/** One tag prefix: one to three of `WORKSTREAM_TAG_SYMBOLS` ("@@"). */
export const WorkstreamTagPrefix = z
  .string()
  .regex(/^[!@#$%^&*~+=]{1,3}$/, 'Use one to three of ! @ # $ % ^ & * ~ + =.')
  .describe('Typed before a name in the WorkStream editor to tag it: one to three symbols.')

/**
 * The WorkStream tag prefixes (FB-0027, the requester, Nov 23, 2026): typed at the start of a word in the WorkStream
 * editor, each opens a list of one kind of record, and the pick becomes a link in the entry. Doubled by default so a
 * single symbol in an ordinary sentence ("@ 5pm", "#2") opens nothing. The four must differ, and none may start
 * another ("@" and "@@" together would never reach "@@").
 */
export const WorkstreamTagPrefixesPreference = z
  .object({
    client: WorkstreamTagPrefix.describe('Clients (a client account).'),
    entity: WorkstreamTagPrefix.describe('Businesses (entities), clients or not.'),
    person: WorkstreamTagPrefix.describe('Leads and people who are not clients.'),
    matter: WorkstreamTagPrefix.describe('Matters, by number (any client).'),
  })
  .strict()
  .refine((prefixes) => {
    const values = Object.values(prefixes)
    return values.every((value, index) => values.every((other, otherIndex) => otherIndex === index || !other.startsWith(value)))
  }, { message: 'Each tag prefix must differ, and none may start another.' })
  .describe('The symbols that start a tag in the WorkStream editor, by kind of record.')
export type WorkstreamTagPrefixesPreference = z.infer<typeof WorkstreamTagPrefixesPreference>

/** The tag prefixes before a person chooses their own (the requester, Nov 23, 2026; `##` matters and `$$` businesses since Nov 24, 2026). */
export const DEFAULT_WORKSTREAM_TAG_PREFIXES: WorkstreamTagPrefixesPreference = { client: '@@', entity: '$$', person: '!!', matter: '##' }

/**
 * The other two tags (web patch 637; the requester, Dec 2, 2026: "make the ++ and +++ editable"): `contact` lists every
 * contact, `newContact` opens the New contact box at once. A field of their own, so the four saved before them stay as
 * they are. `newContact` may start with `contact`; its extra symbols then also open the box after a name (`++Ann Example+`).
 */
export const WorkstreamContactTagsPreference = z
  .object({
    contact: WorkstreamTagPrefix.describe('Any contact: clients, leads, people and businesses.'),
    newContact: WorkstreamTagPrefix.describe('Opens the New contact box.'),
  })
  .strict()
  .describe('The symbols that list any contact, and that open New contact, in the WorkStream editor.')
export type WorkstreamContactTagsPreference = z.infer<typeof WorkstreamContactTagsPreference>
export const DEFAULT_WORKSTREAM_CONTACT_TAGS: WorkstreamContactTagsPreference = { contact: '++', newContact: '+++' }

/** All six tags together. */
export type WorkstreamTags = WorkstreamTagPrefixesPreference & WorkstreamContactTagsPreference
export const DEFAULT_WORKSTREAM_TAGS: WorkstreamTags = { ...DEFAULT_WORKSTREAM_TAG_PREFIXES, ...DEFAULT_WORKSTREAM_CONTACT_TAGS }

/** True when two tags cannot both be used: the same, or one starts the other (`newContact` may start with `contact`). */
function tagsClash(left: keyof WorkstreamTags, right: keyof WorkstreamTags, tags: WorkstreamTags): boolean {
  if (tags[left] === tags[right]) return true
  if (tags[right].startsWith(tags[left])) return !(left === 'contact' && right === 'newContact')
  return tags[left].startsWith(tags[right]) && !(right === 'contact' && left === 'newContact')
}

const TAG_KINDS = Object.keys(DEFAULT_WORKSTREAM_TAGS) as ReadonlyArray<keyof WorkstreamTags>

/** The kinds whose symbols cannot be used as they are: not one to three symbols, or in another tag's way. */
export function workstreamTagClashes(tags: WorkstreamTags): Array<keyof WorkstreamTags> {
  return TAG_KINDS.filter((kind) => !WorkstreamTagPrefix.safeParse(tags[kind]).success || TAG_KINDS.some((other) => other !== kind && tags[other] !== '' && tagsClash(kind, other, tags)))
}

/** What is wrong with the six tags, in one sentence, or null. Checked by the Preferences card and the API. */
export function workstreamTagsProblem(tags: WorkstreamTags): string | null {
  for (const kind of TAG_KINDS) {
    const checked = WorkstreamTagPrefix.safeParse(tags[kind])
    if (!checked.success) return checked.error.issues[0]?.message ?? 'Check the tag symbols.'
  }
  return workstreamTagClashes(tags).length ? 'Each tag must differ, and none may start another (only New contact may start with Any contact).' : null
}

/**
 * The six tags a person has. One of the last two is empty (off) when the person's own four, saved before there were six,
 * are in its way.
 */
export function workstreamTagsOf(preferences: Partial<{ workstreamTagPrefixes: WorkstreamTagPrefixesPreference; workstreamContactTags: WorkstreamContactTagsPreference }>): WorkstreamTags {
  const tags: WorkstreamTags = { ...(preferences.workstreamTagPrefixes ?? DEFAULT_WORKSTREAM_TAG_PREFIXES), ...(preferences.workstreamContactTags ?? DEFAULT_WORKSTREAM_CONTACT_TAGS) }
  const clashes = workstreamTagClashes(tags)
  return { ...tags, contact: clashes.includes('contact') ? '' : tags.contact, newContact: clashes.includes('newContact') ? '' : tags.newContact }
}

/**
 * Task Settings (D20, the requester, Nov 13, 2026): whether a new task is assigned to the person creating it when no
 * assignees are given (`POST /v1/tasks` without `assigneeUserIds`). Default true, the old route's rule.
 */
export const AssignCreatorByDefaultPreference = z
  .boolean()
  .describe('A new task with no assignees given is assigned to the person creating it (true) or to nobody (false).')
export type AssignCreatorByDefaultPreference = z.infer<typeof AssignCreatorByDefaultPreference>

/** The fewest and most business days the Task defaults box takes (the requester, Dec 8, 2026). */
export const SUGGESTED_TASK_DUE_DAYS_MIN = 1
export const SUGGESTED_TASK_DUE_DAYS_MAX = 30

/**
 * Who a suggested task goes to when the note names no staff member (the requester, Dec 8, 2026: "let the user set the
 * task to another user or task default"; "Allow user to select default multiple user assignment"): `me` (the note's
 * writer), `users` (one or more staff users, `assignUserIds`, the writer may be among them), or `task-default` (as the person's Task Settings say for a task they make: themselves when "Assign new tasks to me by
 * default" is on, nobody when it is off).
 */
export const SUGGESTED_TASK_ASSIGN_CHOICES = ['me', 'users', 'task-default'] as const
/** The most people a suggested task may be given by default. */
export const SUGGESTED_TASK_MAX_USERS = 10
export const SuggestedTaskAssignChoice = z.enum(SUGGESTED_TASK_ASSIGN_CHOICES)
export type SuggestedTaskAssignChoice = z.infer<typeof SuggestedTaskAssignChoice>

/**
 * Task defaults (User Settings → Preferences → Tasks; the requester, Dec 8, 2026, voice notes plan V3d,
 * `docs/20_Voice_Notes_Plan.md`): what a task the AI suggests from the person's note gets when the note does not say.
 * A name or a date in the note always wins. Saved now; read by the suggested tasks when stage V3d is built.
 */
export const SuggestedTaskDefaultsPreference = z
  .object({
    assignWhenNoStaff: SuggestedTaskAssignChoice.describe(
      "Who gets a suggested task when the note names no staff member: me (the note's writer), users (assignUserIds) or task-default (the person's Task Settings).",
    ),
    assignUserIds: z
      .array(z.string().trim().min(1).max(64))
      .max(SUGGESTED_TASK_MAX_USERS)
      .describe('The staff users chosen when assignWhenNoStaff is users (1 to 10, each once); empty otherwise.'),
    dueInBusinessDays: z
      .number()
      .int()
      .min(SUGGESTED_TASK_DUE_DAYS_MIN)
      .max(SUGGESTED_TASK_DUE_DAYS_MAX)
      .describe("Business days (Saturdays and Sundays skipped) from the note's date to the due date when the note gives no date."),
  })
  .strict()
  .refine((value) => (value.assignWhenNoStaff === 'users') === (value.assignUserIds.length > 0), {
    message: 'Choose at least one person for "These people", and nobody otherwise.',
    path: ['assignUserIds'],
  })
  .refine((value) => new Set(value.assignUserIds).size === value.assignUserIds.length, {
    message: 'Choose each person once.',
    path: ['assignUserIds'],
  })
  .describe("Defaults for tasks the AI suggests from the person's notes.")
export type SuggestedTaskDefaultsPreference = z.infer<typeof SuggestedTaskDefaultsPreference>
/** The starting values (the requester, Dec 8, 2026: the writer, and 2 business days). */
export const DEFAULT_SUGGESTED_TASK_DEFAULTS: SuggestedTaskDefaultsPreference = { assignWhenNoStaff: 'me', assignUserIds: [], dueInBusinessDays: 2 }

/**
 * The person's own AI model (the requester, Dec 1, 2026: "The user choice can override the default model in the user
 * settings"): a GPT code from the GPT Model Gateway (`GptModelConnection.gptCode`), or null for the firm default.
 */
export const AiModelCodePreference = z
  .string()
  .regex(/^[A-Z0-9]{7}$/)
  .nullable()
  .describe('The GPT code of the AI model this person uses, or null for the firm default model.')
export type AiModelCodePreference = z.infer<typeof AiModelCodePreference>

/** How far back the billing note reads the client's WorkStream notes (None is the default). */
export const BILLING_NOTE_WORKSTREAM_MONTHS = ['none', '1', '3', '6', 'all'] as const
export const BillingNoteWorkstreamMonths = z.enum(BILLING_NOTE_WORKSTREAM_MONTHS).describe('Past WorkStream notes sent with a billing note request: none, the last 1, 3 or 6 months, or all.')
export type BillingNoteWorkstreamMonths = z.infer<typeof BillingNoteWorkstreamMonths>

/** The context a billing note request sends besides the note itself (the current note is always sent). */
export const BillingNoteContextChoice = z
  .object({
    pastBilling: z.boolean().describe("Send the client's latest time entries (by anyone), so the model can match the firm's wording and warn of similar entries."),
    workstreamMonths: BillingNoteWorkstreamMonths,
  })
  .describe("What the billing note sends besides the note; the person's last choice is kept.")
export type BillingNoteContextChoice = z.infer<typeof BillingNoteContextChoice>
export const DEFAULT_BILLING_NOTE_CONTEXT: BillingNoteContextChoice = { pastBilling: true, workstreamMonths: 'none' }

/** What became of one help tour: finished, skipped, or switched off by the person. */
export const TrainerTourProgress = z.object({
  state: z.enum(['done', 'skipped', 'off']).describe('done: seen to the end; skipped: closed early; off: switched off in Preferences.'),
  version: z.number().int().min(1).max(10000).describe('The version of the tour the person saw. A tour with a higher version may open again.'),
})
export type TrainerTourProgress = z.infer<typeof TrainerTourProgress>

/**
 * Help tours (`docs/15_Trainer_Help_Tours_Plan.md`, the requester, Dec 2, 2026): whether they open by themselves, and
 * which the person has seen. A tour missing here has not been seen. `enabled: null` means the person has not chosen:
 * on for everyone but a Super Admin (the web app applies it, `features/trainer/trainerProgress.ts`).
 */
export const TrainerPreference = z
  .object({
    enabled: z.boolean().nullable().describe('Help tours open by themselves (true), never do (false), or the person has not chosen (null).'),
    skipHintSeen: z.boolean().describe('The one-time message after Skip, which says where to turn tours back on, was shown.'),
    tours: z
      .record(z.string().regex(/^[a-z][a-z0-9-]{1,47}$/), TrainerTourProgress)
      .refine((tours) => Object.keys(tours).length <= 200, { message: 'At most 200 help tours.' })
      .describe('Progress by help tour id.'),
  })
  .strict()
  .describe('Help tours: on or off, and which the person has seen.')
export type TrainerPreference = z.infer<typeof TrainerPreference>
export const DEFAULT_TRAINER_PREFERENCE: TrainerPreference = { enabled: null, skipHintSeen: false, tours: {} }

/** One person's preferences, every field filled. */
export const UserPreferences = z.object({
  theme: ThemeName,
  autoLogoutMinutes: AutoLogoutMinutes,
  startingSection: StartingSection,
  dashboardWidgets: DashboardWidgetChoices,
  teamStatusRoster: TeamStatusRoster,
  personalTheme: PersonalTheme.describe('The theme the person uses, their text size and their own color changes (stage 2b).'),
  workstreamTypes: WorkstreamTypesPreference,
  workstreamTagPrefixes: WorkstreamTagPrefixesPreference,
  workstreamContactTags: WorkstreamContactTagsPreference,
  assignCreatorByDefault: AssignCreatorByDefaultPreference,
  suggestedTaskDefaults: SuggestedTaskDefaultsPreference,
  timerAutoPause: TimerAutoPausePreference,
  aiModelCode: AiModelCodePreference,
  billingNoteContext: BillingNoteContextChoice,
  trainer: TrainerPreference,
})
export type UserPreferences = z.infer<typeof UserPreferences>

/** What a person has before they choose anything (the old app's defaults: light, 60 minutes, Dashboard, each widget's own default). */
export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  theme: 'light',
  autoLogoutMinutes: 60,
  startingSection: 'dashboard',
  dashboardWidgets: {},
  teamStatusRoster: [],
  personalTheme: DEFAULT_PERSONAL_THEME,
  workstreamTypes: [],
  workstreamTagPrefixes: DEFAULT_WORKSTREAM_TAG_PREFIXES,
  workstreamContactTags: DEFAULT_WORKSTREAM_CONTACT_TAGS,
  assignCreatorByDefault: true,
  suggestedTaskDefaults: DEFAULT_SUGGESTED_TASK_DEFAULTS,
  timerAutoPause: DEFAULT_TIMER_AUTO_PAUSE,
  aiModelCode: null,
  billingNoteContext: DEFAULT_BILLING_NOTE_CONTEXT,
  trainer: DEFAULT_TRAINER_PREFERENCE,
}

/** Reply of both routes. */
export const UserPreferencesData = z.object({
  preferences: UserPreferences.describe('The preferences now in effect. Fields never saved, or saved with a value no longer allowed, show their default.'),
  updatedAt: z.string().nullable().describe('When the person last changed any preference (ISO time), or null when they never have.'),
})
export type UserPreferencesData = z.infer<typeof UserPreferencesData>

/** Body of PUT: one or more fields to change. Fields left out keep their current value. */
export const UpdateUserPreferencesBody = UserPreferences.partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Send at least one preference to change.' })
  .describe('The preferences to change. At least one field; fields left out are not changed.')
export type UpdateUserPreferencesBody = z.infer<typeof UpdateUserPreferencesBody>
