# Outstanding Task List: API Patch 129

<small>Version 1.0</small><br>
<small>Updated Dec 9, 2026 6:42pm</small>

**Track:** API  **Version:** 1.2.0  **Patch:** 129  **Patch date:** 12-09
**Previous list:** `Outstanding Task List_Patch128_12_09.md`
**Same change set:** web patch 695 and repository patch 152. No migration.
**Asked for:** see repository list 152 (B001).

## Completed by this patch

- **Read** (`contacts/rules.ts`): `emailSecondary` on every person and business, the second slot of `contactMethodSlots` for `email` (the oldest other open email not marked primary), the rule the second phone already used.
- **Create** (`contact-edits/rules.ts`): `emailSecondary` saved as a second email row (not primary, label `Secondary email`, `SECONDARY_EMAIL_LABEL`); the same address as the first is not saved twice; it counts in the duplicate check and in `contactMethodCount`.
- **Edit:** left out, nothing changes; sent, the second slot's row is changed in place, added, or ended when empty or the same as the first email (`sameEmail`). A new second row made by an edit is labeled `Secondary email` too; older second rows keep their own label.
- **Up to ten emails** (the requester, Dec 9, 2026: "I thought I said that only two will display on the contact card, but we can add multiple emails"): every contact carries `otherEmails` (`otherEmailRows` in `contacts/rules.ts`, the rule of `otherPhoneRows`; at most `CONTACT_MAX_OTHER_EMAILS` = 8, ten in all). `POST` saves new ones in order (label `Additional email`, not primary, a millisecond apart; repeats and empty ones left out; an id refused) and counts them in the duplicate check; `PATCH` takes the whole list (`otherEmailStatements`: an id changes its row, an empty address, one the first two hold, or a row left out ends it; no id adds a row); any other id 422 `VALIDATION_EMAIL_NOT_FOUND` (added to both routes' errors).
- Tests (`contact-edits.test.ts`): create with more emails (order, repeats, duplicate check, an id refused); edit adds, keeps when left out, changes, ends and refuses a foreign id; create with a second email and with a repeat of the first; edit adds, keeps when left out, changes in place, ends on a repeat of the first, and reads an older unmarked second row.
- `openapi.json` and `tool-calls.json` rewritten: the fields are new and optional, so `pnpm tool-calls` kept the call numbers (contacts POST and PATCH, call 1).
- `apps/api/AGENTS.md` 2.23: Contacts, "A second email".

## Not done

- `emailRecipients` (WorkStream and billing email) lists only primary emails.
- `POST /v1/leads` with `person` (`LeadPerson`) has no `emailSecondary`.
