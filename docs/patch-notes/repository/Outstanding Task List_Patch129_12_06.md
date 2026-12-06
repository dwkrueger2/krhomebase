# Outstanding Task List: Repository Patch 129

<small>Version 1.0</small><br>
<small>Updated Dec 6, 2026 4:35pm</small>

**Track:** Repository  **Version:** 1.2.0  **Patch:** 129  **Patch date:** 12-06
**Previous list:** `Outstanding Task List_Patch128_12_06.md`
**Same change set:** API patch 110, web patch 666.

## Completed by this patch

- **`docs/17_Contact_Creation_Review.md` 1.4:**
  - **Stages named by what they do.** The requester: "try to me more descriptive in when describing stages rather than saying C1". Each old code appears once, in brackets. The seven stages:
    1. The API saves a whole new contact in one save;
    2. One new-contact draft and one duplicate check;
    3. The contact editor can create;
    4. Add contact, Create new and Create Lead open the editor;
    5. The WorkStream quick box shares the draft;
    6. Add user and Google sign-in use the contact that has the email;
    7. Data Import uses the API's duplicate check.
  - **Section 4, answer 4:** the create form and the edit form are one form. Yes, the editor is to create contacts, clients, businesses and leads. Today Create new → Client or contact still opens the older `ContactCreateDialog`.
  - **Section 5:** the status table is updated by stage name.
  - **Section 6:** the phone and address kinds are recorded as built (API patch 110, web patch 666), including the one change in what shows where.
- **Root `AGENTS.md` 2.57:** the docs/17 line names the stages and what is built.

## Immediate (the requester)

1. Deploy and commit with API patch 110 and web patch 666.

## Open

- docs/17 stages 1 to 7 wait for the requester's word. The suggested start is stage 1, then stages 2 and 3.
- The Save Changes colour (web patch 665 list).
