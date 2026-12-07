# USTA Coaching forms: update since last week (7 December 2026)

## Where we left off last week

Last week we handed over the account and school forms, with 189 test cases:
- the Join wizard, the quiz and onboarding;
- Settings and Edit Profile;
- the schools journey;
- **School Team, PE Class and School Partner registration**, with school / partner / facility search, "Add a new school",
  the terms pop-up and the edit pages.

Saving a school form still sent you to the current USTA Coaching My Schools page, because ours did not exist yet.

## What is new this week

*Every link opens the test site as the right test user. Use a new browser tab for each link; on the test site nothing is
saved at USTA.*

**1. The school forms now have their home: the new My Schools page**

| Check | Link |
|---|---|
| PE classes: Active / Expired cards, filter, Edit, Remove (PE teacher + team coach) | [My PE Classes](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools?as=school-coach) |
| School Teams with "No-cut" | [My School Teams](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools?as=school-coach#tab=myschoolteams) |
| Invitations a PE teacher sent (Safe Play badge, Cancel / Remove) + the "Become a School Partner" pitch | [School Partners tab, PE teacher](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools?as=school-coach#tab=schoolpartners) |
| A school partner: the page opens on School Partners; Accept / Decline / Remove Partner | [School Partners tab, partner](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools?as=school-partner) |
| A new partner without invitations ("rock star" message) | [New school partner](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools?as=new-school-partner) |
| Gate for an expired package: "USTA Coaching Package Required" + Renew | [Lapsed member](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools?as=lapsed) |
| Gate without a package: the same + Join | [No package](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools?as=no-membership) |
| Edit reopens the record (also reachable from the cards' Edit button) | [Edit PE class 5201](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools/edit/pe-class-registration?as=school-coach#?id=5201) · [Edit School Team 3101](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools/edit/team-registration?as=school-coach#?id=3101) |
| Save on a school form now lands on My Schools (fill the form, press Save) | [Add a School Team](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools/add/team-registration?as=school-coach) |

**2. The school forms behave even more like today's site**

| Check | Link |
|---|---|
| Tick "Add a new school": Save disappears, only "Save School and Continue" stays | [Add a School Team](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools/add/team-registration?as=rally) |
| Shipping Address → School Address: type "po box 12" or "POST OFFICE BOX 12" → refused | same page |
| A PE class can be saved without a School Partner | [Add a PE Class](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools/add/pe-class-registration?as=rally) |
| An edit page opened without a record does not report "saved" | [Edit School Team, no record](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/myschools/edit/team-registration?as=pro) |

**3. A second, rule-by-rule check of everything**

| Check | Link |
|---|---|
| Join wizard as a member: click **Upgrade** in the header → "Question 2 / 3", Back returns to your saved details | [Home, Rally member](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home?as=rally) |
| Join wizard without a package: click **Join** → the stricter email check (try `a@b`) | [Home, no package](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home?as=no-membership) |
| Quiz: click **Start the Quiz**, answer, close and reopen → your answers are kept | [Home, Pro member](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home?as=pro) |
| Onboarding: "Question 1 / 7", your details filled in, Baseline credit note while you type an RSPA / PTR number | [Onboarding, Rally](https://complex-formsv3--coaching-dev--usta-digital.aem.page/drafts/meet/wizard/onboarding?as=rally) · [Onboarding, Baseline](https://complex-formsv3--coaching-dev--usta-digital.aem.page/drafts/meet/wizard/onboarding?as=baseline) |
| Coach Tennis: **TAKE THE QUIZ** opens the quiz | [Coach Tennis](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/coachtennis?as=pro) |
| Edit Profile, Safe Play expired: "Start" opens in a new tab | [Edit Profile, suspended](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/edit-profile?as=suspended) |
| Edit Profile with the photo upload and crop | [Edit Profile, Pro Plus](https://complex-formsv3--coaching-dev--usta-digital.aem.page/en/home/account/edit-profile?as=pro-plus) |

**Where the rules stand:** 82 of the 102 are built. 40 work exactly like today's site; 42 are complete and wait only
for USTA sign-in.

**4. Everything is published for testing** on **https://complex-formsv3--coaching-dev--usta-digital.aem.page**.

## What to check and validate

The workbook **USTA-Coaching-Forms-Test-Cases.xlsx** grows from 189 to **226 test cases**; **221 can be tested now**.
Every link opens the right page with the right test user (`?as=…`). We ran all 226 ourselves and all pass.

| New this week | Cases | Open | Check |
|---|---|---|---|
| My Schools page | **B5-MS-01 … 19** | `/en/home/account/myschools?as=school-coach` and `?as=school-partner` | tabs follow your role; cards, filter, Edit, Remove; invitations (Accept / Decline / Remove / Cancel); gates (`?as=lapsed`, `?as=no-membership`) |
| School forms → My Schools | B5-MS-18 | `/en/home/account/myschools/add/team-registration?as=school-coach` | after Save you land on the right My Schools tab |
| Corrections from the second check | **B5-AUD-01 … 18** | the link in each case | the Join wizard, quiz, onboarding, school forms and Coach Tennis changes above |
| Updated earlier cases | 24 reworded | — | mainly the Join wizard question counts and the onboarding "/ 7" |

**New test users:**
- `school-coach`: a PE teacher who also coaches a school team.
- `school-partner`: a school partner with 3 invitations.
- `new-school-partner`: a school partner with no invitations yet.

For each case, set **Pass / Fail / Blocked** in "Result" and add a comment (and a screenshot) for anything that differs
from today's site. Wording, what each member state sees, and layout on phone and desktop matter most to us.

## Good to know

- **Sample data:** nothing is saved at USTA. A removed class, an accepted invitation or an uploaded photo is back as
  before after a reload.
- **Edit Profile needs an active package, as today.** Without one you see "USTA Coaching Package Required" with Join.
- **Phase 2, once USTA sign-in is connected:** real sign-in, your real data, Saves reaching USTA, and the signed-in header
  (your photo and name at the top right).
- **Next on our side:** the Dashboard, then Notifications, My Membership / Benefits / Learning, and the Edit Profile
  extras.
- **What we still need from USTA:**
  - where the sign-in back end will run;
  - a test domain for this site;
  - stage test accounts;
  - the Google Maps key for our addresses;
  - a few API details: the PE partner id(s), the Team address id, the year fields, and the My Schools list fields.
