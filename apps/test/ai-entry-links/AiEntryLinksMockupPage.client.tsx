'use client'
// file: apps/test/ai-entry-links/AiEntryLinksMockupPage.client.tsx
/**
 * Development only (the requester, Dec 11, 2026: "give me some ideas on where the links show. Maybe build a prototype on
 * the test route to give me a mock-up of what that would look like"): the page `/test/ai-entry-links`, for plan
 * `docs/25_AI_Entry_Chips_And_Links_Plan.md` (section 10).
 *
 * Changed Dec 11, 2026 (the requester, on the first mockup's four ways: "list this under the note, but can I have a
 * little wire connector things just like we do with the task? ... I do not like it inside the sentences. I do like the
 * link counter in the item 4"): one design now. The entry's header has the link count ("3 links", with the `chevron`),
 * which folds and opens the list; the list sits under the note, each link on a thin line joined by the wire the
 * WorkStream's task lines use (`EntryTasks`: a line down the left and a short branch to each row, the last one stopping
 * at its own middle). It is drawn twice: as the feed would start (folded) and as the entry's full view would (open). The
 * ways inside the sentences and numbered notes are gone.
 *
 * Changed Dec 11, 2026 (the requester: "the brakes on the URL scanner, I think that's going to be problematic ... Let's
 * just allow URLs to be linked to there, but let's just do a little bit of a soft secure check"): built. The count and
 * the list are the real components now (`AiEntryLinks.client.tsx`), so this page draws what the WorkStream draws, with
 * made-up links and nothing read or saved. The safety service's card is gone; a card shows what the soft checks take and
 * refuse, run here by the same function the API uses (contracts `checkAiLinkAddress`).
 *
 * Under it, what the AI says in the chat: the confirmation with the entry's address (plan section 8), the out-of-date
 * skill notice (section 9) and a refused link (section 6).
 *
 * The codes in the note are real `KRCodeLink`s, but this page has no record panel, so clicking one does nothing. The
 * links are real too and open in a new window; their addresses are made up. The tab shows the orange T
 * (`useTestFavicon`).
 *
 * @returns The mockup page (`data-kr-id="TestAiEntryLinksMockup"`).
 */

import { useState, type ReactNode } from 'react'
import { aiSkillNotice, checkAiLinkAddress, type WorkstreamActivity } from '@krhomebase/contracts'
import KRCodeLink from '@/components/ui/KRCodeLink.client'
import AiEntryLinkList, { AiEntryLinkCount } from '@/features/communications/components/AiEntryLinks.client'
import WorkstreamAiBadge from '@/features/communications/components/WorkstreamAiBadge.client'
import { useTestFavicon } from '@test/route/useTestFavicon.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  page: 'min-h-screen bg-(--kr-theme-shell-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text)',
  band: 'bg-(--kr-theme-brand-secondary) text-(color:--kr-theme-text-inverse)',
  title: 'm-0 text-[16px] font-[850]',
  bandNote: 'm-0 text-[11px] text-(color:--kr-theme-text-inverse) opacity-80',
  card: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  heading: 'm-0 text-[13px] font-[850] text-(color:--kr-theme-text)',
  label: 'text-[10.5px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  hint: 'm-0 text-[11px] leading-[1.35] text-(color:--kr-theme-text-muted)',
  entry: 'rounded-[2px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-elevated) text-(color:--kr-theme-communication-text)',
  entryType: 'text-[11px] font-[800] uppercase tracking-[0.04em] text-(color:--kr-theme-communication-accent)',
  entryTitle: 'text-[13px] font-[700]',
  entryWhen: 'text-[11px] text-(color:--kr-theme-communication-text-muted)',
  note: 'm-0 text-[13px] leading-[1.45]',
  check: 'text-[11.5px] leading-[1.4] text-(color:--kr-theme-text)',
  checkAddress: 'break-all font-mono text-[11px]',
  taken: 'font-[700] text-(color:--kr-theme-success)',
  refused: 'font-[700] text-(color:--kr-theme-danger)',
  chat: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-[12.5px] leading-[1.45] text-(color:--kr-theme-text)',
  chatWho: 'text-[10.5px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  chatLink: 'break-all text-(color:--kr-theme-accent-dark) underline decoration-dotted underline-offset-2',
  switchButton: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] font-semibold text-(color:--kr-theme-text)',
  switchOn: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-(--kr-theme-brand-primary-active) text-[12px] font-extrabold text-(color:--kr-theme-text-inverse)',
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
  band: 'px-[12px] py-[8px] gap-[2px] grid',
  main: 'p-[10px] gap-[10px] grid max-w-[1280px]',
  card: 'p-[8px] gap-[6px] grid',
  pair: 'gap-[8px] grid grid-cols-1 lg:grid-cols-2',
  column: 'gap-[4px] grid content-start',
  entry: 'px-[8px] py-[6px] gap-[4px] grid',
  entryHead: 'gap-[6px] flex flex-wrap items-center',
  entryWhen: 'ml-auto',
  checks: 'm-0 p-0 gap-[3px] grid list-none',
  chat: 'px-[8px] py-[6px] gap-[2px] grid',
  chats: 'gap-[6px] grid',
  switches: 'gap-[4px] flex flex-wrap items-center',
} as const

/** Made-up entry: the AI badge and the links read it. Its file and message ids, and the web page, are not real. */
const SAMPLE_ACTIVITY = {
  aiKey: { id: 'key_sample', label: 'Dan\'s Claude', ownerUserId: 'usr_sample' },
  aiLinks: [
    { kind: 'drive', host: 'drive.google.com', label: 'Example deed (signed).pdf', address: 'https://drive.google.com/file/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ012345' },
    { kind: 'doc', host: 'docs.google.com', label: 'Example trust draft', address: 'https://docs.google.com/document/d/1ZyXwVuTsRqPoNmLkJiHgFeDcBa98765' },
    { kind: 'gmail', host: 'mail.google.com', label: 'Ann\'s email of Dec 10', address: 'https://mail.google.com/mail/#search/rfc822msgid:CAexample123%40mail.example.com' },
    { kind: 'web', host: 'propertysearch.example.org', label: 'County appraisal: 123 Example St', address: 'https://propertysearch.example.org/property/R123456' },
  ],
} as unknown as WorkstreamActivity

/** Addresses run through the API's own check, so this card always shows what it does. */
const CHECK_SAMPLES: readonly string[] = [
  'https://propertysearch.example.org/property/R123456?utm_source=mail&year=2026',
  'https://\u0430pple.example.com/',
  'http://example.com/page',
  'https://bit.ly/3abcde',
  'https://krhomebase.com@example.net/',
  'https://192.168.1.20/',
  'https://www.google.com/url?q=https://example.net',
]

/** The note, with its code links. */
function SampleNote() {
  return (
    <p className={STYLES.note}>
      Ann called about the deed for <KRCodeLink code="123" kind="client" tone="dark">Client 123</KRCodeLink>,{' '}
      <KRCodeLink clientId="123" code="123.2" kind="matter" tone="dark">Matter 123.2</KRCodeLink>. She asked for a copy by Friday; added to{' '}
      <KRCodeLink code="T4K9QWS" kind="task" tone="dark">Task #T4K9QWS</KRCodeLink>, following up{' '}
      <KRCodeLink code="SHZ7GWE" kind="workstream" tone="dark">WS #SHZ7GWE</KRCodeLink>. The signed deed and the trust draft are filed; Ann&apos;s email
      has the mailing address.
    </p>
  )
}

/** A sample AI entry: the header with the link count, the note, and the wired list when open. */
function SampleEntry({ startOpen, marker }: { startOpen: boolean; marker: string }) {
  const [open, setOpen] = useState(startOpen)
  return (
    <article className={`${LAYOUT_STYLES.entry} ${STYLES.entry}`} data-kr-element={marker}>
      <div className={LAYOUT_STYLES.entryHead}>
        <span className={STYLES.entryType}>Phone call</span>
        <span className={STYLES.entryTitle}>Call about the deed</span>
        <WorkstreamAiBadge activity={SAMPLE_ACTIVITY} />
        <AiEntryLinkCount activity={SAMPLE_ACTIVITY} open={open} onToggle={() => setOpen((shown) => !shown)} />
        <span className={`${LAYOUT_STYLES.entryWhen} ${STYLES.entryWhen}`}>Dec 11, 2026 9:40am</span>
      </div>
      <SampleNote />
      {open ? <AiEntryLinkList activity={SAMPLE_ACTIVITY} /> : null}
    </article>
  )
}

/** One address and what the API's check makes of it. */
function CheckedAddress({ address }: { address: string }) {
  const check = checkAiLinkAddress(address)
  return (
    <li>
      <span className={check.ok ? STYLES.taken : STYLES.refused}>{check.ok ? 'Saved' : 'Refused'}</span>{' '}
      <span className={STYLES.checkAddress}>{address}</span> {check.ok ? <>as <span className={STYLES.checkAddress}>{check.address}</span></> : check.reason}
    </li>
  )
}

/** One state of the design, with what it shows. */
function Way({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className={LAYOUT_STYLES.column}>
      <span className={STYLES.label}>{title}</span>
      <p className={STYLES.hint}>{hint}</p>
      {children}
    </div>
  )
}

/** A card with a heading. */
function Card({ title, children, marker }: { title: string; children: ReactNode; marker: string }) {
  return (
    <section className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element={marker}>
      <h2 className={STYLES.heading}>{title}</h2>
      {children}
    </section>
  )
}

/** One message in the chat with the AI. */
function ChatLine({ who, children }: { who: string; children: ReactNode }) {
  return (
    <div className={`${LAYOUT_STYLES.chat} ${STYLES.chat}`}>
      <span className={STYLES.chatWho}>{who}</span>
      <span>{children}</span>
    </div>
  )
}

/** See the file comment. */
export default function AiEntryLinksMockupPage() {
  useTestFavicon()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')

  return (
    <div className={STYLES.page} data-kr-id="TestAiEntryLinksMockup" data-kr-theme={theme} data-kr-theme-scope="krhomebase">
      <header className={`${LAYOUT_STYLES.band} ${STYLES.band}`}>
        <h1 className={STYLES.title}>Where links show in an AI entry (plan docs/25, section 10)</h1>
        <p className={STYLES.bandNote}>Development only. Nothing here saves. Sample data only: the links open, but their pages are made up.</p>
      </header>
      <main className={LAYOUT_STYLES.main}>
        <div className={LAYOUT_STYLES.switches} role="group" aria-label="Page theme">
          <span className={STYLES.label}>Page theme</span>
          {(['light', 'dark'] as const).map((choice) => (
            <button aria-pressed={theme === choice} className={theme === choice ? STYLES.switchOn : STYLES.switchButton} key={choice} onClick={() => setTheme(choice)} type="button">
              {choice === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>

        {/* The chosen design: the link count in the header, the wired list under the note */}
        <Card marker="ai-entry-links-design" title="The link count in the header, the links wired under the note">
          <p className={STYLES.hint}>
            The codes (Client, Matter, Task, WS) are chips the API checked; on a real screen they open the record panel. The links were sent in the
            entry&apos;s separate list and rebuilt by the API. Each sits on its own line, joined by the same wire as the WorkStream&apos;s task lines. The
            count folds and opens the list. Rest the pointer on a link to see its full address; the small button after it copies the address.
          </p>
          <div className={LAYOUT_STYLES.pair}>
            <Way hint="Folded, so a long feed stays short; the count says the entry has links." title="In the feed (starts folded)">
              <SampleEntry marker="ai-entry-links-folded" startOpen={false} />
            </Way>
            <Way hint="Open, the way the entry's full view would show it; the count folds it." title="In the entry's full view (starts open)">
              <SampleEntry marker="ai-entry-links-open" startOpen />
            </Way>
          </div>
        </Card>

        {/* The soft checks, run by the API's own function */}
        <Card marker="ai-entry-links-checks" title="What the soft check takes and refuses (plan section 7)">
          <ul className={`${LAYOUT_STYLES.checks} ${STYLES.check}`}>
            {CHECK_SAMPLES.map((address) => (
              <CheckedAddress address={address} key={address} />
            ))}
          </ul>
        </Card>

        {/* What the AI says in the chat */}
        <Card marker="ai-entry-links-chat" title="What the AI says in the chat (plan sections 6 to 9)">
          <div className={LAYOUT_STYLES.chats}>
            <ChatLine who="After saving (section 8)">
              Saved to the WorkStream as WS #SHZ7GWE (client 123, Ann Example). Open it:{' '}
              <span className={STYLES.chatLink}>https://krhomebase.com/?go=workstream&amp;goId=SHZ7GWE</span>
            </ChatLine>
            <ChatLine who="When the skill is out of date (section 9)">
              {aiSkillNotice('1.0.0')}
            </ChatLine>
            <ChatLine who="When a link is refused (section 7)">
              KR Homebase did not save the entry: link 2 is a short link, and the page it leads to cannot be seen. Do you have the page&apos;s own address, or
              shall I save it without that link?
            </ChatLine>
          </div>
        </Card>
      </main>
    </div>
  )
}
