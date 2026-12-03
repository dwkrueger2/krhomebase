# Outstanding Task List: API Patch 87

<small>Version 1.1</small><br>
<small>Updated Dec 2, 2026 10:56pm</small>

**Track:** API (`apps/api/package.json`)
**Version:** 1.2.0  **Patch:** 87  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch086_12_02.md`
**Same change set:** Repository patch 99 (the GPT Worker; deploy it first) and web patch 636 (deploy it after). Branch `impeccable-11-09`. No migration.

## Completed by this patch

- `POST /v1/contacts/read-text`: the AI model reads pasted text into a contact's fields. It creates nothing.
- A value that is not in the text is left out.
- Social Security numbers are covered before the text is sent. The text and the answer are never saved or logged.
- An older GPT Worker is named as the cause, instead of "choose another model" (`VALIDATION_PURPOSE_NOT_ALLOWED`).
- `GET` and `PUT /v1/firm/contact-reading`: on or off, and the limit an hour. `POST .../test`: a made-up sample on a chosen model.

### Checks

- `pnpm check` passed: contracts 76, tool kit 32, documents 39, API 1423, external API 5, sandbox 151, Feedback Viewer 54, web 895 tests.
- Not deployed. No real AI model was called; the tests use a stand-in.

## Known limits

- The notes are checked only for numbers, emails and web addresses. Other words in them are the model's.
- A street is checked for its numbers and one of its words.
- The kind of business (LLC and so on) is the model's choice.
- Two presses at the same instant can both pass the hourly limit.

## Later

- From patch 86: the duplicate check and the save are two steps; a phone with fewer than ten digits is not compared.
- From patch 85: an entry's note does not follow a later change to its task's description; a task whose entry was deleted gets a new one only when its client changes; a task for a lead can be made only on one of the lead's WorkStream entries.
