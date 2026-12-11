// file: apps/ai-connector/src/skill.ts
/**
 * The skill as files (repository patch 159; plan `docs/24_AI_Connector_Plan.md`; the requester, Dec 10, 2026: the skill
 * is downloadable and injectable, always the current one from the public door):
 *
 *  - `GET /skill`: `SKILL.md` as text (for ChatGPT's instructions, or to read).
 *  - `GET /skill.zip`: a ZIP holding `krhomebase-workstream/SKILL.md`, the folder a Claude skill upload expects.
 *
 * The text is contracts `AI_CONNECTOR_SKILL`, the same the MCP server gives as its instructions. The ZIP is written
 * by contracts `storedZip` (stored, not compressed), so the Worker needs no ZIP library. This ZIP holds no key; the
 * personal skill with a key is built in the browser when the key is made (contracts `aiPersonalSkillZip`).
 */

import { AI_CONNECTOR_SKILL, crc32, storedZip } from '@krhomebase/contracts'

/** The ZIP writer now lives in the contracts (`storedZip.ts`), shared with the browser; named here for the tests. */
export { crc32, storedZip }

/** The folder inside the ZIP (the skill's `name`). */
export const SKILL_FOLDER = 'krhomebase-workstream'

/** `SKILL.md` as a reply. */
export function skillResponse(requestId: string): Response {
  return new Response(AI_CONNECTOR_SKILL, { headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'no-cache', 'x-request-id': requestId } })
}

/** The skill's ZIP as a download. */
export function skillZipResponse(requestId: string): Response {
  const zip = storedZip([{ path: `${SKILL_FOLDER}/SKILL.md`, bytes: new TextEncoder().encode(AI_CONNECTOR_SKILL) }])
  return new Response(zip, {
    headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${SKILL_FOLDER}.zip"`, 'cache-control': 'no-cache', 'x-request-id': requestId },
  })
}
