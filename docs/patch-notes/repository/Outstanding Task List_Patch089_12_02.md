# Outstanding Task List: Repository Patch 89

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 11:21am</small>

**Track:** Repository (`package.json`)
**Version:** 1.2.0  **Patch:** 89  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch088_12_02.md`
**Same change set:** API patch 76 and web patch 613. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **GPT Worker:** the settings row all models once shared (`gpt_approved_application`) is no longer read or written. `README.md` 2.1.
- **Pay Worker** (`kr-pay-worker`): the page shows a link's end as the Dallas date. `README.md` 2.1.

## Immediate (the requester)

- Deploy the pay Worker **before** the API; otherwise the pay page names the day after for new links.
- Deploy the GPT Worker.
- Remove the old Gemini key `krhomebase-gemini-key` (the command is in the final report). No connection uses it.

## Later

- FB-0028 stage 2: `docs/14_Future_Low_Probability_Bugs.md`, item 1.
- After the old key is removed, the Worker's code and optional secret for the old key form (`GPT_LEGACY_WORKER_PRIVATE_KEY`) are unused.
