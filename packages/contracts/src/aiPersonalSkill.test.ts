// file: packages/contracts/src/aiPersonalSkill.test.ts
/**
 * The personal Claude skill (repository patch 159; the requester, Dec 11, 2026: a skill with the person's key in it,
 * uploaded to Claude) and the shared ZIP writer.
 */

import { describe, expect, it } from 'vitest'
import {
  AI_CONNECTOR_SKILL,
  AI_PERSONAL_SKILL_FOLDER,
  AiEntryBody,
  aiPersonalSkillFileName,
  aiPersonalSkillFiles,
  aiPersonalSkillMarkdown,
  aiPersonalSkillScript,
  aiPersonalSkillZip,
} from './aiConnector.ts'
import { crc32, storedZip, utf8Bytes } from './storedZip.ts'

const ORIGIN = 'https://ai.krhomebase.com'
const TOKEN = `krai_${'b'.repeat(43)}`
const text = (bytes: Uint8Array) => String.fromCharCode(...bytes)

describe('storedZip', () => {
  it('writes UTF-8 and the standard CRC-32', () => {
    expect([...utf8Bytes('aé€😀')]).toEqual([0x61, 0xc3, 0xa9, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80])
    expect(crc32(utf8Bytes('123456789'))).toBe(0xcbf43926)
  })

  it('gives the same bytes for the same files', () => {
    const files = [{ path: 'a/b.txt', bytes: utf8Bytes('hello') }]
    expect(storedZip(files)).toEqual(storedZip(files))
  })
})

describe('the personal skill', () => {
  const files = aiPersonalSkillFiles({ origin: ORIGIN, token: TOKEN, label: "Dan's Claude" })

  it('holds the instructions, the script and the key, in its folder', () => {
    expect(files.map((file) => file.path)).toEqual([`${AI_PERSONAL_SKILL_FOLDER}/SKILL.md`, `${AI_PERSONAL_SKILL_FOLDER}/scripts/krhomebase.py`, `${AI_PERSONAL_SKILL_FOLDER}/key.txt`])
    expect(text(files[2]!.bytes)).toBe(`${TOKEN}\n`)
  })

  it('never writes the key into the instructions or the script', () => {
    expect(aiPersonalSkillMarkdown("Dan's Claude", ORIGIN)).not.toContain('krai_')
    expect(aiPersonalSkillScript(ORIGIN)).not.toContain('krai_')
  })

  it('names the label, the badge and the way to replace a key that ended', () => {
    const markdown = aiPersonalSkillMarkdown("Dan's Claude", ORIGIN)
    expect(markdown).toMatch(/^---\nname: krhomebase-workstream\ndescription: /)
    expect(markdown).toContain("AI · Dan's Claude")
    expect(markdown).toContain('Download Claude skill')
    expect(markdown).toContain('ai.krhomebase.com as an allowed')
  })

  it('points the script at the connector\'s actions', () => {
    const script = aiPersonalSkillScript(ORIGIN)
    expect(script).toContain(`ORIGIN = "${ORIGIN}"`)
    for (const path of ['/actions/whoami', '/actions/clients?q=', '/actions/workstream-entries']) expect(script).toContain(path)
  })

  it('shows a link in the sample entry, and prints what a refused entry got wrong (1.1.1)', () => {
    const sample = /log <<'JSON'\n\s*(\{.*\})\n/.exec(aiPersonalSkillMarkdown('Dan', ORIGIN))?.[1]
    expect(AiEntryBody.parse(JSON.parse(sample!)).links).toHaveLength(1)
    expect(aiPersonalSkillMarkdown('Dan', ORIGIN)).toContain('VALIDATION_FAILED')
    expect(aiPersonalSkillScript(ORIGIN)).toContain('error.get("details")')
  })

  it('zips the three files', () => {
    const zip = aiPersonalSkillZip({ origin: ORIGIN, token: TOKEN, label: "Dan's Claude" })
    expect([...zip.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04])
    expect(text(zip)).toContain(`${AI_PERSONAL_SKILL_FOLDER}/scripts/krhomebase.py`)
  })

  it('names the download from the label', () => {
    expect(aiPersonalSkillFileName("Dan's Claude")).toBe('krhomebase-workstream-dan-s-claude.zip')
    expect(aiPersonalSkillFileName('!!')).toBe('krhomebase-workstream.zip')
  })

  it('leaves the connector skill as the tools version', () => {
    expect(AI_CONNECTOR_SKILL).toContain('`find_client`')
    expect(AI_CONNECTOR_SKILL).toContain('User Settings → AI keys.')
    expect(AI_CONNECTOR_SKILL).not.toContain('scripts/krhomebase.py')
  })
})
