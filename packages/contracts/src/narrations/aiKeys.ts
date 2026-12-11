// file: packages/contracts/src/narrations/aiKeys.ts
/**
 * The spoken guide of User Settings → AI keys, "How to use AI keys" (web patch 702; the requester, Dec 11, 2026).
 *
 * `say` is what the voice reads; `body` is what the step's card shows. Numbers and the web address are written as
 * they should be spoken. Changing any word, the voice or the vibe gives the guide a new version, so its recording no
 * longer matches until `pnpm narrations:record` is run again (this folder's `README.md`).
 */

import type { NarrationScript } from '../narrations.ts'

export const AI_KEYS_NARRATION: NarrationScript = {
  id: 'ai-keys',
  title: 'How to use AI keys',
  usedIn: 'User Settings → Preferences → AI keys',
  model: 'gpt-4o-mini-tts',
  voice: 'coral',
  vibe: 'Warm, friendly and unhurried, like a helpful colleague showing someone around. Clear and plain, not salesy. Short natural pauses between steps.',
  steps: [
    {
      id: 'make',
      title: 'Make your key',
      body: 'The Label is filled in for you and shows on every entry your AI writes. Choose 30, 90 or 180 days, then press Make key.',
      say:
        'Here is how to let your own Claude or ChatGPT write WorkStream entries for you. First, make your key. The label box is already filled in with your first name, API Key, and a number. ' +
        'That label shows on every entry your AI writes, so you always know where an entry came from. Choose how long the key should last, thirty, ninety, or a hundred and eighty days, and press Make key.',
    },
    {
      id: 'keep',
      title: 'Keep it safe',
      body: 'The key shows once. Press Download Claude skill (the file holds your key), or Copy it for ChatGPT and Claude Code.',
      say:
        'Your key is shown only once, so take care of it right away. If you use Claude on the web or the desktop app, press Download Claude skill. That file already has your key inside it. ' +
        'If you use ChatGPT or Claude Code, press Copy, and follow the steps shown right under the key. Lost it? No problem. Revoke it, and make a new one.',
    },
    {
      id: 'claude',
      title: 'Give it to Claude',
      body: 'In Claude: Settings, then Capabilities. Turn on code execution, allow ai.krhomebase.com, and upload the ZIP under Skills.',
      say:
        'Next, give the skill to Claude. In Claude, open Settings, then Capabilities. Turn on code execution, and allow it to reach ai dot krhomebase dot com. ' +
        'Then upload the zip file under Skills. You only do this once for each key.',
    },
    {
      id: 'ask',
      title: 'Just ask',
      body: '"Log a phone call for client 120 about the trust funding." The entry shows in the WorkStream marked AI. Only while you are signed in.',
      say:
        'Now the easy part. Just ask, in your own words. For example: log a phone call for client one twenty about the trust funding. ' +
        "Your AI finds the client, writes the entry, and it shows up in the WorkStream marked AI, with your key's label. One rule: it only works while you are signed in to KR Homebase.",
    },
    {
      id: 'control',
      title: 'Stay in control',
      body: 'Revoke stops a key at once. Entries removes its unchanged entries from the last 30 days; after a revoke, for 7 days.',
      say:
        'Finally, you are always in control. Revoke stops a key at once. If your AI made a mess, Entries removes, in one step, the entries that key made in the last thirty days that nobody has changed. ' +
        'After a key is revoked, you have seven days to do that. Anything older, you remove one at a time in the WorkStream. That is it. Happy logging.',
    },
  ],
}
