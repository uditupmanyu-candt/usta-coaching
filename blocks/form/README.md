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
   - 1.1 [How a signed-in form works — from sign-in to submit, file by file](#11-how-a-signed-in-form-works--from-sign-in-to-submit-file-by-file) (flowchart)
2. [Every form on the site](#2-every-form-on-the-site)
3. [Authoring a form sheet](#3-authoring-a-form-sheet)
4. [Field types](#4-field-types)
5. [Options and lists](#5-options-and-lists)
6. [Validation](#6-validation)
7. [Rules — show / hide and calculated values](#7-rules--show--hide-and-calculated-values)
8. [Wizards on a DA sheet](#8-wizards-on-a-da-sheet)
   - 8.0 [Field and save behaviour from the source](#80-field-and-save-behaviour-from-the-source-batch-2-2026-12-02)
9. [Who sees which form — by user and package](#9-who-sees-which-form--by-user-and-package)
10. [Submission](#10-submission)
11. [Looks (form themes and options)](#11-looks-form-themes-and-options)
12. [Components](#12-components)
13. [Samples, generators and testing](#13-samples-generators-and-testing)
14. [Gotchas](#14-gotchas)
15. [Demo — forms that change with the signed-in user](#15-demo--forms-that-change-with-the-signed-in-user-10-minutes)
16. [Open questions for USTA](#16-open-questions-for-usta)
17. [The source's complete form logic, and "leave out by user"](#17-the-sources-complete-form-logic-and-leave-out-by-user)
18. [Sign-in and USTA API calls (USTA Authentication document)](#18-sign-in-and-usta-api-calls-usta-authentication-document)
19. [Status and next steps](#19-status-and-next-steps)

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

### 1.1 How a signed-in form works — from sign-in to submit, file by file

The same ten stages are animated in the demo video (the "How a signed-in form works" chapter right
after the title) and in `migration-work/demo/forms-flow.html`, which you can open in a browser.
There are three questions. **A:** who is the visitor? **B:** what do they see? This is where the form
changes. **C:** what is sent? This never changes the form.

```mermaid
flowchart TB
  subgraph A["A · Who is the visitor?"]
    direction LR
    S1["① Visitor signs in<br><code>scripts/usta-account.js</code><br>USTA sign-in · account.usta.com"]
    S2["② Read who they are<br><code>scripts/user-context.js</code><br>GET /v1/profile/lightweight<br>(test personas ?as=… today)"]
    S3["③ Work out the segment<br><code>user-context.js · contextFromProfile()</code><br>userState · userPackage · userIsMember<br>userIsPaid · userSafePlay · userIsUnder18"]
    S1 --> S2 --> S3
  end
  subgraph B["B · What do they see? (the form changes)"]
    direction LR
    S4["④ Draw the form from its DA sheet<br><code>blocks/form/form.js</code> + <code>transform.js</code><br>/forms/name.json · 1 row = 1 field / step"]
    S5["⑤ Apply the sheet's user rules<br><code>form.js · applyUserContext()</code><br><code>rules-doc/RuleEngine.js · setValues()</code><br>e.g. not(userIsMember = true()) → step skipped"]
    S6["⑥ Prefill their details<br>user-context.js → form.js<br>GET /v1/profile/me/…"]
    S7["⑦ Fill in, step by step<br><code>components/wizard/wizard.js</code><br><code>util.js</code> (field messages) · <code>components/terms/terms.js</code>"]
    S4 --> S5 --> S6 --> S7
  end
  subgraph C["C · What is sent? (the form does not change)"]
    direction LR
    S8["⑧ Build the USTA request<br><code>blocks/form/api-request.js</code><br>api.request rows · API Name / API Type<br>20 of 23 match the stage API"]
    S9["⑨ Send with the visitor's token<br><code>blocks/form/submit.js</code><br>services.ustacoaching.com/v1 · Bearer token"]
    S10["⑩ Show the result<br><code>submit.js</code> thank-you message<br><code>error-modal.js</code> 'Oops! Something went wrong'"]
    S8 --> S9 --> S10
  end
  A --> B
  B --> C
  classDef built fill:#e8f8ee,stroke:#2ecc71,stroke-width:2px,color:#062b14
  classDef preview fill:#eaf4ff,stroke:#5ab0ff,stroke-width:2px,color:#0b2b4a
  classDef phase2 fill:#fff6e5,stroke:#ffb020,stroke-width:2px,stroke-dasharray:5 4,color:#4a3200
  class S3,S4,S5,S7,S8,S10 built
  class S2 preview
  class S1,S6,S9 phase2
```

Green means built. Blue means it works with test personas today. Dashed amber means Phase 2, which waits for USTA sign-in on our site.

| # | Stage | JS file — what it does | Status |
|---|---|---|---|
| 1 | Visitor signs in | `scripts/usta-account.js`: `isSignedIn()` and `signInUrl()`. Today it links to the source site's sign-in. | ⬜ Phase 2 (USTA sign-in on our site) |
| 2 | Read who they are | `scripts/user-context.js`: `getUserContext()`, one cached `GET /v1/profile/lightweight` per page. | 🟢 test personas `?as=…` on preview hosts; ⬜ the real call is Phase 2 |
| 3 | Work out the segment | `scripts/user-context.js`: `contextFromProfile()` turns the profile into `userIsSignedIn`, `userState`, `userPackage`, `userIsMember`, `userIsPaid`, `userSafePlay`, `userIsUnder18` and `userIsSchoolPartner` (§9). These are segments, never one person. | 🟢 built |
| 4 | Draw the form | `blocks/form/form.js` fetches `/forms/<name>.json`. `transform.js` turns rows into fields, groups and steps. `components/*` decorate wizard, terms, accordion and repeat. | ✅ / 🟢 built |
| 5 | Apply the user rules | `form.js` `applyUserContext()` fills the sheet's hidden `user…` rows and adds the "Previewing as" note. `rules-doc/RuleEngine.js` `setValues()` reruns only the dependent `Visible Expression`s: steps, panels and gate messages show or hide. A field hidden by a rule is not validated or submitted. | 🟢 built |
| 6 | Prefill their details | Planned in `user-context.js` (fetch) and `form.js` (fill): `GET /v1/profile/me/…` fills name, address and phone. | ⬜ Phase 2 |
| 7 | Fill in, step by step | `components/wizard/wizard.js`: steps, counter, dots, Back/Next, per-step checks. `util.js`: field messages. `components/terms/terms.js`: scroll to accept. | 🟢 built |
| 8 | Build the USTA request | `blocks/form/api-request.js` `buildApiRequests()` turns the sheet's `api.request` rows, `API Name` and `API Type` into method, path and JSON body (§10.4). It reads the form and never changes it. | 🟢 built and checked offline (`npm run check:forms-api`: 20 of 23 match). The forms don't call it yet; it is wired in together with stage 9. |
| 9 | Send with the token | `blocks/form/submit.js`: on Save, Next or Submit it calls `api-request.js` and sends each request to `services.ustacoaching.com/v1` with the visitor's token. No form data goes through AEM. | ⬜ Phase 2 |
| 10 | Show the result | `submit.js`: the sheet's thank-you message (or a redirect). `blocks/form/error-modal.js`: the source's "Oops! Something went wrong". | ✅ built (the screens) |

**What changes the form:** `user-context.js` (who the visitor is), plus `form.js` and
`RuleEngine.js` (they run the rules written in the DA sheet). Authors change the behaviour in the
sheet, so no form needs its own code.
**What sends the data:** `api-request.js` builds the request and `submit.js` sends it. Neither one
changes what the visitor sees.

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

### 2.3 On the source — the school forms are built (✅), the rest not built yet (⬜)

The four school forms below are built (§19.8, §19.9): search with results and a picked card, "Add a new school" with
its own Save, partner search by name / location, terms in a pop-up, prefill, edit pages. Still to build: My Schools,
cancellation and checkout (Batch 5 / Phase 2, §19.2).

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
| package cards | plain-text rows, Style `wizard-tier` (4 / 2 / 1 across). Card markup: `<h3>title</h3>`, `<p><strong>price</strong></p>`, `<p><b>Best for:</b> …</p>`, `<ul>` benefits, `<p><a>Select</a></p>`; optional promo `<p><i>…</i></p>` (lime corner tag); add Style `wizard-tier-recommended` + `<p><em>Recommended</em></p>` for the lime recommended card (from the quiz result in Phase 2) |
| a short note under a group (mailing-address line) | plain-text row, Style `wizard-note` (14px, source `__additional-text`) |
| five equal fields in one row (business city · state · zip · country · phone) | Style `wizard-fifth` on each (instead of Column Span) |
| address verification pop-up | plain-text row **above the address**, Style `wizard-address-check` (wizard, on Next) or `address-check` (any form, on Save): `<h2>title</h2>` + a list of 6 lines (suggestion text · no-address text · "Use this address" · "Use the address you entered" · Accept / Continue · Cancel) (§8.1) |
| Safe Play Required pop-up on a paid package | plain-text row Style `safe-play-required` (rule `not(userIsSafePlayApproved = true())`) + Style `wizard-tier-paid` on the Rally / Pro / Pro Plus cards (§17.4) |
| quiz result screen | hidden row `quizResult` + one `wizard-result` step per coach-type code with rule `quizResult = "<CODE>"` (Label = the coach type, Description = the "Congrats!…" text, `wizard-links`: Discover My Pathway → `/en/home/results/<page>`, Start Over = `<a href="#wizard-start">`) + a `quizResult = ""` step for no answer. On Next from the last question, `components/wizard/quiz-result.js` fills `quizResult` from USTA `GET /v1/profile/coach/quiz/me/recommended-package` (⬜ Phase 2; preview: `?quiz-result=PT_PROF_COACH`) |
| final submit | none in the source's wizards (each step saves). A `submit` row would replace Next on the last step |
| open as the source's pop-up | wizard row Style `wizard-modal` (quiz, Join, onboarding): fixed over the page with a 50% black veil, card centred up to 1312px and 24px from the screen edges, scrolling inside, × top right; × / Escape close it, any link to `#<wizard Name>` (e.g. `#quiz`) opens it again; focus stays inside, page scroll locked |
| one question in titled groups (quiz / onboarding Q2) | several `checkbox-group` rows in the step, each Style `wizard-choices wizard-group`, Label = the group title, the same `API Name` (`COACH_ROLE`); side by side from 1024. The step needs at least one tick in any group; the request sends one question with every group's answers |
| Enter key | moves to the next step, never submits early |
| "* Please complete required fields to continue" | wizard row `Step Error Message`; shown on every step that has required fields (as on the source), not on optional steps |

### 8.0 Field and save behaviour from the source (Batch 2, 2026-12-02)

All of these come from the source's own components (`migration-work/source-logic/`). Each is
switched on per row in the sheet.

| Behaviour | Sheet | Source |
|---|---|---|
| Phone shown as `325-888-3284` while typing (sent as digits) | automatic on every `tel` field | `getValidUsMobilePhone` |
| ZIP shown as `12345` / `12345-6789` while typing (digits only, max 10) | automatic on text fields named `….zip` / `zipcode` | `getValidZipCode` |
| A required answer of spaces only counts as empty | automatic on required text / email / tel / textarea | Vuelidate `required` |
| Collapse spaces + trim on blur | Style `input-trim` | `is-trim-input` |
| Capitalise each name part on blur (`mary-jo o'neil` → `Mary-Jo O'Neil`) | Style `input-capitalize` | `input-transform="capitalize"` |
| Read-only once the field has a value (after prefill) | Style `lock-if-filled` (`lockFilledFields(form)` runs again after a Phase 2 prefill) | `lock-input-if-not-empty` / wizard `isReadonly` |
| Minimum age on a date (e.g. 13) | column `Min Age` + the row's `Max Error Message` | v-form-date `min-age` |
| Rules on dates and lists | functions `age(dateOfBirth)` (whole years, -1 if empty) and `contains(group, "CODE")` | condition adapt `age`, operators `contains` / `arrayIncludes` |
| Account Save: hidden until changed + valid; after saving the row's Value ("Updates saved") for 3 s; values kept | submit row Style `sticky-save` | `v-form-button :is-sticky` |
| School forms Save: disabled until changed + valid | submit row Style `save-when-changed` | `is-submit-pristine-form` false |
| Server error → the source's text | submit row column `Error Map`, one line per code: `50002 = You are already registered to be a School Partner.` (shown in the error pop-up on account forms, else in the error banner) | `error-map` |
| Next hidden until the step is answered | wizard row Style `wizard-hide-next` (quiz, onboarding) | `isNextButtonDisabled` |
| The same question in two wordings keeps its answers | automatic: groups with the same API Name / Name in two steps | one question, `alternativeLabel` |
| Red notice box in a step (e.g. Baseline industry credit) | plain-text row Style `wizard-error` | `__error` |
| A request only under a condition (e.g. provider type not for School Coach) | `api.request` row with a `Visible Expression` (generator: `when:`) | `saveProviderType` |
| Send an empty value as `""` | `API Type` = `string` (onboarding RSPA / PTR) | certification PUT |

Requests in one step run in sheet order (Join personal step: shipping address, then pii, as on the source).

### 8.1 The look and the address check (source parity, 2026-12-02)

Every value comes from the source's own CSS (`clientlib-vue`): Join = `v-wizard`, quiz = `v-quiz`
(wizard Style `wizard-quiz`), onboarding = `v-onboarding` (`wizard-onboarding`), the package cards =
`v-tiers-card`, the pop-up = `v-wizard-suggestion-modal`.

| Element | Phone (<768) | Tablet (768) | 1024 | 1280+ |
|---|---|---|---|---|
| card | white, 20px corners, 40px 24px padding, max 1312px | same | same | same |
| step title (USTA Sans) | 24px | 32px | 28px | 28px |
| Join sub-line | 13px Semibold uppercase | same | same | same |
| quiz / onboarding sub-line | 14px | 16px | 18px | 24px |
| field label | 14px / 24px Semibold uppercase, red `*` | same | same | same |
| field | 18px / 24px, 16px 20px padding, 1px #383838, read-only #878787 | same | same | same |
| counter "0 / 50" | 14px #484848, top right | same | same | same |
| Join answer card | 20px Semibold, 30px dot, 20px corners | same | same | same |
| "How did you hear about us?" | 1 column | 2 | 2 | 4 |
| quiz / onboarding answer | 16px | 24px | 28px | 28px |
| quiz / onboarding tiles | 2 columns | 2 | 170 × 120px, centred | same |
| Back / Next | 18px Semibold + arrow; dots 16px, 16px apart (onboarding phones: 4px) | same | same | same |
| quiz result title | 28px | 40px | 40px | 64px |
| package cards | 1 column | 2 | 2 | 4; title 40px, price 28px, blue ticks |
| address pop-up title | 22px | 28px | 28px | 28px |

Field layout: Column Span on a 12-column grid with 22px gaps from 1024. On tablets the source stacks
its field groups, so spans double there: 2 → a third, 3 / 4 → a half, 6 → full row.

**Deviations** (kept on purpose):
- **Red text is #c8102e**, the source's quiz / onboarding red. The Join wizard's #ff2e2e is 3.7:1 on
  white, below WCAG AA; the error borders keep #ff2e2e.
- **Back / Next keep a 44px tap height**; the source uses 24px.
- **The email help text sits under the field** instead of the source's (i) tooltip.
- **Date of birth is one date field**, where the source has month / day / year selects.
- **The card sits in the page column.** The source opens it as a full-screen pop-up 24px from the
  edges, so ours is 32px narrower on phones.

**Address check** (`components/wizard/address-check.js`, the source's `v-form-address-check`; updated 2026-12-02).
- **Where it runs:** wizard steps on Next; any other form (Settings, schools journey, "Add a new school" on Team / PE) on Save, every check in order.
- **The call:** `POST /v1/profile/address/validation`. The answer's `matchedAddress.status` decides (no status = GOOD):
  - `GOOD`: the matched address, and latitude / longitude when the form has them, silently replaces the typed one;
  - `SUGGEST`: the pop-up offers the suggested address (default) or the entered one;
  - `BAD`: "No address found…". A matched state that isn't in the form's State list is also treated as BAD.
- **Accept / Continue** goes on (a chosen suggestion fills the fields). **Cancel** stays and saves nothing.
- Empty addresses, and addresses unchanged since the form loaded or last passed, aren't checked.
- **Authoring:** a plain-text row with Style `address-check` (wizard: `wizard-address-check`), placed right **above** the address it checks.
  - The address is the next fields named `….addressLine1 / address1`, `addressLine2 / address2`, `city`, `state`, `zip / zipcode`.
  - The row is read once and taken out of the page.
- **The call needs the user's token (⬜ Phase 2),** so until then the check is skipped.
- **QA on preview hosts:** `?address-check=none` or `?address-check=suggest`, e.g. `/drafts/meet/account-forms/settings?as=pro&address-check=suggest`.
- **Pop-up:** `form-modal.js` (shared with Safe Play). It covers the wizard card or, on other forms, the page. Tab stays inside, Escape = Cancel, and focus returns afterwards.

**Phone numbers** format as `325-888-3284` while typing on every form (source
`getValidUsMobilePhone`); the USTA request still gets digits only.

**Join personal step:** first name, last name and date of birth are editable with the source's name
rules. Phase 2 prefills them from USTA and then locks them, as the source does.

The source's wizards mapped: Quiz = 4 questions → results page; Join = Personal → Provider type (no
active membership only) → School provider type (School Coach only) → Business (optional) → Referral →
Choose your package (under 18: Baseline only; paid tier without Safe Play → Safe Play Required
pop-up); Onboarding = unanswered questions → Demographics → Fast-Track → School Partner (not for
existing partners) → Thanks.

⬜ Still to add for full parity:
- opening a wizard in a pop-up (link / button, or automatically after sign-in; the quiz opens up to 3
  times, counted in localStorage);
- saving each step to the API;
- skipping already-answered steps;
- Next hidden until answered (quiz / onboarding), and grouped answers;
- the Join provider-type cards (source `v-wizard-provider-type`: 3 centred cards with a description);
- ~~the quiz result screen~~ built 2026-12-02 (§8 table); the USTA answer that picks it is Phase 2;
- recommended package cards from the quiz result.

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

### 9.4 How this is done on EDS

**Built (2026-12-01, local + samples):** the in-form part works end to end —
`scripts/user-context.js` derives the segment values from a `/profile/lightweight`-shaped profile with
the source's rules; `form.js` fills a sheet's hidden `user…` rows, marks them so `submit.js` never
sends them, and runs the rules that use them once at load (`RuleEngine.setValues`); a field hidden
inside a group stays off when the group appears. Until the USTA sign-in works on our hosts, the
profile comes from a **"preview as" persona** (`?as=signed-out | no-membership | approved-no-membership | baseline |
rally | pro | pro-plus | pending-expiration | lapsed | suspended | inactive | canceled | under-18 |
school-partner`, `?as=off` clears; each member persona also has a coach type; local and
`*.aem.page` only, never `.aem.live` / production; kept for the browser session; a "Previewing as"
note shows on the form). Samples: Edit Profile gated in the sheet, Join wizard by member / age —
see §15. **Still ⬜ Phase 2:** the real profile call after sign-in, the page-level gate metadata,
the openers (`#join`, `#quiz`…).

#### Design (all four mechanisms)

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
  C --> D["Forms WITHOUT api.request rows (subscribe, lead, Gallagher…):<br>Adobe Forms submission service<br>forms.adobe.com/…/submit/{form id}"]
  C --> E["⬜ PHASE 2: the USTA API of that form<br>PUT /profile/me/account, POST /school/me/team/program…<br>Authorization: Bearer user token"]
  E --> F{"response"}
  F -->|2xx| G["thank-you text, redirect<br>or success pop-up"]
  F -->|error code| H["message from the error map<br>(e.g. 50002 Account already exists)"]
```

- **USTA-backed forms** (any sheet with `api.request` rows: Settings, Edit Profile, schools journey, Partner, Team, PE,
  the edit pages, provider types) never post to the Adobe service (since 2026-12-03, `submit.js` `submitToUsta`): Save
  sends the form's USTA requests (`buildApiRequests`, sheet order) through `usta-api.js`. On preview hosts the sample
  answers succeed, so every success path can be tested (Updates saved, School Saved!, the provider-type pop-up,
  redirects); on live hosts while signed out no call is made and the error pop-up says "Please sign in to continue."
  (site-messages `signInRequired`); an error answer shows the Error Map text. Wizard steps' own requests (per-step
  saves) are still Phase 2.
- Other forms: the endpoint is built in ONE place: `prepareRequest()` in `submit.js`.
- Body without files: `{ "data": { "<Name>": "value", … } }` (JSON); with files: multipart, part
  `data` = the JSON + one part per file field. Checkbox groups send a comma-separated string.
- 2xx → the submit row's Value (thank-you text, or an `https://` redirect); otherwise its Description.
- Gallagher: a signed-out Submit goes to USTA sign-in; coming back without signing in shows the
  "Oops! Something went wrong" dialog (`error-modal.js`).
- ⬜ Phase 2 per form: endpoint + method, prefill GET, error-code map, success pop-up / redirect
  (the source's form-container settings) — as form-level settings, plus turning dotted Names
  (`shippingAddress.zip`) into nested JSON. Today radio / checkbox groups are posted under an
  engine name (`id_name`) — map them to the sheet Name when wiring the API.

### 10.1 The USTA endpoints behind each Submit (source site, read 2026-12-01)

API hosts (the source's page settings `window.coaching.idpProperties`): **`apiEndpoint`
https://services.usta.com/v1** (USTA customers / leads), **`coachingApiEndpoint`
https://services.ustacoaching.com/v1** (all coaching account data), `quizApiEndpoint`
https://i67zqs971d.execute-api.us-east-1.amazonaws.com/prod, sign-in https://account.usta.com.
The source sends coaching calls through one client that adds **`Authorization: Bearer <access token>`**
(`coaching.auth.getAccessHeaders()`); the lead forms use a plain client without a token.

| Form (source) | Submit = method + endpoint | Host | Token sent | Other calls on the form |
|---|---|---|---|---|
| Subscribe "Get on the list" (footer / modal) | POST `/customers/subscriptions/leads` (new or `id` = update) | services.usta.com | **no** | GET `…/leads/interests?sourceCode=ustacoaching.com`, GET `…/leads?leadId=` |
| Lead interests (settings, from e-mail) | POST `/customers/subscriptions/leads` with the lead `id` | services.usta.com | **no** | GET `…/leads?leadId=` (prefill by lead id) |
| Unsubscribe / resubscribe | POST `…/leads/unsubscribe?leadId=&origin=` · PUT `…/leads/resubscribe?leadId=` | services.usta.com | **no** | — |
| Flag profile, Equivalency applications | Formstack (`ustayeqzp.formstack.com`) — not a USTA API | Formstack | — | — |
| Gallagher disclaimer ×4 | POST `/profile/insurance/agreement` → Stripe: POST `/commerce/checkout/session` | ustacoaching | yes | — |
| Join wizard | PUT `/profile/me/pii` · PUT `/profile/me/shipping-address` · PUT `/profile/me/business-info` · PUT `/profile/me/referral` · PUT `/profile/me/coach-provider-types` | ustacoaching | yes | POST `/profile/address/validation`; GET `/profile/lightweight`, `/profile/referral-sources`, `/profile/coach-types` |
| Quiz | PUT `/profile/coach/quiz/question/me` (per question) | ustacoaching | yes | GET `/profile/coach/quiz/me`, `…/me/recommended-package` |
| Onboarding | PUT `/profile/coach/quiz/question/me` · PUT `/profile/me/onboarding/demographics` · PUT `/profile/coach/onboarding/me/certification` | ustacoaching | yes | GET `/profile/me/onboarding` |
| Settings / Account | PUT `/profile/me/account` | ustacoaching | yes | GET `/profile/me/account`, `/profile/lightweight`; POST `/profile/address/validation` |
| Edit Profile | PUT `/profile/me` · photo: `/profile/me/picture` | ustacoaching | yes | GET `/profile/me`, `/coach/facilities?search=`, `/lms/courses/me/achievements` |
| Bring tennis to your school | PUT `/profile/me/account/onboard-school-partner` | ustacoaching | yes | GET `/profile/me/coaching` |
| School Partner registration | POST `/school/me/partner/register` | ustacoaching | yes | GET `/profile/schoolPartner`, `/coach/facilities?search=` |
| Add / Edit School Team | POST `/school/me/team/program` · PUT `/school/me/team/program/{id}` · add school: POST `/schools/registry` | ustacoaching | yes | GET `/schools/search/byText`, `/schools/{id}`, `/school/team/{role,gender,level,season}`, `/school/types` |
| Add / Edit PE Class | POST `/school/me/programs/schools/pe` · PUT `/school/me/programs/schools/pe/{id}` · POST `/schools/registry` | ustacoaching | yes | GET `/schools/search/byText`, `/school/partner/search/{byName,byLocation}`, `/school/pe/{role,season}` |
| My Schools (lists, invitations) | DELETE `/school/me/team/program/{id}`, `/school/me/programs/schools/pe/{id}` · Accept / Decline: `/profile/me/{school-partner,pe-teacher}/invitation/{id}/action` | ustacoaching | yes | GET lists + `/profile/me/school-partner/info` |
| Membership | POST `/commerce/cancellation/session` (cancel), `/commerce/payment/session`, `/commerce/subscription/session` · PUT `/profile/membership/autorenew/toggle` | ustacoaching | yes | GET `/commerce/reference/cancellation-reason`, `/commerce/me/payment-method` |

**What the APIs enforce today** (checked 2026-12-01 with GET requests without / with a fake token and
CORS preflights only — no data was sent):

| Host | Authentication | CORS (browser domain allow-list) |
|---|---|---|
| services.ustacoaching.com — every `/me` read tested (`/profile/lightweight`, `/profile/me`, `/profile/me/account`, `/profile/me/pii`, `/school/me/team/program`, `/profile/coach/quiz/me`, `/lms/courses/me/achievements`) | **required** — 401 without a token and with a fake token | **open**: `Access-Control-Allow-Origin: *` for any origin (incl. our aem.page hosts and an unknown domain) |
| services.ustacoaching.com — reference lists (`/profile/coach-types`, `/school/*` lists…) | public (200) | open (`*`) |
| services.usta.com — leads: subscribe, lead by id, unsubscribe, resubscribe | **none** (by design: a lead is identified by e-mail / leadId) | **allow-list**: only `https://www.ustacoaching.com`; aem.page + unknown origins → 403 |
| services.usta.com — `/customers/me/*` | required (401) | — |
| quiz API (AWS) | not checked (root path 403) | not checked |

What this means for EDS:
- Signed-in forms will work from the EDS hosts once our sign-in gives a USTA token — CORS already allows any origin.
- The lead forms (subscribe, lead interests, unsubscribe) call services.usta.com **without** a token and are
  protected only by the CORS allow-list → USTA must add the EDS hosts (`*.aem.page`, `*.aem.live`, the
  final domain) for them to work outside www.ustacoaching.com (today the EDS unsubscribe block shows its error
  message on aem.page for this reason). Note for USTA: a CORS allow-list only stops *browsers on other
  sites*; it is not access control — a script or server can call these endpoints directly, so lead
  endpoints that return data by `leadId` (e-mail + zip) should not rely on it alone (rate limits, unguessable ids).
- Today our DA-sheet forms still post to the Adobe Forms submission service (§10), not to these endpoints —
  wiring each form to its row above is the Phase 2 step (`prepareRequest()` in submit.js).

### 10.2 Request bodies (from the source code, 2026-12-01)

All coaching calls: `Content-Type: application/json`, `Authorization: Bearer <USTA access token>`,
base `https://services.ustacoaching.com/v1`. No public API documentation is exposed (the usual
OpenAPI / Swagger paths return 404 on both hosts) — ask USTA for the contract + lower environments.

| Call | Body |
|---|---|
| **Form container** (Settings, Edit Profile, Gallagher, school forms, schools journey) — `PUT`/`POST`/`PATCH` its submit endpoint | the WHOLE form data object: the prefill `GET` response with every field written at its `element-name` path (`shippingAddress.zip` → `{ "shippingAddress": { "zip": … } }`), plus `additional-payload-mapping` values (e.g. the picked school: `searchData.id` → `schoolRegistry.id`). Errors: the response `errorCode` mapped by the form's error map (e.g. `50002`) |
| Gallagher (Pro Plus) — `POST /profile/insurance/agreement` | `{ "tcAgreementAccepted": true }` (other tiers: their form data; no opt-in box) — then the checkout below |
| Checkout — `POST /commerce/checkout/session` (no active membership) or `/commerce/subscription/session` (active → upgrade) | `{ "productCode": "BASELINE" \| "RALLY" \| "PRO" \| "PRO_PLUS", "locale": "en" }` → response `{ "url": <Stripe page> }` (the browser goes there) |
| Join wizard — Personal step | 1) `PUT /profile/me/shipping-address` `{ addressLine1, addressLine2, city, state, zip, latitude, longitude, country: "US" }` 2) `PUT /profile/me/pii` `{ firstName, lastName, mobilePhone (digits only), coachContactEmail, dateOfBirth }` — after `POST /profile/address/validation` when the address changed (suggest / bad → the suggestion pop-up) |
| Join wizard — Provider / School provider | `PUT /profile/me/coach-provider-types` (provider type + selected sub-types) |
| Join wizard — Business | `PUT /profile/me/business-info` `{ businessName, addressLine1, addressLine2, city, state, zip, country: "US", businessPhone }` |
| Join wizard — Referral | `PUT /profile/me/referral` `{ "code": "<referral source code>" }` |
| Quiz / onboarding question | `PUT /profile/coach/quiz/question/me` — the question object from `GET /profile/coach/quiz/me` with each answer's `isSelected` set |
| Onboarding demographics | `PUT /profile/me/onboarding/demographics` `{ "genderIdentity": "…", "ethnicity": "…" }` |
| Onboarding fast-track | `PUT /profile/coach/onboarding/me/certification` `{ "rspa": "<number>", "ptr": "<number>" }` (HTTP 206 = number already registered) |
| Subscribe / lead interests (no token, services.usta.com) | `POST /customers/subscriptions/leads` `{ email (lower-case), zipcode, source: "ustacoaching.com", sourceDetail, isQualified: true, interests: [ … ], id? }` → `{ id }` (error 5416 = e-mail problem) |
| Unsubscribe / resubscribe (no token) | `POST …/leads/unsubscribe?leadId=…&origin=…` / `PUT …/leads/resubscribe?leadId=…`, empty body `{}` |

### 10.3 USTA API contract (stage OpenAPI, read 2026-12-01)

Documentation (provided by USTA): https://stage-services.ustacoaching.com/docs/swagger-ui/index.html —
six OpenAPI 3.1 groups (Commerce, Datapump, Lms, Mailing, Profile, School; copies in
`migration-work/account-forms/usta-openapi-stage/`, field lists in `request-schemas.txt`). Stage base URL
**`https://stage-services.ustacoaching.com/v1`** (Commerce / School document their paths without `/v1`;
the live site calls them under `/v1`). Every operation declares **`bearerAuth` (JWT)**; stage answers 401
without a token and allows any origin (CORS `*`, incl. our aem.page hosts) — so stage is the place to wire
and test the forms once our sign-in returns a stage token. The leads API (services.usta.com) is not in
these specs.

All 38 submit / lookup endpoints the source forms call exist in the specs. Corrections found: school
search, partner search by name / location are **POST** with a body; invitation Accept / Decline is
**POST**; the photo is **PUT** `/profile/me/picture`; Renew has its own endpoints
(`PUT /school/me/team/program/{id}/renew`, `PUT /school/me/programs/schools/pe/{programId}/renew`).

**Sheet Name ↔ API field — what changes when a sample sheet is wired to its endpoint**

| Form → schema | Matches already | Needs a mapping / rename |
|---|---|---|
| Settings → `AccountUpdateRequest` | `shippingAddress.*`, `businessInfo.*`, `coachContactEmail`, `mobilePhone`, `raceEthnicity`, `genderIdentity`, `sexualOrientation`, `personWithDisabilities`, `veteranStatus`, `differentSexualOrientationTerm` | phones as **10 digits** (`^\d{10}$` — strip dashes before sending); the read-only member info (uaid, names, DOB, login e-mail) is not part of the update — don't send it |
| Edit Profile → `ProfileUpdateDto` | `biography` (max 2000), `jobTitle` (max 100), `coachType`, `isPublic` | checkbox groups (`tennisExperiences`, `playerTypes`, `adaptiveTennisSpecialities`, `spokenLanguages`, `coachProviderTypes`) are arrays of `{ code, isSelected }` (the engine sends comma-separated text); `rspa` / `ptr` → `rspa.number` / `ptr.number`; `facilities` = `[{ id }]`; the sample's second sub-types group `coachProviderTypesPartner` → `coachProviderTypes`; `yearStartedPlaying` / `yearStartedCoaching` are objects (shape to confirm) |
| Join → `ProfilePiiDto` · `ProfileShippingAddressRequest` · `ProfileBusinessInfoDto` · `PutReferralSourceRequest` · `CoachProviderTypeUpdateRequest` | names, `dateOfBirth`, address fields, business fields | one request **per step** with FLAT bodies (`shippingAddress.addressLine1` → `addressLine1`, `businessInfo.businessName` → `businessName`); `email` → `coachContactEmail`, `phone` → `mobilePhone` (10 digits); `referral.code` → `code`; `providerType` → `coachType` + `coachProviderTypes: [{ code, isSelected }]` |
| Quiz / onboarding questions → `QuizQuestionAnswersRequest` | — | per question `{ code: "COACH_STATUS", answers: [{ code, isSelected }] }` (sample names `coachStatus`, `coachRole`, `courtTime`, `playerType` → the question codes) |
| Onboarding → `DemographicsUpdateRequest`, `OnboardingCertificationRequest` | — | `demographics.genderIdentity` / `demographics.ethnicity` → `genderIdentity` / `ethnicity`; `certifications.rspa` / `.ptr` → `rspa` / `ptr` |
| Bring tennis to your school → `AccountCreateRequest` | `firstName`, `lastName`, `email`, `dateOfBirth`, `shippingAddress.*`, `isTcAccepted` | `mobilePhone` 10 digits; `shippingAddress.country` = code (`US`), not "United States" |
| School Partner → `SchoolPartnerRegistrationRequest` | `organizationName`, `isTcAccepted` | `facilities: [{ id }]` from the facility search; `uaid` from the profile |
| School Team → `SchoolTeamProgramCreateRequest` | `address.*`, `role`, `gender`, `level`, `season`, `participantCount` (integer), `isNoCut` | `isNoCut` boolean (not "true"/"false" text); `schoolRegistry.id` + `address.id` from the picked school; `address.countryIso` = `US` |
| PE Class → `SchoolProgramRequest` | `address.*`, `schoolPeRole`, `participantCount`, `schoolAdminEmail`, `tcAccepted` | `seasons: [{ code, isSelected }]`; `schoolRegistry` = the picked school's id (integer); `schoolPartnerIds: [ … ]` from the partner search |
| Add a new school → `SchoolRegistryCreateRequest` | — | `newSchool.*` → `name`, `phone` (10 digits), `orgSubTypeCode`, `address.{address1, city, state (2 letters), zipcode}`, plus `sourceName: "USTACOACHING_COM"`; no `address2` |
| Gallagher → `TcAgreementRequestDto` | — | `{ tcAgreementAccepted: true }`; then `CreateSessionRequest` `{ productCode, locale }` (checkout) or `StripeUpgradeSubscriptionSessionRequest` (+ `couponCode`) for an upgrade |
| Cancel → `CancelSubscriptionRequest` | — | `{ locale }`; the reason list `GET /commerce/reference/cancellation-reason` |

**Applied to the samples (2026-12-01):** quiz + onboarding answers are named by their question code
(`COACH_STATUS`, `COACH_ROLE`, `COURT_TIME`, `PLAYER_TYPE` — the alternative-wording twin shares the
Name, only one is enabled); Join `coachContactEmail`, `mobilePhone`, `coachType`,
`businessInfo.businessPhone`; onboarding `genderIdentity`, `ethnicity`, `rspa`, `ptr`; Edit Profile
`rspa.number`, `ptr.number`, both sub-type groups `coachProviderTypes`; new school hidden
`newSchool.sourceName = USTACOACHING_COM`. Country stays a read-only "United States" text field —
the mapping sends `US` (a read-only select renders disabled and is not submitted).

The engine work this implies (Phase 2, in `submit.js`): per-form endpoint + method, nested JSON from
dotted Names, checkbox groups → `[{ code, isSelected }]`, booleans / integers by field type, phone
digits only, per-step saves for wizards, and an optional per-field "API name" when a sheet Name must
differ from the API (e.g. a dot-free Name used in a rule).

### 10.4 The API mapping in the sheets + the offline check (built 2026-12-02)

> Open points for USTA (year fields, school picker, prod vs stage schemas, sign-in, CORS) are in §16.

`blocks/form/api-request.js` turns a rendered form — or one wizard step — into its USTA requests;
sending them (base URL, user token) is the Phase 2 step in submit.js. Authored in the sheet:

| Sheet row / column | Meaning | Example |
|---|---|---|
| hidden row `api.request` | one request: `METHOD /path` + options. In a wizard step (Fieldset = the step) it is that step's save; in a group that can be hidden it only applies while shown | `PUT /v1/profile/me/account` |
| `… \| body=<path>` | send only that part of the data | `PUT /v1/profile/me/shipping-address \| body=shippingAddress` |
| `… \| body=-<path>` | send everything except that part | `POST /v1/school/me/team/program \| body=-newSchool` |
| `… \| body=question` | quiz / onboarding answer `{ code, answers: [{ code, isSelected }] }` | `PUT /v1/profile/coach/quiz/question/me \| body=question` |
| `… \| with=<Name>` | add a field from another step | `PUT /v1/profile/me/coach-provider-types \| with=coachType` |
| column `API Name` | the API path when it differs from the Name, or `-` = not sent | `-` on read-only member info, search boxes, the "Add a new school" switch |
| column `API Type` | `integer` / `number` / `boolean` / `digits` / `string` override | `integer` on Year Started … |
| hidden rows with a Value | fixed values | `shippingAddress.country = US`, `newSchool.sourceName = USTACOACHING_COM` |

Automatic: dotted Names → nested JSON; checkbox group → `[{ code, isSelected }]` (every option);
radio → its value (`true` / `false` → boolean); single checkbox → boolean; number → number; tel →
digits only; hidden / disabled fields and the `user…` / `api.request` rows are never included.

**Offline check — `npm run check:forms-api`** (dev server running; nothing is sent to USTA): opens
every sample form, fills valid sample values, walks the wizard steps, builds the requests with
api-request.js and validates each body against the stage OpenAPI schema (required, types, enums,
patterns, lengths, date format, unknown fields). Result 2026-12-02: **20 of 23 requests match their
schema**; the remaining errors are known gaps, not mapping bugs —
- Edit Profile `yearStartedPlaying` / `yearStartedCoaching`: sent as a number, the docs show Java
  `Year` as `{ value, leap }` → **confirm the JSON format with USTA**;
- School Team / PE Class: `schoolRegistry` (+ `address.id` for teams) come from the school picker
  (not built yet — the search is a plain field in the samples).
Also checked by hand: the Join school step sends `{ coachType, coachProviderTypes: [...] }`; Settings
sends `differentSexualOrientationTerm` only while it is shown.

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
| `search` (sheet column `Search`) | school picker, School Partner search by name / by location (Google Places), facility search + linked facilities | §19.8 — `components/search/` (loaded by `setupForm` when a row has `Search`) |
| `photo-upload` (Style `account-photo-upload`) | Edit Profile photo: current photo, Upload / Update / Remove, crop pop-up | §19.8 — `components/photo-upload/`; saved on its own, not with Save |
| Edit Profile pieces (account-ui.js) | directory switch locked until eligible, eligibility chips, RSPA / PTR status | §19.8 — Styles `account-directory-toggle`, `account-eligibility-title` / `-chip`, `pro-number` |
| edit-page prefill (`api.load` row) | `#?id=` record → fields; saves send the record back | §19.8 — `api-load.js` |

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
  overflow at 360 / 768 / 1024 / 1280 / 1920, axe on the form with errors shown, `npm run check:forms-api`.
  Saves on USTA-backed forms are safe to press on preview hosts (sample answers, nothing leaves the browser);
  other forms (subscribe, lead, Gallagher) post to the Adobe Forms service.
- **Customer test cases** (`docs/testing/`): `forms-test-cases.json` (189 cases: id, batch, area, test user, link,
  steps, expected, ready-to-test, source rules + a form × test-user matrix), our pre-check results in
  `results/group{1,2,3}.json`, the workbook `USTA-Coaching-Forms-Test-Cases.xlsx` (built by
  `python3 tools/testing/build-test-report.py`; its "Source rules" sheet maps the 102 rules to status and cases), the
  guide `forms-test-guide.md` and the customer narrative `customer-narrative.md`. Add or reword a case whenever a
  form's behaviour changes, re-run it, then rebuild the workbook.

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

---

## 15. Demo — forms that change with the signed-in user (10 minutes)

Start page: **`/drafts/meet/forms-demo`** (persona links for every step below). Works on the local
preview and on `*.aem.page` previews that run the form code with `scripts/user-context.js`.

1. **The idea (1 min).** Forms differ by segment — membership status, package, Safe Play, age —
   never per person; the person's own values are prefilled from the API. One DA sheet per form.
2. **Edit Profile — who may use it (3 min).** Click through the six personas:
   signed out → the form while sign-in is parked (the *Sign in* message once `signInParked` is `no`) ·
   no membership → *USTA Coaching Package Required* + **Join** ·
   lapsed → + **Renew** · suspended → *You must be Safe Play approved…* + **Start Safe Play** ·
   Baseline → the form (Baseline counts as an active membership, as on the source) · Pro Plus → the
   form. Point at the "Previewing as" note each time.
3. **Show the sheet (2 min).** `/drafts/meet/forms/profile-sample.json` in DA: the hidden row
   `userState`, four message rows with `Visible Expression` `userState = "none"` / `"lapsed"` /
   `"suspended"` / `"signedout"`, and every panel + Save with `userState = "active"`. That is the
   whole "personalisation" — no code, no per-package copies.
   **Sign-in parked (Phase 1):** USTA sign-in does not work on our site yet, so a hidden row
   `signInParked` (Value `yes`) shows the form to signed-out visitors instead of the Sign in
   message. The signed-out message's rule is `and(userState = "signedout", not(signInParked = "yes"))`
   and each panel and Save use `or(userState = "active", and(userState = "signedout", signInParked = "yes"))`.
   When sign-in is live, change that one cell to `no` in DA and publish the sheet. No code change.
   The package, lapsed and Safe Play messages are not affected. The row is never sent (API Name `-`).
4. **Join wizard — which steps (3 min).** No membership → Personal, Provider type, Business, Referral
   (4 steps) → all four packages · Pro member → the provider steps are skipped (3 steps, the source's
   "1 / 3") · Under 18 → the closing screen becomes *Age eligible packages* with Baseline only. In the
   sheet: `userIsMember`, `userIsUnder18` rows; `not(userIsMember = true())` on the provider step;
   `userIsUnder18 = true()` / `not(…)` on the two package screens.
5. **Safety (1 min).** The segment rows are never submitted; personas only exist on preview hosts;
   the USTA APIs (bearer token, 401 without) still enforce every rule.

Talking points for "how do I add one?": add a hidden row with the segment name, put a Visible
Expression on the field / step / panel, preview the sheet — and test it with `?as=` personas.

---

## 16. Open questions for USTA

Sent on 2026-12-02; first answers received 2026-12-02 (questions 2–9). Record each answer here with its date, and update the sections it affects.

**Environments (confirmed):** there are two.

| Site | Environment | Calls |
|---|---|---|
| `coaching-dev` | stage | `stage-services.ustacoaching.com` |
| `coaching-com` | production | `services.ustacoaching.com` |

### A. Blocking

Without these answers we can't wire sign-in, prefill and sending (Phase 2, §1.1), or fix the last 3 schema failures (§10.4).

| # | Question | Affects | Answer |
|---|---|---|---|
| 1 | **Stage test accounts:** one for each user state: no membership, Baseline, Rally, Pro, Pro Plus, lapsed, suspended (Safe Play pending), under 18, school partner. No test accounts on production. | Testing every form by user (§9) | open: not answered yet (2026-12-02). No test accounts on production: we do not register dummy users on www.ustacoaching.com |
| 2 | **Stage vs production schemas:** are the stage Swagger schemas (Profile, School, Commerce, Lms, Mailing, Datapump) the same in production? If not, please share the production specs or the differences. | §10.3, `check:forms-api` | 2026-12-02: **not the same, but stage is the most recent** → build against stage; re-check against production before go-live |
| 3 | **Sign-in:** please register our sites with account.usta.com (redirect URIs for `*.aem.page`, `*.aem.live` and the final production domain). Please also share the client ID and say whether PKCE is required. | `scripts/usta-account.js` (stage 1) | 2026-12-02: EDS domains may not be allow-listed; **USTA domains can** (e.g. `dev.ustacoaching.com`). The Authentication document confirms: redirect URIs must be allow-listed in Okta; idp, client id and API base per environment (§18) |
| 4 | **User token:** where is it stored (cookie domain or browser storage), how long does it last, how is it refreshed, and how does sign-out work? | `user-context.js`, `submit.js` (stages 2, 9) | 2026-12-02: **USTA Authentication document received** — see §18 (tokens in localStorage, access 24 h / refresh 30 d, refresh ≤ 300 s before expiry via a back-end call, soft + SSO logout) |
| 5 | **CORS:** please allow our sites on `services.usta.com` (leads), which today only allows www.ustacoaching.com. Will `services.ustacoaching.com` stay open to all sites? | Lead forms; every signed-in Save | 2026-12-02: **USTA services allow USTA domains only**; other domains possible via the BE team but still need authentication → the forms call the APIs from the production USTA domain |
| 6 | **Year fields:** in `PUT /v1/profile/me`, should `yearStartedPlaying` and `yearStartedCoaching` be a plain number (e.g. `2015`) or a `{ value, leap }` object? | Edit Profile (1 failing check) | 2026-12-02: **plain value** (e.g. `2015`) — what the sheet sends (`API Type` integer). Asked because the stage OpenAPI documents a Java `Year` object `{ value, leap }`; that check is a known documentation mismatch |
| 7 | **School picker:** which endpoint returns `schoolRegistry` and `address.id` for Team and PE class registration, and what's the request format? | Team / PE forms (2 failing checks) | 2026-12-02: USTA asked "for which case?" — answered from the source JS instead: Team / PE class registration pick a school with `v-form-search` (source-logic/forms-and-gates.md); PE sends `schoolRegistry` as a plain id, Team as `schoolRegistry.id`; a picked school copies its address but keeps the form's own `address.id` |

### B. Confirmations

| # | Question | Affects | Answer |
|---|---|---|---|
| 8 | **Profile fields:** which fields of `GET /v1/profile/lightweight` give membership status, package, Safe Play status, age and school partner? | `contextFromProfile()` (§9) | 2026-12-02: **`membership.status`, `membership.packageCode`, `safePlayStatus`, `dateOfBirth`**; no school-partner flag (the source reads it from `GET /profile/me/school-partner/info`) → `scripts/user-context.js` |
| 9 | **Membership rules:** does "active" mean ACTIVE or CANCELED/PENDING_EXPIRATION? Does Baseline count as active? Are under-18 visitors limited to Baseline only? | User rules in Edit Profile and Join | 2026-12-02: **depends on the case** — sometimes active only, sometimes also canceled/pending and suspended; Baseline counts as active when its status is active; **under 18 = Baseline only**. The source's exact cases are in §17 (`userIsMember` vs `userHasAccess` vs `userHasMembership`) |
| 10 | **Join wizard:** is saving after each step correct (pii → shipping address → provider types → business info → referral)? Which call completes the join, and where does checkout happen (Commerce)? | Join wizard | open |
| 11 | **Errors:** what is the error format? Does it name the field, so the message can show next to it? | `submit.js`, `error-modal.js` | open |
| 12 | **Profile photo:** multipart or base64, what size limit, and which file types? | Edit Profile photo | 2026-12-03: answered from the source code — base64 JSON `{ contentType: "image/jpeg", content }`, cropped in the browser to ≤ 800 × 800 JPEG, ≤ 500 KB, .png / .jpg / .jpeg (§19.8). Server-side limits: question 18 |
| 13 | **Quiz API (AWS):** what are the stage and production addresses, does it need sign-in, and is it open to our sites? | Quiz, onboarding | open |
| 14 | **Option lists:** can we keep the lists copied into the sheets (states, coach types, school types, gender, race…), or should we read them live from USTA's reference endpoints? | Every sheet (§5) | open |
| 15 | **Google Maps key:** the source's browser key is restricted to USTA's domains, so Google refuses it on our hosts (RefererNotAllowedMapError). Add our domains to it, or give us a key for them (Maps JavaScript API + Places + Geocoding)? | Find a School Partner → By location (§19.8) | open |
| 16 | **Team `address.id` on create:** the stage spec makes `address.id` required in `POST /school/me/team/program`, but a new team has no address yet (the source sends none). Is the spec wrong? | Team (1 failing check) | open |
| 17 | **PE partner:** the source sends `schoolPartnerId` (one id); the stage spec has `schoolPartnerIds` (a list). Which one does production take? | PE Class add / edit | open |
| 18 | **Photo:** what host and lifetime does the `GET /profile/me/picture` URL have, what limits does the server apply (size, type), and can a stage account be used to test PUT / DELETE? | Edit Profile photo | open |

---

## 17. The source's complete form logic, and "leave out by user"

**Where the logic comes from.** Everything the source decides per user runs in the browser, in its
public scripts. So it was read from them, without signing in and without any account on production
(2026-12-02):
- `clientlib-vue` (wizards, quiz, onboarding, every `v-form-*` component);
- `clientlib-usta-proxy` and `usta/components/common` (the page gates and their condition operators);
- `clientlib-auth`.

The copies are in `migration-work/source-js/`. What was found, with byte-offset evidence for every
rule:

| File (`migration-work/source-logic/`) | Covers |
|---|---|
| `wizard-and-packages.md` | Join wizard: steps and when each is skipped, prefill / read-only, saves, address verification, under 18, Safe Play, Gallagher; package cards (current / upgrade / renew / recommended); welcome / payment pop-ups; how wizards open. 32 rules |
| `quiz-onboarding-safeplay.md` | Quiz: auto-open counter, branching, result; onboarding: teaser, steps, fast-track, school partner; Safe Play pop-ups; every "active" predicate. 24 rules |
| `forms-and-gates.md` | Page gates (all 93 conditional containers, per page, with the confirmed operators); every form component: conditional blocks, address check on Settings and "Add a new school", school picker, pro number, directory listing, photo upload, terms; sign-in tokens. 46 rules |
| `gap-analysis.md` | The 102 rules against this build: built / partly / missing / Phase 2, with the work for each |
| `page-conditional-containers.json` | The raw gate inventory |

**Status against the 102 source rules** (2026-12-02):

| Status | Rules |
|---|---|
| BUILT | 11 |
| PARTLY | 32 |
| MISSING | 35 |
| PHASE 2 (sign-in / API) | 23 |
| N/A (AEM authoring only) | 1 |

### 17.1 User values a sheet can use (hidden rows, `scripts/user-context.js`)

The source uses three different meanings of "active", plus a few other values:

| Row Name | Value | Source meaning, and where it is used |
|---|---|---|
| `userState` | `signedout` / `none` / `active` / `lapsed` / `suspended` | the page gate's states |
| `userIsMember` | ACTIVE or CANCELED/PENDING_EXPIRATION | purchase, benefits, the Join provider steps, Edit Profile / Achievements |
| `userHasAccess` | the above **or SUSPENDED** | learning, My Schools, Team / PE / Partner pages |
| `userHasMembership` | any membership record (even LAPSED / INACTIVE) | onboarding teaser |
| `userMembershipStatus` | the raw `membership.status` | special cases |
| `userPackage` / `userTierOrder` | `packageCode` / 0 Baseline … 3 Pro Plus, -1 none | package cards, downgrade guard |
| `userIsPaid` | (active or SUSPENDED) and Rally / Pro / Pro Plus | paid-package gates |
| `userSafePlay` / `userIsSafePlayApproved` | raw `safePlayStatus` / APPROVED | Safe Play pop-ups, partner registration, directory listing |
| `userAge` / `userIsUnder18` | whole years since `dateOfBirth` (local calendar) / under 18 | under 18 = Baseline only; 13+ schools journey; 18+ directory |
| `userCoachType` | `coachType` | recommended packages |
| `userPackageCode` | the raw `packageCode` whatever the status | onboarding Baseline credit note (source `hasBaselineMembershipOnly`) |
| `userIsSchoolPartner` · `userIsPeTeacher` · `userHasReceivedInvitations` · `userHasSentInvitations` | Phase 2: from `GET /profile/me/school-partner/info` (`isSchoolPartner`, `isPeTeacher`, `hasReceivedInvitations`, `hasSentInvitations`; not in lightweight). Test users: `profile.schoolInfo` | onboarding last step, My Schools (Section Metadata `Show When`) |

The same values drive page sections: Section Metadata **`Show When`** (`scripts/show-when.js`), e.g.
`userState = lapsed`, `userHasAccess or not userIsSignedIn`, `userIsSchoolPartner and not userHasReceivedInvitations`.

**Test users** (`?as=`): signed-out, no-membership, approved-no-membership, baseline, rally, pro, pro-plus,
pending-expiration, lapsed, suspended, inactive, canceled, under-18, school-partner (3 invitations received),
new-school-partner (none yet), school-coach (PE teacher + team coach: classes, teams, invitations sent).

### 17.2 "Leave out by user" (decided 2026-12-02)

The customer doesn't want features a user can't use switched off with CSS. Like the source, they
are not put on the page at all (`blocks/form/user-rules.js`, run before the form is drawn).

A Visible Expression that depends only on `user…` rows and on fixed hidden rows (`signInParked`) is
worked out once:
- false: the field, group or wizard step and everything in it is left out of the page;
- true: it is simply shown.

`and(…)` / `or(…)` are decided when their user part settles them. For example,
`and(not(userIsMember = true()), coachType = "SCHOOL_COACH")` is left out for members.

Rules that read the visitor's own answers (School Coach sub-types, "I use a different term",
"Add a new school") still show and hide live as they fill the form.

Checked with the personas:
- Edit Profile for lapsed, suspended or no-membership visitors contains only their message and no
  form controls;
- a Pro member's Join wizard contains no provider-type steps ("1 / 3").

Authors write the rules exactly as before.

### 17.3 Biggest gaps still open (from `gap-analysis.md`)

✅ Built since (§17.4): the address check on Settings / schools journey / "Add a new school" with the source's statuses, gates on Team / PE / Partner, and both Safe Play pop-ups.

- **Address verification on Settings, schools journey and "Add a new school"** (the source checks
  there too). Ours only runs in the Join wizard, and the result is read in the wrong shape:
  `matchedAddress.status` `GOOD` / `SUGGEST` / `BAD`. A GOOD result must also apply the matched
  address, and a state outside the allowed list counts as BAD.
- **Page gates on Team / PE / Partner registration:** `userHasAccess`; partner also needs Safe Play
  APPROVED.
- **Safe Play Required pop-up** when a paid tier is chosen without approval, and **Safe Play
  Approved pop-up** on page load (7-day snooze).
- **Opening wizards and the quiz as pop-ups** from any `Join` / `Take Quiz` button, including after
  sign-in.
- **Quiz result screen** (title from `recommended-package`) and onboarding's school-partner ending.
- **Package cards by user** (current / upgrade / renew / recommended by coach type).
- **Form behaviours:**
  - "appear in directory" forced off unless Safe Play approved, 18+ and a linked facility;
  - the photo saves on its own (square crop, 800px, 500 KB);
  - Settings mustn't empty itself after Save;
  - edit links pass the record id in the URL hash (`#?id=123`).

### 17.4 Built 2026-12-02: address check everywhere, school-form gates, Safe Play pop-ups

| What | How (sheet) | Source |
|---|---|---|
| Address check on Settings (shipping, then business), schools journey and "Add a new school" (Team / PE) | `address-check` rows above each address (§8.1); Settings checks both before Save | `v-form-address-check` |
| Gates on Team / PE / Partner registration | hidden `userState`, `userHasAccess`, `signInParked` rows. Messages: "USTA Coaching Package Required" + **Renew** (lapsed) or **Join** (no membership). Every section + Save: `or(userHasAccess = true(), signed out + parked)` | page conditional containers: ACTIVE / CANCELED/PENDING_EXPIRATION / SUSPENDED pass |
| Partner needs Safe Play | message "Safe Play Required" with the 4 steps + "Get started with Safe Play" when `and(userHasAccess, not(userIsSafePlayApproved))`; the form only when approved | partner page conditional containers |
| Safe Play Required pop-up | Join package step: `safe-play-required` row + `wizard-tier-paid` on paid cards → Select opens the pop-up instead of the disclaimer page; the button opens USTA Safe Play in a new tab | `v-safe-play-required-modal` (wizard `checkSafePlay`) |
| Safe Play Approved pop-up | `safe-play-approved` row (rule `and(userIsSafePlayApproved = true(), not(userIsMember = true()))`) on Settings, Edit Profile, Partner / Team / PE. Opens on load; any close snoozes it 7 days (`localStorage.safePlayModalDismissedUntil`); Join → the Join wizard | `v-safe-play-approved-modal` |

Shared sheet helpers in `tools/forms/sheet-lib.mjs`: `addressCheckRow`, `gateRow`, `gateContent`,
`parkedRow`, `safePlayRequiredRow`, `safePlayApprovedRows`.

Checked with personas:

| Form | Persona → result |
|---|---|
| Team | no membership → Join card · lapsed → Renew card (+ Approved pop-up, as that persona is approved) · suspended / Pro → the form |
| Partner | Baseline / suspended (not approved) → Safe Play Required · Rally → the form |
| Settings | Cancel stops the save; Continue runs shipping, then business, then saves |
| Join | no membership + Rally → the pop-up · Pro → the disclaimer page |

---

## 18. Sign-in and USTA API calls (USTA Authentication document)

USTA's "Coaching Authentication Breakdown" was received on 2026-12-02. A plain-text copy is in
`migration-work/account-forms/auth/coaching-authentication-breakdown.md`. Checked against the
source site's own sign-in code (`migration-work/source-logic/forms-and-gates.md` §4), it
**matches**: same token keys, same 300 s refresh rule, same sign-in, sign-up and logout URLs, and
`NO_CUSTOMER` = sign-up.

### 18.1 The flow

```mermaid
flowchart TD
  A["Join / Sign In click<br>remember the page"] --> B["Redirect to USTA Okta (Auth0)<br>/authorize?scope=openid offline_access email<br>&response_type=code&client_id&audience=coaching<br>&redirect_uri=…/en/login.html&state"]
  B --> C["Okta: sign in or sign up"]
  C --> D["/en/login.html (spinner)<br>check error + state cookie"]
  D -->|invalid| E["/en/errors/auth-error"]
  D -->|ok| F["BACK END: exchange the code<br>POST {idp}/oauth/token with the client SECRET<br>→ access + id token, refresh token encrypted (salt in a secure cookie)"]
  F --> G{"id_token uaid"}
  G -->|NO_CUSTOMER| H["sign-up: POST /profile (onboard)<br>then refresh tokens"]
  G -->|number| I["sign-in"]
  H --> J["localStorage: access_token_, id_token_, refresh_token_ + clientId<br>→ back to the remembered page"]
  I --> J
  J --> K["Every gated API call: expires in ≤ 300 s?<br>→ BACK END refresh (M2M) → new tokens<br>fails → soft logout + sign-in"]
  K --> L["Authorization: Bearer access_token<br>{API base}/profile/lightweight …"]
```

### 18.2 Per environment (from the document)

| | Dev | QA | Stage | Prod |
|---|---|---|---|---|
| IdP | `dev-account-auth0.usta.com` | `qa-account-auth0.usta.com` | `stage-account-auth0.usta.com` | `account.usta.com` |
| Client id (public) | `y0nbcap…onag` | `Cfil3Cd…936yv` | `MXOgrJ7…Nei7` | `JpSsD7m…d0msr` |
| API base | `dev-services.ustacoaching.com/dev/v1` | `dev-services.ustacoaching.com/qa/v1` | `stage-services.ustacoaching.com/v1` | `services.ustacoaching.com/v1` |

The full ids are in the document. Client ids are public, but **the client secret is not**: it stays on
the back end and must never be in our code or sheets.

Token lifetimes: access 24 h, refresh 30 d. Signed in = access **and** refresh token both present.

Logout:
- **soft:** clear the 3 keys + the back-end logout call (clears the secure cookies);
- **SSO:** `{idp}/v2/logout?client_id=…&returnTo=<home page>`.

### 18.3 What this means for us (validation)

| # | Finding | Impact |
|---|---|---|
| 1 | **Three steps need a back end with the client secret:** code → tokens, refresh, logout (cookies). On the source these are AEM servlets: `/etc/usta/idpcoderesponse…`, `/etc/usta/getrefreshtoken.secure.coaching.json`, `/etc/usta/logout.usta.json`. **Edge Delivery has no AEM back end**, so these need a new home. | **Decision needed (USTA + Adobe):** USTA's back-end team adds 3 endpoints on a USTA domain, or a small serverless function (e.g. Adobe App Builder, or an edge worker in the USTA CDN in front of EDS) holds the secret. Phase 2 is blocked until this is decided. |
| 2 | Okta redirect URIs and the USTA APIs only allow-list **USTA domains** (the document's notes and USTA's answer). | Real sign-in and API tests need EDS served on a USTA domain, e.g. `dev.ustacoaching.com` → coaching-dev (stage) and `www.ustacoaching.com` → coaching-com. `*.aem.page` / `*.aem.live` keep the test personas. That matches our design (`previewAllowed()`, `signInParked`). |
| 3 | The document says "gated pages and API calls … should not be performed in da.live … fall back to static mock content … probably the same for EDS preview and published pages". | **Already how we built it:** on preview hosts the "preview as" personas stand in for the profile, and nothing calls USTA (`validateAddress`, `getQuizResult` return null / simulated). |
| 4 | API base per environment, added automatically ("so that we don't need to specify this part in each block"). | Our sheets already write only the path (`api.request` = `PUT /v1/profile/me/pii`); Phase 2 adds one host → base map in one place (`scripts/usta-account.js`). |
| 5 | Pages call the same endpoint many times, so responses are cached. | `getUserContext()` already makes one cached call per page; Phase 2 keeps one shared cache for all API reads. |
| 6 | Needed pages: `/en/login.html` (spinner, the redirect URI) and `/en/errors/auth-error`. | To build in Phase 2 (2 simple pages + `usta-account.js`). |
| 7 | **Document inconsistencies to confirm:** the example "Lightweight endpoint in the DEV environment" uses `…/qa/v1`, while the table gives `…/dev/v1`. The state is "a timestamp" in the document, but the source uses a random value in cookie `oauth_state_<clientId>`. | Ask USTA which is right (§19.3). |
| 8 | The document's `isAboutToExpire()` decodes the token with `atob(token.split('.')[1])`. JWTs are **base64url**, so a payload containing `-` or `_` throws. | Our implementation will convert base64url first. Worth telling USTA's FE team. |
| 9 | Tokens live in localStorage (readable by any script on the page). This is the source's design. | Keep it for parity, but our forms sanitise all authored HTML (§ Security) and load no third-party script into forms. |

---

## 19. Status and next steps

*As of 2026-12-07. `develop` holds batches 1–4, 5A and the audit (complex-formsv3 merged); work continues on
`complex-formsv4` (from `develop`); sheets in DA `coaching-dev` `/forms/`. **New to this work? Start with §19.12.***

### 19.0 Where we stand — the 102 source rules (`migration-work/source-logic/gap-analysis.md`)

| Status | Rules | Meaning |
|---|---|---|
| **Done** | **40** | Works like the source today (preview test users + sample data) |
| **Done, waiting only for sign-in** | **42** | Screens and logic complete; the real profile / token / USTA call is the only missing piece (Phase 2) |
| **Partly built** | **4** | WP-22 (Gallagher → subscription vs checkout: the choice can be built now, Stripe needs sign-in), FG-19 (Stripe step), QO-16 ("already registered" needs USTA's answer), FG-2 (gates on the non-form pages: My Schools done, Learning / Dashboard in 5B / 5D) |
| **Not built** | **15** | 8 on the Batch 5B–5D pages · FG-45 sign-out (comes with sign-in) · 5 need sign-in / payment (QO-3, QO-4, QO-17, FG-15, WP-31) · 1 unused by the source (FG-43) |
| **Not applicable** | **1** | QO-24 (source editing mode) |

**Left without sign-in:** Batch 5B–5D (9 rules: dashboard / benefits FG-6/7/41, onboarding teaser QO-12/13, membership +
purchase tiles WP-28/29, comparison table WP-26, page gates FG-2 on Learning / Dashboard), WP-22's choice, FG-43 (only
if wanted); 5C Notifications and 5E Edit Profile extras (rules still to be read from the source); outside the rules: the membership cancellation pop-up, Spanish package labels (an `es` site-messages sheet).
Everything else waits on sign-in (§18, §19.3), payment (Stripe) or USTA answers (§16).

### 19.1 Done

| Area | What is built (sections) |
|---|---|
| Authoring | Every form, wizard step, rule, option list and message is a DA sheet; generators in `tools/forms/`; 13 site sheets in DA `/forms/` + drafts copies (§0–§8, §13, §19.6) |
| Look | Source CSS values at 375 / 768 / 1024 / 1440 for the Join wizard, quiz, onboarding, account and school forms, package cards, gate card, pop-ups; Settings in the source's 3-card layout (§8.1, §19.7) |
| Wizards | Pop-ups (`wizard-modal`), steps / counter / dots / Back / Next, per-step saves with a step error line, closing resets typed answers, skip of completed steps (personal, referral), quiz result screens, package screen + under 18 Baseline only (§8, §19.9) |
| By user | "Leave out by user"; the 3 meanings of "active"; gates on Edit Profile, Partner, Team, PE, schools journey (parked sign-in); header Join / Upgrade / Renew; package cards Current / Upgrade / Expired / Recommended (follow the quiz result) (§9, §17, §19.4) |
| Entry points | `#join`, `#join-<package>`, `#quiz`, `#onboarding` open the pop-ups on any page; Take Quiz from Join; downgrade notice; Safe Play Approved on every page (no ×) (§19.4) |
| Pop-ups | Address verification (wizard, Settings, schools journey, Add a new school), Safe Play Required (closes the wizard first), Safe Play Approved, School Saved!, provider type + "Before you go", terms (§8.1, §17.4, §19.9) |
| Fields | Phone / ZIP formats, trim / capitalise, lock when filled, min age, date of birth as Month / Day / Year, hidden sections cleared, only ticked options sent (§8.0, §19.9) |
| School + profile | School / partner / facility search (Google Places by location), Add a new school → picked, Edit Profile switch + eligibility chips + RSPA / PTR + photo upload with crop, edit pages `#?id=` (§19.8) |
| Prefill | Settings, Edit Profile, schools journey, Partner registration, Join wizard and the edit pages open filled in from sample records per test user (§19.9) |
| Saving | USTA-backed forms save through `usta-api.js` (never the Adobe Forms service): preview = sample answers (Updates Saved, School Saved!, My Schools redirect…), live signed out = "Please sign in to continue."; Error Map texts in the error pop-up (§10) |
| Live site | Signed out on aem.live: no USTA / Google call; searches, photo, Save say "Please sign in to continue." (§19.8) |
| USTA API | Every request checked offline against the stage OpenAPI (`npm run check:forms-api`): only 3 known spec questions left (§10.4, §16) |
| My Schools | The page with its 3 tabs (auto tab by school role), the `my-schools` lists (PE classes, School Teams, invitations received / sent) with filters, Edit / Remove / Accept / Decline / Cancel pop-ups, the School Partner states and the package gates (Section Metadata `Show When`) (§19.10) |
| Testing | 226 customer test cases + a package matrix (`docs/testing/`), all pre-checked Pass on 2026-12-04 after a second full audit of the 102 rules (§13, §19.11) |

### 19.2 Next steps

| Batch | What | Needs USTA? | Size |
|---|---|---|---|
| ~~1–4 + parity + prefill~~ | ✅ done 2026-12-02 … 12-04 (§17.4, §8.0, §19.4–§19.9) | No | done |
| **Merge `develop` → `main`** | `complex-formsv3` is merged into `develop` (2026-12-07); the published site (`main…aem.live`) gets the code only after `develop` → `main` (content — sheets, pages — is shared and already published) | No | PR |
| ~~**5A: My Schools**~~ | ✅ done 2026-12-04, published 2026-12-07 (§19.10) | No | done |
| ~~**Second audit of the 102 rules**~~ | ✅ done 2026-12-04, published 2026-12-07 (§19.11) | No | done |
| **Open decision: signed-in header** | the round profile photo + name menu + Log out at the top right (source v-header user menu; listens to `updateProfilePhoto`). Not in the 102 rules. Can be built now with the test users, or with sign-in (Phase 2) — the customer has not decided | No (test users) / Yes (real) | S–M |
| **5B Dashboard · 5C Notifications · 5D Membership / benefits / learning · 5E Edit Profile extras** | import the pages; dashboard cards + Safe Play / school banners, quiz auto-open, My Events; notifications rules + header badge; membership + purchase tiles, cancellation pop-up, benefit cards, comparison table, gated learning; public profile link, badges, collapsible groups, zip look-up; page gates (`Show When` + `package-gate`) | No (built on test users + samples) | M–L |
| **Small extras** | Gallagher → subscription vs checkout choice (WP-22), cancellation pop-up, Spanish package labels, "Rally or above" pop-up (FG-43, only if wanted) | No | S each |
| **Phase 2: sign-in + real data** | sign-in / sign-up / refresh / sign-out (`usta-account.js`), the token in `usta-api.js`, the real profile instead of samples, address validation, quiz result, Stripe, school-partner status | **Yes** (§19.3) | after USTA's back-end answer |

### 19.2a What the customer can test now (`docs/testing/`)

On `https://develop--coaching-dev--usta-digital.aem.page` with test users (`?as=<user>`), sample data, nothing
saved at USTA: **221 of the 226 cases** (the workbook links point there); the 5 live-site cases after the merge to `main`.
The school forms' "Save" (and PE "Continue", the provider-type Next) go to our My Schools page.

### 19.3 Waiting on USTA

| # | Ask | Why |
|---|---|---|
| 1 | **Where do the 3 secret-holding calls live on EDS** (code → tokens, refresh, logout)? A USTA back-end endpoint, or a serverless function we deploy? | Blocks Phase 2 sign-in (§18.3 #1) |
| 2 | **A USTA test domain** for the dev site (e.g. `dev.ustacoaching.com` → coaching-dev), allow-listed in Okta (redirect `/en/login.html`, logout return) and on the stage APIs | Real sign-in and API tests only work on USTA domains |
| 3 | **Stage test accounts**, one per state: no membership, Baseline, Rally, Pro, Pro Plus, lapsed, suspended, under 18, school partner, Safe Play approved without a membership | Test every user case end to end; nothing on production |
| 4 | Do address validation, the quiz's recommended package and school search work on stage for those accounts? | Phase 2 tests |
| 5 | Confirm the three "active" rules found in the source (§17.1) | Answer 9 said "it depends" |
| 6 | School partner: confirm `GET /profile/me/school-partner/info` (not in lightweight) | Onboarding ending, My Schools |
| 7 | School picker (their "for which case?"): Team / PE class registration. Confirm the source's `v-form-search` endpoint and `schoolRegistry` shapes | Batch 4 |
| 8 | Year fields: plain number confirmed. The stage docs show a Java `Year` object, so the docs need fixing | Closes 1 of the 3 check mismatches |
| 9 | Document clarifications: dev API base (`/dev/v1` vs the example's `/qa/v1`); state = timestamp or random | §18.3 #7 |
| 10 | Payments on stage (Stripe checkout from the Gallagher pages) without real charges? | Package purchase tests |
| 11 | Go-live: does production run on `www.ustacoaching.com`? | Sign-in and APIs work there without extra allow-listing |

### 19.4 Batch 3: how the entry points work (2026-12-03)

```mermaid
flowchart LR
  L["Link #join / #join-pro / #quiz / #onboarding<br/>(header, package card, pop-up, any authored button)"] --> W{"wizard-links.js"}
  W -- signed out --> S["USTA sign-in<br/>(sessionStorage wizard / quiz / onboarding)"] --> B["back, signed in → opens"]
  W -- "#join-&lt;package&gt; ≤ current, active member" --> D["Downgrade notice"]
  W -- otherwise --> F["load the wizard's sheet on demand<br/>(WIZARD_FORMS in membership.js)"] --> O["wizard:open → first question"]
  O --> P{"package screen"}
  P -- "package preselected, 18+" --> G["that package's Select:<br/>Safe Play pop-up or Gallagher page"]
  P -- otherwise --> C["cards by visitor (tiers.js)"]
```

| Piece | File | Authoring |
|---|---|---|
| Site-wide links | `scripts/wizard-links.js` (loaded from `scripts.js` lazy) | links `#join`, `#join-baseline` … `#join-pro-plus`, `#quiz`, `#onboarding`, `#schoolProviderType` |
| Package rules, header rule, wording | `scripts/membership.js` | DA sheet `site-messages.json` (`tools/forms/site-messages.mjs`): `currentPackageLabel`, `upgradeLabel`, `expiredLabel`, `recommendedLabel`, `renewLabel`, `downgradeNotice`, `safePlayApproved` |
| Cards in the Join wizard | `blocks/form/components/wizard/tiers.js` | rows `<step>-tier-<package>` Style `wizard-tier`; the under-18 screen Style `wizard-age-eligible` |
| Cards on pages | `blocks/cards/cards.js` (`pricing`) | the card's button links to `#join-<package>` |
| Header | `blocks/header/header.js` (JavaScript only) | the nav's first action (Join) |
| Safe Play Approved, every page | `scripts/delayed.js` → `safe-play.js` `openSafePlayApproved` | `site-messages` row `safePlayApproved` (one per page: a form row and the site-wide one never both open) |
| Pop-up after a save | `submit.js` | submit row Value `#<wizard>` (schools journey → `#schoolProviderType`) |
| Success pop-up | `submit.js` `openSuccessModal`, `form-modal.css` `form-modal-dark` | submit row Style `success-modal`, Value `<h2>…</h2><p>…</p><p><a href>Continue</a></p>` (only Continue closes it) |
| "Before you go" | `wizard.js` | plain-text row Style `wizard-exit` in the wizard: `<h2>`, text, two links (stay / leave = reload) |
| One-question pop-up | `wizard.js` | no counter / dots when only one question counts |

Rules (source, `wizard-and-packages.md`):

| Visitor | Header | Current card | Higher cards | Recommended |
|---|---|---|---|---|
| signed out | Join (sign-in link) | — | Select | — |
| no membership | Join → wizard | — | Select | by coach type (wizard answer, else profile); under 18 Baseline |
| ACTIVE / CANCELED-PENDING below Pro Plus | Upgrade | "Current package" | Upgrade | — |
| Pro Plus | none | "Current package" | — | — |
| SUSPENDED | none | "Current package" | Upgrade | — |
| LAPSED | Renew | lime + "Expired" + Select | Upgrade | — |
| INACTIVE / CANCELED | Join | plain | Select | — |

Try it on a preview host with `?as=<persona>` (§15): e.g. the home page `?as=rally` (Upgrade, Current package; Select
Baseline → downgrade notice; Upgrade on Pro → wizard, then straight to Pro), `?as=lapsed`, `?as=approved-no-membership`
(Safe Play Approved pop-up → Join).

### 19.5 Batch 3 rollout: pages, uploads, testing (2026-12-03)

**Implementation steps (in order):**

1. **Code** (branch `complex-forms`): the files in §19.4, plus `util.js` `sanitizeHTML` now keeps `h2`–`h4` (pop-up titles)
   and `cards.css` editor-safe twins (`.prosemirror-editor`) for the DA quick-edit canvas.
2. **Form sheets:** regenerate with `node tools/forms/site-messages.mjs`, `wizard-samples.mjs`, `account-samples.mjs` and
   `school-samples.mjs`. Upload the 9 changed / new sheets to DA `drafts/meet/forms/`, then preview and publish:
   - new: `site-messages`, `school-provider-type-sample`;
   - changed: `join-wizard-sample`, `schools-journey-sample`, `pe-class-registration-sample`, `team-registration-sample`,
     `partner-registration-sample`, `account-sample`, `profile-sample`;
   - `quiz-sample` and `onboarding-sample` are unchanged.
3. **Page content:** the package cards' Select buttons and the quiz buttons were imported pointing at `/` (the source's
   `data-button-action` was lost). They now link `#join-<package>` / `#quiz`. The PDF links point at `/assets/docs`.
   The 13 pages are in the table below.
4. **Import:** `tools/importer/transformers/coaching-usta-page-corrections.js` writes the same links on re-import:
   - `wizardLinks` matches cards by package heading and quiz buttons by text;
   - `equivalencyPdf` writes the results-page PDF link;
   - `import-home.js` now runs the corrections file.
   Membership & Benefits and the Spanish home have no import report, so no import writes them.
5. **Upload pages** through the DA source API (not the app's upload dialog, see Gotchas). Read back, preview, publish.
6. **Merge** `complex-forms` → `main` so the buttons work on the main site.

| Page | Buttons | PDF link (`https://main--coaching-dev--usta-digital.aem.live/assets/docs/…`) |
|---|---|---|
| `/en/home`, `/` (redirects to `/en/home`) | 4 Select → `#join-baseline` · `#join-rally` · `#join-pro` · `#join-pro-plus`; Start the Quiz → `#quiz` | — |
| `/en/home/membership-benefits` | 4 Select → `#join-…`; Start the Quiz → `#quiz` (was the same page) | — |
| `/es/home` | 4 Seleccione → `#join-…`; Iniciar el cuestionario → `#quiz` | — |
| `/en/home/learning-pathway` | 4 Select → `#join-…` | 6 × `en/home/courses/coaching-education-equivalency-graphic.pdf` |
| `/en/home/results/college-coach`, `ft-pro-coach`, `pt-pro-coach`, `volunteer-emerging-coach` | 4 Select → `#join-…` | `en/home/results/coaching-education-equivalency-graphic.pdf` |
| `/en/home/results/guardian-coach`, `school-coach` | 4 Select → `#join-…` | — |
| `/en/home/learning-pathway/usta-coaching-equivalency-application` | — | `en/home/courses/coaching-education-equivalency-graphic.pdf` (was a 404) |
| `/en/home/news/usta-coaching-launches-inaugural-women-coaching-cohort` | — | `en/home/news/usta-coaching-launches-inaugural-women-coaching-cohort/usta-coaching-women-sports-report.pdf` |

**Status (2026-12-03):**
- **Sheets:** the 9 sheets are uploaded; you previewed and published them.
- **Pages:**
  - the 13 pages are uploaded via the DA source API, and each read-back is identical to local;
  - they are previewed and published, and every PDF opens (200);
  - every Select / quiz button is `#join-…` / `#quiz`; none points at `/`.
- **Code:** on `complex-forms` only.

**How the buttons behave (as intended, source parity):**

| Where | Visitor | Select / Start the Quiz |
|---|---|---|
| `*.aem.live` (and production) | everyone is signed out until USTA sign-in works on our hosts (Phase 2) | go to the USTA sign-in (`www.ustacoaching.com/en/home/account/dashboard.html`), as the source does for signed-out visitors; the wizard reopens after sign-in once sign-in is integrated |
| `*.aem.page` / local + `?as=<persona>` | signed in as that persona | the Join wizard / quiz pop-up opens on the page (§19.4 rules) |
| `main--…aem.live` before the merge | anyone | nothing happens (`#join-…` is only added to the address) |

Personas are never active on `*.aem.live` or production, by design: real visitors can't fake a membership.

Test links:
- `https://complex-forms--coaching-dev--usta-digital.aem.page/en/home/results/college-coach?as=no-membership`: Select →
  Join wizard.
- `…?as=rally`: Current package / Upgrade; Baseline → downgrade notice.
- `/en/home/learning-pathway?as=lapsed`: Pro "Expired" + Select.

**Gotchas:**
- **Don't upload pages with `#…` links or `/assets/docs` links through the app's "Preview or publish" dialog.** On 2026-12-03
  it rewrote `#join-…` / `#quiz` to `/` and the `/assets/docs` PDF links to new `shared-media` copies that 404. Use the DA
  source API: it stores exactly what it's sent (tested), then read back.
- **Documents live under `/assets/docs/…`** (absolute `aem.live` links; `tools/assets/fetch-docs.mjs` +
  `tools/importer/asset-manifest.json`). Never link a `shared-media` copy. Check the manifest and DA for an existing copy
  before uploading.
- The upload check rejects a page whose links 404: fix the link, don't skip the check.
- The Spanish home's card labels ("Current package", "Upgrade") are English until an `es` copy of `site-messages` exists.

### 19.6 Where the forms live (moved out of drafts, 2026-12-03)

The site's forms are DA sheets in **`/forms/`**, next to the existing `subscribe`, `lead-interests`, `flag-form` and
`gallagher-disclaimer-*` sheets. Their pages are at the source paths.

| Form | Sheet | Page |
|---|---|---|
| Settings | `/forms/account.json` | `/en/home/account` (title "Account", heading "Settings") |
| Edit Profile | `/forms/profile.json` | `/en/home/account/edit-profile` |
| Schools journey | `/forms/schools-journey.json` | `/en/home/account/schools-journey` |
| Add a School Team | `/forms/team-registration.json` | `/en/home/account/myschools/add/team-registration` |
| Add a PE Class | `/forms/pe-class-registration.json` | `/en/home/account/myschools/add/pe-class-registration` |
| School Partner registration | `/forms/partner-registration.json` | `/en/home/account/myschools/add/partner-registration` |
| Join wizard | `/forms/join-wizard.json` | none: a pop-up on any page (`#join`, `scripts/membership.js` `WIZARD_FORMS`) |
| Quiz | `/forms/quiz.json` | none: pop-up (`#quiz`) |
| Onboarding | `/forms/onboarding.json` | none: pop-up (`#onboarding`) |
| School provider types | `/forms/school-provider-type.json` | none: pop-up after the schools journey |
| Site wording | `/forms/site-messages.json` | none (package labels, downgrade notice, Safe Play Approved) |

- **Generators** (`tools/forms/*.mjs`, `sheet-lib.mjs` `writeSheet`) write every sheet twice:
  - `content/forms/<name>.json`, without `-sample` (the site copy);
  - `content/drafts/meet/forms/<name>-sample.json`, the test copy, unchanged.
  In the site copy the drafts-only Join page link becomes `#join`. The generator fails if any `/drafts/` link would reach
  `/forms/`.
- **Drafts** (`/drafts/meet/...` pages and `-sample` sheets) are kept for testing, and `npm run check:forms-api` still uses them.
- **Pages:** each page is the source title + heading + the `Form (account)` block, with `Subscribe Form: false` (the source
  account pages have no lead form).
- **Still to do:**
  - The schools journey's marketing content above the form (the "TENNIS IN SCHOOLS…" hero and benefit sections) is not on
    the page yet: it needs importing.
  - ~~The edit pages~~: built in Batch 4 (§19.8): `/en/home/account/myschools/edit/team-registration` and
    `…/edit/pe-class-registration`, sheets `/forms/team-registration-edit.json` / `pe-class-registration-edit.json`.
- **Status:** the 11 sheets and 6 pages are uploaded to DA `coaching-dev` (read-back identical) and previewed; not published.
  The code switch (`membership.js` → `/forms/…`) takes effect when pushed. Until then the branch still loads the drafts
  sheets, which keep working.

### 19.7 Settings: source layout (2026-12-03)

The Settings page follows the source's three white cards at the source widths (the site content width, like the header:
64 / 1312 at 1440). Sheet Styles used:

| Style | Row | What it does |
|---|---|---|
| `account-card` | fieldset | A white-outlined card (radius 32, padding 12/10 · 24/16 · 32/24, 24px apart); its sections are the dark panels. A form with cards sits on the site content width. |
| `account-section-top` / `account-section-bottom` | fieldset (section) | Two panels that touch: square corners where they meet |
| `account-date-split` | read-only date | Month / Day / Year boxes (source v-form-date) |
| `field-tooltip` | any field with a Description | An (i) after the label opens the description in a white bubble (source v-tooltip) |
| `account-link-row` | plain-text `<h2>…</h2><p>…</p><p><a>…</a></p>` | Dark row, title + line left, lime button with external-link icon right, opens in a new tab |
| `account-intro` / `account-note` / `account-required-note` | plain-text | Intro copy (16 / 18px), note copy, "* Required fields" (14px, red asterisk) |
| `account-half` | State / Zip | Side by side from 768 (6 + 6), 4 + 4 from 1024 with Column Span 4 |

Page title: section style `center, heading-64` (the source h1 scale 28 / 40 / 56 / 64).

### 19.8 Batch 4: school and profile components (2026-12-03)

All built from the source's own components (clientlib-vue, `migration-work/source-logic/forms-and-gates.md` §3.11–3.15)
and checked against the stage OpenAPI. On preview hosts (local, `*.aem.page`) every USTA call is answered from sample data
(`components/search/samples.js`), so each piece can be tried end to end with a persona (`?as=pro-plus`); add
`?usta-api=live` to send the real call instead (it answers 401 until sign-in, Phase 2). On `*.aem.live` nothing is sampled.
All calls go through `usta-api.js` (one place to add the token in Phase 2).

**Searches (sheet column `Search` on a text row; `components/search/`):**

| `Search` | Source | Call | Picking fills |
|---|---|---|---|
| `school` | v-form-search (Team, PE) | `POST /v1/schools/search/byText` `{text, state, pagination}` (needs the `state` row) | hidden `schoolRegistry.id` (Team) or `schoolRegistry` (PE), the form's `address.*`; shows the school + Edit |
| `partner-name` | v-form-search (PE) | `POST /v1/school/partner/search/byName` `{name, pagination}` | hidden `schoolPartnerId`; shows the partner + Change |
| `partner-location` | v-form-search is-location-search (PE) | Google Places → `POST /v1/school/partner/search/byLocation` `{distance:"50", latitude, longitude, pagination}` | same as by name ("N miles away") |
| `facility` | v-form-facility-search (Edit Profile, Partner) | `GET /v1/coach/facilities?search=` | hidden `facilities` (`API Type` json, `[{id}]`), green cards with Remove |

- Other columns on the row: `No Results Message`, `Change Label`, `Item Lines` (one line per row, `{path}` from the result).
- Behaviour as the source: more than 2 characters, 300 ms (1000 ms by location), Up / Down / Enter / Escape, the next page
  loads at the end of the list, a required search is valid once something is picked.
- **Google Places (by location):** `places.js` loads the Maps JavaScript API on first use with the key in
  `/forms/site-messages.json` row `googleMapsApiKey` (a public browser key; today the source's key, which Google refuses on
  our hosts until USTA adds them: question 15). First prediction (US + PR, regions) → Geocoder → latitude / longitude.
- **Add a new school** (button row Style `search-add-school`, "Save School and Continue"): checks the section's fields and
  its address, sends its own `POST /v1/schools/registry` (`body=newSchool`), then picks the new school (event `addSchool` →
  `GET /v1/schools/{id}`), closes and clears the section. 50002 → the sheet's Error Map text.

**Edit Profile (`/forms/profile.json`):**

| Style | Row | What it does (source) |
|---|---|---|
| `account-directory-toggle` | `isPublic` checkbox | v-form-profile-visibility: disabled and switched off unless 18+, Safe Play approved and a linked facility (`userIsUnder18`, `userIsSafePlayApproved`, `facilities`); the forced "off" is saved |
| `account-eligibility-title`, `account-eligibility-chip` + `account-chip-met` / `account-chip-missing` | plain-text rows with Visible Expressions | v-form-listing-eligibility: green chips (met), white chips with a link (missing); beside the switch from 1280 |
| `pro-number` | `rspa.number`, `ptr.number` (+ hidden `.status`, `.certificationType`) | v-form-pro-number: white pills "Number valid" + "Certification type: X" / "Number invalid" / "Pending"; editing → Pending; wording in the `Labels` column |
| `pro-number-baseline-note` | plain-text, VE `userPackage = "BASELINE"` | its text shows in red under each number that is filled (does not block Save) |
| `account-photo-upload` | file row `picture` (`Labels`: upload, change, remove, title, save, cancel, errorDefault, errorFileSize, errorFileType, photoAlt) | v-form-photo-upload, below |

**Photo upload (`components/photo-upload/`):** `GET /v1/profile/me/picture` → `{url}` (none = the source's default avatar) in
a 116px circle; Upload Photo / Update Photo / Remove Photo; .png / .jpg / .jpeg checked by type and first bytes; a crop
pop-up (square box, drag or arrow keys to move, corner or + / − to resize); the crop becomes a JPEG of at most 800 × 800,
more than 500 KB is refused; `PUT /v1/profile/me/picture` `{contentType:"image/jpeg", content:<base64>}`; Remove =
`DELETE`. Error 5000 → the file-type message. Then the event `updateProfilePhoto` `{detail:{image}}` for the header's user
menu (Phase 2). The photo is stored by USTA only, and is saved apart from the form's Save.

**Edit pages (`api-load.js`):**

| Page | Sheet | Load → save |
|---|---|---|
| `/en/home/account/myschools/edit/team-registration#?id=<id>` | `/forms/team-registration-edit.json` | `GET` → `PUT /v1/school/me/team/program/{id}` |
| `/en/home/account/myschools/edit/pe-class-registration#?id=<id>` | `/forms/pe-class-registration-edit.json` | `GET` → `PUT /v1/school/me/programs/schools/pe/{id}` |

- Sheet: a hidden row `api.load` (`GET /path/{id}`); `{name}` in any `api.load` / `api.request` path comes from the hash
  (`#?id=123`). No id → no GET, and no save request (source).
- The record fills every field by its API path; the picked school / partner are shown (`GET /v1/schools/{id}`,
  `/v1/profile/me/school-partner/{id}`); Save stays disabled until something changes.
- The save sends the loaded record with the edits written in, as the source does (fields the form left empty are removed),
  so `id` and `address.id` go back. `check:forms-api` lists these round-trip fields as "not in the schema" notes, not errors.
- Same fields as the add pages; only the h1 ("Edit a School Team" / "Edit a PE Class") and, on PE, the shorter admin email
  title differ (source).
- Preview samples: Team id `3101`, PE class id `5201`.
- Phase 1: only preview hosts load (samples); a gated form (no package…) loads nothing (source FG-8).

**Live hosts while signed out (2026-12-03):** sign-in is parked, so signed-out visitors on aem.live see the forms. No USTA or
Google call is made for them: searches (incl. by location) show "Please sign in to continue." in the results panel, the
photo buttons and "Save School and Continue" show the same text, the saved photo is not requested, and Save shows it in the
error pop-up (`usta-api.js` `canCallUsta()`; the text is site-messages row `signInRequired`). Tested by opening the local
preview as `127.0.0.1` (treated like a live host: no personas, no samples).

**Checked (2026-12-03, local):** lint 0 errors; breakpoints ✓; overflow ✓ and a11y ✓ on Edit Profile (Pro Plus, Baseline),
both edit pages, Add Team, Settings; `check:forms-api` 22 requests, the same 3 known schema errors (Edit Profile year
objects ×2, Team `address.id` on create), both edit PUTs ✓.

**To go live on coaching-dev (on request):** upload to DA `/forms/`: `site-messages.json` (`googleMapsApiKey`),
`profile.json`, `team-registration.json`, `pe-class-registration.json`, `partner-registration.json`, the new
`team-registration-edit.json` and `pe-class-registration-edit.json` (+ their `drafts/meet/forms/*-sample.json` copies); the
two new edit pages; then preview. The code needs a push of `complex-formsv2`.

### 19.9 Parity choices + prefill from sample records (2026-12-04)

All three parity choices follow the source:
- **Date of birth as three dropdowns** (Style `date-selects` on a date row; `components/date-selects/`):
  - Month (names) / Day (the days of that month) / Year (this year back to 1900), each with a "Select …" first option;
  - 22px apart, one under the other below 768px;
  - the date stays `YYYY-MM-DD` in the row's own (hidden) input, so Mandatory, `Min Age`, rules, prefill, locking and the
    wizard reset work unchanged;
  - wording: `Labels` column (`month = …` / `day = …` / `year = …`);
  - used on the Join wizard and the schools journey (6 columns, as on the source).
- **Terms in a pop-up** (`Custom Type: terms`):
  - the section shows its heading and the "I hereby acknowledge…" tile only;
  - a click / Enter / Space opens the dark pop-up (fieldset `Labels`: `title = …`, `accept = …`);
  - ACCEPT is disabled until the text is scrolled to the end, and ACCEPT ticks the box (no untick);
  - the fieldset Description is the source's screen-reader line.
- **Checkbox groups send only the ticked options** (`[{code, isSelected: true}]`). `API Type` `all-options` keeps every
  option (the wizards' provider-type payloads).

**Prefill** (`api-load.js`):
- **Sheet rows:** `api.load` rows, several per sheet, in order:
  - `GET /path`;
  - `| into=<path>` puts the answer under that path;
  - `| display` shows the answer without sending it back.
- **Where it fills:** the answers fill every field by its API path; not-sent rows (API Name `-`) by their Name. The
  filled values become the fields' defaults (a wizard reset goes back to them). Prefilled `lock-if-filled` fields are
  locked.
- **Saving:** whole-form saves send the record back with the edits (source container); wizard steps send only their own
  fields.
- **Which forms load what:**
  - Settings: lightweight (display) + `/profile/me/account`;
  - Edit Profile: `/profile/me`;
  - schools journey: `/profile/me/coaching`;
  - Partner registration: `/profile/schoolPartner`;
  - Join wizard: lightweight (display), `pii`, `shipping-address` → `shippingAddress`, `business-info` → `businessInfo`,
    `referral` → `referral`.
- **Join wizard skips:** step Style `wizard-skip-complete` skips a step already complete on opening: the personal step
  (WP-7) and the referral (WP-17). Members open at the business question; lapsed / inactive / cancelled at the provider
  type.
- **Preview answers** (`profile-samples.js`, per test user):
  - signed out: none;
  - no membership record (no-membership, approved-no-membership, under-18): name / email / date of birth;
  - anyone who has had a membership: a complete profile (Orlando address, phone, business, demographics, saved referral,
    Edit Profile bio).
- **On live hosts:** nothing loads until sign-in (Phase 2 adds the token in `usta-api.js`).

### 19.10 Batch 5A: the My Schools page (2026-12-04)

**Page** `/en/home/account/myschools` (imported: `node tools/importer/import-my-schools.mjs --from
migration-work/account-forms/source-html/account_myschools.html --force`, then `node tools/assets/fetch-page-images.mjs
en/home/account/myschools`). The importer reads the source's server HTML (the live page is behind sign-in) and turns its
tabs, conditional containers, package-required fragment and `v-my-schools` settings into:

| Source | Our page |
|---|---|
| core-tabs `--narrow` + v-my-schools-tabs-switcher | `Toc (narrow)`: label · anchor · coach provider types (`PE_TEACHER` / `TEAM_COACH` / `SCHOOL_PARTNER`). No `#tab=` → `GET /v1/profile/me/coach-provider-types` → first matching tab opens (FG-39) |
| conditional containers (`data-remove-from-dom`) | Section Metadata **`Show When`** (`scripts/show-when.js`): the section is removed before its blocks load unless the condition holds. Grammar: `test and test or test`, a test = `[not] name [= / <> value]` over the user values (§17.1) + the new `userIsPeTeacher`, `userHasReceivedInvitations`, `userHasSentInvitations` (Phase 2: `GET /profile/me/school-partner/info`) |
| package-required fragment (Renew / Join) | one `package-gate` section per state: `userState = lapsed` → Renew, `userState = none` → Join (both `#join`). Members' content: `userHasAccess or not userIsSignedIn` (signed out sees the members' view while sign-in is parked, as the forms do) |
| `v-my-schools` (pe / teams / partners-invitations / pe-invitations) | `My Schools (<type>)` block: rows Title, Description, Add, Edit (`{id}`), Renew, No Items, Filters, Labels (`key = text`), Remove / Accept / Cancel Pop-up (question · confirm · cancel), Safe Play Icon. Contract in `blocks/my-schools/my-schools.js` |
| white-bordered containers, tiles | `bordered` (+ `center`) sections; `Cards (text)` |

**Behaviour (FG-38, FG-40):** lists `GET …?pageSize=100` + reference names; active = `endDate` after today; filter only
when the list has items; empty / filtered-empty → the No Items text; Remove pop-up → `DELETE`; Accept pop-up → `ACCEPT`,
Decline → `DECLINE`, Remove Partner / Remove pop-up → `REMOVE`, Cancel pop-up → `CANCEL` (`POST …/invitation/{id}/action`),
the card shows the new status; a failed call → the generic error pop-up; signed out on live → "Please sign in to
continue.", no USTA call.

**Test users (new):** `school-coach` (PE teacher + team coach: 2 classes, 2 teams, 3 sent invitations — ids 5201 / 3101
are the edit pages' records), `new-school-partner` (partner, no invitations: "rock star"); `school-partner` now has 3
received invitations. Samples: `blocks/my-schools/samples.js` (a removal / an answer lasts until reload).

**Also changed:** the school forms' redirects (Team Save → `#tab=myschoolteams`, Partner Save → `#tab=schoolpartners`, PE
"Continue" → `#tab=mypeclasses`, schools-journey provider-type Next → My Schools) now point to our page; `Toc` binds every
section with the same `toc-anchor` (a tab can be several sections); new section styles `package-gate`, `sr-heading`
(the page's h1 for screen readers: the source shows none); the error pop-up CSS also applies inside `my-schools`.

**Open (USTA):** the stage spec's list items have fewer fields than the source reads (PE `schoolPeRole` vs `role`, no
`schoolRegistry.section`, invitations without school / teacher / partner details): our block reads both role names.
Deviation: the "rock star" message and the received list are two framed sections (the source frames them together).

**DA: done 2026-12-07.** The page (its images now on content.da.live) and the 6 sheets + drafts copies are previewed and
published. The page's `#` links were broken by the app's Preview/Publish dialog and repaired through the DA source API
(see §19.12, "Uploading").

### 19.11 Second full audit of the 102 rules (2026-12-04, night)

Three independent reviews (WP / QO / FG) re-read every rule against the source bundle and our code, sheets and test
cases; a fourth re-ran every case. Every finding was re-checked against the source before changing anything.

**Regression fixed:** the school forms' site-path redirects (`/en/home/account/myschools#tab=…`) were shown as a
message: `transform.js` now takes any site path (`/…`) or https URL as the redirect (local review adds `/content`).

**Engine features added (all authorable in the sheets):**

| Where | What |
|---|---|
| `api.request` option `\| optional` | in a wizard step, a failed request doesn't stop the step (source: shipping address, referral, onboarding demographics / certification) |
| wizard row column `Error Map` | errorCode → the step error line (Join: `50002 = Account already exists. Please sign in.`) |
| step Style `wizard-skip-start` | passed over only when opening (onboarding: answered questions) |
| result step Style `wizard-counted` | a closing screen that counts in "Question n / N" (onboarding School Partner screen) |
| `api.load` options `\| fill-empty`, `\| pick=a,b`, `\| fallback=to:from`, `\| questions=<path>` | keep earlier values; only some keys; an empty field takes another value; tick saved quiz answers |
| field Style `live-rules` | its rules run while typing (onboarding Baseline note) |
| user value `userPackageCode` | the package code whatever the status (source `hasBaselineMembershipOnly`) |
| `error-modal.js` `loadErrorText()` (placeholders `Error Modal Load`) | "An error has occurred while retrieving your data." for failed GETs (source `showErrorModalOnGet`) |

**Behaviour now as on the source:**
- **Join wizard:**
  - skipped steps still count ("Question 2 / 3") and Back returns to them;
  - email regex;
  - lightweight profile wins over pii, and email falls back to the account email;
  - a saved step keeps its values on the next open, and the page's account forms reload;
  - Address Line 2 / lat / long are sent as "";
  - saved provider types are ticked.
- **Quiz:**
  - saved answers are kept and ticked;
  - group codes are sent;
  - an unknown result code shows the no-result screen.
- **Onboarding:**
  - "/ 7" for non-partners, "/ 6" for partners;
  - "Select one";
  - prefill;
  - opens at the first unanswered question;
  - non-blocking saves;
  - the Baseline note shows for any status, while typing, trimmed;
  - its links go to our pages.
- **coachtennis:** "TAKE THE QUIZ" opens the quiz.
- **Edit pages and School Team / PE:**
  - an edit page without `#?id=` reports an error, not "saved";
  - an emptied loaded text is sent as "";
  - PE sends `isRenewed: false`;
  - Save is hidden while "Add a new school" is open;
  - the PE partner is optional;
  - the partner is prefilled from `partner.id`;
  - the P.O. Box check is case-insensitive, catches "Boxes", and applies only to the shipping address.
- **Other fixes:**
  - photo upload: only errorCode 5000 shows the file-type text;
  - Safe Play gate: "Start" in a new tab;
  - schools journey: "Sign up" gate;
  - help bubble and error message have their own ids (a11y).

**Statuses:** BUILT 40, PHASE-2 42, PARTLY 4, MISSING 15, N/A 1. QO-14 moved to PHASE-2: its prefill needs the real
onboarding GET. FG-45 moved to MISSING: nothing is built for sign-out yet.

**Tests:** 24 cases reworded, 18 new (B5-AUD-01…18), **226 / 226 Pass** (`docs/testing/results/group5.json`).

**Kept as deviations:**
- Team / PE use one Error Map for Save and "Save School" (FG-18).
- The Safe Play Approved pop-up runs on every page; the source only shows it on account pages.
- Escape also closes the Join wizard.

**DA: done 2026-12-07.** The 11 changed sheets + drafts copies (join-wizard, onboarding, quiz, profile,
partner-registration, pe-class-registration, pe-class-registration-edit, team-registration, team-registration-edit,
school-provider-type, schools-journey) and the pages `/en/home/coachtennis`, `/en/home/account/myschools` are previewed and
published; all read back identical to the workspace.

### 19.12 Handoff — start here (2026-12-07)

**Where everything is**

| What | Where |
|---|---|
| Running project log (every batch, decision, gotcha, newest at the bottom) | `MIGRATION.md` (root) |
| This forms handbook: how a form works, sheet columns, components, every engine option | `blocks/form/README.md` (§0–§18); status §19 |
| The 102 source rules: what the current site does, with offsets into its code | `migration-work/source-logic/wizard-and-packages.md` (WP), `quiz-onboarding-safeplay.md` (QO), `forms-and-gates.md` (FG; §3.17 = My Schools) |
| Rule-by-rule status (BUILT / PHASE-2 / PARTLY / MISSING), what is left, sizes | `migration-work/source-logic/gap-analysis.md` |
| The current site's saved code and pages (read-only evidence) | `migration-work/source-js/` (clientlib-vue.js / .css), `migration-work/account-forms/source-html/` (account pages' server HTML), `…/usta-openapi-stage/` (USTA stage API spec), `…/api-reference/` (public reference lists) |
| Customer test assets | `docs/testing/` (`forms-test-cases.json` = source of truth, `USTA-Coaching-Forms-Test-Cases.xlsx` built by `python3 tools/testing/build-test-report.py`, `results/group*.json` = our pre-checks, `forms-test-guide.md`, `customer-narrative.md`); not served (`.hlxignore`) |

**Where the code is**

| Piece | Files |
|---|---|
| Form engine (DA sheets) | `blocks/form/` (form.js, transform.js, rules-doc/, submit.js, api-request.js, api-load.js, usta-api.js, user-rules.js, account-ui.js, sticky-save.js, safe-play.js, error-modal.js, form-modal.js) |
| Components | `blocks/form/components/` (wizard/, search/, photo-upload/, date-selects/, terms/) |
| Test users + segment values | `scripts/user-context.js` (`?as=<user>` on local / `*.aem.page` only); preview sample answers: `blocks/form/profile-samples.js`, `components/search/samples.js`, `blocks/my-schools/samples.js` |
| Site-wide entry points | `scripts/wizard-links.js` (`#join`, `#join-<package>`, `#quiz`, `#onboarding`), `scripts/delayed.js` (Safe Play Approved), `blocks/header/header.js` (Join / Upgrade / Renew), `blocks/cards/cards.js` (package cards) |
| Non-form account pages | `blocks/my-schools/` (lists), `blocks/toc/` (tabs, several sections per tab, auto tab), `scripts/show-when.js` (Section Metadata `Show When`), `styles/styles.css` section styles `package-gate`, `sr-heading` |
| Sheet generators (never hand-edit the sheet JSON) | `tools/forms/*.mjs` → `content/forms/*.json` + `content/drafts/meet/forms/*-sample.json`; `npm run check:forms-api` checks every request against the stage spec |
| Page importers | `tools/importer/` (`import-my-schools.mjs` reads the saved server HTML; then `node tools/assets/fetch-page-images.mjs <page>`) |

**How a new account page / batch is built (the 5A recipe — reuse it for 5B–5E)**
1. Read the source page's server HTML (`migration-work/account-forms/source-html/account_<page>.html`, parse it with an
   HTML parser) and its Vue components in `clientlib-vue.js`. Write the rules into the `migration-work/source-logic/*.md`
   (new IDs for new areas, e.g. Notifications) and the gap analysis.
2. Write an importer once per page template (`tools/importer/import-<page>.mjs`, see `import-my-schools.mjs`): tabs →
   `Toc`, conditional containers → `Show When`, package-required fragment → `package-gate` sections, components →
   blocks with their props as rows. Never hand-write content pages.
3. Live data → a block that calls USTA through `blocks/form/usta-api.js` with a preview `samples.js` per test user
   (on aem.live, signed out: the "Please sign in" text, no call). Authored wording in block rows, not in code.
4. New user values / test users in `scripts/user-context.js` (document what Phase 2 reads them from).
5. Check: `npm run lint`, `node tools/quality/breakpoint-check.mjs`, `npm run check:overflow <url>`,
   `npm run test:a11y <url>`, `npm run check:typography <url>` (global CSS), `npm run check:forms-api` (sheets).
   On this machine Chromium is `/ms-playwright/chromium-1254/chrome-linux64/chrome`; overflow / typography need
   `NODE_OPTIONS="--import=file:///tmp/pwpatch/patch.mjs"` if the default browser is missing.
6. Test cases into `docs/testing/forms-test-cases.json` (+ matrix rows, new test users in `build-test-report.py`
   `PERSONAS`), run them, results into `docs/testing/results/group<N>.json`, rebuild the workbook.
7. Update the gap analysis, this README (§19) and `MIGRATION.md`.

**Uploading (only when the user asks)**
- Sheets: `POST https://admin.da.live/source/usta-digital/coaching-dev/forms/<name>.json` (`-F data=@file;type=application/json`)
  and the drafts copy at `/drafts/meet/forms/<name>-sample.json`; read back and compare rows.
- Pages: the DA source API with the `.plain.html` wrapped in `<body><header></header><main>…</main><footer></footer></body>`;
  keep `content/<path>.plain.html` identical to what was uploaded.
- **Pages with `#` links (`#join`, `#quiz`, `#?id={id}`) must never go through the app's Preview/Publish dialog**: it
  rewrites them to `/` (happened 2026-12-07). Preview / publish them from DA, the Sidekick or
  `POST https://admin.hlx.page/{preview|live}/usta-digital/coaching-dev/main/<path>`, then check the delivered
  `.plain.html` for `href="/"`.
- A 401 from DA / admin.hlx.page = the Adobe session expired: sign in to AEM Coder again.

**Standing decisions** (keep them): forms are DA sheets (no forms-excat plugin); no test accounts on production
(test users + samples only); no client secrets in code or sheets; document links go to absolute aem.live
`/assets/docs/…`; the forms-demo draft page is not maintained; sign-in is "parked" (signed-out visitors see the
members' view and get "Please sign in to continue." on any USTA call) until Phase 2.

**Open items**
- **Next:** 5B Dashboard (FG-2 rest, FG-6, FG-7, FG-41, QO-12, QO-13, WP-28; source `account_dashboard.html`: gate,
  Safe Play and school banners, onboarding teaser, My Benefits by package, membership tiles, My Learning Progress, My
  Events), then 5C Notifications, 5D Membership / Benefits / Learning, 5E Edit Profile extras.
- **Decision pending:** the signed-in header (photo + name menu), §19.2.
- **USTA questions:** §16, §19.3 (sign-in back end, test domain, stage accounts, Maps key, PE partner id(s), Team
  `address.id`, year objects, the My Schools list fields).
- **Test automation:** the 226-case pre-checks were run with temporary Playwright scripts that are not in the repo; the
  cases themselves (`forms-test-cases.json`) are complete and can be followed by hand. A repo runner
  (`tools/testing/`) would make re-runs repeatable (S–M).
- **Deviations kept on purpose:** §19.11 ("Kept as deviations"), §19.10 (two framed sections on School Partners).

