// file: src/lib/gpt.ts
/** What the person takes to the GPT: the three numbered files, the message to paste, and a list of problems to fix. */
import type { Finding } from './format.ts'
import type { ClientRecord } from './homebase.ts'

export const INSTRUCTIONS_FILE = '01 Billing Instructions for the GPT.md'
export const EXAMPLE_FILE = '02 JSON Example.json'

/** The third file's name, with the client's number and name once the client is known. */
export function clientFile(record: ClientRecord | null): string {
  if (!record) return '03 Client Package.md'
  // Characters Windows does not allow in a file name are taken out.
  const name = record.client.displayName.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim()
  return `03 Client Package - ${record.client.clientNumber} ${name}.md`
}

/** The message to paste into the GPT. */
export function gptMessage(record: ClientRecord | null): string {
  return [
    `Make a billing JSON file${record ? ` for client ${record.client.clientNumber} ${record.client.displayName}` : ''} from my billing notes.`,
    '',
    'I attached these files:',
    `- ${INSTRUCTIONS_FILE}: your rules. Follow them exactly.`,
    `- ${EXAMPLE_FILE}: shows the form of the JSON. Copy its form only. Never use its client, dates, people or amounts.`,
    `- ${clientFile(record)}: the only client number, matter numbers and staff codes you may use, each person's usual rate, and the firm's rate table.`,
    '',
    'My billing notes are attached, or pasted at the end of this message.',
    '',
    'Please do this, in order:',
    '1. Show me the compliance report. Ask me about anything missing or unclear. Do not guess.',
    '2. Give me the JSON file to download. If you cannot make a file, show all of the JSON in one code block.',
    '3. Give me the compliance report to download.',
    '',
    'MY BILLING NOTES:',
    '',
  ].join('\n')
}

/** What the check found, as a message asking the GPT to fix it. */
export function problemsForGpt(fileName: string, problem: string, findings: readonly Finding[]): string {
  return [
    `KR Homebase found problems in ${fileName}. Fix them using the rules in ${INSTRUCTIONS_FILE}, then give me the whole JSON file and the compliance report again. If you need an answer from me, ask. Do not guess.`,
    '',
    ...(problem ? [`- ${problem}`] : []),
    ...findings.map((item) => `- ${item.level === 'error' ? 'Error' : 'Please check'}: ${item.row ? `row ${item.row}` : 'the file'}, ${item.field}: ${item.message}`),
    '',
  ].join('\n')
}
