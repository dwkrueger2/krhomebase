// file: apps/ai-connector/src/skill.ts
/**
 * The skill as files (repository patch 159; plan `docs/24_AI_Connector_Plan.md`; the requester, Dec 10, 2026: the skill
 * is downloadable and injectable, always the current one from the public door):
 *
 *  - `GET /skill`: `SKILL.md` as text (for ChatGPT's instructions, or to read).
 *  - `GET /skill.zip`: a ZIP holding `krhomebase-workstream/SKILL.md`, the folder a Claude skill upload expects.
 *
 * The text is contracts `AI_CONNECTOR_SKILL`, the same the MCP server gives as its instructions. The ZIP is written
 * here (stored, not compressed: one small file) so the Worker needs no ZIP library; its date is fixed, so the same
 * skill always gives the same bytes.
 */

import { AI_CONNECTOR_SKILL } from '@krhomebase/contracts'

/** The folder inside the ZIP (the skill's `name`). */
export const SKILL_FOLDER = 'krhomebase-workstream'

let crcTable: Uint32Array | null = null

/** CRC-32 (the ZIP checksum) of the bytes. */
export function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n += 1) {
      let c = n
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/**
 * A ZIP of stored (uncompressed) files.
 *
 * @param files - Each file's path inside the ZIP and its bytes.
 * @returns The ZIP's bytes.
 */
export function storedZip(files: readonly { path: string; bytes: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder()
  const parts: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  // DOS time 00:00, date 1980-01-01.
  const TIME = 0
  const DATE = (0 << 9) | (1 << 5) | 1
  for (const file of files) {
    const name = encoder.encode(file.path)
    const crc = crc32(file.bytes)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true) // UTF-8 names
    local.setUint16(8, 0, true) // stored
    local.setUint16(10, TIME, true)
    local.setUint16(12, DATE, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, file.bytes.length, true)
    local.setUint32(22, file.bytes.length, true)
    local.setUint16(26, name.length, true)
    local.setUint16(28, 0, true)
    parts.push(new Uint8Array(local.buffer), name, file.bytes)

    const entry = new DataView(new ArrayBuffer(46))
    entry.setUint32(0, 0x02014b50, true)
    entry.setUint16(4, 20, true)
    entry.setUint16(6, 20, true)
    entry.setUint16(8, 0x0800, true)
    entry.setUint16(10, 0, true)
    entry.setUint16(12, TIME, true)
    entry.setUint16(14, DATE, true)
    entry.setUint32(16, crc, true)
    entry.setUint32(20, file.bytes.length, true)
    entry.setUint32(24, file.bytes.length, true)
    entry.setUint16(28, name.length, true)
    entry.setUint32(42, offset, true)
    central.push(new Uint8Array(entry.buffer), name)
    offset += 30 + name.length + file.bytes.length
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, centralSize, true)
  end.setUint32(16, offset, true)
  const all = [...parts, ...central, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of all) {
    out.set(part, at)
    at += part.length
  }
  return out
}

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
