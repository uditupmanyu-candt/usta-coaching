/* eslint-disable */
/* global WebImporter */

/**
 * Block-variant samples for the landing pages: drafts/block-samples/<key>.
 * Each sample takes real sections from a landing page, emitted exactly as the landing importer
 * emits them (same blocks, options and section styles), under a short description of the
 * variant and its authoring contract. Pick the sample with a query on the source URL:
 *   https://www.ustacoaching.com/en/home/coach-mentorship.html?sample=cards-icons
 */
import cleanupTransformer from './transformers/coaching-usta-cleanup.js';
import landing, {
  emitSection, finalizeOutput, contentRoot, prepareSections, block, el, norm, TEMPLATE, markPhoneImages,
} from './import-landing-page-v1.js';

const CM = 'coach-mentorship';
const CC = 'coaching-community';
const CW = 'coaching-workshops';
const FEL = 'fellowship-in-coaching-and-leadership';
const CO = 'courses';
const CT = 'coachtennis';
const ECL = 'education-center-locations';
const MB = 'membership-benefits';
const AB = 'about';
const UN = 'unsubscribe';
const IS = 'usta-coaches-inclusion-summit';

const SAMPLES = {
  image: {
    page: CO,
    title: 'Image',
    intro: 'One image with an optional phone version (<code>image</code>; Spacer-style rows: <code>desktop</code> | the wide image, <code>mobile</code> | the phone image). It renders ONE picture: the desktop image from 768px, the mobile image below — each device downloads only its own image. Without a <code>mobile</code> row the single image shows at every width. Full column width, its own aspect ratio, square corners; alt text from the desktop image. Shown with the courses "Certification Pathway" infographic (wide graphic + tall phone graphic, as on the source).',
    phoneImages: true,
    noHeadings: true,
    examples: [{ anchor: 'SET YOUR PATHWAY', pick: 'Image' }],
  },
  'hero-content': {
    page: CM,
    title: 'Hero (Content)',
    intro: 'Full-bleed rounded hero: background photo behind a dark overlay, LEFT-aligned copy — a USTA Sans display H1, an H2 subheading, body paragraphs — then up to two CTAs: the first link is the lime button, the second the <strong>outlined</strong> button (black, white border). The two stack on phones/tablets and sit side by side from 1024. Authored as <code>hero (content)</code>: row 1 the image, row 2 the copy with each CTA link in its own paragraph.',
    examples: [{ anchor: 'USTA COACHING NETWORK' }],
  },
  'hero-content-title': {
    page: CC,
    title: 'Hero (Content, Title)',
    intro: 'The content hero with only a title and an intro line, no CTA (<code>hero (content, title)</code>): the intro is a USTA Sans line at line-height 1, 54px under the H1 on phones/tablets (36px from 1024), and the panel runs on 16px → 168px (1024) → 192px (1280) below it.',
    examples: [{ anchor: 'COMMUNITY' }],
  },
  'columns-text-image': {
    page: CM,
    title: 'Columns (text + image)',
    intro: 'Plain <code>columns</code> (no option): a text cell (heading + copy) beside an image cell. Text first on phones/tablets; side by side from 1024 (text 50% − 6px, image 50% + 6px), both vertically centred, image corners 20px. Heading → copy 66px.',
    examples: [{ anchor: 'Why Tennis Coach Mentorship Matters for Professional Development' }],
  },
  'columns-feature-unframed': {
    page: CC,
    title: 'Columns (Feature, Unframed)',
    intro: 'The <code>columns (feature)</code> row — an image beside a grey-bordered text card — without its dark rounded panel (<code>columns (feature, unframed)</code>). Cells in either order: the image may come first or second. Image first on phones, hidden on tablets (source), side by side from 1024 with the image vertically centred.',
    examples: [{ anchor: 'Serving All: Your Career in Tennis Grows Here' }],
  },
  'columns-photos': {
    page: CC,
    title: 'Columns (Photos)',
    intro: 'Two photos side by side at EVERY width (<code>columns (photos)</code>, one row, one image per cell), corners 20px, crop 5:4 on phones → 3:2 (768) → 2:1 (1280). Shown here with its section: the narrow heading section, the lead intro and the CTA after it.',
    examples: [{ anchor: 'USTA Coaching Network' }],
  },
  'columns-checklist': {
    page: CM,
    title: 'Columns (Checklist)',
    intro: 'Rows of side-by-side diamond-bullet items (<code>columns (checklist)</code>): one block row per visual row, one cell per item (a <strong>bold</strong> lead-in + copy). Two items per row at every width; the green diamond is added by CSS.',
    examples: [{ anchor: 'How the Program Works' }],
  },
  'columns-cta': {
    page: CM,
    title: 'Columns (CTA)',
    intro: 'Two mirrored call-to-action columns (<code>columns (cta)</code>, one row, two cells): each cell = a title heading, a line of copy and a button (<strong>bold</strong> link = lime, <em>italic</em> link = outlined). The first column is right-aligned, the second left-aligned; stacked on phones.',
    examples: [{ anchor: 'join the usta coaching network today' }],
  },
  'cards-media-stacked': {
    page: CM,
    title: 'Cards (Media, Stacked)',
    intro: 'Media cards with the image ON TOP at every width (<code>cards (media, stacked)</code>; one row per card: image cell + title/copy cell). 1-up on phones, 3-up from 768; image crop 287/230 (phones) → 3:2 (768–1279) → 2:1 (1280); title Graphik Semibold 28 → 32 (1280); copy 18/24. The plain <code>cards (media)</code> (home page) instead turns horizontal on tablets.',
    examples: [{ anchor: 'Benefits of the usta coaching network' }],
  },
  'cards-icons': {
    page: CM,
    title: 'Cards (Icons)',
    intro: 'Small-icon feature cards (<code>cards (icons)</code>; one row per card, one cell: icon paragraph, title heading, description). Dark #2a2a2a cards with 20px corners, 1-up on phones and 3-up from 768; the icon is 55px (phones) → 49px (768) → 28px (1280). Shown with its narrow heading section and the CTA + note after it.',
    examples: [{ anchor: 'Benefits of Becoming a USTA Tennis Coaching Mentor' }],
  },
  'cards-quote-testimonial': {
    page: CC,
    title: 'Cards (Quote, Testimonial)',
    intro: 'Testimonial cards (<code>cards (quote, testimonial)</code>; one row per card, one cell: quote, name, role). Borderless dark cards, 18px italic quote, a tall gap before a thin grey rule, bold name and white role. The plain <code>cards (quote)</code> is the outlined 16px version (Inclusion Summit).',
    examples: [{ anchor: 'WHAT OTHERS ARE SAYING' }],
  },
  'accordion-closed': {
    page: CM,
    title: 'Accordion (Closed)',
    intro: 'The default FAQ accordion with every item closed on load (<code>accordion (closed)</code>); the plain <code>accordion</code> opens the first item. One row per item: question cell, answer cell.',
    examples: [{ anchor: "FAQ'S" }],
  },
  'banner-spotlight': {
    page: CM,
    title: 'Banner (Spotlight)',
    intro: 'The closing contact band (<code>banner (spotlight)</code>; one row: a cell with the H2 heading + copy, a cell with the CTA link): a blue 32px-radius panel, centred USTA Sans display heading, Graphik 18/24 copy (links underlined) and a content-width lime button. <code>narrow</code> (see banner-spotlight-narrow) sets the copy on 10 of 12 columns.',
    examples: [{ anchor: 'Questions About the USTA Coaching Network?' }],
  },
  'banner-spotlight-narrow': {
    page: CC,
    title: 'Banner (Spotlight, Narrow)',
    intro: 'The spotlight banner with its copy on 10 of the 12 columns (<code>banner (spotlight, narrow)</code>), as on the coaching-community "Professional Career Consulting" band.',
    examples: [{ anchor: 'Professional Career Consulting' }],
  },
  'banner-stacked': {
    page: CC,
    title: 'Banner (Stacked)',
    intro: 'An outlined promo band (<code>banner (stacked)</code>; one row: a cell with the H2 heading + copy, a cell with the CTA link — the same authoring as the base banner): black panel, 1px white outline, 20px radius; the USTA Sans heading (28 → 32 → 40) STACKED over Graphik 18/24 copy in one column, and the lime 56px button (12px radius, label 16 → 18 → 24) alone in a right column — 3 of 12 columns at 768, 2 of 12 from 1024; under the copy on phones. The button fills its column but never squeezes its label.',
    examples: [{ anchor: 'Career Center is Live' }],
  },
  'columns-media-outlined': {
    page: CW,
    title: 'Columns (Media, Outlined)',
    intro: 'The <code>columns (media)</code> row with its card as the source\'s white-OUTLINED container (<code>columns (media, outlined)</code>; one row: a text cell (heading, copy, list) and an image cell, in either order): transparent card, 1px white border, 20px radius, white text; USTA Sans heading 32 / 40 (1024) / 56 (1280) centred, Graphik 16 / 18 copy, an 18/24 bullet list 42px below. Photo 20px radius: above the card on phones, 2:3 at 768, as tall as the card at 1024, 5:6 from 1280.',
    examples: [{ anchor: 'Tennis Coaching Workshops & Webinars' }],
  },
  toc: {
    page: CW,
    title: 'TOC (Tabs over sections)',
    intro: 'A tab set over whole page SECTIONS (<code>toc</code>; one row per tab: label | anchor). Each tab\'s content is its own section after the block, carrying Section Metadata <code>toc-anchor</code> = the anchor, so a tab can hold any blocks (here Columns (promo) rows). Clicking a tab shows only its section; deep links use the source\'s form <code>#tab=upcoming</code> / <code>#tab=recordedwebinars</code>; arrow keys switch tabs. Phones: tabs as wide as their label, 68px, inactive #2d2d2d; from 768: a #2d2d2d track, tabs share the width, 101px (106px at 1024); active lime.',
    examples: [{ anchor: 'ONLINE WEBINARS' }],
  },
  'cards-media-stacked-compact': {
    page: FEL,
    title: 'Cards (Media, Stacked, Compact)',
    intro: 'The landing media cards (<code>cards (media, stacked)</code>: one row per card — photo | title + copy) with the <code>compact</code> option: 1 card per row on phones, 3 from 768; each card is inset 8px (12px from 768) more than plain stacked cards; photos keep their own 3:2 shape (no crop); copy in the source\'s narrow text — Graphik Regular 16/19.2, −0.03em (14/16.8 at 768–1023); title Graphik Semibold 28 → 32 (1280).',
    examples: [{ anchor: 'On-court Coaching' }],
  },
  'banner-header': {
    page: FEL,
    title: 'Banner (Header)',
    intro: 'Section header band (no CTA): one row — heading | subtitle. Heading USTA Sans 32 → 40 (768), centred below 1024; subtitle Graphik Semibold 24/32; side by side on 8 + 4 of 12 columns from 1024. Shown in its default colours and with <strong>blue</strong> appended (the source uses the blue one above a <code>columns (events, dates)</code> list).',
    examples: [{
      anchor: 'IMPORTANT DATES',
      pick: 'Banner',
      pair: {
        base: 'Default: black panel with a 1px white outline and white text. Authored as <code>banner header</code>.',
        blue: 'Blue: append <strong>blue</strong> — blue panel, no outline, black text. Authored as <code>banner header blue</code>.',
      },
    }],
  },
  'columns-events-dates': {
    page: FEL,
    title: 'Columns (Events, Dates)',
    intro: 'The event list with the <code>dates</code> option (same authoring: one row per date — date | eyebrow, title; no chips): 1px white outlined rows, 26px apart, at the page container edge. Phones: date, eyebrow and title stacked; from 768 the date sits on 3 of 12 columns, centred, beside the eyebrow and title. Date Graphik Semibold 28 → 32 (1280); eyebrow Graphik Regular 18/24 bold; title Graphik Semibold 28 → 32 (768) → 40 (1024).',
    examples: [{ anchor: 'IMPORTANT DATES', pick: 'Columns' }],
  },
  'columns-quote-large': {
    page: FEL,
    title: 'Columns (Quote, Large)',
    intro: 'The quote row (<code>columns (quote)</code>: photo | quote glyph, quote, attribution) with the <code>large</code> option: the source\'s large quote, Graphik Semibold 28 → 32 (768) → 40 (1024), normal tracking; the card is as tall as its copy (attribution right below the quote) and the photo is top-aligned beside it; at 768–1023 the card stacks above the photo.',
    examples: [{ anchor: 'Fellowship Participant' }],
  },
  'text-style-lead-subhead': {
    page: CM,
    title: 'Text Style (Lead / Subhead)',
    intro: 'Intro lines under a section heading, set at their own size (plain paragraphs can\'t carry one): <code>text style (lead)</code> — Graphik Regular 16 → 18 (1024) → 24px (1280), line-height 1.2 (source <code>text--font-size--24px…</code>); <code>text style (subhead)</code> — 16 → 18px (1280), line-height 1.2 (source <code>text--font-size--18px-16px</code>). Add <code>center</code> to centre them. Shown with their headings only.',
    examples: [
      { anchor: 'Benefits of the usta coaching network', pick: 'Text Style' },
      { anchor: 'How the Program Works', pick: 'Text Style' },
    ],
  },
  'hero-content-wide': {
    page: CT,
    title: 'Hero (Content, Wide)',
    intro: 'The content hero with the <code>wide</code> option (same authoring as <code>hero (content)</code>: row 1 the image, row 2 the copy — H1, intro paragraph, one CTA link): the copy runs the full panel — 47px in on phones (title on 11 of 12 columns, intro on 10), 29px (768), 37px from 1024 — and the lime CTA is centred. Title USTA Sans 32 → 40 → 56 → 80; title → intro 108px (66 from 1024); intro Graphik 16 → 18 (1024) → 24px (1280); CTA 48 / 50 / 56px tall, label 14 → 16 → 18px, 280px minimum on phones. A long title word runs past its column instead of breaking (source).',
    examples: [{ anchor: 'JOIN THE USTA' }],
  },
  'banner-stats': {
    page: CT,
    title: 'Banner (Stats)',
    intro: 'A strip of headline figures (<code>banner (stats)</code>; one row, one cell per figure: the figure paragraph, then its label): a grey gradient panel (no outline, square corners) on the hero\'s width, 4-up from 1280 and stacked below; figure USTA Sans lime 28 → 32 (768) → 40px (1024), label USTA Sans 14/18; 24px between figure and label, 38px above and below. Every figure is centred over its label (the source sets the stacked figures in a narrow left column — standardised).',
    examples: [{ anchor: '16,700+' }],
  },
  'cards-icons-compact': {
    page: CT,
    title: 'Cards (Icons, Compact, Landscape)',
    intro: 'Icon cards with the <code>compact</code> option and photo tiles (<code>cards (icons, compact, landscape)</code>; one row per tile in reading order: a card row = icon paragraph, title, copy; a photo row = the image alone). Compact = the source\'s narrow-text card: #1e1e1e, icon 1/12 of the card, title Graphik Semibold 20px, copy Graphik 16/19.2 −0.03em (14/16.8 at 768–1023). <code>landscape</code> is the global image crop option (any block): the photos crop to 1.247 / 0.955 / 1.14 / 1.42. 1-up on phones, 3-up from 768; the cards in a row share its height.',
    examples: [{ anchor: 'EDUCATION' }],
  },
  'cards-pricing-packages': {
    page: CT,
    title: 'Cards (Pricing, Packages)',
    intro: 'The package cards option of pricing (<code>cards (pricing, packages)</code>; one row per tier — cell 1: an optional label paragraph ("Most popular"), the tier icon, the tier name heading, the price ("$49/yr": the part from "/" is the period), the tagline heading, the CTA link and the feature list; cell 2: the accent — <code>blue</code>, <code>lime</code> or <code>green</code>, empty = white). The accent colours the name, the CTA outline and the feature checks; a tier with a label is the highlighted navy card with a filled CTA. 1-up below 1024, 4-up from 1024; no tab UI.',
    examples: [{ anchor: 'BASELINE' }],
  },
  'hero-logo': {
    page: ECL,
    title: 'Hero (Logo)',
    intro: 'The default (centred) hero with the <code>logo</code> option (same authoring as <code>hero</code>: row 1 the background photo, row 2 the title (+ an optional CTA link) | the logo image): the Education Center logo shows at EVERY width — 143px directly above the title on phones, under the title from 768 at 1/6 of the panel width (2 of 12 columns). Without a CTA the panel runs on 78px under the title on phones (8 / 84 / 96px under the logo from 768). The plain <code>hero</code> shows its logo on phones only.',
    examples: [{ anchor: 'Elevate your' }],
  },
  'accordion-locations': {
    page: ECL,
    title: 'Accordion (Closed, Locations)',
    intro: 'The accordion with the <code>locations</code> option (with <code>closed</code>: every item starts closed): each item\'s body is a grid of location cards — per location, in the body cell: a paragraph with the photo, the copy (region + name, then the address lines, one blank line apart; inline pin icons are decorative) and an optional CTA link ("Website"). A new card starts at every photo. 1-up on phones, 2-up from 768; cards #262626 with a 1px #a0a0a0 outline, radius 20, photo ≈2.2:1 on top, the lime CTA half the copy width.',
    examples: [{ anchor: 'select a section to view locations' }],
  },
  'columns-media-outlined-lead': {
    page: MB,
    title: 'Columns (Media, Outlined, Lead)',
    intro: 'The outlined media card with the <code>lead</code> option — the source\'s intro-card preset (the copy on the 24px-16px lead text preset): copy Graphik 16 → 18 (1024) → 24px (1280), and at 1024–1279 the photo keeps its portrait crop with the card stretching to it (plain <code>outlined</code>: copy 16 → 18 @1280, photo as tall as the card at 1024). Same authoring as <code>columns (media, outlined)</code>; the importer sets <code>lead</code> from the copy\'s text preset.',
    examples: [{ anchor: 'Membership & Benefits' }],
  },
  'text-style-bar': {
    page: AB,
    title: 'Text Style (Bar)',
    intro: 'A group heading on a white bar (<code>text style (bar)</code> around the heading): white, radius 20, 8px padding, 8px (12px from 768) inside the grid column; Graphik Semibold 24/32 black, −0.03em, centred. Source: about "Executive Leadership" / "USTA Coaching Board Members".',
    examples: [{ anchor: 'Executive Leadership', pick: 'Text Style' }],
  },
  unsubscribe: {
    page: UN,
    title: 'Unsubscribe',
    intro: 'The email-lead unsubscribe page (<code>unsubscribe</code>; key | value rows, labels case-insensitive: <code>Unsubscribed title</code> / <code>subtitle</code> / <code>button</code> / <code>message</code>, <code>Subscribed title</code> / <code>subtitle</code> / <code>button</code> / <code>message</code>, <code>Error message</code>, <code>Service</code> = the leads API, https only). Opened from a subscription email with <code>?leadId=…&amp;origin=…</code> it unsubscribes the lead on load (POST <em>Service</em>/unsubscribe) and shows the <strong>Unsubscribed</strong> state (centred USTA Sans title, green panel with the subtitle and the button, the message below); the button resubscribes (PUT <em>Service</em>/resubscribe) and shows the <strong>Subscribed</strong> state, whose button unsubscribes again. Without a leadId, or when a request fails, only the <strong>Error message</strong> shows — as on this sample page. In the messages, <code>(leadId)</code> (text or link) is replaced by the leadId (e.g. the UPDATE MY INTERESTS link). Opening this page with a <code>leadId</code> calls the real service.',
    examples: [{ anchor: 'Something went wrong, please try again.', pick: 'Unsubscribe' }],
  },
  'columns-media-display': {
    page: AB,
    title: 'Columns (Media, Display, Portrait-2)',
    intro: 'The long-form title card (<code>columns (media, display)</code>, here with the <code>portrait-2</code> crop; same authoring as <code>columns (media)</code>: the card cell — an H1, optionally a paragraph — | the photo). The title is the source\'s USTA Sans display text component, centred, 32 → 40 (1024) → 64px (1280), line-height 1, on 7 of 12 columns on phones and 10 of 12 from 768 — or the whole card when the card holds only the title (equivalency application). The copy is Graphik 16 → 18 → 24px, line-height 1.2, −0.03em. White card, padding 12px 16px on phones (66px below), 12px from 768, 36px 12px from 1280; from 768 the title / copy sit at the card bottom; the row sits 8px (12px from 768) past the content edges. As the page\'s first section it sits 60 / 60 / 68 / 84px under the header (landing template). The landing importer sets <code>display</code> when the card title is on the source\'s USTA Sans face. Source: about "ABOUT USTA COACHING".',
    examples: [{ anchor: 'ABOUT USTA COACHING' }],
  },
  'hero-content-centered': {
    page: IS,
    title: 'Hero (Content, Title, Centered)',
    intro: 'The content hero as a short title band with the H1 <strong>centred</strong> (<code>hero (content, title, centered)</code> or <code>hero (content, centered)</code>; same authoring as <code>hero (content)</code>: row 1 the background photo, row 2 the H1). The title sits 20 / 24 / 100 / 120px from the panel\'s top and bottom (375 / 768 / 1024 / 1280) and 12px (16px from 768) in from the sides; USTA Sans 32 → 40 (1024) → 56px (1280), line-height 1, words never broken. The landing importer sets <code>centered</code> when the source title text component is centre-aligned (<code>cmp-text--alignment-center</code>). Source: Inclusion Summit "Coach Inclusion Summit" (option from PR #54).',
    examples: [{ anchor: 'Coach Inclusion Summit' }],
  },
  'video-split': {
    page: IS,
    title: 'Video (Split)',
    intro: 'The video with a text column beside it (<code>video (split)</code>): row 1 is the text column — any heading + paragraphs, kept as authored — instead of the centred title; then the optional video URL row and the consent message (the video URL can also be the "cookie preferences" link in it). The embed comes first: on top below 1024, the left half from 1024 with the copy in the right half. Like every Video, the consent message shows in a fixed 200px grey panel until the visitor accepts social-media cookies, then the player replaces it. The section has no gap below it (source container). Source: Inclusion Summit "Elevate Your Coaching" (option from PR #54).',
    examples: [{ anchor: 'Elevate Your Coaching' }],
  },
};

const hr = (document) => document.createElement('hr');
const blockName = (n) => (n.tagName === 'TABLE' ? norm(n.querySelector('tr')?.textContent || '') : '');

/* the sample builder, shared with import-sample-results-blocks.js (which brings the results
   pages' kinds and onLoad) */
export const sampleImporter = (SAMPLES, onLoad) => ({
  onLoad,

  transform: (payload) => {
    const { document, params } = payload;
    const url = params.originalURL;
    const key = new URL(url).searchParams.get('sample');
    const sample = SAMPLES[key];
    if (!sample) throw new Error(`unknown sample "${key}" (use ?sample=${Object.keys(SAMPLES).join('|')})`);
    if (!new URL(url).pathname.includes(sample.page)) throw new Error(`sample "${key}" comes from ${sample.page}`);
    const pagePath = new URL(url).pathname.replace(/\.html$/, '');

    const main = document.querySelector('main') || document.body;
    cleanupTransformer('beforeTransform', main, payload);
    // `phoneImages`: keep phone-only image copies as the Image block's mobile row
    if (sample.phoneImages) markPhoneImages(main);
    main.querySelectorAll('[class*="aem-GridColumn--default--hide"]').forEach((e) => e.remove());
    const { root, skip } = contentRoot(main);
    const sections = prepareSections(root, document, skip).filter((s) => !skip(s) && norm(s.textContent));
    const find = (anchor) => {
      const s = sections.find((x) => [...x.querySelectorAll('h1, h2, h3, p')].some((h) => norm(h.textContent).toLowerCase() === anchor.toLowerCase()));
      if (!s) throw new Error(`section "${anchor}" not found on ${url}`);
      return s;
    };

    const out = document.createElement('div');
    out.append(
      el(document, 'h1', sample.title),
      el(document, 'p', sample.intro),
      el(document, 'p', `<em>Source: <a href="${url.split('?')[0]}">${pagePath.split('/home/')[1]}</a> (EN + ES)</em>`),
      hr(document),
      block(document, 'Spacer', [['desktop', '40px'], ['mobile', '24px']]),
    );
    sample.examples.forEach(({ anchor, pick, pair }) => {
      emitSection(find(anchor), { document, pagePath }).forEach(({ nodes, styles, meta }) => {
        // `pick`: keep the headings (unless the sample says `noHeadings`) and the named block only
        const keepHeading = (n) => !sample.noHeadings && /^H[1-6]$/.test(n.tagName);
        const kept = pick ? nodes.filter((n) => keepHeading(n) || blockName(n).startsWith(pick)) : nodes;
        if (!kept.length) return;
        // `pair`: the block in its default colours, then with `blue` appended (each under its
        // own heading + note, as the other banner samples)
        const table = pair && kept.find((n) => n.tagName === 'TABLE');
        if (table) {
          const cell = table.querySelector('tr').firstElementChild;
          const opts = (cell.textContent.match(/\(([^)]*)\)/) || [, ''])[1].split(',').map((o) => o.trim()).filter((o) => o && o.toLowerCase() !== 'blue');
          const name = (extra) => `${cell.textContent.replace(/\s*\(.*$/, '')} (${[...opts, ...extra].join(', ')})`;
          const title = (extra) => name(extra).replace(/\b\w/g, (ch) => ch.toUpperCase());
          const variant = (extra) => { const t = table.cloneNode(true); t.querySelector('tr').firstElementChild.textContent = name(extra); return t; };
          out.append(hr(document), el(document, 'h2', title([])), el(document, 'p', pair.base), hr(document), variant([]),
            hr(document), block(document, 'Spacer', [['desktop', '60px'], ['mobile', '40px']]),
            hr(document), el(document, 'h2', title(['blue'])), el(document, 'p', pair.blue), hr(document), variant(['blue']));
          return;
        }
        const cells = { ...(styles.length ? { Style: styles.join(', ') } : {}), ...(meta || {}) };
        out.append(hr(document), ...kept, ...(Object.keys(cells).length ? [block(document, 'Section Metadata', cells)] : []));
      });
    });
    out.append(
      hr(document),
      block(document, 'Spacer', [['desktop', '80px'], ['mobile', '60px']]),
      hr(document),
      block(document, 'Metadata', { Title: `${sample.title} — Block Sample`, Template: TEMPLATE, Robots: 'noindex, nofollow' }),
    );
    finalizeOutput(out, document);
    cleanupTransformer('afterTransform', out, payload);
    WebImporter.rules.adjustImageUrls(out, url, params.originalURL);
    return [{ element: out, path: `/drafts/block-samples/${key}`, report: { template: 'block-sample', sample: key } }];
  },
});

export default sampleImporter(SAMPLES, landing.onLoad);
