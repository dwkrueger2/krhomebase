# Outstanding Task List: Repository Patch 88

<small>Version 1.0</small><br>
<small>Updated Dec 2, 2026 10:24am</small>

**Track:** Repository (`package.json`)
**Version:** 1.2.0  **Patch:** 88  **Patch date:** 12-02
**Previous list:** `Outstanding Task List_Patch087_12_01.md`
**Same change set:** API patch 75 and web patch 612. Branch `impeccable-11-09`. No migration.

## Completed by this patch

- **GPT Worker** (`workers/gpt-workers/gpt-models-worker.ts`): a refused request answers the provider's own words in `detail`, beside the fixed code. One line, 300 characters, keys and tokens removed. `README.md` 2.0.

## Immediate (the requester)

- Deploy the GPT Worker. Until then the screens work, but a failure shows no words from the provider.

## Later

- FB-0028 stage 2: `docs/14_Future_Low_Probability_Bugs.md`, item 1.
- Retire `gpt_approved_application.settings_json` once every model has its own settings.
