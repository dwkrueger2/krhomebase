# Outstanding Task List: Web Patch 602

<small>Version 1.0</small><br>
<small>Updated Dec 1, 2026 12:41am</small>

**Track:** Web (`apps/web/package.json`)
**Version:** 1.1.5  **Patch:** 602  **Patch date:** 12-01
**Previous list:** `Outstanding Task List_Patch601_11_30.md`
**Same change set:** API patch 67 and repository patch 82 (the AI Gateway step). Branch `impeccable-11-09`.

## Completed by this patch

- **Entry Context refinements (the requester, Dec 1, 2026):**
  - **Icons:** Copy and Insert are now icons. Copy uses the existing `copy` icon. Insert uses a new `insert` icon, an arrow running into a bar (-->]). Each button's tip says what it does.
    - The new icon is an entry of its own in the `ICONS` registry (`components/ui/KRHomebaseIcon.client.tsx`), with the legacy shortcut `KRHomebaseIcons.Insert`.
  - **Emptying the note lets go of the client and matter:** when the composer's note is emptied by hand, Cnt and Matter clear and Entry Context goes blank until something is tagged again (`releaseComposerChoices` in `CommunicationsPanel`).
    - A fixed client (a client's own WorkStream) keeps its client; only the matter clears.
    - Sending an entry empties the note too, but that does not count.
- **GPT Model Gateway editor (the AI Gateway step):** for a Cloudflare AI Gateway connection, Config 1 reads **Cloudflare account ID** and Config 2 **Gateway ID**, with hints.
  - The key help says the key may be left empty. The GPT Worker then runs the model through Workers AI: a `@cf/...` model, or a gateway model with the keys stored in the gateway.
- `apps/web/AGENTS.md` 3.69.

### Checks

- `pnpm check` passes (web 718 tests).
- Not tried in a browser: the screens need your sign-in, and the release of the client and matter cannot be tested in the node test runner (no DOM).

## Immediate (the requester)

1. Commit with API patch 67 and repository patch 82, and with web patch 601 / API patch 66 if they are not committed yet.
2. Deploy in the order given in `Outstanding Task List_Patch082_12_01.md` (repository).
3. **Workstream section:**
   1. Tag `##090.1`. Cnt:090 and Matter:090.1 appear and Entry Context fills.
   2. Select all the note's text and delete it. Cnt and Matter clear, and Entry Context reads "Nothing tagged yet".
   3. The Copy and Insert icons show their tips on hover.

## Later

- Entry Context in the client tab's WorkStream, in the entry dialog and on narrow screens (from patch 601).
- Lead chips in Entry Context (from patch 601).
- The AI billing note (next in the order). It uses `generateGptText` (API patch 67), with the firm's GPT instruction files stored in R2 and uploaded from Firm Settings → Billing Rates (super admin).
