# Martech on Edge Delivery Services

How the Adobe Web SDK, OneTrust consent, Launch (Tags), Hotjar and Zendesk load on a page.
All of it is driven by the **site-config** sheet; there are no per-vendor edits in `scripts.js`.

| File | Role |
|---|---|
| `scripts/scripts.js` | Calls `runPhase('eager' \| 'lazy' \| 'delayed')` from each page-load phase (delayed = +3 s). |
| `scripts/site-config.js` | Fetches one sheet tab per phase (`/configs/site-config.json?sheet=<tab>`), once per page. Owns `isConsentRequired()`. |
| `scripts/martech/loader.js` | Reads a tab and loads what it lists: `<module>.enabled` rows and `script.<name>` rows. |
| `scripts/martech/websdk.js` | Adobe Web SDK (via `plugins/martech`): Target, Analytics, Launch, consent mapping. |
| `scripts/martech/onetrust.js` | OneTrust CMP. Publishes `window.hlx.consent` and fires `consent.update`. |
| `scripts/martech/hotjar.js`, `zendesk.js` | Thin wrappers that set the globals each vendor needs, then inject its script. |
| `scripts/consent-check.js` | Loads `consented.js` after any non-essential consent. Preview-only `?consent=accept\|decline` override. |

## The big picture

![Architecture: the page runs scripts.js, which calls loader.js once per phase. loader.js fetches that phase's tab from the site config sheet, loads OneTrust, Hotjar and Zendesk from script rows, and starts websdk.js. websdk.js maps OneTrust consent, decides Target, and drives the Web SDK plugin, which talks to Adobe Edge (Target and Analytics) and loads Launch tags.](../../docs/martech/martech-roles.svg)

Three things to remember:

1. **The sheet decides what runs.** Code never hard-codes a vendor, a URL or a consent group. `loader.js` reads one tab per phase and acts on its rows.
2. **OneTrust decides what is allowed.** `websdk.js` asks OneTrust which groups the visitor granted. Adobe never sees OneTrust group ids, only yes or no per purpose.
3. **The Web SDK does the Adobe work.** `websdk.js` is a thin layer over `plugins/martech`. It decides *if* Target runs and *what consent to send*. The plugin sends the requests.

## The role of the sheet tabs

The site config is one Google Sheet with three tabs, one per page-load phase. Columns are `key | value | OneTrust Consent Group`.

| Tab | Read when | What belongs here |
|---|---|---|
| `eager` | The page starts to load. The first section waits for it. | Everything needed to **start** the Web SDK and decide Target: `consentRequired`, `websdk.enabled`, `websdk.datastreamId`, `websdk.orgId`, `websdk.edgeDomain`, `websdk.personalizationTimeout`, and the `websdk.consent.*` rows. |
| `lazy` | After the first section has rendered. | The consent banner: `script.onetrust`, `onetrust.domainScript`. |
| `delayed` | 3 seconds after load. | Things that can wait: `script.hotjar`, `script.zendesk`, `websdk.launchUrl`, `websdk.consent.launch`. |

How the tabs are used:

- **A tab is fetched in its own phase, and only once.** `site-config.js` keeps one promise per tab, so `loader.js` and `websdk.js` never cause two requests for the same tab.
- **A missing tab or row means that feature is off.** The one exception is `consentRequired`: anything other than `true` or `false` counts as required.
- **The OneTrust Consent Group column wins for consent rows.** For a `script.*` or `websdk.consent.*` row, the group ids go in that column, for example `C0002|C0004`.
- **A `websdk.*` row can move between tabs without a code change**, with one limit. Anything the Web SDK needs at start (and Target) must be in `eager`. Rows in `lazy` or `delayed` are only picked up when `websdkDelayed()` runs and merges all three tabs (eager wins over lazy, lazy over delayed).

## How the Web SDK, Target and OneTrust work together

### What each one is responsible for

| Piece | Responsible for | Not responsible for |
|---|---|---|
| **Sheet** | Which modules and scripts run, in which phase. Which OneTrust group maps to which Adobe purpose. Datastream, org and Target timeout. | Deciding whether the visitor consented. |
| **OneTrust** | The banner and the visitor's saved choice. Publishes `window.hlx.consent` and fires `consent.update`. | Talking to Adobe. |
| **`websdk.js`** | Turning OneTrust groups into yes/no per Adobe purpose. Deciding if Target runs. Resending consent when it changes. Waiting for consent before loading Launch. | Building Adobe requests. |
| **Web SDK plugin** | Starting the Web SDK, queueing events, sending `setConsent`, the Target request, applying offers and Analytics events. | Knowing anything about OneTrust. |
| **Adobe Edge** | Target offers and Analytics. Honors the consent it was sent. | |

### Consent: from OneTrust group to Adobe purpose

Adobe's Consent v2 has four purposes. The sheet maps a OneTrust group to each one:

| Sheet row | Adobe purpose | What it controls | Default group |
|---|---|---|---|
| `websdk.consent.collect` | `collect` | Whether Adobe may collect events (Analytics). Until it is yes, the Web SDK **queues** events and sends nothing. | `C0002` |
| `websdk.consent.personalize` | `personalize` | Whether Target may run. | `C0004` |
| `websdk.consent.marketing` | `marketing` | Recorded with Adobe. Nothing in this repo reads it today. | `C0004` |
| `websdk.consent.share` | `share` | Recorded with Adobe. Nothing in this repo reads it today. | `C0004` |

The plugin always sends all four purposes in one `setConsent`. That is why `websdk.js` keeps a consent map and sends the whole result, not one row at a time. If the visitor changes a category, `consent.update` fires, the map is recomputed, and `setConsent` is sent again **only if the result changed**.

`websdk.consent.launch` is different. It is not an Adobe purpose. It lists the OneTrust groups that must be granted before Launch (Tags) containers load, because Tags can carry non-Adobe tags that the Web SDK's own consent does not cover. Default `C0002`.

### Target

Target is **only** reached through the Web SDK. It runs on a page if both are true at page load:

1. The page has `Target` metadata that is not `off`, `false` or `no`.
2. `personalize` is **yes** at that moment.

This is decided once, at page load. When it is on, the first section waits for the offers, up to `websdk.personalizationTimeout` (0 to 3000 ms, default 1000). Offers that arrive later are dropped. Other pages do not wait.

A **new visitor** has no saved choice on their first page, so `personalize` is no and Target does not run. After they accept the banner, the choice is saved. On the next page Target runs.

### Eager phase: start the Web SDK and Target

![Sequence for the eager phase. The page fetches the eager tab, websdk.js reads the saved OneTrust choice, starts the Web SDK plugin, sends consent as yes or no to Adobe, then sends the Target request, applies the offers as sections render, and sends the page view with displayed offers.](../../docs/martech/martech-eager.svg)

- Only the **eager** tab is read here. Rows missing from it use the code defaults.
- Consent is read from the `OptanonConsent` cookie (or `window.hlx.consent`). When `consentRequired` is false, every group counts as granted.
- Target and consent are sent in this phase, so the offers can be on the first section.

### Lazy and delayed phases: banner, changes, vendors

![Sequence for the lazy and delayed phases. In the lazy phase the lazy tab loads OneTrust, consent.update reaches websdk.js, which resends consent and sends the page view. In the delayed phase the delayed tab loads Hotjar and Zendesk, websdkDelayed merges all three tabs, resends consent if it changed, waits for the launch groups and loads Launch containers.](../../docs/martech/martech-lazy-delayed.svg)

- **Lazy:** the lazy tab loads OneTrust. When the visitor accepts or changes categories, `consent.update` reaches `websdk.js`. The Analytics page view is sent here when Target is off. When Target is on, it already went out with the displayed offers in the eager phase.
- **Delayed:** the delayed tab arrives about 3 seconds after load. Vendor scripts start loading, and each waits for its own OneTrust group. `websdkDelayed()` merges the three tabs, resends consent if it changed, waits for `websdk.consent.launch`, then loads the Launch containers from `websdk.launchUrl`.

### Why the first page of a new visitor is different

| Step | New visitor, first page | Returning visitor |
|---|---|---|
| Saved choice | None | Cookie present |
| `personalize` at load | no | yes if they accepted it |
| Target | Does not run | Runs, first section waits for offers |
| Analytics | Queued until `collect` is yes | Sent |
| After they accept the banner | `consent.update` resends consent and queued events are sent | No change |

## Flowchart (detailed decision tree)

<details>
<summary>Mermaid source of the full decision tree</summary>

```mermaid
flowchart TB
  classDef page fill:#f1f5f9,stroke:#475569,color:#0f172a
  classDef cfg fill:#dbeafe,stroke:#1d4ed8,color:#0f172a
  classDef adobe fill:#ffedd5,stroke:#c2410c,color:#0f172a
  classDef third fill:#fef9c3,stroke:#a16207,color:#0f172a
  classDef dec fill:#fce7f3,stroke:#be185d,color:#0f172a

  subgraph PAGE["Browser / Page"]
    direction TB
    P1["1. Page load<br/>eager phase starts"]:::page
    E1["loader.js runPhase eager<br/>check each row"]:::page
    E2{"websdk.enabled<br/>true?"}:::dec
    E3["websdk.js reads websdk.* rows<br/>eager tab only"]:::page
    C1{"consentRequired<br/>true?"}:::dec
    C2["All consent = granted"]:::page
    C3["Read saved choice:<br/>OptanonConsent cookie<br/>or window.hlx.consent<br/>New visitor: none yet"]:::page
    C4["Map OneTrust groups to<br/>collect, personalize,<br/>marketing, share = yes/no"]:::page
    T1{"Target page AND<br/>personalize = yes?"}:::dec
    T2["Target ON for this load<br/>1st section waits for offers<br/>max personalizationTimeout<br/>default 1000 ms"]:::page
    T3["1st section not held"]:::page
    I1["Load Adobe plugin<br/>init Web SDK"]:::page
    R1["Offers apply as sections render<br/>late offers dropped"]:::page
    R2["First section renders"]:::page

    L1["2. Lazy phase<br/>after sections load"]:::page
    L3["Visitor accepts or<br/>changes categories"]:::page
    L4["consent.update fires<br/>recompute yes/no<br/>resend only if changed"]:::page
    L5{"collect = yes?"}:::dec
    L6["Queued events sent<br/>Analytics page view"]:::page
    L7["Events dropped"]:::page

    D1["3. Delayed phase<br/>3 s after load"]:::page
    D3["Merge websdk.* rows<br/>eager > lazy > delayed<br/>recompute consent<br/>resend only if changed"]:::page
    D4{"consentRequired<br/>true?"}:::dec
    D5["Wait for websdk.consent.launch<br/>groups, default C0002"]:::page
    D7["Each vendor waits for its own<br/>consent group when required"]:::page
  end

  subgraph CFG["Site config (Google Sheet tabs)"]
    direction TB
    S1["Fetch eager tab<br/>websdk.*, consentRequired"]:::cfg
    S2["Fetch lazy tab<br/>script.onetrust, onetrust.domainScript"]:::cfg
    S3["Fetch delayed tab<br/>script.hotjar, script.zendesk,<br/>script.launch, websdk.launchUrl"]:::cfg
  end

  subgraph EXT["Adobe / third-party services"]
    direction TB
    A1["Send consent to Adobe once<br/>yes/no only, no OneTrust IDs"]:::adobe
    A2["martechEager<br/>Target request"]:::adobe
    O1["Load OneTrust<br/>banner appears"]:::third
    A3["Web SDK: Analytics + Target<br/>display events"]:::adobe
    A4["Load Launch (Tags)<br/>from websdk.launchUrl"]:::adobe
    V1["Load Hotjar, Zendesk,<br/>other delayed scripts"]:::third
  end

  P1 --> E1
  E1 --> S1
  S1 --> E2
  E2 -- "no: skip Web SDK" --> R2
  E2 -- yes --> E3
  E3 --> C1
  C1 -- no --> C2
  C1 -- yes --> C3
  C2 --> C4
  C3 --> C4
  C4 --> T1
  T1 -- yes --> T2
  T1 -- no --> T3
  T2 --> I1
  T3 --> I1
  I1 --> A1
  A1 --> A2
  A2 --> R1
  R1 --> R2

  R2 --> L1
  L1 --> S2
  S2 --> O1
  O1 --> L3
  L3 --> L4
  L4 --> L5
  L5 -- yes --> L6
  L5 -- no --> L7
  L6 --> A3

  L6 --> D1
  L7 --> D1
  D1 --> S3
  S3 --> D3
  D3 --> D4
  D4 -- yes --> D5
  D4 -- no --> A4
  D5 --> A4
  A4 --> V1
  V1 --> D7
```

</details>

**Notes**

- Only the **eager** tab is needed to start the Web SDK. Each other tab is fetched when its phase runs.
- **Target is decided once, at page load.** A new visitor who accepts the banner later does not get Target on that page.
- Analytics events are **queued until `collect` is yes**.
- Adobe **never receives OneTrust group IDs**. They are mapped locally to yes/no per purpose.

## How each piece works

### `loader.js` (the dispatcher)

`runPhase(phase)` runs once per page per phase and never rejects. It fetches that phase's tab and acts on two kinds of rows:

- **`<module>.enabled`** (for example `websdk.enabled`): `true` runs `scripts/martech/<module>.js` with all `<module>.*` rows as settings. `false` skips it. Any other value logs a warning. The loader does **not** wait for consent here; the module decides.
- **`script.<name>`** (for example `script.hotjar`, `script.zendesk`, `script.launch`, `script.onetrust`): an `https` URL only. If `<name>` is in `MODULES` (`hotjar`, `onetrust`, `websdk`, `zendesk`), the module injects it. Otherwise it becomes a plain async `<script>` tag.
- **Consent gating applies to `script.*` rows only.** When `consentRequired` is true, each waits for the groups in its **OneTrust Consent Group** column (pipe-separated, for example `C0002|C0004`). An empty cell means `C0002`, `C0004` and `C0005` must all be granted.
- **`script.onetrust` is special:** it loads first, is awaited, and never waits for consent. It is only loaded when `consentRequired` is true.
- Gated scripts are not awaited, so a visitor who never consents cannot hold up the phase.

### `site-config.js`

Fetches `/configs/site-config.json?sheet=<tab>` once per tab and returns `{ key: value }`. A missing tab or row means that feature is off. The exception is **`consentRequired`** (eager tab): anything other than `true` or `false` is warned about and **treated as required**. A `<module>.consent.<purpose>` row takes its value from the OneTrust Consent Group column if that is filled in.

### `websdk.js` (Adobe Web SDK)

- **Eager:** validates `datastreamId`, `orgId`, `launchUrl`, `edgeDomain` and `personalizationTimeout`. A bad value logs one warning and the Web SDK is not loaded. Skipped if `window.alloy` already exists (for example Tags loaded it).
- **Consent:** the SDK starts `pending`, so events queue. Groups come from the `OptanonConsent` cookie, then from every `consent.update`. They are mapped to Adobe `collect`, `personalize`, `marketing` and `share` (defaults: C0002 for collect, C0004 for the rest). `applyConsent` skips an identical result, so Adobe is only called when something changed.
- **Target:** on only if the page's `Target` metadata is not `off`, `false` or `no`, **and** `personalize` is yes. Only then does `init()` hold the first section, up to `personalizationTimeout` (0 to 3000 ms).
- **Lazy (`websdkLazy`):** sends the Analytics page view and runs the data layer.
- **Delayed (`websdkDelayed`):** re-reads `websdk.*` from all three tabs and resends consent if it changed. When consent is required, it waits for `websdk.consent.launch` (default C0002) before loading Launch containers.

### `onetrust.js` and `consent-check.js` (consent management)

- `onetrust.js` loads the CMP stub from `script.onetrust` using `onetrust.domainScript`. It does nothing when `consentRequired` is false.
- OneTrust calls `OptanonWrapper` at init and on every change. That publishes `window.hlx.consent = { grantAll, activeGroups, consented }` and fires `consent.update`. It also sets Google Consent Mode for Fundraise Up cookies.
- **Withdrawing a group** clears that group's cookies and **reloads the page**, because loaded scripts cannot be unloaded.
- `consent-check.js` loads `consented.js` once any non-essential group (anything other than C0001) is granted. On `localhost` and `*.aem.page` / `*.hlx.page` only, `?consent=accept` or `?consent=decline` forces the state for testing.

### `hotjar.js` and `zendesk.js`

- **Hotjar:** the URL must match `https://static.hotjar.com/c/hotjar-<id>.js?sv=<n>`. It sets `window._hjSettings` and the `hj()` queue first (otherwise Hotjar throws `_hjSettings is not defined`), then injects the script. Skipped if Hotjar is already on the page.
- **Zendesk:** the URL must match `https://static.zdassets.com/ekr/snippet.js?key=<key>`. It injects the tag with `id="ze-snippet"` (override with `zendesk.snippetId`). Skipped if `window.zE` or that id already exists.
- Both run in the delayed tab. The loader has already waited for their consent group.

## Site-config reference

| Tab | Key | Purpose |
|---|---|---|
| eager | `consentRequired` | `true` / `false`. Anything else counts as required. |
| eager | `websdk.enabled` | Turns the Web SDK on. |
| eager | `websdk.datastreamId`, `websdk.orgId` | Required. `orgId` format is `<id>@AdobeOrg`. |
| eager | `websdk.edgeDomain` | Optional first-party CNAME. |
| eager | `websdk.personalizationTimeout` | 0 to 3000 ms, default 1000. |
| eager | `websdk.consent.collect` / `.personalize` / `.marketing` / `.share` | OneTrust groups mapped to each Adobe purpose. |
| lazy | `script.onetrust`, `onetrust.domainScript` | CMP stub URL and data-domain-script id. |
| delayed | `script.hotjar`, `script.zendesk`, `zendesk.snippetId` | Vendor scripts. Set the OneTrust Consent Group column on each row. |
| delayed (or any) | `websdk.launchUrl`, `websdk.consent.launch` | Tags container URL(s) (`assets.adobedtm.com` only, pipe-separated) and the groups they wait for. |

## Adding a vendor

1. Plain script: add a `script.<name>` row to the right tab and fill in its OneTrust Consent Group. No code needed.
2. Script that needs setup first: add `scripts/martech/<name>.js` (default export `(settings, ctx)`) and add `<name>` to `MODULES` in `loader.js`. Modules never import each other.

## Gotchas

- Put a setting in the tab of the phase that uses it. `websdk.*` rows needed at start must be in the **eager** tab. Rows missing there fall back to defaults.
- A `websdk.*` row in the delayed tab cannot affect Target, because Target is decided at page load.
