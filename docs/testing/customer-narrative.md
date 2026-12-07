# USTA Coaching forms on the new site: how we rebuilt them and how to validate them

*December 2026. Goes with the workbook `USTA-Coaching-Forms-Test-Cases.xlsx` and the guide `forms-test-guide.md`.*

## 1. Starting point: the current site's own rules

Today the forms on www.ustacoaching.com (the Join wizard, quiz, onboarding, Settings, Edit Profile, the school forms)
decide almost everything **in the visitor's browser**. Their scripts decide:

- who sees which form;
- which package cards appear;
- when Next is allowed;
- what each field accepts;
- which pop-ups open;
- what is sent to USTA.

Those scripts are public. So, to rebuild the forms faithfully, **we read the current site's code instead of guessing
from screens**. That needed no sign-in and no accounts on the live site: we created nothing on production.

The result is a list of **102 source rules**, each a short statement of what the current site does, with a reference
into its code:

| Group | Rules | Covers |
|---|---|---|
| **WP**: Join wizard and packages | WP-1 … WP-32 | Join / Upgrade / Renew, the wizard steps, package cards, downgrade notice, Safe Play around joining, checkout |
| **QO**: Quiz, onboarding and Safe Play | QO-1 … QO-24 | The quiz and its results, the onboarding wizard, Safe Play pop-ups, the "active member" checks |
| **FG**: Forms and page gates | FG-1 … FG-46 | Settings, Edit Profile, schools journey, Team / PE / Partner, edit pages, page gates, field rules, address check, searches, photo, My Schools |

Example: **WP-23**, "closing the Join wizard (×) resets it: the next open starts at the first question with nothing
kept".

## 2. From rules to the new site

Each rule was rebuilt on the new site (Adobe Edge Delivery Services). The forms themselves are spreadsheets in Document
Authoring, so authors can change wording, options and conditions without a developer. After every round of work we
compared the new site with the rules again, one by one. A rule only counts as **Done** when every part of it behaves
like the current site; any difference makes it "partly built".

## 3. How we test without signing in

On the current site, most of these forms require a signed-in coach. Sign-in is not connected to the new site yet
(Phase 2: it needs USTA's back end and allow-listed domains). So that everything can be validated now:

- **Test users** stand in for a signed-in coach: add `?as=<test user>` to a preview link. There are 16 of them: signed
  out, no membership, Safe Play approved without a package, Baseline, Rally, Pro, Pro Plus, cancelled but still active,
  lapsed, suspended, inactive, cancelled, under 18, school partner (with invitations), new school partner (none yet),
  and a PE teacher who also coaches a school team.
- **Sample data** stands in for USTA's answers: the coach's profile (forms open filled in), schools, school partners,
  facilities, the Team / PE class records, the My Schools lists and invitations, and every save.
- **Nothing reaches USTA** and nothing is stored. On the published site, a signed-out visitor is asked to sign in
  instead, and no USTA call is made.

For example, on the current site a signed-out visitor who clicks **Join** goes to sign in, and the wizard opens once
they are back (rule WP-3). We do the same. With `?as=no-membership` you test the "signed in, no package yet" case
directly: Join opens the wizard.

## 4. From rules to test cases

The workbook turns the rules into **226 test cases** a person can follow:

- **Test case:** ID, area, test user, a ready-made link, the steps, the expected result, and the source rules it
  checks.
- **Package matrix:** for 13 forms, pages and entry points, what each of the 16 test users should see.
- **Source rules:** the 102 rules with their status, why any are pending, and the cases that test them.

The **Base** cases cover the basics that every form relies on. **B1–B4** and **B5-MS** (My Schools) cover what each
delivery batch added, and **B5-AUD** what the second full audit corrected.

**Coverage:**
- **76 of the 102 rules** are checked by at least one test case.
- **Most of the others** are behind the scenes: what exactly is sent to USTA, or how a condition is worked out. Those
  are checked automatically against USTA's stage API description, not by clicking.
- **The rest** can't be seen yet: they need sign-in, payment, or pages not migrated yet.

**We ran all 226 cases ourselves before handing over: all pass.** The first run found 6 real bugs, which are fixed.
Then we audited all 102 rules a second time, one by one, against the current site's code. That found one regression
(the school forms' new "go to My Schools" redirect) and about 30 smaller differences, all fixed and re-tested. Our
results are in the "Pre-check (us)" columns; the "Result" column is yours.

## 5. What is covered: 82 of the 102 rules are built

| Status | Rules | What it means for you |
|---|---|---|
| **Done** | **40** | Works like the current site. Testable now |
| **Done, waiting only for sign-in** | **42** | Screens and logic are complete; only the real profile or the real USTA call is missing. Testable now with test users and sample data |
| Partly built | 4 | See section 6 |
| Not built yet | 15 | See section 6 |
| Not applicable | 1 | The current site's editing mode: nothing to rebuild |

What you can validate today, by area:

- **Join wizard:**
  - opens from Join, Select or Upgrade on any page;
  - steps, required fields and formats, address check;
  - skips what the coach has already completed;
  - package cards for each member state; under 18 sees Baseline only;
  - downgrade notice; Safe Play Required.
- **Quiz and onboarding:** questions, results, Start Over, Discover My Pathway; the package cards follow the result.
- **Header and package cards:** Join / Upgrade / Renew, and Current package / Upgrade / Expired / Recommended, for
  every test user.
- **Safe Play:** the Approved pop-up on every page (snoozed for 7 days once closed); the Required pop-up on paid
  packages.
- **Settings and Edit Profile:**
  - open filled in; field formats; Save only after a change; "Updates Saved";
  - Edit Profile: directory switch and eligibility, RSPA / PTR, photo upload with crop.
- **Schools journey, School Team, PE Class, School Partner:**
  - gates per package;
  - school, partner (also by location) and facility search;
  - "Add a new school";
  - date of birth as Month / Day / Year;
  - terms in a pop-up;
  - "School Saved!"; edit pages for an existing team or class; after a save the forms return to My Schools.
- **My Schools page:**
  - the three tabs, opened on the coach's own school role (PE teacher, team coach, school partner);
  - PE classes and School Teams: Active / Expired cards, filter, Edit, Remove with its pop-up;
  - School Partner invitations received (Accept / Decline / Remove Partner) and sent (Cancel / Remove);
  - the School Partner pitch, the "rock star" message, and the "Package required" gates (Renew / Join).

## 6. What is pending, and why (19 rules)

| Why | Rules | What |
|---|---|---|
| **Pages not migrated yet** (next batches, no sign-in needed) | 9 | Dashboard and My Benefits cards, Safe Play and school banners, onboarding teaser, membership and purchase tiles, package comparison table, gates on those pages (Learning, Dashboard) |
| **Sign-in** | 6 | The quiz opening by itself after sign-in, and its counter; refreshing the coach type after onboarding; a save address sent by USTA; "already registered" answers; sign-out |
| **Payment (Stripe)** | 3 | Choosing subscription vs checkout after the Gallagher disclaimer (the choice can be built now), the checkout step, the welcome pop-up after paying |
| **Not used by the current site** | 1 | A "Rally or above" pop-up that no current page uses (only if wanted) |

On top of these, **the 42 "waiting only for sign-in" rules** become fully live once sign-in is connected (Phase 2).
That needs:

- USTA's answer on where the sign-in back end runs;
- a USTA test domain for the dev site;
- stage test accounts for each member state.

Open questions for USTA:

- the Google Maps key for our domains (search by location on the published site);
- whether a new team needs `address.id`;
- one PE partner id, or a list?
- photo limits;
- the year fields shown as objects in the stage spec;
- the My Schools lists: the stage spec has fewer fields than the current site reads (PE `schoolPeRole` vs `role`,
  no school section, invitations without school / teacher / partner details).

## 7. How to validate

1. **Open the workbook.** Use the "Test cases" sheet, and the "Package matrix" sheet for a quick overview.
2. **Open each case's link.** It goes to the branch preview with its test user. Follow the steps and compare with the
   expected result.
3. **Record the outcome.** Choose Pass / Fail / Blocked in "Result" and add a comment (and a screenshot) for anything
   that differs.
4. **Testable now:** 161 of the 226 cases. 60 need the latest code on the branch (4 of them) plus the updated sheets
   and the My Schools page in Document Authoring (56); the other 5 are live-site checks and run after the branch is
   merged to the published site.

The guide `forms-test-guide.md` has the test users, sample data and tips.
