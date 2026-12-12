// file: apps/ai-connector/src/setupPage.ts
/**
 * The setup page at `/` and `/connector` (repository patch 159; plan `docs/24_AI_Connector_Plan.md`): how a staff member
 * connects their own Claude or ChatGPT with the AI key they made in KR Homebase. Plain HTML with a small stylesheet of
 * its own (this Worker is not the web app and has no Tailwind); no script, no form, nothing sent from the page. The
 * key is never asked for here.
 */

import { AI_CONNECTOR_SKILL_VERSION, AI_KEY_DAILY_LIMIT, AI_KEY_HOURLY_LIMIT } from '@krhomebase/contracts'

/** Escapes text for HTML. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)
}

/**
 * The page.
 *
 * @param origin - This Worker's address, written into the steps.
 * @param version - The version shown at the foot (the API track).
 */
export function setupPageHtml(origin: string, version: string): string {
  const at = escapeHtml(origin)
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>KR Homebase AI connector</title>
<style>
  body { margin: 0; font: 14px/1.4 system-ui, sans-serif; color: #102a3a; background: #f6f4ef; }
  header { padding: 10px 16px; background: #102a3a; color: #fff; }
  header h1 { margin: 0; font-size: 18px; }
  main { max-width: 760px; margin: 0 auto; padding: 8px 16px 24px; }
  section { margin: 8px 0; padding: 8px 10px; background: #fff; border: 1px solid #d9d4c7; border-radius: 3px; }
  h2 { margin: 0 0 4px; font-size: 15px; }
  p, li { margin: 3px 0; }
  ol { margin: 3px 0; padding-left: 20px; }
  code, pre { font: 12.5px/1.35 ui-monospace, Consolas, monospace; background: #f1eee6; border-radius: 2px; }
  code { padding: 0 3px; }
  pre { margin: 4px 0; padding: 6px 8px; overflow-x: auto; white-space: pre-wrap; word-break: break-all; }
  a { color: #1d5f8a; }
  .note { color: #5b6b75; font-size: 12.5px; }
</style>
</head>
<body>
<header><h1>KR Homebase AI connector</h1></header>
<main>
<section>
  <h2>What it does</h2>
  <p>Your own Claude or ChatGPT can add <b>Email</b>, <b>Phone call</b> and <b>Note</b> entries to a client's WorkStream for you. Each entry is saved as yours, with your key's label on it (for example "AI · Dan's GPT"), and shows on your WorkStream screen within a minute.</p>
  <p>It works only while you are signed in to KR Homebase. At most ${AI_KEY_HOURLY_LIMIT} entries an hour and ${AI_KEY_DAILY_LIMIT} a day per key.</p>
</section>
<section>
  <h2>1. Make your key</h2>
  <p>In KR Homebase: <b>Settings → User Settings → Preferences → AI keys</b>. Give it a short label and press <b>Make key</b>. Copy the key (it starts with <code>krai_</code>); it is shown once. Treat it like a password.</p>
</section>
<section>
  <h2>2a. Claude in the browser or the Claude Desktop app</h2>
  <ol>
    <li>When you make the key, press <b>Download Claude skill</b>. It is a ZIP with your key, the instructions and a small script. Keep it to yourself: anyone with it can add entries in your name while you are signed in.</li>
    <li>In Claude: <b>Settings → Capabilities</b>. Code execution must be on and allowed to reach <code>${escapeHtml(origin.replace(/^https?:\/\//, ''))}</code> (network access, an allowed domain). On a Team or Enterprise plan an owner sets this once for the firm.</li>
    <li>In the same place, under <b>Skills</b>, upload the ZIP.</li>
    <li>In a chat, say what happened, for example: "Log a phone call for Ann Client: she called about the deed and wants a copy by Friday."</li>
  </ol>
  <p class="note">Nothing is installed on your computer. When the key is revoked or ends, Claude says so: make a new key, download a new skill, and replace the old one in Claude. When only the skill is out of date, or you lost the file, press <b>Update skill</b> beside the key instead: it makes a new key and downloads the new skill in one step.</p>
</section>
<section>
  <h2>2b. Claude Code</h2>
  <pre>claude mcp add --transport http krhomebase ${at}/mcp --header "Authorization: Bearer krai_your_key"</pre>
  <p class="note">The connector's instructions (the skill) are sent to Claude each time it connects.</p>
</section>
<section>
  <h2>2c. ChatGPT (a custom GPT)</h2>
  <ol>
    <li>Create a GPT. Paste the skill into its Instructions: <a href="${at}/skill">${at}/skill</a>.</li>
    <li>Actions → Create new action → Import from URL: <code>${at}/openapi.json</code>.</li>
    <li>Authentication → API Key → Auth Type <b>Bearer</b> → paste your key.</li>
  </ol>
</section>
<section>
  <h2>The skill</h2>
  <p>Version ${AI_CONNECTOR_SKILL_VERSION}. <a href="${at}/skill">Read SKILL.md</a> (no key: the text for ChatGPT's Instructions). Your own Claude skill, with your key, is downloaded from KR Homebase when you make the key.</p>
</section>
<section>
  <h2>Stopping it</h2>
  <p>Revoke the key in KR Homebase under AI keys; it stops at once. <b>Entries</b> there lists what it added, and can remove the entries nobody has changed.</p>
</section>
<p class="note">krhomebase-ai-connector ${escapeHtml(version)}</p>
</main>
</body>
</html>`
}
