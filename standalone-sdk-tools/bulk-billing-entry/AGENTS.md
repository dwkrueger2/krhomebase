# Bulk Billing Entry Agent Guide

<small>Version 1.0</small><br>
<small>Updated Dec 3, 2026 1:02am</small>

Read `../AGENTS.md` first; in this checkout the repository's root guides apply too.

1. **Self-contained.** Import nothing from outside this folder. KR Homebase is known only through the released kit in `vendor/` and its API reference. Do not change KR Homebase to make this tool work; report the gap.
2. **No data, no secret, no database** in the Worker (`worker/index.ts`). Everything goes through the signed-in KR Homebase page.
3. **The JSON file never leaves the page.** Send only entries, the file's name and its SHA-256. Keep nothing in browser storage.
4. **Two places describe the format:** `src/lib/format.ts` and `public/instructions/billing-instructions.md`. Change both, and `example-entries.json`.
5. **Never loosen** the allowed statuses, the warning before saving, the sandbox banner, or the check that the build and the place agree.
6. **No client data in this folder.** Samples use the sandbox's made-up client 901.
7. Screens use component-local `STYLES` and `LAYOUT_STYLES` maps and `--kr-theme-*` colors. No alert, confirm or prompt: `Dialog` in `src/components/parts.tsx`.
8. A new kit version: put its `.tgz` in `vendor/`, change `package.json`, read the kit's CHANGELOG.
