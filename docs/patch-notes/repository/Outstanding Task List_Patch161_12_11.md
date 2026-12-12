# Outstanding Task List: Repository Patch 161

<small>Version 1.3</small><br>
<small>Updated Dec 11, 2026 2:18pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 161  **Patch date:** 12-11
**Previous list:** `Outstanding Task List_Patch160_12_11.md`
**Same change set:** API patch 137 and web patch 703.
**Then asked for:** the requester, Dec 11, 2026: "Let's just go for the plan as building the chips ... Let's just allow URLs to be linked to there, but let's just do a little bit of a soft secure check ... Let's go ahead and implement this."
**Asked for:** the requester, Dec 11, 2026: a plan for chips and safe links in AI WorkStream entries ("let's start with just a plan"), then "go ahead and save as docs number 25, but keep updated as we keep developing the plan", with skill versions, the entry's address and a discussion of web links.

## Completed by this patch

- `docs/25_AI_Entry_Chips_And_Links_Plan.md` 1.0 (new): what happens today; codes and links compared; which codes become chips and where the AI gets them; the risks of injected links and the guards (a separate `links` field, a fixed list of Drive, Docs and Gmail shapes, the API rebuilding every address, limits, a refused link refusing the entry); Gmail link forms; web pages left for discussion (three options); the confirmation with an address that opens the entry (`?go=workstream&goId=`) and sign-in returning to it; skill versions (`skillNotice` in every answer, `X-KR-Skill-Version`, a fingerprint test); where links show (four ways, with the mockup); seven stages; the decisions table with the requester's answers of Dec 11, 2026 (refuse and ask again; no Drive ownership check; confirmation address wanted; out-of-date notice wanted).
- `docs/25` 1.1: decision 5 settled (the requester, Dec 11, 2026): the link count in the header, the list under the note wired like the task lines, folded in the feed and open in the full view, never inside the sentences (section 10, stage 6).
- `docs/25` 1.2: section 7 rewritten for the requester's web page decisions (Dec 11, 2026): any https page, no firm list, a safety service check when saved (Google Web Risk proposed, Cloudflare URL Scanner later), Not checked when the service cannot be reached, no leave dialog, a new window cut off from KR Homebase; the guards, privacy and settings; decision 3 settled, 3a (which service, and sending addresses to Google) open.
- **Migration 161** (`docs/Schema_9.0/migrations/Migration_Patch161_12_11_ai_entry_links.sql`): `ai_connector_entry.links_json`, NULL on existing rows.
- Contracts `aiEntryLinks.ts` (the link check, the code finder, the note with chips) with its tests; the skill 1.1.0 and `aiSkillNotice` in `aiConnector.ts`.
- `docs/25` 1.3: section 7 rewritten (no safety service, soft checks, Copy), each stage marked built or not, the decisions answered.
- Root `AGENTS.md` 2.83; `apps/ai-connector/AGENTS.md` 1.3.
- Root `AGENTS.md` 2.82: docs/25 listed under Important Documentation.

## Removed from the previous list

- "Nothing committed or deployed" (patches 159 and 160): committed (`89e7734`) and deployed by the requester on Dec 11, 2026; ai.krhomebase.com answers as a Custom Domain.

## Not done

- **Migration 161 is not applied** (checked read-only, Dec 11, 2026: 159 is the last). Until it is, this API, and so `pnpm dev`, cannot read the WorkStream; the live API is not affected.
- Deploy after the migration: the API and web, then the AI connector (`pnpm deploy:ai-connector`).
- After the migration, regenerate the Schema 9.0 pages.
- Not built from docs/25: the look-up calls (decision 9), `go=task`, sign-in returning to the address, the skill's change list and fingerprint test, changing an entry's links by hand.
- docs/25 is kept up to date as the plan develops (the requester).
- Found while planning, separate from docs/25: `cleanNoteHtml` keeps `file:` links in every note.
