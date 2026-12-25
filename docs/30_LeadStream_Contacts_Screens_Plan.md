# LeadStream and Clients & Contacts Screens Plan

<small>Version 1.0</small><br>
<small>Updated Dec 24, 2026 8:41pm</small>

The requester, Dec 24, 2026: "The Leads Screen and the Clients & Contacts screens are not that useful to a user." The plan was approved the same day ("go ahead and approve this plan and implement it") and is **built**: repository patch 184, API patch 155, web patch 724. No migration.

## 1. The plan

| Stage | What it does |
|---|---|
| 1. LeadStream in the menu | "Leads" becomes **LeadStream**, in teal. Each person can change the color in User Settings |
| 2. LeadStream landing | **Recent activity** has the Workstream's parts: activity types across the top, the composer, the entries and Entry Context. New leads show as lines |
| 3. LeadStream, Show all | The list of leads, with two boxes: **Leads** and **Proposals Sent**. The Individuals box goes away, because Add Lead finds a saved person |
| 4. Clients & Contacts | **Recent activity** is where people land: one line for each contact. **Show all** is the list as it was, with a fifth box, **Proposal Sent** |

The Workstream section itself stays the same, including its LeadStream button, except for two new lines in More filters.

## 2. The requester's answers (Dec 24, 2026)

| No. | Question | Answer |
|---|---|---|
| 1 | Which color? | Teal, for the dark background too |
| 2 | Are people with an open proposal in the LeadStream? | Yes, and in the Workstream as well, until the proposal is accepted or declined. A declined one leaves a notice in the LeadStream |
| 3 | Does the Clients box count Proposal Sent? | No. An accepted proposal counts as a client. A later proposal to a client belongs on the WorkStream, but the first proposals must not crowd it: "make something that we can filter on" |
| 4 | What is Recent activity in Clients & Contacts? | WorkStream entries, and contacts added or edited; Everyone or Mine; 7, 30 or 90 days, 30 at first |
| 5 | Help tours? | Yes |

## 3. What was built

### 3.1 LeadStream

- **The section keeps its id** (`leads`), so saved starting pages and followed lead codes still work. A followed lead code opens the lead.
- **Recent activity** is the Workstream's own panel in a LeadStream mode (`CommunicationsPanel home="leadstream"`), not a copy.
- **What it lists** (`owner=leadstream` on the feed): every lead's entries; every entry of an account whose proposal is open; and the notices that a proposal was sent, accepted or declined.
- **The composer starts on Lead** and cannot send until a lead is chosen. Client is there for a person with an open proposal. Internal is not offered.
- **New leads:** a lead received in the last 30 days, still open, with no entry in the list, shows on one line. Six at most.
- **Show all:** every lead is read (500 at a time), so the counts are right. **Leads** are open leads with no proposal out. **Proposals Sent** are proposals not yet answered, the longest out first; a contact's proposal without a lead is there too and opens the contact.
- **Show converted and closed** also lists leads that are Won, Lost or Archived. Before, those were mixed with the open ones.
- **Leaving:** another tab, or opening a lead, asks "Leave without saving?" while an entry open in place has changes. The composer's draft is kept, so it does not ask.

### 3.2 Color

| Setting | Before | Now |
|---|---|---|
| `--kr-theme-nav-leadstream` (new: the menu row) | none | `#269b8e` |
| `--kr-theme-leadstream-surface` | `#33182a` | `#0b2b2a` |
| `--kr-theme-leadstream-surface-elevated` | `#42233a` | `#123836` |
| `--kr-theme-leadstream-line` | `#6b4560` | `#2b5f5b` |

The lowest contrast of any text on the teal is 4.8 to 1 (quiet text), and the menu row has 5.3 to 1. The usual minimum for small text is 4.5 to 1. The open menu row stays white on Active Blue.

### 3.3 Clients & Contacts

- **One line for each contact,** the newest thing that happened: the account's newest WorkStream entry, or the contact added or last edited. Practice accounts are left out.
- **Mine** is only what the person recorded in the WorkStream, because the contact list does not say who added or edited a contact.
- **The open tab is in the address** (`?contactsView=all`).

### 3.4 The proposal filters

More filters in the Workstream has **Proposal notices only** and **Without open proposals**. Each turns the other off. At first both are off, so an open proposal shows in both places, as the requester asked.

### 3.5 API

`GET /v1/workstream/feed` takes `owner=leadstream`, `proposalNotices=true`, `hideOpenProposals=true` and `latest=true` (the newest entry of each account or lead). All are optional, so no outside tool is affected. Accepting or declining a proposal also writes its notice where the LeadStream can show it.

## 4. Known limits

- An account marked Proposed before proposals were tracked (with no sent date) counts as a client, as in `docs/28`.
- Entries more than 90 days old are not in Clients & Contacts, Recent activity. Show all, and the Workstream, have everything.
- The tours are not read aloud.
