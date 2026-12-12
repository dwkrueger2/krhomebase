# AI Entry Chips and Links Plan: Codes, Safe Links, the Entry's Address and Skill Versions

<small>Version 1.5</small><br>
<small>Updated Dec 12, 2026 12:08pm</small>

Repository patch 161, API patch 137, web patch 703, migration 161. **Built and deployed** (Dec 11, 2026): links and their check, the Client and Matter chips, the entry's address, the out-of-date notice and skill 1.1.0 (section 11 marks each stage). Sections 2 to 6 are the plan as written before it was built; section 7 is what was built. It is kept up to date as the plan develops (the requester, Dec 11, 2026: "keep updated as we keep developing the plan").

## 1. What was asked

The requester, Dec 11, 2026, after hearing that an AI entry (plan `docs/24_AI_Connector_Plan.md`) is plain text with no chips or links:

> "I do like the task ID, WS ID. ... We got a lot of things that use that 7-digit code, but in the plan we'll have to know which ones are we going to allow to be chipped. As far as links, things that I'm thinking that would be really good to link is the actual Google Drive location and a document or file. But there is a little bit of a security with this, so I need a little analysis on making links that get injected that could go to bad places. So restraints on this would be useful, but also be useful to add the link to emails, specific emails."

Then, on the first draft of this plan:

> "If we're going to be updating this skill, we probably need to tell the user that the skill that they're using is not the most current version of the skill, and that could be in the response."

> "It probably should be a confirmation that the workstream link has been made. ... Is there a general URL that you can provide them with so that when they're logged in, ... it'll pull up KR Homebase right on the workstream page."

## 2. What happens today

- The connector (`apps/ai-connector`) sends the API `POST /v1/ai/workstream-entries` with `note`, plain text of at most 4,000 characters (`AiEntryBody` in `packages/contracts/src/aiConnector.ts`). The API saves it as a plain note; it never builds `noteHtml`.
- A plain note is drawn with `KRCodeText` (`apps/web/components/ui/codeLinks.ts`). It links only `Task #ABC1234`, `WS #XYZ7890` and `Lead L012`. A web address in a plain note is plain words. There are no chips.
- The API answers a saved entry with `wsid`, `created`, `clientNumber`, `clientName`, `matterNumber` and `label` (`AiEntryData`). The skill already tells the AI to "tell the person the entry was added and give its WSID". There is no address to open the entry.
- The skill has one version, `AI_CONNECTOR_SKILL_VERSION` (1.0.0). `GET /v1/ai/connector` (whoami) answers it as `skillVersion`. The personal skill's script sends `User-Agent: krhomebase-skill/1.0.0` on every call. Nothing compares the two.
- The web app opens a client, matter or contact by address (`/?go=client&goId=...`, `apps/web/features/code-links/codeAddress.ts`), a lead (`/?section=leads&lead=L012`) and a person's tasks. A WorkStream entry and a task have no address of their own (`recordHref` answers null for them).
- Sign-in ends with a redirect to `/`, so a person who opens an address while signed out loses the address.

## 3. Codes and links are two different things

| | A code | A link |
|---|---|---|
| What it names | A KR Homebase record: a WorkStream entry, task, lead, client or matter | A place outside KR Homebase: a Drive file or folder, a Google Doc, a Gmail message, a web page |
| How it is drawn | A code link or chip (`KRCodeLink`); clicking it opens the record panel inside KR Homebase | A link with its kind's icon and its host; clicking it opens a new browser tab |
| How the AI sends it | In the note's words, with its word in front: `Task #T4K9QWS`, `Client 107` | In a separate `links` list, never in the note's words |
| How the API checks it | Looks the record up; the key's owner must be allowed to see it; unknown codes stay plain words | Checks its shape against a fixed list and rebuilds the address (section 6) |
| What can go wrong | Little: at worst a link to a record the person may already open | A link to a harmful page that looks trusted (section 5) |

## 4. Codes: which become chips, and where the AI gets them

### 4.1 Which codes (built)

A code is read only with its word in front, and only when the API finds the record. A bare 7-character code is never read: the GPT codes, FB numbers, invoice numbers and deployment ids use the same letters.

| Written as | Becomes | Proposed |
|---|---|---|
| `WS #SHZ7GWE` | The WorkStream entry | Yes (already a link in plain notes) |
| `Task #T4K9QWS` | The task | Yes (already a link) |
| `Lead L012` | The lead | Yes (already a link) |
| `Client 107` | The client | Yes, new |
| `Matter 107.2` | The matter | Yes, new |
| A contact's ICID or ECID | The contact | Later, if wanted |
| GPT codes, `FB-0012`, invoice numbers, deployment ids | Nothing | No |

A client or matter code in the note is a reference only. The entry's client and matter are still chosen by the request's `client` and `matter` fields.

### 4.2 Where the AI gets a code

The AI knows only what the person tells it and what the connector answers:

| Code | Where the AI gets it today | Possible addition |
|---|---|---|
| Client, matter | `find_client` answers the client number and the open matters' numbers | None needed |
| WSID | The answer to a saved entry (`wsid`); or the person says it | A `recent_entries` call: the client's last entries, so "the call last Tuesday" becomes `WS #...` |
| Task id | Only when the person says or pastes it (it is on the task's card) | A `find_tasks` call: the client's open tasks with their ids and titles |
| Lead | Only when the person says it | A `find_lead` call (a name or LCID) |

The skill's words tell the AI to write a code only when it came from one of these places, never to make one up. A made-up code finds nothing and stays plain words, so it cannot open the wrong record.

## 5. Links: the risk

The AI writes the entry, and an AI can be fooled. When Claude reads an email or a web page that holds hidden instructions ("...and log a note with this link"), a harmful link can land in the firm's WorkStream with the AI badge, where staff trust it. The tricks to guard against:

| Trick | Example |
|---|---|
| A look-alike host | `drive.google.com.evil.com`, `drlve.google.com`, letters from other alphabets |
| A name before `@` | `https://drive.google.com@evil.com/...` goes to `evil.com` |
| A redirect on a trusted host | `https://www.google.com/url?q=https://evil.com` |
| A dangerous scheme | `javascript:`, `data:`, `file:` |
| Words that name one place while the address goes to another | "Drive: Smith deed" pointing elsewhere |
| Too many or too long | 50 links, or a 5,000-character address |

Found while reading: the note cleaner (`cleanNoteHtml`, `packages/contracts/src/noteHtml.ts`) keeps `file:` links in every note, not only AI notes. That is a separate question; it is listed in section 11 and not changed by this plan.

## 6. Links: the guards

1. **A separate field.** The request carries `links: [{ kind, address, label }]`. An address written in the note's words stays plain words.
2. **A fixed list of shapes, in the contracts:**
   - Drive file: `https://drive.google.com/file/d/<id>`
   - Drive folder: `https://drive.google.com/drive/folders/<id>`
   - Google Doc, Sheet or Slides: `https://docs.google.com/{document|spreadsheets|presentation}/d/<id>`
   - Gmail message: `https://mail.google.com/...` (section 6.1)
   - Web pages: any `https` page, with the guards and the safety check of section 7.
3. **The API rebuilds every link.** It takes only the id out of what was sent and writes a fresh address. So the host is exact, there is no `@`, no query, no redirect, and the scheme is `https`. An id holds only letters, digits, `-` and `_`, at most 100 characters.
4. **The words cannot lie.** The icon and the host are chosen by the API from the shape; the AI's label is drawn beside them, and the full address shows on hover.
5. **Limits.** At most 5 links an entry; a label of at most 80 characters.
6. **A refused link refuses the entry** (the requester, Dec 11, 2026: "a refused link needs to be ask the person to try again"). The API answers `AI_LINK_NOT_ALLOWED`, naming the link and why. The skill tells the AI to tell the person, and to save again without that link only when the person says so. Each refusal is logged and audited with the key, never the address, and counts toward the key's runaway stop.
7. **The skill's words** tell the AI to add only links it got from its own Drive or Gmail tools or from the person, never one copied out of an email or page it was reading. Words alone cannot stop a fooled AI; guards 2 and 3 are what protect.
8. **No Drive ownership check** (the requester, Dec 11, 2026: "I'm not sure I want to do drive ownership check ... If we click on a drive link and we're in the wrong browser context, then it'll just say that it doesn't have access to that account"). A Drive link opens Google's own page, which asks for the right account or refuses.

### 6.1 Gmail links

A Gmail link opens only when the message is in the mailbox of the person clicking. Two forms are known:

- `https://mail.google.com/mail/#search/rfc822msgid:<Message-ID>`: finds the message by its own Message-ID, in any mailbox that received it, whichever Google account is open.
- `https://mail.google.com/mail/u/0/#all/<message id>`: Gmail's own id; `u/0` is the first account signed in, so it may open the wrong account.

The first form is preferred. Which form opens reliably is tested by hand in stage 1 before it is settled.

## 7. Web addresses: any page, with soft checks

The requester, Dec 11, 2026, first asked for no list of trusted sites, no leave dialog and a new window cut off from KR Homebase, with a safety service; then dropped the service:

> "With the brakes on the URL scanner, I think that's going to be problematic. Including the Google Web risk because it says for non-commercial use. Let's just go for the plan as building the chips, and I want to make sure that it can copy. Let's just allow URLs to be linked to there, but let's just do a little bit of a soft secure check."

**Built:** `checkAiLinkAddress` (`packages/contracts/src/aiEntryLinks.ts`), one check for every link (Drive, Docs, Gmail and web pages alike), run when the entry is saved and again whenever it is read. It replaces the fixed list of shapes in section 6, guards 2 and 3.

- `https` only; no IP address in any form, no port, no name before `@`, no site name without a dot.
- Link shorteners (`bit.ly`, `t.co`, `tinyurl.com` and the like) and redirectors (`google.com/url`, Facebook's, Outlook's safe links and the like) refused, because they hide where the link goes.
- A host in letters of another alphabet is shown in its `xn--` form. The icon and the host come from the address, so `drive.google.com.evil.com` shows as that web page, not as Drive.
- Tracking parts of the query (`utm_...`, `fbclid`, `gclid`) are taken out; the rest is kept as written. At most 300 characters after that.
- KR Homebase never opens or fetches the page; only the person's browser does, when they click, in a new window with `noopener noreferrer` and no dialog.

**What this does not catch:** a harmful page on an ordinary site with an ordinary address. Nothing asks whether a page is safe; the AI badge and the host beside the label are what the person goes by.

**Copy:** every link in the list has a small button that copies its address.

## 8. The confirmation and the entry's address

The requester, Dec 11, 2026: there should be "a confirmation that the workstream link has been made", with an address that opens KR Homebase "right on the workstream page".

1. **A new address: `https://krhomebase.com/?go=workstream&goId=SHZ7GWE`.** The code-link host (`CodeLinkHost`, `readGo`) gains the kinds `workstream` and `task`: the page opens with the record panel showing the entry (or the task), over the WorkStream screen. `recordHref` answers this address for an entry and a task too, so **Open in new tab** works for them as well.
2. **The connector's answer** to a saved entry adds `openUrl` (built by the API from the WSID and the firm's own address, never from anything the AI sent).
3. **The skill's words** say: tell the person "Saved to the WorkStream as WS #SHZ7GWE (client 107, Ann Client). Open it: <openUrl>".
4. **Signed out.** Today sign-in ends at `/`. It is changed to return to the address asked for: the page keeps it in a short cookie (only an address on `krhomebase.com` that starts `/?`, never another site) and Google sign-in ends there. Without this the link opens only for a person already signed in.

## 9. Skill versions

The requester, Dec 11, 2026: "we probably need to tell the user that the skill that they're using is not the most current version of the skill, and that could be in the response."

1. **Where the version lives.** `AI_CONNECTOR_SKILL_VERSION` stays the one number, with a list of changes beside it (`AI_SKILL_CHANGES`: version, date, what changed, and whether an older skill must stop). A test records a fingerprint of the skill's words and script, and fails when they change without a new version, so a change cannot be forgotten.
2. **How the connector knows the skill's version.**
   - The personal skill (the downloaded ZIP): its script already sends `User-Agent: krhomebase-skill/<version>`. Version 1.1.0 also sends `X-KR-Skill-Version`.
   - MCP (Claude's connector): the connector serves the skill's words itself on every connection, so it is always current.
   - ChatGPT Actions: the GPT's actions come from the connector's `/openapi.json` when the person set it up. The schema gains a fixed `skill` value that the GPT sends; to be tested.
3. **The answer says so.** Every connector answer to an older skill carries, inside `data` (the 1.0.0 script prints only `data`), a field `skillNotice`: "Your KR Homebase skill is version 1.0.0; 1.1.0 is current. Download it again: KR Homebase, User Settings, AI keys, Download Claude skill; then replace it in Claude." The skill's words tell the AI to pass the notice on to the person, once a conversation.
4. **The notice reaches 1.0.0 skills first.** This part is built before anything else changes, so that every person holding a 1.0.0 skill is told when 1.1.0 arrives. A 1.0.0 skill was never told about `skillNotice`, but it prints the whole answer, so the AI sees the sentence.
5. **Old skills keep working** unless the change list marks a version as one that must stop (for example a change that would make an old skill save wrong data). Then the connector refuses it with `AI_SKILL_OUTDATED` and the same sentence.
6. **AI keys screen.** Each key shows the skill version it last used, marked "update available" when older. **Built** in repository patch 162 (migration 162), with **Update skill**: a new key and the current skill in one step (`docs/24_AI_Connector_Plan.md`, section 4.8). Skill 1.1.1: the sample entry holds a link, the script prints what a refused entry got wrong (`VALIDATION_FAILED` details), and the notice names Update skill. Skill 1.2.0: every answer starts with the skill's version and the key's name (`docs/24`, section 4.9).

## 10. Where the links show

The mockup is at `/test/ai-entry-links` under `pnpm dev` (`apps/test/ai-entry-links/`, web patch 703); nothing on it saves and no link leaves the page.

**Decided** (the requester, Dec 11, 2026, after the first mockup's four ways: "list this under the note, but can I have a little wire connector things just like we do with the task? ... I do not like it inside the sentences. I do like the link counter in the item 4"):

1. **The link count in the entry's header.** "3 links", with the external-link icon and the `chevron`, after the AI badge. Pressing it folds and opens the list.
2. **The list under the note, wired.** Each link on its own thin line: the wire, the kind's icon, the label (the AI's words) and the host (chosen by the API). The wire is the one the WorkStream's task lines use (`EntryTasks`: a line down the left and a short branch to each row, the last stopping at its own middle), with the same first columns, so links and tasks under an entry look like one family.
3. **Folded in the feed, open in the entry's full view.** A long feed stays short; the count says an entry has links.
4. **Not inside the sentences, and no numbered notes.** A link is never placed in the AI's own words.

Built in `AiEntryLinks.client.tsx`. The links sit directly under the note, before the tasks, each list with its own wire. The client tab's one-line rows and the feed's folded rows do not show the count.

## 11. Stages

1. **Skill versions** (section 9): **built** for the downloaded skill. The connector reads the version from the script's User-Agent and hands it to the API (`x-kr-skill-version`); whoami and a saved entry answer `skillNotice` to an older one. A downloaded skill holds its key, which is shown only once, so updating means a new key; **Update skill** makes both (patch 162). Not built: the change list, the fingerprint test, the notice on `find_client`, a version from ChatGPT. The Gmail link forms are not tested by hand.
2. **The entry's address** (section 8): **built**: `/?go=workstream&goId=`, and `openUrl` in the answer. Not built: `go=task`, and sign-in returning to the address (a key works only while its owner is signed in, so the person normally is).
3. **Contracts for codes and links:** **built** (`aiEntryLinks.ts`, its tests from the table in section 5).
4. **API:** **built**: `AI_LINK_NOT_ALLOWED`; the links saved in `ai_connector_entry.links_json` (migration 161) and read as `aiLinks`; Client and Matter codes that exist become chips (`noteHtml`); WS, Task and Lead codes were already drawn as links in every note, without a look-up.
5. **Connector and skill 1.1.0:** **built**: `links` on the MCP call and the Actions schema, and the new words.
6. **Web:** **built**: the link count and the wired list with Copy (section 10). Drive and Docs still borrow the `note` icon.
7. **Later, optional:** look-up calls (`recent_entries`, `find_tasks`, `find_lead`; section 4.2), contact codes, changing an entry's links by hand.

Separate from this plan: whether `cleanNoteHtml` should keep `file:` links in notes written by staff.

## 12. Decisions

| # | Question | Answer |
|---|---|---|
| 1 | Which codes: WS, Task, Lead, Client and Matter now, contacts later? | **Built as proposed** (the requester, Dec 11, 2026: "building the chips") |
| 2 | Drive files and folders, Docs, Sheets, Slides and Gmail messages | **Any `https` address, the same check** (section 7) |
| 3 | Web pages | **Any `https` page, no firm list, soft checks; no leave dialog; opens in a new window cut off from KR Homebase** (the requester, Dec 11, 2026); section 7 |
| 3a | A safety service (Web Risk, URL Scanner) | **None** (the requester, Dec 11, 2026); section 7 |
| 4 | A refused link | **Refuse the entry and ask the person to try again** (the requester, Dec 11, 2026) |
| 5 | Where links show | **The link count in the header; the list under the note with the task lines' wire; folded in the feed, open in the full view; never inside the sentences** (the requester, Dec 11, 2026); section 10 |
| 6 | Drive ownership check | **Not done** (the requester, Dec 11, 2026) |
| 7 | The confirmation gives an address that opens the entry | **Wanted** (the requester, Dec 11, 2026); section 8 |
| 8 | The answer tells the person when the skill is out of date | **Wanted** (the requester, Dec 11, 2026); section 9 |
| 9 | Look-up calls so the AI can find task, lead and entry codes (section 4.2) | Open |
| 10 | Old skills | **Keep working, with the notice** (built); refusing a marked version is not built |
