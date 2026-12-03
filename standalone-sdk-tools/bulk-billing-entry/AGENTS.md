# Bulk Billing Entry Agent Guide

<small>Version 1.3</small><br>
<small>Updated Dec 3, 2026 3:17pm</small>

Read `../AGENTS.md` first; in this checkout the repository's root guides apply too.

1. **Self-contained.** Import nothing from outside this folder. KR Homebase is known only through the released kit in `vendor/` and its API reference. Do not change KR Homebase to make this tool work; report the gap.
2. **No data, no secret, no database** in the Worker (`worker/index.ts`). Everything goes through the signed-in KR Homebase page.
3. **The JSON file never leaves the page.** Send only entries, the file's name and its SHA-256. Keep nothing in browser storage.
4. **Two places describe the format:** `src/lib/format.ts` and `public/instructions/billing-instructions.md`. Change both, and `example-entries.json`. The example notes and report in that folder tell the same story; keep them together. The numbered names of the files the person downloads are in `src/lib/gpt.ts` and in `billing-instructions.md`.
5. **Never loosen** the allowed statuses, the warning before saving, the sandbox banner, or the check that the build and the place agree.
6. **No client data in this folder.** Samples use the sandbox's made-up client 901.
7. Screens use component-local `STYLES` and `LAYOUT_STYLES` maps and `--kr-theme-*` colors. The one exception: the six step colors (`STEPS` in `src/components/Progress.tsx`) and what is drawn in them. No alert, confirm or prompt: `Dialog` in `src/components/parts.tsx`.
8. `src/lib/practice.ts` (the sandbox's memory) is for the sandbox only and lives only in the page.
9. A new kit version: put its `.tgz` in `vendor/`, change `package.json`, read the kit's CHANGELOG. Before that, compare the tool's calls with it: save `/tool-calls.json` from the live tool and run `pnpm.cmd run calls <file or address> --against <the release's api-reference/tool-calls.json>`.
10. A new KR Homebase call goes on the list in `src/tool.ts`. Change a number only after reading what changed and fixing the tool.
