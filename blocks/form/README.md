# Form block — USTA Coaching forms on DA sheets

Every form on the site — simple sign-ups, consent forms, applications, multi-step wizards and the
signed-in account forms — is **one `Form` block on a page + one spreadsheet in Document Authoring
(DA)**. The sheet defines the fields; the block's code (the Adobe *document-based* forms engine,
`form.js` + `transform.js` + `rules-doc/`) turns it into an accessible HTML form, validates it, applies
the show / hide rules and submits it. No AEM Forms, no build step.

> Status legend used below: ✅ live on the site · 🟢 working sample in `drafts/meet` · 🟡 placeholder
> in a sample · ⬜ proposed (Phase 2, not built). Dated history: `MIGRATION.md` (search "form", "wizard").

Contents
0. [For authors — what's new](#0-for-authors--whats-new)
1. [How a form works](#1-how-a-form-works)
2. [Every form on the site](#2-every-form-on-the-site)
3. [Authoring a form sheet](#3-authoring-a-form-sheet)
4. [Field types](#4-field-types)
5. [Options and lists](#5-options-and-lists)
6. [Validation](#6-validation)
7. [Rules — show / hide and calculated values](#7-rules--show--hide-and-calculated-values)
8. [Wizards on a DA sheet](#8-wizards-on-a-da-sheet)
9. [Who sees which form — by user and package](#9-who-sees-which-form--by-user-and-package)
10. [Submission](#10-submission)
11. [Looks (form themes and options)](#11-looks-form-themes-and-options)
12. [Components](#12-components)
13. [Samples, generators and testing](#13-samples-generators-and-testing)
14. [Gotchas](#14-gotchas)

---

## 0. For authors — what's new

On the old site, forms were AEM components (a "form container" with one dialog per field, plus
coded Vue widgets for the wizards). Now **a form is a spreadsheet**. Authors change fields, labels,
help text, error messages, option lists, the order of steps and the show / hide rules in DA —
no developer needed. Developers only add a new *look* or a new *component* (§11, §12).

### What an AEM setting becomes in the sheet

| On the old AEM form component | In the DA sheet |
|---|---|
| a field component (text, dropdown, option group, date, textarea) | one row; `Type` = text / select / radio-group or checkbox-group / date / textarea |
| `element-name` (the API field) | `Name` (e.g. `shippingAddress.zip`) |
| title, placeholder, tooltip / description | `Label`, `Placeholder`, `Description` |
| is-required + required message | `Mandatory` `true` + `Required Error Message` |
| pattern-type (zipCodeUS, physicalAddress…) + constraint message | `Pattern` (§6 lists every source rule) + `Pattern Error Message` |
| max-length / min-value / max-value | `Max` / `Min` + `Max / Min Error Message` |
| is-readonly | `ReadOnly` `true` |
| static options / datasource / reference endpoint | `Options` (codes) + `OptionNames` (labels) — the reference lists are copied in (§5) |
| conditional block (`element = value`) | `Visible Expression` on the field or group (`coachType = "SCHOOL_COACH"`) |
| responsive grid column | `Column Span` (1–12) |
| wizard / quiz / onboarding (coded in Vue — authors only edited labels) | a `fieldset` row with `Custom Type: wizard`; every step, question, answer and rule is a sheet row now |
| package / login checks on the page (conditional containers) | page settings + user rules (§9) |

### Recipes

| I want to… | Do this in the sheet |
|---|---|
| add a field | insert a row where it should appear; set Name, Type, Label; set `Fieldset` to the group it belongs to |
| make it required | `Mandatory` = `true`, write the `Required Error Message` |
| change a label, help text or error message | edit `Label` / `Description` / the error-message column |
| change the choices of a list | edit `Options` (codes the API expects) and `OptionNames` (what visitors read) — one per line |
| show a field only for some answers | `Visible` = `false` + `Visible Expression`, e.g. `sexualOrientation = "DIFFERENT_TERM"` |
| add a wizard step | add a `fieldset` row whose `Fieldset` is the wizard's Name; its rows follow |
| skip a step for some visitors | `Visible Expression` on the step, e.g. `providerType = "SCHOOL_COACH"`, or a user rule (§9) |
| show something only to a package | a user rule: `Visible Expression` `userPackage = "PRO_PLUS"` (§9) |
| change where the form sends visitors after Submit | the submit row's `Value` (thank-you text, or an `https://` address) |
| put the form on a page | a `Form` block whose only content is a link with the text `/forms/<name>.json` |
| publish a change | preview + publish the **sheet** in DA (the page does not need re-publishing) |

Rules of thumb: keep `Name` stable once the API uses it; one form = one sheet; codes in `Options`,
words in `OptionNames`; a field used in a rule needs a Name without a dot (§7).

---

## 1. How a form works

```mermaid
flowchart LR
  A["DA sheet<br>/forms/name (one row per field)"] -->|published as JSON| B["/forms/name.json"]
  P["Page in DA<br>Form block = a link to the sheet"] --> C["form.js decorate()"]
  B --> C
  C --> D["transform.js<br>sheet rows → form definition<br>(Fieldset → panels, Options → lists)"]
  D --> E["createForm()<br>renders fields, Style classes,<br>Column Span, components"]
  E --> F["rules-doc engine<br>Visible / Value Expressions"]
  E --> G["validation<br>required · pattern · max · file"]
  F --> H(("Visitor"))
  G --> H
  H -->|Submit| I["submit.js<br>payload → endpoint"]
```

**Page:** a one-cell `Form` block whose content is a link to the sheet. The link **text** must be the
real path (`/forms/subscribe.json`): DA rewrites the link target to `/forms/subscribe-json`, and the
block reads the text. A block option (`Form (application)`, `Form (account)`) picks a look.

```
| Form (account)                         |
| /forms/account-sample.json  (a link)   |
```

**Sheet:** one row per field, top to bottom = order on the page. A row whose `Fieldset` names another
row puts it inside that group; groups can nest (that is how accordions and wizards are built).

---

## 2. Every form on the site

### 2.1 Live (✅ — sheets in DA `/forms`, coaching-dev)

| Form | Page | Sheet | Look |
|---|---|---|---|
| Get on the list (subscribe) | site footer (every page unless metadata `Subscribe Form: false`) | `/forms/subscribe.json` | default (subscribe.css) |
| Lead interests | /en/home/settings/lead-interests | `/forms/lead-interests.json` | lead-interests.css |
| Flag coach profile (was Formstack) | /en/home/account/flag-profile | `/forms/flag-form.json` | flag-profile.css |
| Gallagher disclaimer ×4 tiers | /en/home/membership-benefits/gallagher-disclaimer-{baseline,rally,pro,pro-plus} | `/forms/gallagher-disclaimer-{tier}.json` | gallagher-disclaimer.css + `accordion` component |
| Education equivalency (tab 1, was Formstack) | /en/home/learning-pathway/usta-coaching-equivalency-application | `/forms/education-equivalency.json` | `Form (application)` via `Tabs (application)` |
| Industry experience (tab 2, was Formstack) | same page | `/forms/industry-experience.json` | same |

Also in DA but unused: `coaching-registration`, `gallagher-disclaimer` (old single sheet).
Forms built **inside blocks** (not sheets): `unsubscribe` (email-lead unsubscribe / resubscribe),
`article-search` + `article-results` (news search), `course-filter` (course filters).

### 2.2 Samples (🟢 — local drafts, sheets in `content/drafts/meet/forms/`)

| Sample | Page | Sheet | Source |
|---|---|---|---|
| Quiz wizard (4 questions) | /drafts/meet/wizard/quiz | `quiz-sample.json` | `v-quiz` (any page, "Start the Quiz") |
| Join wizard (5 steps + package screen) | /drafts/meet/wizard/join | `join-wizard-sample.json` | `v-wizard` (any page, Join / Select) |
| Onboarding wizard (7 steps + thanks) | /drafts/meet/wizard/onboarding | `onboarding-sample.json` | `v-onboarding` (account dashboard) |
| Settings / Account | /drafts/meet/account-forms/settings | `account-sample.json` | account.html |
| Edit Profile | /drafts/meet/account-forms/edit-profile | `profile-sample.json` | account/edit-profile.html |
| Bring tennis to your school | /drafts/meet/school-forms/schools-journey | `schools-journey-sample.json` | account/schools-journey |
| Register to be a School Partner | /drafts/meet/school-forms/partner-registration | `partner-registration-sample.json` | myschools/add/partner-registration |
| Add / Edit a School Team | /drafts/meet/school-forms/team-registration | `team-registration-sample.json` | myschools/add\|edit/team-registration |
| Add / Edit a PE Class | /drafts/meet/school-forms/pe-class-registration | `pe-class-registration-sample.json` | myschools/add\|edit/pe-class-registration |

### 2.3 On the source — the school forms are now samples (🟢 / 🟡), the rest not built (⬜)

The four school forms below are samples (§2.2): all fields, lists, rules (school search after a
state, "Add a new school" swap, partner search by name / location), the no-P.O.-Box rule, number
ranges and the scroll-to-accept terms work; 🟡 school / partner / facility search are plain fields
(no results list, no read-only selection card) and the add-school sub-form is part of the main form
(source: its own "Save School and Continue").

| Form | Source page | Fields / behaviour | API (services.ustacoaching.com/v1) |
|---|---|---|---|
| **Bring tennis to your school** (school onboarding) | /en/home/account/schools-journey | First / Last Name*, Date of Birth*, Mailing Address 1*, Address 2, City*, State*, Zip*, Country (read-only), Email*, Mobile Phone*, "I agree to USTA Coaching Program Terms and Conditions"* · address check | GET /profile/me/coaching · PUT /profile/me/account/onboard-school-partner |
| **Register to be a School Partner** | /account/myschools/add/partner-registration | First / Last Name + email (read-only), Organization Name, Facility Search + linked facilities, USTA Schools Program T&C (scroll to the end before it can be ticked)* | GET /profile/schoolPartner · POST /school/me/partner/register → My Schools #tab=schoolpartners |
| **Add / Edit a School Team** | /account/myschools/add/team-registration, …/edit/team-registration#?id= | Your School: State* → School search* (blocked until a state is chosen; a pick turns into a read-only card) · Shipping Address (School Address* — no P.O. Box, Address 2, Country read-only, City*, State*, Zip*) · Team Details: primary role*, Gender*, Level*, Team Season*, Number of Players* (1–500), no-cut team* Yes/No · **"Add a new school" sub-form** (School Name*, Phone*, School Address* no P.O. Box, City*, State*, Zip*, School Type*) replaces the search without a reload | POST /school/me/team/program → My Schools #tab=myschoolteams · POST /schools/registry · lists /school/team/{role,gender,level,season}, /school/types |
| **Add / Edit a PE Class** | /account/myschools/add/pe-class-registration, …/edit/pe-class-registration#?id= | as the team form + School Admin Email*, Class Details (primary role*, students 1–10000*, PE tennis unit season*), **Find a School Partner (Required)** — two search tabs (by coach name / by location), several partners can be added · T&C (scroll)* · "School Saved!" pop-up | POST /school/me/programs/schools/pe · /school/partner/search/{byName,byLocation} · lists /school/pe/{role,season} |
| My Schools lists + invitations | /account/myschools | tabs: PE classes, School Teams, School Partners; partner **invitations** with Accept / Decline; Add / Edit / Renew buttons (Renew re-opens the edit form) | per-tab list APIs |
| Cancellation | My Membership (cancel pop-up) | one required choice from the cancellation reasons, "Please select a reason to continue." | GET /commerce/reference/cancellation-reason · /commerce/cancellation/session |
| Checkout / renewal | tier Select, Renew My Membership | Stripe checkout, "subscription still processing" pop-up | /commerce/checkout/session, /payment/session |
| Address Verification pop-up | Join, Settings, school forms | "We found a similar address" → use suggested / entered | /profile/address/validation |
| Achievements, badges, completed courses | edit-profile, coach-achievements | display of learning data, not inputs → separate blocks | /lms/courses/me/achievements |

Every option list of these forms is a **public** reference list (plain GET, no sign-in) — copies in
`migration-work/account-forms/api-reference/` (coach types, provider types, referral sources,
experiences, player types, adaptive specialties, languages, cancellation reasons, school team
role / gender / level / season, PE role / season, school types).

---

## 3. Authoring a form sheet

Standard columns (Adobe document-based forms) + this project's additions (marked **P**).

| Column | Meaning | Example |
|---|---|---|
| Name | field name = the key in the submitted data. Use the API field path (dot = nested) — but a field used in a rule needs a plain name (§7) | `shippingAddress.zip` |
| Type | field type, see §4 | `text`, `radio-group`, `fieldset` |
| Label | label / group title / step title | `Zip Code` |
| Mandatory | `true` = required | `true` |
| Options / OptionNames | values / visible labels of a list, comma-separated **or one per line** (**P**: needed when a label has a comma) | `YES`↵`NO` / `Yes`↵`No` |
| Value | default value; submit row: thank-you text or an `https://` redirect | `United States` |
| Placeholder | hint inside an empty field / first option of a select | `Select` |
| Description | help text under the field (also where its error appears); submit row: failure message | `Used by benefit partners…` |
| Max / Min | max / min length (text) or value (number, date); Min / Max Error Message for the text | `50` / `1` |
| Pattern | regular expression the value must match (see §6) | `^[0-9]{5}(-[0-9]{4})?$` |
| Required / Pattern / Max / Min Error Message | the message for that failure | `Required field` |
| ReadOnly | shown, not editable | `true` |
| Visible | `false` = hidden at first | `false` |
| Visible Expression / Value Expression | rules, see §7 | `coachType = "SCHOOL_COACH"` |
| Fieldset | Name of the group this row belongs to | `contactSection` |
| Custom Type | a component (§12): `accordion`, `wizard`, `repeat` | `wizard` |
| Style | CSS classes on the field (how each form gets its look, §11) | `account-choices account-grid` |
| Column Span **P** | width on the 12-column grid (from 1024px) | `6` |
| Accept / maxFileSize | file types / size limit | `.png,.jpg` / `500KB` |
| richText | `true` = Value **and Label** may hold simple HTML (p, ul/li, h1–h6, a, b, i, u, strong…) — e.g. a terms checkbox whose label links to the terms | `true` |
| Autocomplete **P** | browser autofill token (WCAG 1.3.5) | `given-name`, `section-business postal-code` |
| Input Mode **P** | on-screen keyboard | `numeric` |
| Heading Level **P** | for `heading` rows | `3` |
| Step Label / Back Label / Next Label / Step Error Message **P** | wizard texts (§8) | `Question` / `Back` / `Next` / `* Please complete…` |

---

## 4. Field types

| Type | Renders | Notes |
|---|---|---|
| `text`, `email`, `tel`, `url`, `number`, `date`, `password` | input | Max on text = character limit + "0 / 50" counter |
| `textarea` | multi-line text | Max = character limit |
| `select` | drop-down | Options / OptionNames; Placeholder = empty first option |
| `radio-group` | one choice | Style `wizard-choices` / `account-choices` = answer cards |
| `checkbox-group` | several choices | required = at least one |
| `checkbox` | one tick box | Value = the value sent when ticked; Style `account-toggle` = switch |
| `file` | upload area | Accept, maxFileSize; sends multipart |
| `plain-text` | text / rich text, no input | headings, notes, links, cards (richText) |
| `heading` **P** | h2–h6 | Heading Level |
| `fieldset` | a group (panel) | children name it in their Fieldset; Custom Type turns it into a component |
| `captcha` | reCAPTCHA v3 | site key in Value (today: Google's TEST key on 3 sheets — replace before go-live) |
| `submit` | the submit button | Value = thank-you / redirect, Description = failure text |
| `hidden` | not shown | data the visitor doesn't see (e.g. user context, §9) |

---

## 5. Options and lists

```mermaid
flowchart LR
  A["Source list<br>(USTA reference API,<br>source HTML)"] -->|copied by the generator<br>or typed by the author| B["Options = codes<br>OptionNames = labels"]
  B --> C["radio / checkbox / select"]
  C -->|submitted| D["the CODE<br>(e.g. SCHOOL_COACH)"]
```

- Codes go in **Options** (they are what the API expects), labels in **OptionNames**.
- One option **per line** inside the cell when any label contains a comma ("Red, orange, and green ball progression").
- Long lists (states, years, reference lists) are written by the generator scripts (§13) — re-run
  them when a list changes. "Year started" lists = the current year back 100 years, re-generated yearly.
- ⬜ Phase 2 option: an `Options Source` column (a DA sheet or a reference API URL) loaded at runtime,
  so lists never need re-generating — the source does this (`source="referenceEndpoint"`).

---

## 6. Validation

```mermaid
flowchart TD
  A["Visitor leaves a field / changes it / presses Next or Submit"] --> B{"Field hidden by a rule?"}
  B -->|yes| Z["skipped — disabled,<br>not validated, not sent"]
  B -->|no| C{"Mandatory and empty?"}
  C -->|yes| E["Required Error Message"]
  C -->|no| D{"Pattern / Max / Min / file type or size?"}
  D -->|fails| F["that error message"]
  D -->|ok| G["valid"]
  E --> H["red field + message in its Description slot,<br>aria-invalid + aria-describedby"]
  F --> H
  H --> I["Submit: one 'Please correct the highlighted fields.' alert,<br>focus to the first invalid field<br>Wizard: caption + focus, step does not change"]
```

Source validation rules → sheet values (all checked with the browser's `v` regex flag):

| Source rule | Pattern (sheet) | Error message (source) |
|---|---|---|
| email | (Type `email`) or `[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}` | Please enter a valid email address |
| tel `325-888-3284` | `^[0-9]{3}[\s.\-]?[0-9]{3}[\s.\-]?[0-9]{4}$` (accepts with / without dashes) | Please enter a valid phone number |
| zipCodeUS | `^[0-9]{5}(-[0-9]{4})?$` + Max 10 | Please enter a valid ZIP Code |
| firstName / lastName | `^[a-zA-Z\-' ]+$` / `^[a-zA-Z\-' .]+$` | — |
| physicalAddress (no P.O. Box / APO / DPO / FPO) | `(?![\s\S]*\b([Pp][\s.\-]*[Oo][\s.\-]*[Bb][Oo][Xx]\|[Pp]ost[\s\-]+[Oo]ffice[\s\-]+[Bb]ox\|APO\|DPO\|FPO)\b)[\s\S]*` (tested: "PO Box 12", "P.O. Box 5", "APO AE" rejected; "123 Boxwood Ln" accepted) | P.O. Boxes are not accepted for this field. Please provide a physical address. |
| max length | Max + Max Error Message | e.g. Business Names must be 50 characters or less. Please edit and Save. |
| number range | Type `number`, Min / Max | Please enter a number from 1 to 500 |
| file | Accept + maxFileSize | Sorry, please upload an image of maximum 500 kb in size. |
| server-side (number already registered, account exists…) | ⬜ submit-response error map (§10) | from the source `:error-map` |

**Pattern gotcha:** browsers compile `pattern` with the `v` flag — inside `[...]` the characters
`- ( ) [ ] { } / \ |` must be escaped (`[\s.\-]`), or the pattern is ignored with a console error.
Patterns can't be case-insensitive: write `[Pp][Oo]` etc.

---

## 7. Rules — show / hide and calculated values

Rules live in two columns of the field they change:
- **Visible Expression** — the field / group / wizard step is shown while it is true.
- **Value Expression** — the field's value is calculated (e.g. a full name, a total).

Write them with the **sheet Names** of other fields (the `=D5` cell style also works but breaks when
rows move — don't use it):

| Need | Expression |
|---|---|
| equals | `coachType = "SCHOOL_COACH"` |
| not equals | `coachType <> "SCHOOL_COACH"` |
| one of | `or(coachStatus = "PAST_COACH", coachStatus = "INTERESTED_COACH")` |
| all of | `and(state = "FL", participantCount > 10)` |
| not | `not(isPublic = true())` |
| ticked checkbox | `isPublic = true()` (a ticked `true` is a real true, not the text "true") |
| empty | `state = ""` |
| choose a value | `if(isPublic = true(), "Listed", "Not listed")` |
| numbers | `sum(a, b)`, `min(a, b)`, `round(x)`, `ceiling(x)`, `power(x, 2)` |
| custom (blocks/form/functions.js) | `getFullName(firstName, lastName)`, `days(…)` |

```mermaid
flowchart LR
  A["Visitor changes a field"] --> B["rule engine stores its value<br>under its sheet Name<br>(radio / checkbox GROUP = one value;<br>checkbox group = comma-separated)"]
  B --> C["every rule that uses that Name<br>is re-evaluated"]
  C --> D{"Visible Expression"}
  D -->|true| E["shown + its inputs re-enabled"]
  D -->|false| F["hidden + its inputs disabled<br>(not validated, not submitted)"]
  C --> G["Value Expression → new value"]
```

Examples in the samples: "I use a different term" → required text box (Settings); Coach Type →
the right School Coach Sub-Types (Edit Profile, Join); quiz wording depends on question 1; the
directory switch swaps its two status lines (Edit Profile).

**Names used in a rule must not contain a dot** — the formula parser reads `.p…` as a number
(`shippingAddress.state = "FL"` fails). Dotted Names are fine for fields and the submitted data;
when a rule needs one, give that field a plain Name (or add a hidden plain-named copy).

Limits today: rules run on **change** (not at load — so a value prefilled from the profile doesn't
trigger them yet, ⬜ §9); no "contains" for checkbox groups (⬜ add a custom function); a rule can't
change a label (use two fields / steps with opposite Visible Expressions, as the quiz does).

Project fixes in `rules-doc/RuleEngine.js` (2026-12-01): rules on radio / checkbox **groups** never
ran, name-based rules missed camelCase names, and a field hidden by a rule still blocked submit — all fixed.

---

## 8. Wizards on a DA sheet

A wizard is **one fieldset row with `Custom Type: wizard`**; its child fieldsets are the steps.

```
Name            Type          Fieldset     Custom Type  Label / texts
join            fieldset                   wizard       Step Label "Question", Back Label, Next Label,
                                                        Step Error Message "* Please complete required fields to continue"
personalStep    fieldset      join                      Label "Personal Information"
firstName       text          personalStep              …fields of step 1…
providerStep    fieldset      join                      Label "Choose your provider type"
providerType    radio-group   providerStep              Options = coach types
schoolStep      fieldset      join                      Visible false · Visible Expression providerType = "SCHOOL_COACH"
…
packageStep     fieldset      join                      Style wizard-result  (closing screen, not counted)
```

```mermaid
flowchart TD
  S(["Wizard opens on the first visible step"]) --> R["counter 'QUESTION n / N' + dots<br>(N = visible steps, closing screen not counted)"]
  R --> V{"Next pressed:<br>is the step complete?"}
  V -->|no| E["caption + inline errors,<br>focus first invalid field"] --> R
  V -->|yes| N["next VISIBLE step<br>(steps hidden by a rule are skipped)"]
  N --> L{"last counted step?"}
  L -->|no| R
  L -->|yes, submit row| SUB["Submit replaces Next"]
  L -->|yes, wizard-result step| RES["closing screen:<br>no counter / dots / Back / Next,<br>its own links (e.g. package Select)"]
  B["Back"] --> P["previous visible step"]
```

| Wizard behaviour | How in the sheet |
|---|---|
| step title / sub-line | step Label / Description |
| "* Required Information" line | plain-text row, Style `wizard-required` |
| answer cards / tiles | Style `wizard-choices` (+ `wizard-tiles` for long lists) on the group |
| a step only for some answers | Visible `false` + Visible Expression on the step |
| different wording by an earlier answer | two steps with opposite Visible Expressions (quiz Q2 / Q3) |
| closing / result screen | step Style `wizard-result` |
| buttons that leave the wizard (Apply, Select, Get Started) | plain-text richText links, Style `wizard-links` (`wizard-links-quiet` = text link) |
| package cards | plain-text rows, Style `wizard-tier`, Column Span 3 |
| final submit | a `submit` row inside the wizard (quiz) — or none (onboarding / join save per step) |
| Enter key | moves to the next step, never submits early |

The source's wizards mapped: Quiz = 4 questions → results page; Join = Personal → Provider type (no
active membership only) → School provider type (School Coach only) → Business (optional) → Referral →
Choose your package (under 18: Baseline only; paid tier without Safe Play → Safe Play Required
pop-up); Onboarding = unanswered questions → Demographics → Fast-Track → School Partner (not for
existing partners) → Thanks.

⬜ Still to add for full parity: opening a wizard in a pop-up (link / button, or automatically after
sign-in — the quiz opens up to 3 times, counted in localStorage), saving each step to the API,
skipping already-answered steps, Next hidden until answered (quiz / onboarding), grouped answers.

---

## 9. Who sees which form — by user and package

### 9.1 The user states (as the source decides them)

Everything comes from ONE call for a signed-in visitor, `GET /profile/lightweight` (cached per page):
`membership.status`, `membership.packageCode`, `safePlayStatus`, `dateOfBirth`, plus a few
profile flags. The source groups visitors like this (read from its page settings + code, 2026-12-01):

| State | Rule (source values) | Typical visitor |
|---|---|---|
| **Signed out** | no USTA tokens in the browser | anyone |
| **No membership** | signed in, `membership` empty / INACTIVE / CANCELED | registered, never joined (or cancelled) |
| **Active member** | status `ACTIVE` or `CANCELED/PENDING_EXPIRATION` (cancelled but still running) — **any package, Baseline included** | Baseline, Rally, Pro, Pro Plus |
| **Suspended** | status `SUSPENDED` (a Safe Play issue) | member who must finish Safe Play |
| **Lapsed** | status `LAPSED` (expired) | member who must renew |
| **Paid package** | (Active or Suspended) **and** package `RALLY` / `PRO` / `PRO_PLUS` | the "Rally or above" buttons (mentorship…) |
| **Safe Play approved** | `safePlayStatus` = `APPROVED` (others: NOTSTARTED, PENDING, NOTAPPROVED, EXPIRED) | needed for paid tiers + School Partner |
| **Under 18** | from `dateOfBirth` | Baseline only |
| **School partner / PE teacher / team coach** | profile flags (`isSchoolPartner`, `coachProviderTypes`) | school pages, dashboard banners |

Note: the page gates check the **status only** — a Baseline member passes them. Only the "Rally or
above" buttons check the package. (Resolves the open question in MIGRATION.md 2026-11-16 §8.)

### 9.2 How a form is reached and rendered

```mermaid
flowchart TD
  IN(["Visitor arrives: page link, Join / Quiz button,<br>pop-up, email link or auto-open after sign-in"]) --> PUB{"Public form?<br>(subscribe, lead interests, flag profile,<br>equivalency, unsubscribe)"}
  PUB -->|yes| F["Form renders for everyone"]
  PUB -->|no| S{"Signed in?"}
  S -->|no| SI["USTA sign-in / sign-up<br>(remember what was asked:<br>quiz, wizard, page)"] --> S
  S -->|yes| U["usta-account.js:<br>GET /profile/lightweight → user state"]
  U --> G{"Page gate<br>(page settings)"}
  G -->|no membership| J["Package Required pop-up<br>+ Join → Join wizard"]
  G -->|lapsed| R["Package Required pop-up<br>+ Renew"]
  G -->|suspended, page needs active| SP["'You must be Safe Play approved…'<br>+ Start Safe Play"]
  G -->|Safe Play needed, not approved| SR["'SAFE PLAY REQUIRED' panel"]
  G -->|allowed| FORM["Form renders"]
  FORM --> IR["inside the form: user rules<br>(userPackage, userIsMember, userIsUnder18…)<br>show / hide fields, steps, package cards"]
  IR --> SUB["Submit / step save → USTA API with the user's token"]
```

### 9.3 Every form category — how it is called and what each user sees

| Category | Forms | How it is called | Signed out | No membership | Active member (Baseline…Pro Plus) | Lapsed / Suspended | Special rules |
|---|---|---|---|---|---|---|---|
| **Public lead forms** | Subscribe (footer), Lead interests, Unsubscribe | footer on every page (page metadata `Subscribe Form: false` hides it), page, subscription e-mail link (`?leadId=`) | form | form | form | form | — |
| **Public applications** | Flag profile, Equivalency (2 tabs) | page; `#tab=` deep link; onboarding "Apply" | form (+ reCAPTCHA) | form | form | form | — |
| **Gallagher consent** (4 tiers) | Gallagher disclaimer baseline / rally / pro / pro-plus | the Join wizard package Select → the chosen tier's page | form; **Submit → sign-in**, back without signing in → "Oops!" dialog ✅ | form → agreement → Stripe checkout ⬜ | same | same | Pro / Pro Plus: opt-in box; paid tier without Safe Play → Safe Play Required pop-up (from the wizard) |
| **Join wizard** | Join | every Join / Select / "Get started" button, Package Required pop-up Join, header Upgrade | sign-in / sign-up first, then the wizard opens | all steps: Personal → **Provider type** → (School provider type if School Coach) → Business → Referral → Choose your package | Personal → Business → Referral (provider steps **skipped**); a preselected tier skips the package screen; Upgrade shown to active non-Pro-Plus | lapsed: Renew | under 18: "Age eligible packages", Baseline only; paid tier + no Safe Play → Safe Play Required; "Account already exists" error |
| **Quiz** | Coach-type quiz | "Start / Take the Quiz" buttons; **auto-opens after sign-in** while questions are unanswered, max 3 times (not on schools-journey) | sign-in first, then opens | opens at the first unanswered question | same | same | answers saved per question → the matching /results/* page |
| **Onboarding** | Finish setting up your coach profile | dashboard teaser "Update Profile"; after sign-in when flagged | — (dashboard needs sign-in) | opens | opens; answered questions skipped | opens | School Partner step hidden for partners; Baseline + member number → "not eligible for Industry Credit" |
| **Account settings** | Settings / Account | header user menu → Settings | sign-in (recommended; the source page is not secured and shows an empty form) | form | form | form | "I use a different term" → extra required field |
| **Coach profile** | Edit Profile | user menu → My Profile; onboarding "Finish profile"; eligibility "Link Facility" | sign-in | **Package Required + Join** | **form** | lapsed: **Renew** · suspended: **Safe Play approved needed + Start Safe Play** | Coach Type → sub-types; directory listing needs 18+, Safe Play, a facility |
| **School onboarding** | Bring tennis to your school | schools pages / dashboard banners | sign-in | form (no package gate) | form | form | — |
| **School programs** | My Schools, Add / Edit / Renew School Team, Add / Edit / Renew PE Class | My Schools, dashboard "Complete your School Program registration" banners | sign-in | **Package Required + Join** | **form** | lapsed: **Renew** · suspended: **form** (allowed) | My Schools tabs depend on school-partner / PE-teacher / invitations |
| **School partner** | Register to be a School Partner | onboarding School Partner step, dashboard banner, My Schools | sign-in | **Package Required + Join** | form **only if Safe Play approved**, else "SAFE PLAY REQUIRED" steps | lapsed: Renew · suspended: Safe Play panel | re-register every two years |
| **Membership** | Cancellation, Checkout / Renewal | My Membership (Cancel, Renew), after Gallagher | sign-in | Choose Membership | Cancel (reasons, required) | Renew | Stripe; "subscription still processing" pop-up |

### 9.4 How this is done on EDS (⬜ Phase 2 — needs the USTA sign-in on our sites)

Four simple mechanisms cover every row of the table. Only the Gallagher sign-in step and the footer
`Subscribe Form` switch exist today.

**1. The user state — once per page** (`scripts/usta-account.js`, already started): signed in?,
the `/profile/lightweight` call, and the derived values `userIsSignedIn`, `userState`
(`none` / `active` / `lapsed` / `suspended`), `userPackage`, `userIsPaid`, `userSafePlay`,
`userIsUnder18`, `userIsSchoolPartner`, `userCoachType`. Cached; one request per page.

**2. Page gate — page metadata (authors)** — the source's three-way switch, authored once per page:

| Metadata | Values | Effect |
|---|---|---|
| `Access` | `public` (default) · `signed-in` | signed-in pages send signed-out visitors to USTA sign-in, and back |
| `Membership` | `active` · `active, suspended` | otherwise show the Package Required fragment instead of the form |
| `Safe Play` | `approved` | otherwise show the Safe Play Required fragment |
| `Gate Message` | a fragment path (e.g. `/fragments/modals/package-required-schools`) | the page's own Package Required text; the Join / Renew / Safe Play button is chosen by the user state |

Examples: Edit Profile = `signed-in` + `active`; Team / PE / My Schools = `signed-in` + `active, suspended`;
Partner registration = `signed-in` + `active, suspended` + Safe Play `approved`; Settings = `signed-in`.

**3. Openers — links / buttons (authors)** — instead of the source's `data-button-action`:

| Link (any page, any block) | Opens | Signed out |
|---|---|---|
| `#join` (optionally `#join-pro-plus` = tier preselected) | the Join wizard fragment in a pop-up | sign-in / sign-up first, then opens |
| `#quiz` | the quiz wizard | sign-in first, then opens |
| `#onboarding` | the onboarding wizard | — |
| `#paid-only` on any link | follows the link only for paid packages, else the "Rally or above" pop-up | pop-up |

Auto-open rules (quiz after sign-in max 3×, onboarding flag) live in the opener script, settings in
a DA sheet (`/forms/openers`), so the limits are authorable.

**4. Inside the form — user rows + rules (authors)**. Add hidden rows named `userPackage`,
`userIsMember`, `userIsUnder18`, `userSafePlay`, `userIsSchoolPartner`, `userIsSignedIn` (no dots —
§7); the engine fills them from the user state and runs every rule once at load. Then:

| Need | Visible Expression |
|---|---|
| a field only for paid packages | `or(userPackage = "RALLY", userPackage = "PRO", userPackage = "PRO_PLUS")` |
| Join provider-type steps only for non-members | `not(userIsMember = true())` |
| under-18 package screen / normal screen | `userIsUnder18 = true()` / `not(userIsUnder18 = true())` |
| Pro Plus opt-in (the 4 Gallagher sheets → 1) | `userPackage = "PRO_PLUS"` |
| School Partner pitch only for non-partners | `not(userIsSchoolPartner = true())` |
| a signed-out note instead of the fields | note `not(userIsSignedIn = true())`, fields `userIsSignedIn = true()` |

When a package needs a genuinely different form, list the sheets in the Form block (first match wins):

```
| Form                                        |
| PRO_PLUS | /forms/gallagher-pro-plus.json   |
| PRO      | /forms/gallagher-pro.json        |
| default  | /forms/gallagher-baseline.json   |
```

Engine work for all of this (⬜, small): read the user state in `form.js`, fill the `user*` rows, run
the rules once after render (today they run on change only), pick a per-package sheet before fetching;
the page gate + openers in `scripts/`. **Security:** all of this only shows / hides UI — the USTA APIs
must still check every rule (a visitor can always change what their browser shows).

---

## 10. Submission

```mermaid
flowchart LR
  A["Submit / wizard step save"] --> B{"all visible fields valid?"}
  B -->|no| X["errors, nothing sent"]
  B -->|yes| C["payload: every enabled field<br>by sheet Name<br>(files → multipart)"]
  C --> D["TODAY: Adobe Forms submission service<br>forms.adobe.com/…/submit/{form id}<br>(sheets not set up → 400)"]
  C --> E["⬜ PHASE 2: the USTA API of that form<br>PUT /profile/me/account, POST /school/me/team/program…<br>Authorization: Bearer user token"]
  E --> F{"response"}
  F -->|2xx| G["thank-you text, redirect<br>or success pop-up"]
  F -->|error code| H["message from the error map<br>(e.g. 50002 Account already exists)"]
```

- Endpoint is built in ONE place: `prepareRequest()` in `submit.js`.
- Body without files: `{ "data": { "<Name>": "value", … } }` (JSON); with files: multipart, part
  `data` = the JSON + one part per file field. Checkbox groups send a comma-separated string.
- 2xx → the submit row's Value (thank-you text, or an `https://` redirect); otherwise its Description.
- Gallagher: a signed-out Submit goes to USTA sign-in; coming back without signing in shows the
  "Oops! Something went wrong" dialog (`error-modal.js`).
- ⬜ Phase 2 per form: endpoint + method, prefill GET, error-code map, success pop-up / redirect
  (the source's form-container settings) — as form-level settings, plus turning dotted Names
  (`shippingAddress.zip`) into nested JSON. Today radio / checkbox groups are posted under an
  engine name (`id_name`) — map them to the sheet Name when wiring the API.

---

## 11. Looks (form themes and options)

| Look | How it's chosen | File |
|---|---|---|
| default dark theme (black inputs, white labels, lime ticks) | every form | `subscribe.css` (imported by form.css — de-facto shared theme) |
| Formstack navy card | block option `application` (via `Tabs (application)`) | `application.css` (lazy) |
| signed-in account forms | block option `account` | `account.css` (lazy) |
| wizard white card | Custom Type `wizard` | `components/wizard/wizard.css` (lazy) |
| Gallagher / flag profile / lead interests | sheet Style classes / `:has(.x-heading)` | `gallagher-disclaimer.css`, `flag-profile.css`, `lead-interests.css` |

Account Style classes: `account-section` (panel), `account-row-start` (new row), `account-subheading`,
`account-choices` (+ `account-grid`), `account-toggle`, `account-status`, `account-eligibility`,
`account-links`, `account-empty`, `account-photo`. Plain checkboxes in the account look wrap in
sentence case (the shared theme's `nowrap` made a terms label 1,500px wide). A new look = a new scoped CSS file + a block option
in `VARIANT_STYLES` (form.js) or Style classes; never put form-specific rules in `form.css`.

---

## 12. Components

| Custom Type | What | Contract |
|---|---|---|
| `accordion` | collapsible items (Gallagher disclaimers) | child fieldsets = items (Label = title); button toggle, starts closed, single-open (source: multi-open) |
| `wizard` | multi-step form | §8 |
| `repeat` | repeatable group (boilerplate) | |
| `terms` | scroll-to-accept terms (school forms) | the fieldset holds a plain-text row (the terms) + a checkbox row; the checkbox stays locked (aria-disabled, still required) until the terms box is scrolled to the end; fieldset Description = the hint |
| (file) | upload area for Type `file` | Accept / maxFileSize, multipart submit |
| ⬜ school search, facility search, partner search, photo upload + crop, address check, eligibility | needed for the school + profile forms | each a component under `components/<name>/` registered in `mappings.js` |

---

## 13. Samples, generators and testing

- Generators (write the sample sheets; `tools/forms/sheet-lib.mjs` = shared columns, states, lists):
  `node tools/forms/wizard-samples.mjs` (quiz, join, onboarding),
  `node tools/forms/account-samples.mjs` (settings, edit profile),
  `node tools/forms/school-samples.mjs` (4 school forms; terms text in `tools/forms/data/`),
  `tools/forms/application-forms.mjs` (equivalency sheets).
- A sample sheet becomes a real form by uploading its JSON as a DA sheet under `/forms` and pointing
  the page's Form block at it (on request only — DA is outward-facing).
- Checks before calling a form done: `npm run lint`, `node tools/quality/breakpoint-check.mjs`,
  overflow at 360 / 768 / 1024 / 1280 / 1920, axe on the form with errors shown, and never press a
  real Submit in tests (it posts to the submission service).

---

## 14. Gotchas

- Link text must be the `.json` path (DA rewrites the href).
- `subscribe.css` styles **every** form — new looks must out-rank `.form.block form .field-wrapper`.
- `:is(main, .footer-form)` raises every selector by a class — prefer `:where()` when widening.
- After merging `main`, run `node --check blocks/form/*.js` and stylelint — line merges have broken
  every form twice (2026-10-01).
- A rendered `<legend>` can't be a grid item — wizard steps put their fields in `.wizard-step-body`.
- `stripTags` (rich-text rows) keeps attributes on allowed tags: fine for sheet copy, never feed it
  user / API HTML.
- reCAPTCHA: 3 sheets hold Google's public TEST key — replace with the production key.
