# USTA Coaching — forms: customer test guide (Batches 1–4)

*Prepared 2026-12-03, pre-checked 2026-12-04. How the cases were built from the current site's 102 rules: `customer-narrative.md`. Goes with the spreadsheet `USTA-Coaching-Forms-Test-Cases.xlsx` (189 test
cases + a package matrix).*

**Pre-check:** we ran all 189 cases ourselves before handing over: **189 Pass** (on our preview with the latest code and
form sheets; the 4 live-site cases on a live-site simulation). Our run is in the "Pre-check (us)" columns; the "Result"
column is yours. The run found and fixed 4 bugs (the "Add a new school" address check, Save on forms with an address
check, the edit-page load error pop-up, Team / Partner Save going to My Schools).

## 1. What this covers

All the account, membership and school forms rebuilt on the new site, tested for **every package and member state**:

| Batch | What it brought |
|---|---|
| **Batch 1** | One shared pop-up style; the address check ("We found a similar address…") on the Join wizard, Settings, Schools journey and "Add a new school"; package gates on School Team, PE Class and School Partner; the **Safe Play Required** and **Safe Play Approved** pop-ups |
| **Batch 2** | Field behaviour from the source: phone and ZIP formats, spaces-only = empty, names trimmed and capitalised, minimum age, Save hidden or disabled until something changes, "Updates Saved", error messages; Join / Quiz / Onboarding fixes (under-18 packages, Next hidden until answered, answers kept, Baseline notice) |
| **Batch 3** | Join, Quiz and Onboarding open as pop-ups from any page (`Join`, `Select <package>`, `Take Quiz`); package cards that change with the visitor (Current package / Upgrade / Expired / Recommended); the header button (Join / Upgrade / Renew / none); Schools journey → provider-type pop-up and "Before you go"; PE "School Saved!"; corrected Select / Quiz / PDF links on 13 pages |
| **Batch 3 (Settings)** | The Settings page in the source layout (three cards, date boxes, help bubbles, link rows); the forms moved to their final place (`/forms/`) with real pages |
| **Batch 4** | School search (by state), School Partner search by coach name and **by location (Google Places)**, facility search with linked facilities, "Add a new school" that selects the new school; Edit Profile: directory switch locked until eligible, eligibility chips, RSPA / PTR status, Baseline note, **photo upload with crop**; the **Edit a School Team / Edit a PE Class** pages; the live site's signed-out behaviour |

## 2. How to test

1. **Where:** `https://complex-formsv2--coaching-dev--usta-digital.aem.page`. This preview holds every batch. Every
   link in the spreadsheet already points there.
2. **Who you are:** each link ends with `?as=<test user>`, e.g. `?as=rally`. A dashed **"Previewing as …"** note at the
   top of the form confirms it.
   - The choice stays for that browser tab.
   - Open a new tab, or add `?as=off`, to change user.
3. **Do it:** open the link, follow **Steps**, and compare with **Expected result**.
4. **Record it:** in **Result** pick Pass, Fail, Blocked or Not tested. Write what you saw in **Tester comments**; a
   screenshot helps.

**Where to click:**
- **Package cards:** "Select …" and "Upgrade" in a case usually mean the package cards on the page itself, about
  halfway down the home page under "PACKAGES FOR EVERY KIND OF TENNIS COACH" (on Membership & Benefits under "CHOOSE
  YOUR COACHING PACKAGE"). They are not in the header. Each case's "Before you start" says which.
- **"Choose your package":** this is the wizard's own package screen.
- **"Sign In" in the header:** it stays even with a test user; the signed-in user menu comes with sign-in.

The **Package matrix** sheet shows, for each form, what each of the 14 test users should see, on one screen. It's a
quick way to check the package logic.

### Test users

| `?as=` | Stands for |
|---|---|
| `signed-out` | A visitor who is not signed in |
| `no-membership` | Signed in, never joined |
| `approved-no-membership` | Safe Play approved, no package yet |
| `baseline` · `rally` · `pro` · `pro-plus` | An active member of that package |
| `pending-expiration` | Pro member who cancelled; the package runs until it ends |
| `lapsed` | Package expired |
| `suspended` | Safe Play expired (package suspended) |
| `inactive` · `canceled` | Membership inactive / cancelled |
| `under-18` | Under 18, no package (Baseline only) |
| `school-partner` | Pro member who is a School Partner |

### Sample data (preview only)

Nothing you do is saved at USTA, and no real account is used: USTA's answers are samples.

- **Schools:** in FL, TX, CO and GA (type "lin" or "lake").
- **Partners:** "ten" or "alex".
- **Facilities:** "ten" or "orlando".
- **Search by location:** any town works; it always answers as Orlando.
- **Edit pages:** use the records Team `#?id=3101` and PE class `#?id=5201`.
- **Address check:** add `&address-check=suggest`, or `=none`, to the link to see the address pop-up. Without it no
  check runs, because the real check needs sign-in.

## 3. The "Ready to test" column

| Value | Meaning |
|---|---|
| **Now** | Testable today (185 cases) |
| After merge to main | Live-site cases (4), once the work is on the published site |

## 4. What is not part of this test

- **Real sign-in and real USTA data (Phase 2).** Signing in, loading your real profile, and Saves reaching USTA are not
  in this test.
  - On the preview, Save succeeds from sample answers.
  - On the live site, a signed-out visitor gets "Please sign in to continue."
- **Pages not migrated yet (Batch 5):**
  - My Schools: lists, tabs and invitations. Saves on the school forms link to the current USTA Coaching My Schools
    page, which asks you to sign in.
  - Dashboard, Learning, My Membership, and membership cancellation.
- **Search by location on the live site:** needs USTA to allow our web addresses on the Google Maps key.
- **Messages that only USTA's real answers can trigger.** These can't be shown with sample data:
  - "already registered" (codes 50002 / 50010);
  - "Number valid / invalid" on RSPA / PTR;
  - the Safe Play expired / pending chips.

## 5. Quick links (Pro Plus member)

| Form | Link |
|---|---|
| Home (package cards, Join, Take Quiz) | https://complex-formsv2--coaching-dev--usta-digital.aem.page/en/home?as=pro-plus |
| Settings | https://complex-formsv2--coaching-dev--usta-digital.aem.page/en/home/account?as=pro-plus |
| Edit Profile | https://complex-formsv2--coaching-dev--usta-digital.aem.page/en/home/account/edit-profile?as=pro-plus |
| Schools journey | https://complex-formsv2--coaching-dev--usta-digital.aem.page/en/home/account/schools-journey?as=pro-plus |
| Add a School Team | https://complex-formsv2--coaching-dev--usta-digital.aem.page/en/home/account/myschools/add/team-registration?as=pro-plus |
| Add a PE Class | https://complex-formsv2--coaching-dev--usta-digital.aem.page/en/home/account/myschools/add/pe-class-registration?as=pro-plus |
| School Partner registration | https://complex-formsv2--coaching-dev--usta-digital.aem.page/en/home/account/myschools/add/partner-registration?as=pro-plus |
| Edit a School Team | https://complex-formsv2--coaching-dev--usta-digital.aem.page/en/home/account/myschools/edit/team-registration?as=pro-plus#?id=3101 |
| Edit a PE Class | https://complex-formsv2--coaching-dev--usta-digital.aem.page/en/home/account/myschools/edit/pe-class-registration?as=pro-plus#?id=5201 |
| Onboarding (sample page) | https://complex-formsv2--coaching-dev--usta-digital.aem.page/drafts/meet/wizard/onboarding?as=pro |

## 6. Reporting a problem

For each **Fail**, write down:
- the test case ID;
- the test user;
- the browser and screen size (desktop or phone);
- what you expected and what you saw.

Add a screenshot if you can. "Blocked" means the case could not be run, e.g. a page didn't load.
