# AI Connector Plan: WorkStream Entries from Claude and ChatGPT

<small>Version 1.8</small><br>
<small>Updated Dec 14, 2026 9:12am</small>

Repository patch 159, API patch 135, web patch 701, migration 159. Built and deployed. The Skill column and Update skill: repository patch 162, API patch 138, web patch 704, migration 162 (section 4.8).

## 1. What was asked

The requester, Dec 10, 2026: "I'll be talking into my GPT product, Claude or GPT, and I'll say something like, send an email to Anna, and then when the email is sent, I will want it to make an entry into workstream." The GPT needs "some sort of token that I could provide ... on a per user basis", with tracking, so that "if the GPT goes wild and starts entering in a bunch of entries ... we can wipe them out carte blanche, or give a report". An entry "will be refused if it doesn't have a client attached to it".

## 2. Why this is not a Plugin (tool kit) tool

A Plugin's server path (`docs/05_Outside_Tools.md`, path B) signs in with one client secret for the whole tool and carries no person, which is why every WorkStream write is open to Plugins only in the frame. A GPT outside KR Homebase has no frame. One shared secret cannot be issued per person, cannot name the person on an entry, and cannot wipe one person's entries. So the connector is a feature of its own: personal keys, checked by the API, with a thin public Worker in front. The tool kit is not changed by it.

The tool kit does need a release of its own: the published repository holds kit 1.2.0 (Nov 23, 2026) while the source is 1.4.0 (Dec 3, 2026, never released), and its API reference lacks the fields added since. No call number changed. `pnpm release:tool-sdk -PublishTo D:\Repos\krhomebase-sdk` (the requester runs it).

## 3. The requester's decisions (Dec 10, 2026)

1. **Straight in, with a label.** AI entries go straight into the WorkStream with a badge naming the key, for example "Dan's GPT". The person picks the label; an info mark asks them to keep it short.
2. **Every staff member** may make their own keys.
3. **Claude (MCP) and ChatGPT**, both, with the skill downloadable and also given by the connector itself, so the current skill reaches each person's AI on every connect.
4. **The address is `ai.krhomebase.com`** (spoken as "ai.chromebase.com"), with routes on it.
5. **Signed in to post (proposed by the requester, agreed):** a key works only while its owner is signed in to KR Homebase, so the person sees the entries arrive. A key whose owner is signed out is refused with a sentence the AI can repeat: "Sign in to KR Homebase and open the WorkStream, then ask me again."

### 3.1 Notes on decision 5

- "Signed in" means the rule the warn deploy and `pnpm list:signins` use: a `kr_session` row not revoked, not expired, and seen within the person's own idle limit (`autoLogoutMinutes`, default from contracts). The idle logout already ends a session left alone, so a key cannot post for a person who walked away.
- It cannot prove the WorkStream itself is on screen, only that the person is signed in and active.
- It means an AI on a phone cannot post while the person is away from KR Homebase. That is the point of the rule.

### 3.2 Claude through a skill that carries the key (Dec 11, 2026)

6. **A personal Claude skill** (the requester: "You got agent skill, you got a private file inside of it. It's a little bit insecure, but I don't think it's a lot insecure."): when a key is made, **Download Claude skill** on the AI keys card builds, in the browser, a ZIP holding `SKILL.md`, `scripts/krhomebase.py` (Python's own library only) and `key.txt`. The person uploads it to Claude (browser or Desktop app); Claude runs the script in its code sandbox, which calls the connector's `/actions/*` routes with the key. Nothing is installed on the computer (this replaced the Claude Desktop config steps with Node.js and `mcp-remote` of Dec 10, 2026). Claude's code execution must be allowed to reach `ai.krhomebase.com` (Settings → Capabilities, network access; set once by an owner on a Team or Enterprise plan).
7. **A copied skill:** no reliable way exists to tie a skill to one Claude account (the sandbox's requests come from Anthropic's shared addresses and carry nothing a copier could not copy). Decision 5 is the protection: a copied skill works only while the key's owner is signed in to KR Homebase, within the limits, until the key is revoked. **No notice to the owner and no approval list** (the requester, Dec 11, 2026: "We still have the delete option in Workstream if we don't like it").
8. **ChatGPT** stays on the custom GPT's Actions: ChatGPT's code sandbox has no internet access, so a skill with a script cannot work there.
9. **Removing together has a window** (the requester, Dec 11, 2026: "If Key is revoked the user gets 1 Week to delete entries in bulk, otherwise they can chose to delete entries in the last 30 days. Or they can delete the entries manually"; repository patch 160, API patch 136, web patch 702): see section 4.4.

### 3.3 Fresh entries on screen

Yes, already: since web patch 692 the change feed (`GET /v1/changes`, every 30 seconds while the tab is shown) names the `workstream` area, and the Workstream section and a client's WorkStream tab read their first page again and merge it. A connector entry writes the same audit row (resource `workstream`, with its client), so it appears within about 30 seconds without a refresh.

## 4. Design

### 4.1 Keys (stage 1)

- Table `ai_connector_key` (migration 159): id `aik_<uuid>`, owner `user_id`, `label` (2 to 24 characters), `token_hash` (SHA-256; the key itself is shown once and never stored), `token_hint` (last 4 characters), `created_at`, `expires_at` (30, 90 or 180 days; default 90), `revoked_at`, `revoked_reason`, `last_used_at`.
- The key reads `krai_` and 43 characters (32 random bytes, base64url).
- User Settings → **AI keys**: make a key (label with its info mark, days), copy it once, see each key's entries, revoke, wipe. A super admin sees and revokes everyone's keys.
- At most 5 open keys a person.

### 4.2 The connector calls (stage 2)

Public at the sign-in guard; each handler checks, in order: the request came from the connector Worker (`x-kr-gateway: ai-connector`, which the web app strips from browser requests), the key (`Authorization: Bearer krai_...`, active, not expired), the owner (an active staff user, `WORKSTREAM_ROLES`), the owner is signed in (3.1), and the key's limits.

- `GET /v1/ai/connector`: who the key belongs to, its label, its limits and the skill's version.
- `GET /v1/ai/clients?q=`: up to 8 clients by name or number, each with its number, name and matters (number and title). Nothing else: no address, phone, email or identity numbers. Every staff member's practice accounts too, marked `practice: true` and after the real clients (API patch 140, the requester, Dec 14, 2026; before, only for their owner).
- `POST /v1/ai/workstream-entries`: client (id or number) **required**; matter optional (the client's `.0` when left out); type Email, Phone call or Note (`Emails`, `PhoneCalls`, `Notes`); subject (200 characters); note (plain text, 4,000 characters, written into the entry as escaped paragraphs); optional `activityAt` (not in the future, not more than 7 days back); `requestKey` (the entry id is worked out from the key and it, so a retry never saves twice: `created: false`). Saved by the WorkStream rules as the owner, with `ai_connector_key_id` set and the audit row naming the key.
- Never: editing or deleting entries, reading other entries, tasks, sending email, leads.

### 4.3 Limits and runaway stop (stage 3)

- 20 entries an hour and 100 a day per key (429 `AI_KEY_LIMIT`, with the time it opens again).
- A key refused 30 times in an hour is stopped (revoked, reason `runaway`) and its owner sees it on the AI keys page.

### 4.4 Wipe with a report (stage 4)

- The AI keys page lists every entry a key made (WSID, client, type, time) and which a person has since changed (edited, commented, linked to a time entry, or given a task).
- **Remove entries** (owner or super admin): see the report, confirm in `U6ConfirmationDialog` (marker `u6-confirmation-dialog-DeleteAIEntries`). Entries a person changed are kept and listed; the rest are deleted with one audit row each and one `AI_WIPE` row with the counts.
- **The window (decision 9):** removing together reaches only entries the key made in the last 30 days (`AI_KEY_WIPE_DAYS`), and a revoked or ended key's entries only until 7 days after it stopped (`AI_KEY_WIPE_AFTER_END_DAYS`); then 409 `AI_KEY_WIPE_CLOSED`. The rule is contracts `aiKeyWipeWindow`; every key in the list carries `wipeOpen`, `wipeSince` and `wipeClosesAt`, and the card's Entries button follows them. Any other entry is deleted one at a time in the WorkStream, as any entry is.

### 4.5 The badge (stage 5)

- Every WorkStream entry carries `aiKey` (`{ id, label }` or null). The feed, the client tab and the full view show an **AI** badge with the label ("AI · Dan's GPT"), its tip naming the owner.

### 4.6 The public door: `krhomebase-ai-connector` (stage 6)

A Worker in `apps/ai-connector/` (built in repository patch 159; in `apps/` beside `krhomebase-external-api`, whose kind it is, because `workers/` holds the Workers copied from the old repository) with no rules of its own, a Custom Domain `ai.krhomebase.com`, and a service binding `API` to `krhomebase-api`. Routes:

| Route | What it serves |
|---|---|
| `GET /` and `GET /connector` | The setup page: what it is, how to make a key, how to connect Claude Code, Claude Desktop (its config file, through `mcp-remote` with the key as a header) and a ChatGPT custom GPT, the skill to download. |
| `POST /mcp` | The MCP server (Streamable HTTP). Tools `find_client`, `log_workstream_entry`, `whoami`. The skill is the server's `instructions` (given on every connect) and also an MCP prompt, so each AI gets the current skill. |
| `GET /skill` and `GET /skill.zip` | The skill as `SKILL.md` and as a Claude skill folder (`/skills` and `/skill.md` answer as `/skill`). The skill is instructions only; it saves nothing without the connection. |
| `GET /openapi.json` | The actions for a ChatGPT custom GPT (API key, Bearer). |
| `GET /actions/whoami`, `GET /actions/clients?q=`, `POST /actions/workstream-entries` | The same three calls for ChatGPT actions. |
| `GET /health-check` | Its version (the rule for every Worker). |

The key travels only in the `Authorization` header, never in an address. Development port 8795 (inspector 9347): `pnpm dev:ai-connector`. The MCP server is written without a library (stateless, JSON replies; `src/mcp.ts`), and the ZIP is written by hand (one stored file), so the Worker adds no dependency.

### 4.7 The skill (stage 6)

Two texts, kept in the repository (contracts `aiConnector.ts`), sharing their rules: the connector skill (`AI_CONNECTOR_SKILL`, no key; the MCP server's instructions, `/skill`, the ChatGPT Instructions) and the personal skill (`aiPersonalSkillMarkdown`, with its script and key; decision 6). Both say when to log (after an email is sent, a call is made, a note is dictated for a client), always find the client first and ask when more than one matches, never invent a client, keep the subject short, never put Social Security numbers or passwords in a note, and say plainly when KR Homebase refused (signed out, limit, no client).

### 4.8 The Skill column and Update skill (Dec 12, 2026)

The requester, Dec 12, 2026: "go ahead and build the Update skill button and Skill column." Asked before it: show the version of the download in the list, whether a key may be shown twice, whether one package for each AI is practical, and whether use is tracked.

1. **A key is still shown once.** Showing it again would mean keeping every staff member's key in a form that can be read back. The key is readable in its own skill file, but that is one person's copy; the database holds only hashes.
2. **Update skill** (the person's own active keys, never another's, not even for a super admin) makes a new key with the same label and downloads the current skill with it, in one step: for a newer skill or a lost file. It is `POST /v1/ai-keys` with `replaces`. The older key works until the new one is first used, which revokes it (audit action `REPLACED`), and at most `AI_KEY_REPLACE_DAYS` (7) days. A key being replaced is not counted among the 5 open; all open keys together stay within 10. When the new key is revoked before it is used, the older one may be updated again; its sooner end stays.
3. **What is saved** (migration 162, `ai_connector_key`): `skill_downloaded` (the version of the file, noted by `POST /v1/ai-keys/{keyId}/skill-download` when the browser saves it), `last_app` (`skill`, `mcp` or `actions`) and `last_skill_version` on every allowed call, and `replaced_by_key_id`. `last_used_at` is now any allowed call, not only a saved entry. The connector Worker says what called with `x-kr-ai-app`, worked out from the path and the script's User-Agent.
4. **The Skill column** shows what last used the key: the skill's version ("1.0.0 · update available" when older), Claude Code or ChatGPT; before the first use, the downloaded version ("1.1.1 · not used yet"). A key used before this reads "Not known yet" until its next use.
5. **One key for each AI** is advice, not enforced: KR Homebase cannot tell a copied file from the first one (decision 7).

### 4.9 Key names, deleting a key, and the key named in every answer (Dec 12, 2026)

The requester, Dec 12, 2026, while testing with several keys:

1. **Every answer names the skill and the key** (skill 1.2.0): `KRHomebase-WorkStream Skill 1.2.0 - Key: "Dan API Key_3"`, then what happened, also when KR Homebase refuses ("as the user has multiple keys it won't know what is going on"). The downloaded skill's script prints the line first (contracts `aiSkillUseLine`); Claude Code and ChatGPT are told to write it with the `label` in the answer. The out-of-date notice names the key too.
2. **One label for one key** ("I don't want duplicate keys names"): a person's labels are all different, whatever their capitals and spaces, revoked and ended keys counted (409 `AI_KEY_LABEL_TAKEN`). Another person may have the same label. **Update skill is the one exception:** the new key takes the older key's label, so the badge on the person's entries stays the same; the older one reads "Active until the new one is used", then is revoked and leaves the list.
3. **Deleting a key with no entries** ("a way of deleting unused Keys that have no entries"): a wastebasket after Revoke, on active and revoked keys, by whoever may revoke the key. `DELETE /v1/ai-keys/{keyId}?permanent=true`; 409 `AI_KEY_HAS_ENTRIES` for a key with entries, which show its label. The audit log keeps what was deleted (`DELETE`), and the label is free again.
4. **Show Revoked keys**, not ticked at first: the list leaves out revoked and replaced keys, and the box says how many there are. A key that only reached its end date stays in the list.

## 5. OAuth: decided, Bearer keys only

**Decision (the requester, Dec 10, 2026): "Bearer keys only."** OAuth sign-in is not built. The paragraph below records why it was asked.

**OAuth.** A Bearer key works for Claude Code, Claude Desktop (through its configuration) and ChatGPT custom GPT actions. The connector screens on claude.ai and in ChatGPT expect OAuth sign-in rather than a pasted key. OAuth (KR Homebase sign-in, an approval page, the grant stored as a key record) is a later stage; to be confirmed against each product's current connector options before it is built.

## 6. Stages

| Stage | What | State |
|---|---|---|
| 1 | Keys: migration 159, contracts, API routes, AI keys page | Built (repository patch 159, API patch 135, web patch 701) |
| 2 | Connector calls in the API | Built |
| 3 | Limits and runaway stop | Built |
| 4 | Wipe with a report | Built |
| 5 | AI badge on entries | Built |
| 6 | `krhomebase-ai-connector` Worker, MCP, ChatGPT actions, the skill | Built and deployed (ai.krhomebase.com, Dec 11, 2026) |
| 6a | The Skill column and Update skill (section 4.8) | Built (repository patch 162, API patch 138, web patch 704, migration 162); deployed Dec 12, 2026 |
| 6b | Key names, deleting a key, the key named in every answer (section 4.9) | Built (repository patch 163, API patch 139, web patch 705; no migration); not deployed |
| 7 | OAuth sign-in for claude.ai and ChatGPT connectors | Not built: Bearer keys only (the requester, Dec 10, 2026; section 5) |
