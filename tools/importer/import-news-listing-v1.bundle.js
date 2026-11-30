/* eslint-disable */
var CustomImportScript = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // tools/importer/import-news-listing-v1.js
  var import_news_listing_v1_exports = {};
  __export(import_news_listing_v1_exports, {
    default: () => import_news_listing_v1_default
  });

  // tools/importer/parsers/feature-options.js
  function cropOptions(imgComp) {
    if (!imgComp) return [];
    const cls2 = imgComp.className || "";
    const opts = [];
    const crop = (cls2.match(/image--aspect-ration--((?:landscape|portrait)(?:-\d)?)(?=\s|$)/) || [])[1];
    if (crop) opts.push(crop);
    const pos = (cls2.match(/image--position--(center|bottom)(?=\s|$)/) || [])[1];
    if (crop && pos) opts.push(`image-${pos}`);
    return opts;
  }
  function featureOptions(imgComp) {
    if (!imgComp) return [];
    const span = ((imgComp.className || "").match(/aem-GridColumn--default--(\d+)/) || [])[1];
    return [...span && span !== "6" && span !== "12" ? [`media-${span}`] : [], ...cropOptions(imgComp)];
  }

  // tools/importer/transformers/coaching-usta-cleanup.js
  var TransformHook = {
    beforeTransform: "beforeTransform",
    afterTransform: "afterTransform"
  };
  function transform(hookName, element, payload) {
    if (hookName === TransformHook.beforeTransform) {
      WebImporter.DOMUtils.remove(element, [
        "#onetrust-consent-sdk",
        ".onetrust-pc-dark-filter",
        '[id^="onetrust-"]',
        '[class*="ot-sdk"]'
      ]);
      WebImporter.DOMUtils.remove(element, [
        ".phe-block",
        ".cmp-text__icon"
      ]);
      WebImporter.DOMUtils.remove(element, [
        ".aem-dynamictable",
        ".container--no-inner-gutter-paddings.container--inner-full-height--vertical-center"
      ]);
    }
    if (hookName === TransformHook.afterTransform) {
      WebImporter.DOMUtils.remove(element, [
        ".cmp-experiencefragment--header-xf",
        ".cmp-experiencefragment--footer-xf",
        ".cmp-experiencefragment--modals-xf",
        ".v-header"
      ]);
      WebImporter.DOMUtils.remove(element, [
        "iframe",
        "noscript",
        "link",
        "source"
      ]);
      element.querySelectorAll("*").forEach((el2) => {
        el2.removeAttribute("data-cmp-data-layer-name");
        el2.removeAttribute("data-cmp-link-accessibility-enabled");
        el2.removeAttribute("data-cmp-link-accessibility-text");
        [...el2.attributes].filter((attr) => attr.name.startsWith("data-cmp-")).forEach((attr) => el2.removeAttribute(attr.name));
      });
    }
  }

  // tools/importer/transformers/coaching-usta-page-corrections.js
  var CORRECTIONS = {
    // '<page URL: origin and path, no trailing slash, query or hash>': [(main, document) => { ... }],
    "https://www.ustacoaching.com/en/home/learning-pathway.html": [
      // The "Delivering Competition" course badge: the source SVG is 91 KB (DA preview rejects
      // SVGs over 40 KB) → its 2x PNG raster (svg-assets converter, 300×300, 27 KB), already in
      // content/media-da/en/home/learning-pathway/ (2026-11-29).
      (main) => main.querySelectorAll('img[src$="/delivering-competition.svg"]').forEach((img) => {
        img.setAttribute("src", "/media-da/en/home/learning-pathway/delivering-competition-683260c0.png");
      })
    ]
  };
  var FRAGMENT_CORRECTIONS = {
    // '<fragment document path, e.g. fragments/authors/jane-doe>': [(fragment, document) => { ... }],
  };
  var pageKey = (u) => {
    try {
      const { origin, pathname } = new URL(u);
      return `${origin}${pathname.replace(/\/$/, "")}`;
    } catch {
      return u;
    }
  };
  var fragmentKey = (p) => String(p).replace(/\\/g, "/").replace(/\.plain\.html$/, "").split("/").reduce((parts, part) => {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
    return parts;
  }, []).join("/");
  function applyCorrections(element, payload, pageCorrections, fragmentCorrections) {
    const { document: document2, params } = payload || {};
    if (!document2 || !params) return;
    if (element === document2.body) {
      if (!params.originalURL) return;
      (pageCorrections[pageKey(params.originalURL)] || []).forEach((fix) => fix(element, document2));
      return;
    }
    const fragment = (params.fragments || []).find((f) => f.element === element);
    if (!fragment || typeof fragment.path !== "string") return;
    (fragmentCorrections[fragmentKey(fragment.path)] || []).forEach((fix) => fix(element, document2));
  }
  function transform2(hookName, element, payload) {
    if (hookName !== "afterTransform") return;
    applyCorrections(element, payload, CORRECTIONS, FRAGMENT_CORRECTIONS);
  }

  // tools/importer/parsers/cards-pricing.js
  function parse(element, { document: document2 }) {
    const cards = [...element.querySelectorAll(".v-tiers-card")];
    const cells = [];
    cards.forEach((card) => {
      const content = card.querySelector(".v-tiers-card--content") || card;
      const cellContent = [];
      const titleEl = content.querySelector(".v-tiers-card__title");
      if (titleEl && titleEl.textContent.trim()) {
        const h = document2.createElement("h3");
        h.textContent = titleEl.textContent.trim();
        cellContent.push(h);
      }
      const subtitle = content.querySelector(".v-tiers-card__subtitle");
      if (subtitle) {
        [...subtitle.querySelectorAll("p")].forEach((p) => {
          if (p.textContent.trim()) cellContent.push(p);
        });
      }
      const priceEl = content.querySelector(".v-tiers-card__price");
      if (priceEl && priceEl.textContent.trim()) {
        const price = document2.createElement("p");
        price.className = "price";
        price.textContent = priceEl.textContent.trim();
        cellContent.push(price);
      }
      const featureList = content.querySelector(".v-tiers-card__description ul, .v-tiers-card__description ol");
      if (featureList) cellContent.push(featureList);
      const anchor = content.querySelector(".v-tiers-card__button-wrapper a[href]");
      const button = content.querySelector(".v-tiers-card__button-wrapper button, .coaching-primary-button");
      if (anchor) {
        cellContent.push(anchor);
      } else if (button && button.textContent.trim()) {
        const link2 = document2.createElement("a");
        link2.href = "#";
        link2.textContent = button.textContent.trim();
        cellContent.push(link2);
      }
      if (cellContent.length) cells.push([cellContent]);
    });
    if (!cells.length) {
      element.replaceWith(...element.childNodes);
      return;
    }
    const block2 = WebImporter.Blocks.createBlock(document2, { name: "cards-pricing", cells });
    element.replaceWith(block2);
  }

  // tools/importer/parsers/columns-cta.js
  function parse2(element, { document: document2 }) {
    const paras = [...element.querySelectorAll(".cmp-text p, p")].filter((p) => p.textContent.trim());
    const cta = element.querySelector("a[href]");
    if (!paras.length && !cta) {
      element.replaceWith(...element.childNodes);
      return;
    }
    const textParas = paras.filter((p) => !cta || !cta.contains(p));
    const textCell = [];
    if (textParas[0]) {
      const h = document2.createElement("h2");
      h.textContent = textParas[0].textContent.trim();
      textCell.push(h);
    }
    textParas.slice(1).forEach((p) => textCell.push(p));
    const actionCell = cta || "";
    const cells = [[textCell.length ? textCell : "", actionCell]];
    const block2 = WebImporter.Blocks.createBlock(document2, { name: "columns-cta", cells });
    element.replaceWith(block2);
  }

  // tools/importer/import-landing-page-v1.js
  var TEMPLATE = "landing-page";
  var BASE = "https://www.ustacoaching.com";
  var PAGE_THEMES = { "/home/courses": "course-catalog", "/home/news": "news-listing", "/home/news/search-results": "news-search", "/maintenance-page": "maintenance", "/home/about": "about", "/home/membership-benefits/coaching-membership-terms-and-conditions": "terms" };
  var themeOf = (pagePath) => PAGE_THEMES[pagePath.replace(/^\/(en|es)(?=\/)/, "")] || "";
  var IMAGE_PAIR_THEMES = ["course-catalog"];
  var el = (document2, tag, html) => {
    const e = document2.createElement(tag);
    if (html !== void 0) e.innerHTML = html;
    return e;
  };
  var BLANK = "[[blank-line]]";
  var norm = (s) => (s || "").replace(BLANK, "").replace(/\s+/g, " ").trim();
  var cls = (e, c) => !!e && !!e.classList && e.classList.contains(c);
  var block = (document2, name, cells) => WebImporter.Blocks.createBlock(document2, { name, cells });
  function pathOf(url) {
    const u = new URL(url);
    return u.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/index";
  }
  var hasLeadForm = (document2) => !!document2.body?.hasAttribute("data-lead-form") || !!document2.querySelector(".aem-leads, v-leads, .v-leads");
  function metadata(document2, theme, leadForm = true) {
    const meta = (sel) => document2.querySelector(sel)?.getAttribute("content") || "";
    const cells = { Title: document2.title, Description: meta('meta[name="description"]'), Template: TEMPLATE, Theme: theme, "Subscribe Form": leadForm ? "" : "false" };
    const og = meta('meta[property="og:image"]');
    if (og) {
      const img = el(document2, "img");
      img.src = og;
      cells.Image = img;
    }
    Object.keys(cells).forEach((k) => {
      if (!cells[k]) delete cells[k];
    });
    return block(document2, "Metadata", cells);
  }
  function contentRoot(main) {
    const skip = (e) => /experiencefragment/.test(e.className || "") && !e.querySelector(".v-tiers") || /aem-header|aem-hidden-component|aem-quiz|aem-wizard|safe-play|footer/.test(e.className || "");
    let root = main.querySelector(".aem-Grid");
    for (let guard = 0; guard < 12 && root; guard += 1) {
      const kids = [...root.children].filter((k) => !skip(k) && Number(k.getAttribute("data-h") || 0) > 0);
      const total = kids.reduce((s, k) => s + Number(k.getAttribute("data-h") || 0), 0);
      const big = kids.find((k) => Number(k.getAttribute("data-h") || 0) >= 0.85 * total);
      if (kids.length > 2 && !big) break;
      if (big && kids.some((k) => k !== big && (norm(k.textContent) || k.querySelector("img")))) break;
      const next = big && big.querySelector(".aem-Grid");
      if (!next) break;
      root = next;
    }
    return { root, skip };
  }
  function components(container) {
    const out = [];
    const walk = (e) => [...e.children].forEach((k) => {
      if (cls(k, "aem-Grid") || cls(k, "cmp-container") || k.tagName === "DIV" && !k.className) {
        walk(k);
        return;
      }
      if (/aem-GridColumn/.test(k.className || "") || /^(text|image|button|container|separator|accordion|embed|iframetext|tags)\b/.test(k.className || "")) out.push(k);
    });
    walk(container);
    return out;
  }
  function comps(section) {
    let list = components(section);
    for (let guard = 0; guard < 6 && list.length === 1 && (list[0].className || "").split(" ")[0] === "container"; guard += 1) list = components(list[0]);
    return list;
  }
  function deep(container) {
    const out = [];
    components(container).forEach((c) => {
      if ((c.className || "").split(" ")[0] === "container") out.push(...deep(c));
      else out.push(c);
    });
    return out;
  }
  var kind = (c) => (c.className || "").split(" ")[0];
  var isText = (c) => kind(c) === "text";
  var isImage = (c) => kind(c) === "image";
  var isButton = (c) => kind(c) === "button";
  var isContainer = (c) => kind(c) === "container";
  var fontSize = (c) => {
    const m = (c.className || "").match(/text--font-size--(\d+)px/);
    return m ? Number(m[1]) : 0;
  };
  var isUstaSans = (c) => /text--font-family--usta-sans/.test(c.className || "");
  function textEls(c, document2, { headingLevel, plain, titleIntro } = {}) {
    const cmp = c.querySelector(".cmp-text") || c;
    const out = [];
    const size = fontSize(c);
    const rows = cmp.querySelectorAll(":scope > .cmp-text__image-and-paragraph");
    if (rows.length) {
      rows.forEach((r) => {
        const copy = r.querySelector(":scope > div:not(.cmp-text__image-wrapper)") || r;
        [...copy.children].forEach((k) => {
          if (norm(k.textContent)) out.push(k);
        });
      });
      return out;
    }
    const isLimeRun = (sp) => /207,\s*255,\s*[58]\b|#cfff0[58]/i.test(sp.getAttribute("style"));
    const statement = !headingLevel && !isUstaSans(c) && [...cmp.querySelectorAll("span[style]")].some(isLimeRun) && [...cmp.querySelectorAll(":scope > p")].every((q) => !norm(q.textContent) || norm(q.textContent) === norm([...q.querySelectorAll(":scope > b, :scope > strong")].map((x) => x.textContent).join("")));
    if (statement) c.setAttribute("data-statement", "");
    cmp.querySelectorAll("span[style]").forEach((sp) => {
      if (isLimeRun(sp)) {
        const em = el(document2, "em");
        em.append(...sp.childNodes);
        sp.replaceWith(em);
      } else if (statement && /3,\s*115,\s*243\b|#0373f3/i.test(sp.getAttribute("style"))) {
        const u = el(document2, "u");
        u.append(...sp.childNodes);
        sp.replaceWith(u);
      }
    });
    let prevP = null;
    let prevH = null;
    let prevPH = null;
    const keepBlanks = !plain && !headingLevel;
    let pending = 0;
    let started = false;
    const flushBlanks = (next) => {
      if (keepBlanks && pending) {
        const last = out[out.length - 1];
        const implicit = started && next === "P" && last && last.tagName === "P" && !last.hasAttribute("data-blank") ? 1 : 0;
        for (let i = implicit; i < pending; i += 1) {
          const b = el(document2, "p");
          b.textContent = "\u200B";
          b.setAttribute("data-blank", "");
          out.push(b);
        }
      }
      pending = 0;
      started = true;
    };
    [...cmp.children].forEach((child) => {
      let k = child;
      if (cls(k, "cmp-text__icon")) return;
      if (!norm(k.textContent) && !k.querySelector("img")) {
        if (k.tagName === "P" && !k.hasAttribute("data-collapsed")) pending += 1;
        prevP = null;
        prevH = null;
        prevPH = null;
        return;
      }
      if (k.tagName !== "P") prevPH = null;
      if (/^H[1-6]$/.test(k.tagName) && prevH && prevH.tagName === k.tagName && !pending) {
        prevH.append(el(document2, "br"), ...k.childNodes);
        return;
      }
      if (/^H[34]$/.test(k.tagName) && (headingLevel === 2 || !headingLevel && isUstaSans(c) && size >= 40)) {
        const h2 = el(document2, "h2");
        h2.append(...k.childNodes);
        k.replaceWith(h2);
        k = h2;
      }
      prevH = /^H[1-6]$/.test(k.tagName) ? k : null;
      if (k.tagName === "P" && !statement && (headingLevel || size >= 32 || isUstaSans(c) && !size)) {
        const lvl = headingLevel || (size >= 40 || isUstaSans(c) ? 2 : 3);
        if (prevPH && prevPH.tagName === `H${lvl}`) {
          prevPH.append(el(document2, "br"), ...k.childNodes);
          return;
        }
        const h = el(document2, `h${lvl}`);
        h.append(...k.childNodes);
        flushBlanks("H");
        out.push(h);
        prevPH = h;
        prevP = null;
        return;
      }
      if (k.tagName === "P" && prevP) {
        prevP.append(el(document2, "br"), ...k.childNodes);
        return;
      }
      flushBlanks(k.tagName);
      out.push(k);
      prevP = k.tagName === "P" ? k : null;
    });
    if (started) flushBlanks("END");
    out.forEach((k) => k.removeAttribute && k.removeAttribute("data-blank"));
    const style = { 24: "lead", 18: "subhead" }[size];
    if (style && !plain && !isUstaSans(c) && !headingLevel && out.length && out.every((k) => k.tagName === "P")) {
      const opts = [style, .../cmp-text--alignment-center/.test(c.className) ? ["center"] : []];
      if (/text--font-family--graphic-semibold/.test(c.className)) {
        const allBold = (k) => k.children.length === 1 && k.firstElementChild.matches("strong, b") && norm(k.firstElementChild.textContent) === norm(k.textContent);
        out.forEach((k) => {
          if (!k.textContent.replace(/\u200b/g, "").trim() || allBold(k)) return;
          const b = el(document2, "strong");
          b.append(...k.childNodes);
          k.append(b);
        });
      }
      return [block(document2, `Text Style (${opts.join(", ")})`, [[out]])];
    }
    return out;
  }
  function imageEl(c, document2) {
    const img = c.querySelector("img");
    if (!img) return null;
    const out = el(document2, "img");
    out.src = img.getAttribute("src") || img.getAttribute("data-src") || "";
    out.alt = img.getAttribute("alt") || "";
    return out;
  }
  function buttonEl(c, document2, pagePath) {
    const a = c.querySelector("a, button");
    if (!a) return null;
    const label = norm(a.textContent);
    if (!label) return null;
    const link2 = el(document2, "a");
    const action = (c.querySelector("[data-button-action]") || a).getAttribute("data-button-action") || "";
    const href = a.getAttribute("href");
    link2.href = /^(wizard|quiz)/.test(action) && (!href || href === "#") ? "/en/home/membership-benefits" : href || pagePath;
    link2.textContent = label;
    const p = el(document2, "p");
    const wrap = el(document2, c.getAttribute("data-btn") === "outline" ? "em" : "strong");
    wrap.append(link2);
    p.append(wrap);
    return p;
  }
  function defaultContent(container, document2, pagePath) {
    const out = [];
    components(container).forEach((c) => {
      if (isText(c)) out.push(...textEls(c, document2));
      else if (isImage(c)) {
        const i = imageEl(c, document2);
        if (i) {
          const phone = c.getAttribute("data-phone-image");
          if (phone) {
            const m = el(document2, "img");
            m.src = phone;
            m.alt = c.getAttribute("data-phone-alt") || i.alt;
            out.push(block(document2, "Image", [["desktop", i], ["mobile", m]]));
          } else {
            const p = el(document2, "p");
            p.append(i);
            out.push(p);
          }
        }
      } else if (isButton(c)) {
        const b = buttonEl(c, document2, pagePath);
        if (b) out.push(b);
      } else if (isContainer(c)) out.push(...defaultContent(c, document2, pagePath));
    });
    return out;
  }
  function listFrom(comps2, document2) {
    const ul = el(document2, "ul");
    comps2.forEach((c) => {
      const li = el(document2, "li");
      textEls(c, document2).forEach((k) => {
        if (k.tagName === "P") li.append(...k.childNodes);
        else li.append(k);
      });
      if (norm(li.textContent)) ul.append(li);
    });
    return ul;
  }
  var isListRow = (c) => isText(c) && !!c.querySelector(".cmp-text__image-and-paragraph");
  var isBgPanel = (s) => {
    const c = s.querySelector(".cmp-container");
    return !!c && c.hasAttribute("data-desktop-background-image");
  };
  var hasCentredTitle = (s) => deep(s).some((c) => isText(c) && isUstaSans(c) && cls(c, "cmp-text--alignment-center") && norm(c.textContent));
  var isDefaultHero = (s) => isBgPanel(s) && hasCentredTitle(s) && deep(s).some((c) => isButton(c) || isImage(c));
  var isCourseCard = (c) => isContainer(c) && /container--border--white/.test(c.className) && !!c.querySelector(".cmp-container[data-desktop-background-image]") && deep(c).some((t) => isText(t) && norm(t.textContent));
  var isPersonCard = (c) => kind(c) === "aem-person-card" && !!c.querySelector(".v-person-card");
  var isPhotoTile = (k) => isImage(k) || isContainer(k) && !!k.querySelector(".cmp-container[data-desktop-background-image]") && !deep(k).some((t) => isText(t) && norm(t.textContent));
  var isBoardRow = (c) => isContainer(c) && components(c).some(isPhotoTile) && components(c).some((k) => isContainer(k) && /container--border--white/.test(k.className) && deep(k).some((t) => isText(t) && norm(t.textContent)));
  var isLinkedLogo = (c) => isImage(c) && !!c.querySelector("a.cmp-image__link img");
  var isContactCard = (c) => isContainer(c) && c.getAttribute("data-bg-color") === "rgb(255, 255, 255)" && deep(c).some((t) => isText(t) && !!t.querySelector("h1, h2, h3, h4")) && deep(c).some(isButton);
  var allContainers = (s) => {
    const out = [];
    const walk = (e) => components(e).forEach((c) => {
      if (isContainer(c)) {
        out.push(c);
        walk(c);
      }
    });
    walk(s);
    return out;
  };
  var quoteCards = (s) => {
    const full = [...s.querySelectorAll(".container--inner-full-height")].filter((c) => c.querySelector("i, em"));
    if (full.length >= 2) return full;
    return [...s.querySelectorAll(".container--border--gray")].filter((c) => c.querySelector("i, em") && !c.querySelector(".container--border--gray"));
  };
  var FORMSTACK_SHEETS = {
    flag_coach_profile: "/forms/flag-form.json",
    // learning-pathway/usta-coaching-equivalency-application (the two tabs of Tabs (application))
    usta_coaching_education_equivalency_application: "/forms/education-equivalency.json",
    usta_coaching_industry_experience_application: "/forms/industry-experience.json"
  };
  var formstackSheet = (c) => {
    const f = c.querySelector('.cmp-embed .formstack iframe[src*="formstack.com/forms/"]');
    return f ? FORMSTACK_SHEETS[(f.getAttribute("src").match(/\/forms\/([\w-]+)/) || [])[1]] || null : null;
  };
  var isPackageTier = (c) => isContainer(c) && /container--border--white/.test(c.className) && components(c).some((t) => isText(t) && fontSize(t) === 56) && components(c).some(isButton);
  var PACKAGE_ACCENTS = { "#0373F3": "blue", "#CFFF05": "lime", "#A4EE90": "green" };
  var isStat = (c) => isContainer(c) && components(c).filter((t) => isText(t) && norm(t.textContent)).length === 2 && isUstaSans(components(c).find(isText)) && !components(c).some((t) => isImage(t) || isButton(t));
  var isLooseRunBefore = (s) => {
    const p = s.previousElementSibling;
    return !!p && p.hasAttribute("data-loose-text") && !p.hasAttribute("data-heading-only");
  };
  var isTopicCard = (c) => {
    const k = components(c).filter((x) => kind(x) !== "separator");
    return k.length >= 2 && k.every(isText);
  };
  function reparse(node, parse3, name, document2) {
    const holder = el(document2, "div");
    holder.append(node);
    parse3(node, { document: document2 });
    const table = holder.querySelector("table");
    if (table) table.rows[0].cells[0].textContent = name;
    return [...holder.childNodes];
  }
  function textP(document2, source) {
    const p = el(document2, "p");
    p.innerHTML = source.innerHTML.replace(/<(\/?)b>/g, "<$1strong>");
    return p;
  }
  var para = (document2, text2) => {
    const p = el(document2, "p");
    p.textContent = text2;
    return p;
  };
  var slugOf = (t) => norm(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  var COURSES_URL = "/en/home/courses";
  var imgOf = (document2, src) => {
    if (!src) return null;
    const img = el(document2, "img");
    img.src = src.currentSrc || src.getAttribute("src") || src.getAttribute("data-src") || "";
    img.alt = src.getAttribute("alt") || "";
    return img;
  };
  var pWrap = (document2, node) => {
    const p = el(document2, "p");
    p.append(node);
    return p;
  };
  var parasOf = (document2, root) => (root ? [...root.querySelectorAll("p")] : []).filter((p) => norm(p.textContent)).map((p) => {
    const q = el(document2, "p");
    q.innerHTML = p.innerHTML.replace(/&nbsp;/g, " ");
    q.querySelectorAll("u").forEach((u) => u.replaceWith(...u.childNodes));
    return q;
  });
  function courseRow(c, document2, fmt) {
    const t = (sel) => norm((c.querySelector(sel) || {}).textContent);
    const count = t(".v-course__eyebrow");
    const title = t(".v-course__name");
    const badge = imgOf(document2, c.querySelector(".v-course__badge img"));
    const desc = parasOf(document2, c.querySelector(".v-course__additional-content .v-course__description") || c.querySelector(".v-course__description"));
    const mods = [...c.querySelectorAll(".v-course__module-text")].map((m) => norm(m.textContent)).filter(Boolean);
    const list = el(document2, fmt === "pathway" ? "ul" : "ol");
    mods.forEach((m) => {
      const li = el(document2, "li");
      li.textContent = m;
      list.append(li);
    });
    const tail = mods.length ? [list] : [];
    if (fmt === "pathway") {
      const h3 = el(document2, "h3");
      h3.textContent = title;
      return [[badge || ""], [...count ? [para(document2, count)] : [], h3, ...desc, ...tail]];
    }
    return [[para(document2, count ? `${title} \u2014 ${count}` : title)], [...badge ? [pWrap(document2, badge)] : [], ...desc, ...tail]];
  }
  function footerRow(scope, document2) {
    const btn = [...scope.querySelectorAll(".v-course-list button, .v-course-list a")].find((b) => /^View /i.test(norm(b.textContent)));
    if (!btn) return null;
    const a = el(document2, "a");
    a.href = btn.getAttribute("href") || COURSES_URL;
    a.textContent = norm(btn.textContent);
    return [[a]];
  }
  function certificationBlock(acc, document2) {
    const grid = [...acc.querySelectorAll(".aem-course-list")].some((l) => !/courses--full-width/.test(l.className));
    const fmt = grid ? "pathway" : "timeline";
    const logo = imgOf(document2, acc.querySelector(".v-classification-accordion-content__image img"));
    const intro = parasOf(document2, acc.querySelector(".v-classification-accordion-content__description"));
    const meta = [...acc.querySelectorAll(".v-classification-accordion-content__info .text")].map((t) => parasOf(document2, t)).filter((ps) => ps.length);
    const rows = [];
    if (fmt === "pathway") {
      rows.push([[logo || ""], intro]);
      if (meta.length) rows.push(meta.map((ps) => ps));
    } else {
      const head = [...logo ? [pWrap(document2, logo)] : [], ...intro];
      meta.forEach(([label, ...values]) => {
        const h4 = el(document2, "h4");
        h4.innerHTML = label.innerHTML;
        head.push(h4, ...values);
      });
      rows.push([head]);
    }
    const area = acc.querySelector(".v-classification-accordion__modules") || acc;
    [...area.querySelectorAll(".text, .aem-course-list")].filter((n) => !n.closest(".v-course")).forEach((n) => {
      if (n.classList.contains("aem-course-list")) n.querySelectorAll(".v-course").forEach((c) => rows.push(courseRow(c, document2, fmt)));
      else if (fmt === "pathway" && norm(n.textContent)) rows.push([parasOf(document2, n)]);
    });
    const foot = footerRow(acc, document2);
    if (foot) rows.push(foot);
    return block(document2, `Accordion (${fmt})`, rows);
  }
  var isPromoCard = (c) => isContainer(c) && /container--border--white/.test(c.className) && deep(c).some(isButton) && deep(c).filter(isText).length >= 2 && !deep(c).some(isImage);
  function promoBlock(cards, document2, pagePath) {
    const rows = cards.map((card) => {
      const d = deep(card);
      const cell = [];
      d.filter(isText).forEach((t, i) => {
        cell.push(...textEls(t, document2, { plain: true }));
        const btn = i === 0 && d.find(isButton);
        if (btn) {
          const b = buttonEl(btn, document2, pagePath);
          if (b) {
            const p = el(document2, "p");
            p.append(b.querySelector("a"));
            cell.push(p);
          }
        }
      });
      return [cell];
    });
    return block(document2, "Columns (promo)", rows);
  }
  function eventsBlock(list, viewMore, document2, pagePath) {
    const rows = [...list.querySelectorAll(".v-event")].map((ev) => {
      const t = (sel) => norm((ev.querySelector(sel) || {}).textContent);
      const ul = el(document2, "ul");
      ev.querySelectorAll(".v-event__chip").forEach((chip) => {
        const li = el(document2, "li");
        li.textContent = norm(chip.textContent);
        ul.append(li);
      });
      return [[para(document2, t(".v-event__date"))], [para(document2, t(".v-event__delivery-method")), para(document2, t(".v-event__location")), para(document2, t(".v-event__title"))], [ul]];
    });
    if (viewMore) {
      const b = buttonEl(viewMore, document2, pagePath);
      if (b) rows.push([b.querySelector("a")]);
    }
    return block(document2, "Columns (events)", rows);
  }
  function emitTabs(s, { document: document2, pagePath }) {
    const tabsEl = s.querySelector(".cmp-tabs");
    const host = tabsEl.closest(".core-tabs") || tabsEl;
    const others = comps(s).filter((c) => c !== host && !host.contains(c) && !c.contains(host) && kind(c) !== "separator");
    const lead = others.filter((c) => c.compareDocumentPosition(host) & 4);
    const trail = others.filter((c) => !lead.includes(c));
    const toNodes = (list) => {
      const nodes = [];
      list.forEach((c) => {
        if (isText(c)) nodes.push(...textEls(c, document2));
        else if (isButton(c)) {
          const b = buttonEl(c, document2, pagePath);
          if (b) nodes.push(b);
        }
      });
      return nodes;
    };
    const leadNodes = toNodes(lead);
    const labels = [...tabsEl.querySelectorAll(".cmp-tabs__tab")].map((t) => norm(t.textContent));
    const centred = lead.some((c) => isText(c) && cls(c, "cmp-text--alignment-center"));
    const panels = [...tabsEl.querySelectorAll(".cmp-tabs__tabpanel")];
    if (panels.length && panels.every((p) => formstackSheet(p) && !norm(p.textContent))) {
      const rows = panels.map((p, i) => {
        const a = el(document2, "a");
        a.href = formstackSheet(p);
        a.textContent = formstackSheet(p);
        return [labels[i] || `Application ${i + 1}`, a];
      });
      const res = [{ name: "tabs-application", nodes: [...leadNodes, block(document2, "Tabs (application)", rows)], styles: centred ? ["center"] : [] }];
      if (trail.length) res.push({ name: "default", nodes: toNodes(trail), styles: trail.some((c) => isText(c) && cls(c, "cmp-text--alignment-center")) ? ["center"] : [] });
      return res;
    }
    const out = [{ name: "toc", nodes: [...leadNodes, block(document2, "Toc", labels.map((l) => [l, slugOf(l)]))], styles: centred ? ["center"] : [] }];
    [...tabsEl.querySelectorAll(".cmp-tabs__tabpanel")].forEach((panel, i) => {
      const list = comps(panel);
      const cards = list.filter(isPromoCard);
      const nodes = [];
      if (cards.length) {
        list.filter((c) => !cards.includes(c) && isText(c)).forEach((c) => nodes.push(...textEls(c, document2)));
        nodes.push(promoBlock(cards, document2, pagePath));
      } else nodes.push(...defaultContent(panel, document2, pagePath));
      const firstText = deep(panel).find((c) => isText(c) && norm(c.textContent));
      out.push({ name: "toc-panel", nodes, styles: firstText && cls(firstText, "cmp-text--alignment-center") ? ["center"] : [], meta: { "toc-anchor": slugOf(labels[i] || `tab-${i + 1}`) } });
    });
    if (trail.length) {
      const centredTrail = trail.some((c) => isText(c) && cls(c, "cmp-text--alignment-center"));
      out.push({ name: "default", nodes: toNodes(trail), styles: centredTrail ? ["center"] : [] });
    }
    return out;
  }
  var heading80 = (s, pagePath) => {
    if (themeOf(pagePath)) return false;
    const t = comps(s).filter((c) => isText(c) && norm(c.textContent));
    const i = t.findIndex((c) => !!c.querySelector("h1") && fontSize(c) === 80);
    return i >= 0 && !!t[i + 1] && !t[i + 1].querySelector("h1, h2, h3") && centredSpan(t[i + 1]) > 0;
  };
  function centredSpan(c) {
    const n = Number(((c.className || "").match(/aem-GridColumn--default--(\d+)\b/) || [])[1]);
    const off = Number(((c.className || "").match(/aem-GridColumn--offset--default--(\d+)\b/) || [])[1]);
    return n >= 1 && n < 12 && off * 2 + n === 12 ? n : 0;
  }
  function emitSection(s, { document: document2, pagePath }) {
    const out = [];
    const lead = [];
    if (heading80(s, pagePath)) {
      const t = comps(s).filter((c) => isText(c) && norm(c.textContent));
      const i = t.findIndex((c) => !!c.querySelector("h1") && fontSize(c) === 80);
      const [title, intro] = [t[i], t[i + 1]];
      const titleNodes = textEls(title, document2);
      title.remove();
      const introNodes = textEls(intro, document2, { titleIntro: true });
      intro.remove();
      out.push({ name: "heading", nodes: titleNodes, styles: ["center", "narrow-12", "heading-80"] });
      out.push({ name: "heading", nodes: introNodes, styles: ["center", `narrow-${centredSpan(intro)}`] });
    }
    let wrap = s;
    let padded = null;
    for (let guard = 0; guard < 6 && wrap; guard += 1) {
      if (/container--padding--/.test(wrap.className || "")) {
        padded = wrap;
        break;
      }
      const list = components(wrap);
      wrap = list.length === 1 && isContainer(list[0]) ? list[0] : null;
    }
    const framed = !!padded && /\bcontainer--padding--small\b/.test(padded.className) && /\bcontainer--border--white\b/.test(padded.className) && /container--border-radius--/.test(padded.className);
    const insetPx = Number((padded && padded.className.match(/\bcontainer--padding--\d+px-(\d+)px\b/) || [])[1] || 0);
    const inset = insetPx >= 1 && insetPx <= 64 ? [`inset-${insetPx}`] : [];
    const texts = comps(s).filter((c) => isText(c) && norm(c.textContent));
    const centredLead = (c) => {
      if (centredSpan(c)) return true;
      const next = texts[texts.indexOf(c) + 1];
      return cls(c, "cmp-text--alignment-center") && isUstaSans(c) && !!next && !cls(next, "cmp-text--alignment-center");
    };
    if (!framed && !(isBgPanel(s) && deep(s).some(isButton)) && !isDefaultHero(s)) {
      for (const c of comps(s)) {
        if (!lead.length && kind(c) === "separator") continue;
        if (isText(c) && centredLead(c)) lead.push(c);
        else break;
      }
    }
    const rest = comps(s).filter((c) => !lead.includes(c) && kind(c) !== "separator");
    const headingOnly = lead.length && !rest.length && s.hasAttribute("data-loose-text") && !!s.nextElementSibling && isContainer(s.nextElementSibling);
    if (headingOnly) s.setAttribute("data-heading-only", "");
    if (lead.length && (rest.length || headingOnly)) {
      const n = centredSpan(lead[0]) || 12;
      const nodes2 = [];
      lead.forEach((c) => {
        nodes2.push(...textEls(c, document2));
        c.remove();
      });
      const styles2 = [...cls(lead[0], "cmp-text--alignment-center") ? ["center"] : [], `narrow-${n}`, ...fontSize(lead[0]) === 64 ? ["heading-64"] : [], ...inset];
      out.push({ name: "heading", nodes: nodes2, styles: styles2 });
    }
    if (s.querySelector(".cmp-tabs")) {
      const tabParts = emitTabs(s, { document: document2, pagePath });
      if (framed && tabParts.length === 1) return [{ ...tabParts[0], styles: ["bordered", ...inset] }];
      return [...out, ...tabParts.map((p) => ({ ...p, styles: [...p.styles, ...inset] }))];
    }
    const k = KINDS.find((kd) => {
      try {
        return kd.match(s);
      } catch (e) {
        return false;
      }
    });
    const deepTexts = deep(s).filter((c) => isText(c) && norm(c.textContent));
    const firstText = deepTexts.find((c) => !(isUstaSans(c) && !cls(c, "cmp-text--alignment-center"))) || deepTexts[0];
    const ownLeft = s.hasAttribute("data-loose-run") && !!firstText && /^(left|start)$/.test(firstText.getAttribute("data-align") || "");
    const framedCopy = framed && deepTexts.find((c) => !isUstaSans(c));
    const centred = framed ? !!framedCopy && cls(framedCopy, "cmp-text--alignment-center") : !!firstText && cls(firstText, "cmp-text--alignment-center") || !ownLeft && out.length && out[0].styles.includes("center") && !out[0].styles.includes("narrow-12");
    const firstCopy = comps(s).find((c) => isText(c) && norm(c.textContent));
    const nodes = k ? k.emit(s, { document: document2, pagePath }) : defaultContent(s, document2, pagePath);
    const styles = [];
    if (centred && !(k && /^(hero|banner|video)/.test(k.name))) styles.push("center");
    if (k && typeof k.styles === "function") styles.push(...k.styles(s));
    const leadText = comps(s).find((c) => isText(c) && norm(c.textContent));
    if (!out.length && leadText && isUstaSans(leadText) && fontSize(leadText) === 64 && !(k && /^(hero|banner)/.test(k.name))) styles.push("heading-64");
    if (!out.length && !themeOf(pagePath) && firstCopy && isUstaSans(firstCopy) && fontSize(firstCopy) === 80 && !(k && /^(hero|banner)/.test(k.name))) styles.push("heading-80");
    styles.push(...inset);
    const statement = deep(s).find((c) => c.hasAttribute("data-statement") && fontSize(c) === 32);
    if (statement) {
      styles.push("statement-32");
      const span = [statement, statement.parentElement && statement.parentElement.closest(".aem-GridColumn")].filter(Boolean).map((e) => e.className).join(" ");
      if (/aem-GridColumn--default--10\b/.test(span) && /aem-GridColumn--offset--default--1\b/.test(span) && !/aem-GridColumn--desktop-small--(?!12\b)\d+/.test(span)) styles.push("narrow");
    }
    const m36 = (e) => !!e && (e.hasAttribute("data-margin-36") || /container--top-margin--36\b/.test(e.className || "") && !/container--border-radius--/.test(e.className) && !e.getAttribute("data-bg"));
    if (m36(s) || m36(padded) || [...s.children].some((c) => c.hasAttribute("data-margin-36"))) {
      styles.push("spacing-36");
      if (out.length && out[0].name === "heading") out[0].styles.push("spacing-36");
    }
    if (!k && !inset.length && padded && /\bcontainer--padding--small\b/.test(padded.className) && !/container--border--/.test(padded.className)) {
      styles.push("inset-12");
      if (out.length && out[0].name === "heading") out[0].styles.push("inset-12");
    }
    if (!k && framed) styles.push("bordered");
    const join = !!k && !out.length && (typeof k.joinPrevious === "function" ? k.joinPrevious(s) : !!k.joinPrevious);
    out.push({ name: k ? k.name : "default", nodes, styles, join });
    return out;
  }
  var KINDS = [
    {
      // page sub-navigation (Courses · Workshops · Education Centers) → Tabs in navigation
      // mode: one row per link (no panel); the tab linking to the current page is active
      name: "sub-nav",
      match: (s) => !!s.querySelector(".cmp-navigation"),
      emit: (s, { document: document2 }) => {
        const rows = [...s.querySelectorAll(".cmp-navigation__item-link")].map((a) => {
          const link2 = el(document2, "a");
          link2.href = a.getAttribute("href");
          link2.textContent = norm(a.textContent);
          return [link2];
        });
        return rows.length ? [block(document2, "Tabs", rows)] : [];
      }
    },
    {
      // the course browser (Vue v-course-list WITH its filter bar — the courses page) → Course
      // Filter; it fills itself from the LMS API + the locale course catalog sheet, so the
      // block has no rows. (learning-pathway's v-course-list is a different instance — the
      // certifications API, no filters, a redirect button — not this block.)
      name: "course-filter",
      match: (s) => !!s.querySelector(".v-course-list__top-filters-wrapper"),
      emit: (s, { document: document2 }) => [block(document2, "Course Filter", [[""]])]
    },
    {
      // certification fragments (learning-pathway: Development badge, Professional, Specialist,
      // Master — collapsed course accordions) with the headings and intros between them, in
      // source order: each fragment → Accordion (pathway / timeline, as on the results pages);
      // the 80px section heading stays an h2 (the page title is the page's one h1); its
      // Graphik Semibold intro → a bold Text Style run (as under a page title)
      name: "certifications",
      match: (s) => !!s.querySelector(".v-classification-accordion"),
      emit: (s, { document: document2, pagePath }) => {
        const out = [];
        comps(s).forEach((c) => {
          if (kind(c) === "separator") return;
          const acc = c.querySelector(".v-classification-accordion");
          if (acc) {
            out.push(certificationBlock(acc, document2));
            return;
          }
          if (isText(c)) {
            textEls(c, document2, { titleIntro: true }).forEach((k) => {
              if (k.tagName !== "H1") {
                out.push(k);
                return;
              }
              const h2 = el(document2, "h2");
              h2.append(...k.childNodes);
              out.push(h2);
            });
          } else if (isContainer(c)) out.push(...defaultContent(c, document2, pagePath));
        });
        return out;
      }
    },
    {
      // certification cost cards (Vue v-cost-card) → Cards (comparison): one row per tier
      // (logo | title, fee, PER YEAR + price, description, TOTAL); the equivalency line and
      // the "Notes:" paragraph after the cards are the block's last two rows
      name: "cards-comparison",
      match: (s) => !!s.querySelector(".v-cost-card"),
      emit: (s, { document: document2 }) => {
        const cards = [...s.querySelectorAll(".v-cost-card")];
        const texts = [...s.querySelectorAll(".text")].filter((t) => isText(t) && norm(t.textContent));
        const before = texts.filter((t) => t.compareDocumentPosition(cards[0]) & 4);
        const after = texts.filter((t) => !before.includes(t));
        const lead = [];
        before.forEach((t) => lead.push(...textEls(t, document2, { headingLevel: 2 })));
        const p = (text2) => {
          const q = el(document2, "p");
          q.textContent = text2;
          return q;
        };
        const rows = cards.map((c) => {
          const logo = c.querySelector(".v-cost-card__badge-image img");
          const img = el(document2, "img");
          if (logo) {
            img.src = logo.getAttribute("src");
            img.alt = logo.getAttribute("alt") || "";
          }
          const body = [];
          const h = el(document2, "h3");
          h.textContent = norm(c.querySelector(".v-cost-card__title")?.textContent);
          body.push(h);
          const overlay = c.querySelector(".v-cost-card__coming-soon-overlay");
          if (overlay) {
            body.push(p(norm(c.querySelector(".v-cost-card__total")?.textContent) || h.textContent));
            return [logo ? img : "", body];
          }
          const sub = c.querySelector(".v-cost-card__subtitle");
          if (sub) body.push(p(norm(sub.textContent)));
          const label = c.querySelector(".v-cost-card__price-label");
          if (label) body.push(p(norm(label.textContent)));
          const value = c.querySelector(".v-cost-card__price-value");
          if (value) body.push(p(norm(value.textContent)));
          const desc = c.querySelector(".v-cost-card__description");
          if (desc) {
            [...desc.children].forEach((k) => {
              if (k.tagName === "UL" || k.tagName === "OL") {
                const list = el(document2, k.tagName.toLowerCase());
                k.querySelectorAll("li").forEach((li) => {
                  const item = el(document2, "li");
                  item.textContent = norm(li.textContent);
                  list.append(item);
                });
                body.push(list);
              } else if (norm(k.textContent)) body.push(textP(document2, k));
            });
          }
          const tl = c.querySelector(".v-cost-card__total-label");
          if (tl) body.push(p(norm(tl.textContent)));
          const tv = c.querySelector(".v-cost-card__total-value");
          if (tv) body.push(p(norm(tv.textContent)));
          return [logo ? img : "", body];
        });
        after.forEach((t) => {
          const ps = textEls(t, document2).filter((k) => k.tagName === "P");
          if (ps.length) rows.push([ps]);
        });
        return [...lead, block(document2, "Cards (comparison)", rows)];
      }
    },
    {
      // the membership tiers (Vue v-tiers, an experience fragment) → Cards (pricing). A tiers
      // XF standing alone joins the "PACKAGES FOR EVERY KIND OF COACH" heading section before it
      // (courses, as on home); copy / buttons sharing its section stay default content before
      // the cards and the section stays its own (learning pathway)
      name: "cards-pricing",
      joinPrevious: (s) => !comps(s).some((c) => isText(c) || isButton(c) || isImage(c)),
      match: (s) => !!s.querySelector(".v-tiers"),
      emit: (s, { document: document2, pagePath }) => [
        ...defaultContent(s, document2, pagePath),
        ...reparse(s.querySelector(".v-tiers"), parse, "Cards (pricing)", document2)
      ]
    },
    {
      // the package cards built from plain containers (coachtennis: 3+ white-outlined tier
      // containers, each with a 56px USTA Sans price and a CTA) → Cards (pricing, packages):
      // one row per tier — cell 1: [label] · icon · tier name (h3) · price · tagline (h4) · CTA ·
      // feature list; cell 2: the tier accent (from the CTA's author colour: blue / lime / green,
      // white = none). The section joins the heading + intro run before it (one section).
      name: "cards-packages",
      joinPrevious: (s) => isLooseRunBefore(s),
      match: (s) => comps(s).filter(isPackageTier).length >= 3,
      emit: (s, { document: document2, pagePath }) => {
        const rows = comps(s).filter(isPackageTier).map((t) => {
          const cell = [];
          const items = [];
          let accent = "";
          components(t).forEach((c) => {
            if (isButton(c)) {
              const a = c.querySelector("a, button");
              if (!a || !a.getAttribute("href")) {
                if (norm(c.textContent)) cell.push(para(document2, norm(c.textContent)));
                return;
              }
              const color = ((a.getAttribute("style") || "").match(/border-color:\s*(#[0-9a-f]{6})/i) || [])[1] || "";
              accent = PACKAGE_ACCENTS[color.toUpperCase()] || "";
              const b = buttonEl(c, document2, pagePath);
              if (b) {
                const p = el(document2, "p");
                p.append(b.querySelector("a"));
                cell.push(p);
              }
              return;
            }
            if (!isText(c) || !norm(c.textContent)) return;
            const img = c.querySelector(".cmp-text__image");
            if (fontSize(c) === 56) cell.push(para(document2, norm(c.textContent)));
            else if (/text--style--uppercase/.test(c.className)) {
              const h = el(document2, "h4");
              h.textContent = norm(c.textContent);
              cell.push(h);
            } else if (/graphic-semibold/.test(c.className)) {
              if (img) {
                const p = el(document2, "p");
                const i = el(document2, "img");
                i.src = img.getAttribute("src");
                i.alt = "";
                p.append(i);
                cell.push(p);
              }
              const h = el(document2, "h3");
              h.textContent = norm(c.textContent);
              cell.push(h);
            } else {
              const li = el(document2, "li");
              li.textContent = norm(c.textContent);
              items.push(li);
            }
          });
          if (items.length) {
            const ul = el(document2, "ul");
            ul.append(...items);
            cell.push(ul);
          }
          return [cell, accent];
        });
        return [block(document2, "Cards (pricing, packages)", rows)];
      }
    },
    {
      // a grey-gradient strip of figures (coachtennis "16,700+ Community members" …): 2+
      // containers, each a USTA Sans figure over a label → Banner (stats): one row, one cell per
      // figure (figure paragraph + label paragraph)
      name: "banner-stats",
      match: (s) => s.getAttribute("data-bg") === "gradient" && comps(s).filter(isStat).length >= 2,
      emit: (s, { document: document2 }) => {
        const cells = comps(s).filter(isStat).map((c) => components(c).filter((t) => isText(t) && norm(t.textContent)).map((t) => para(document2, norm(t.textContent))));
        return [block(document2, "Banner (stats)", [cells])];
      }
    },
    {
      // icon cards with photo tiles between them, all on one equal-height grid (coachtennis
      // "Why Join USTA Coaching?": card · photo · card / photo · card · photo) → Cards (icons):
      // one row per tile in source order — a card row (icon paragraph, title, copy) or a
      // photo row (the image alone); the source's narrow-text card preset → `compact`. Joins
      // the heading + intro run before it.
      name: "cards-icons-tiles",
      joinPrevious: (s) => isLooseRunBefore(s),
      match: (s) => {
        const d = comps(s);
        return d.some(isImage) && d.filter((c) => isContainer(c) && /container--padding--24px/.test(c.className) && components(c).some(isImage) && components(c).some(isText)).length >= 2;
      },
      emit: (s, { document: document2 }) => {
        const rows = [];
        comps(s).forEach((c) => {
          if (isImage(c)) {
            const i = imageEl(c, document2);
            if (i) rows.push([[i]]);
            return;
          }
          if (!isContainer(c)) return;
          const cc = components(c);
          const icon = imageEl(cc.find(isImage), document2);
          const iconP = el(document2, "p");
          if (icon) iconP.append(icon);
          const texts = cc.filter((t) => isText(t) && norm(t.textContent));
          const body = [iconP];
          texts.forEach((t, i) => {
            if (i === 0) {
              const h = el(document2, "h3");
              h.textContent = norm(t.textContent);
              body.push(h);
            } else body.push(...textEls(t, document2));
          });
          rows.push([body]);
        });
        const compact = comps(s).some((c) => isContainer(c) && components(c).some((t) => isText(t) && /text--letter-spacing--narrow/.test(t.className)));
        const opts = [...compact ? ["compact"] : [], ...cropOptions(comps(s).find(isImage))];
        return [block(document2, opts.length ? `Cards (icons, ${opts.join(", ")})` : "Cards (icons)", rows)];
      }
    },
    {
      // about "OUR LEADERSHIP": the section heading, then per group its heading + the executive
      // person cards (→ Cards (profile): photo | name, title, short bio, "Bio", full bio — the
      // source shows ONE description, clamped at rest and full when open, so it is written in
      // both places) or the board-member rows (→ Columns (profile): photo | name, the role
      // lines in italic (the lime subtitle), bio, tags list)
      name: "about-profiles",
      match: (s) => !!s.querySelector(".aem-person-card .v-person-card") || allContainers(s).filter(isBoardRow).length >= 2,
      emit: (s, { document: document2 }) => {
        const out = [];
        let group = null;
        const flush = () => {
          if (group && group.rows.length) out.push(block(document2, group.name, group.rows));
          group = null;
        };
        const add = (name, row) => {
          if (!group || group.name !== name) {
            flush();
            group = { name, rows: [] };
          }
          group.rows.push(row);
        };
        const p = (text2) => para(document2, text2);
        let walk = null;
        const visit = (c) => {
          if (isPersonCard(c)) {
            const card = c.querySelector(".v-person-card");
            const name = norm(card.querySelector(".v-person-card__name")?.textContent);
            const url = ((card.querySelector(".v-person-card__image")?.getAttribute("style") || "").match(/url\(["']?([^"')]+)["']?\)/) || [])[1];
            const img = el(document2, "img");
            if (url) img.src = url;
            img.alt = name;
            const h = el(document2, "h3");
            h.textContent = name;
            const body = [h];
            const title = norm(card.querySelector(".v-person-card__title")?.textContent);
            if (title) body.push(p(title));
            let props2 = {};
            try {
              props2 = JSON.parse(c.getAttribute("data-person-props") || "{}");
            } catch (e) {
              props2 = {};
            }
            const texts = (h2) => [...el(document2, "div", h2 || "").querySelectorAll("p")].map((q) => norm(q.textContent)).filter(Boolean);
            const rendered = [...card.querySelectorAll(".v-person-card__description p")].map((q) => norm(q.textContent)).filter(Boolean);
            const short = texts(props2.short).length ? texts(props2.short) : rendered;
            const long = texts(props2.long).length ? texts(props2.long) : short;
            short.forEach((t) => body.push(p(t)));
            const label = el(document2, "h4");
            label.textContent = norm(card.querySelector(".v-person-card__subtitle")?.textContent) || "Bio";
            body.push(label);
            long.forEach((t) => body.push(p(t)));
            add("Cards (profile)", [url ? img : "", body]);
          } else if (isBoardRow(c)) {
            const tile = components(c).find(isPhotoTile);
            const cardC = components(c).find((k) => isContainer(k) && /container--border--white/.test(k.className));
            const texts = deep(cardC).filter((t) => isText(t) && norm(t.textContent));
            const name = norm(texts[0]?.textContent);
            let img = null;
            if (isImage(tile)) img = imageEl(tile, document2);
            else {
              img = el(document2, "img");
              img.src = tile.querySelector(".cmp-container[data-desktop-background-image]").getAttribute("data-desktop-background-image");
              img.alt = "";
            }
            if (img && !img.getAttribute("alt")) img.setAttribute("alt", `${name} headshot`);
            const h = el(document2, "h3");
            h.textContent = name;
            const body = [h];
            const role = texts.find((t, i) => i > 0 && /graphic-semibold/.test(t.className));
            if (role) {
              const q = el(document2, "p");
              const em = el(document2, "em");
              [...role.querySelectorAll("p")].map((x) => norm(x.textContent)).filter(Boolean).forEach((t, i) => {
                if (i) em.append(el(document2, "br"));
                em.append(t);
              });
              q.append(em);
              body.push(q);
            }
            texts.filter((t, i) => i > 0 && t !== role).forEach((t) => body.push(...textEls(t, document2, { plain: true })));
            const tags = [...cardC.querySelectorAll(".aem-tags__tag")].map((x) => norm(x.textContent)).filter(Boolean);
            if (tags.length) {
              const ul = el(document2, "ul");
              tags.forEach((t) => {
                const li = el(document2, "li");
                li.textContent = t;
                ul.append(li);
              });
              body.push(ul);
            }
            flush();
            out.push(block(document2, "Columns (profile)", [[img || "", body]]));
            components(c).filter(isBoardRow).forEach(visit);
          } else if (isContainer(c) && c.getAttribute("data-bg-color") === "rgb(255, 255, 255)" && components(c).filter((t) => isText(t) && norm(t.textContent)).length === 1 && !deep(c).some((t) => isImage(t) || isButton(t))) {
            flush();
            const t = components(c).find((x) => isText(x) && norm(x.textContent));
            out.push(block(document2, "Text Style (bar)", [[textEls(t, document2, { headingLevel: 3 })]]));
          } else if (isContainer(c)) walk(c);
          else if (isText(c) && norm(c.textContent)) {
            flush();
            out.push(...textEls(c, document2));
          }
        };
        walk = (e) => components(e).forEach(visit);
        walk(s);
        flush();
        return out;
      }
    },
    {
      // about "OUR PURPOSE": a section heading over 3+ text-only cards (title + copy) → the
      // heading, then Cards (text): one row per card, title (h3) + copy
      name: "cards-text-grid",
      // (only the purpose structure: a 64px USTA Sans section heading over cards whose first
      // text is a short Graphik Semibold title — quote cards and date rows stay theirs)
      match: (s) => {
        if (deep(s).some((c) => isImage(c) || isButton(c))) return false;
        if (!deep(s).some((t) => isText(t) && isUstaSans(t) && fontSize(t) === 64)) return false;
        const cards = allContainers(s).filter(isTopicCard);
        return cards.length >= 3 && cards.every((c) => {
          const t = components(c).find((k) => isText(k) && norm(k.textContent));
          return !!t && /graphic-semibold/.test(t.className) && norm(t.textContent).length < 80;
        });
      },
      emit: (s, { document: document2 }) => {
        const cards = allContainers(s).filter(isTopicCard);
        const out = [];
        deep(s).filter((t) => isText(t) && norm(t.textContent) && !cards.some((c) => c.contains(t))).forEach((t) => out.push(...textEls(t, document2)));
        const rows = cards.map((c) => {
          const texts = components(c).filter((t) => isText(t) && norm(t.textContent));
          const body = [];
          texts.forEach((t, i) => body.push(...textEls(t, document2, i === 0 ? { headingLevel: 3 } : { plain: true })));
          return [body];
        });
        return [...out, block(document2, "Cards (text)", rows)];
      }
    },
    {
      // a grid of linked partner logos (about "OUR PARTNERS & AFFILIATIONS") → Cards (logos):
      // one row per logo, the image inside its link
      name: "cards-logos",
      match: (s) => deep(s).filter(isLinkedLogo).length >= 4 && !deep(s).some(isButton),
      emit: (s, { document: document2 }) => {
        const out = [];
        deep(s).filter((t) => isText(t) && norm(t.textContent)).forEach((t) => out.push(...textEls(t, document2)));
        const rows = deep(s).filter(isLinkedLogo).map((c) => {
          const a = c.querySelector("a.cmp-image__link");
          const link2 = el(document2, "a");
          link2.href = a.getAttribute("href");
          const img = imageEl(c, document2);
          if (img) link2.append(img);
          return [link2];
        });
        return [...out, block(document2, "Cards (logos)", rows)];
      }
    },
    {
      // the "Get in Touch" panel: an intro (title + subtitle) beside white cards, each a heading,
      // copy and an icon-only link button → Contact: row 1 the intro paragraphs, then one row per
      // card — heading | copy | the link (labelled "Email <heading>" for a mailto)
      name: "contact",
      match: (s) => allContainers(s).filter(isContactCard).length >= 2,
      emit: (s, { document: document2, pagePath }) => {
        const cards = allContainers(s).filter(isContactCard);
        const intro = [];
        deep(s).filter((t) => isText(t) && norm(t.textContent) && !cards.some((c) => c.contains(t))).forEach((t) => intro.push(...textEls(t, document2, { plain: true })));
        const rows = [[intro]];
        cards.forEach((c) => {
          const texts = deep(c).filter((t) => isText(t) && norm(t.textContent));
          const head = texts.find((t) => t.querySelector("h1, h2, h3, h4"));
          const h = el(document2, "h3");
          h.textContent = norm(head?.textContent);
          const copy = [];
          texts.filter((t) => t !== head).forEach((t) => copy.push(...textEls(t, document2, { plain: true })));
          const a = deep(c).find(isButton)?.querySelector("a");
          const link2 = el(document2, "a");
          if (a) {
            const href = a.getAttribute("href") || "";
            link2.href = href;
            link2.textContent = norm(a.textContent) || (/^mailto:/.test(href) ? `Email ${h.textContent.toLowerCase()}` : h.textContent);
          }
          const lp = el(document2, "p");
          if (a) lp.append(link2);
          rows.push([[h], copy, a ? [lp] : ""]);
        });
        return [block(document2, "Contact", rows)];
      }
    },
    {
      // the "Explore workshops & events" experience fragment → Banner (blue) (one banner: the
      // `events` variant was removed — see MIGRATION.md 2026-11-18 STANDARDIZED)
      name: "banner-events",
      match: (s) => !!s.querySelector(".experiencefragment .container--display--flex.container--align-items--center"),
      emit: (s, { document: document2 }) => reparse(s.querySelector(".container--display--flex.container--align-items--center"), parse2, "Banner (blue)", document2)
    },
    {
      // the email-lead unsubscribe widget (Vue v-lead-unsubscribe, /settings/unsubscribe) →
      // Unsubscribe: key | value rows (titles, subtitles, buttons, messages, error message, the
      // leads Service URL). Vue replaces the element's props on mount, so onLoad copies them
      // from the raw page HTML (data-unsubscribe-props / data-api-endpoint).
      name: "lead-unsubscribe",
      match: (s) => cls(s, "aem-lead-unsubscribe") || !!s.querySelector(".aem-lead-unsubscribe"),
      emit: (s, { document: document2 }) => {
        const host = cls(s, "aem-lead-unsubscribe") ? s : s.querySelector(".aem-lead-unsubscribe");
        let props2 = {};
        try {
          props2 = JSON.parse(host.getAttribute("data-unsubscribe-props") || "{}");
        } catch (e) {
          props2 = {};
        }
        const api = host.getAttribute("data-api-endpoint") || "";
        const rich = (html) => {
          const box = el(document2, "div", html || "");
          box.querySelectorAll("a[href]").forEach((a) => {
            const m = a.getAttribute("href").match(/^(?:https?:\/\/(?:www\.)?ustacoaching\.com)?(?:\/content\/coaching)?(\/(?:en|es)\/[^?#]*?)\.html([?#].*)?$/);
            if (m) a.setAttribute("href", m[1] + (m[2] || ""));
            a.removeAttribute("target");
          });
          const ps = [...box.children].filter((c) => c.tagName === "P" && norm(c.textContent));
          return ps.length ? ps : [para(document2, norm(box.textContent))];
        };
        const rows = [
          ["Unsubscribed title", props2["unsubscribed-title"]],
          ["Unsubscribed subtitle", props2["unsubscribed-subtitle"]],
          ["Unsubscribed button", props2["unsubscribed-button-label"]],
          ["Unsubscribed message", rich(props2["unsubscribed-message"])],
          ["Subscribed title", props2["subscribed-title"]],
          ["Subscribed subtitle", props2["subscribed-subtitle"]],
          ["Subscribed button", props2["subscribed-button-label"]],
          ["Subscribed message", rich(props2["subscribed-message"])],
          ["Error message", norm(el(document2, "div", props2["error-message"] || "").textContent)],
          ["Service", api ? `${api.replace(/\/+$/, "")}/customers/subscriptions/leads` : ""]
        ].filter(([, v]) => v && (!Array.isArray(v) || v.length));
        return [block(document2, "Unsubscribe", rows)];
      }
    },
    {
      // the centred hero (workshops "Our Core Workshops"): background photo panel, a centred
      // USTA Sans title (lime second line) and one CTA → Hero (default): row 1 the photo, row 2
      // the title + CTA link | the phone-only logo (the source's mobile-only image, kept by
      // markPhoneOnlyImages)
      // (no CTA = a title-only hero; a logo that also shows on desktop — education-center-
      // locations — → the `logo` option: the logo at every width)
      name: "hero-default",
      match: (s) => isDefaultHero(s),
      emit: (s, { document: document2, pagePath }) => {
        const bg = s.querySelector(".cmp-container[data-desktop-background-image]").getAttribute("data-desktop-background-image");
        const img = el(document2, "img");
        img.src = bg;
        img.alt = "";
        const content = [];
        let logo = "";
        let desktopLogo = false;
        deep(s).forEach((c) => {
          if (isText(c) && norm(c.textContent)) content.push(...textEls(c, document2));
          else if (isButton(c)) {
            const b = buttonEl(c, document2, pagePath);
            if (b) {
              const p = el(document2, "p");
              p.append(b.querySelector("a"));
              content.push(p);
            }
          } else if (isImage(c) && !c.hasAttribute("data-phone-only")) {
            desktopLogo = true;
            logo = imageEl(c, document2) || logo;
          } else if (isImage(c) && !logo) logo = imageEl(c, document2) || "";
        });
        return [block(document2, desktopLogo ? "Hero (logo)" : "Hero", [[img], [content, logo]])];
      }
    },
    {
      // a section that is ONE image with the source's aspect-ratio preset on a centred span
      // (about: the Executive Board photo, 6 of 12 columns, landscape crop) → Image with the
      // global crop option, in a `narrow-N` section (N = the image's column span)
      name: "image-cropped",
      match: (s) => {
        const d = comps(s).filter((c) => kind(c) !== "separator");
        return d.length === 1 && isImage(d[0]) && !d[0].hasAttribute("data-phone-only") && cropOptions(d[0]).length > 0 && centredSpan(d[0]) > 0;
      },
      styles: (s) => [`narrow-${centredSpan(comps(s).find(isImage))}`],
      emit: (s, { document: document2 }) => {
        const c = comps(s).find(isImage);
        const i = imageEl(c, document2);
        return i ? [block(document2, `Image (${cropOptions(c).join(", ")})`, [[i]])] : [];
      }
    },
    {
      // an embedded Formstack form (flag-profile: `.cmp-embed .formstack` iframe) → the copy before
      // it as default content + `Form` pointing at the form's DA sheet (the EDS form engine renders
      // the sheet; the Formstack form name → sheet path below). Unknown forms stay unmatched.
      name: "formstack-form",
      // (a Formstack embed inside a tabs component is handled by the tabs kind)
      match: (s) => !s.querySelector(".cmp-tabs") && !!formstackSheet(s),
      emit: (s, { document: document2, pagePath }) => {
        const sheet = formstackSheet(s);
        const a = el(document2, "a");
        a.href = sheet;
        a.textContent = sheet;
        return [...defaultContent(s, document2, pagePath), block(document2, "Form", [[a]])];
      }
    },
    {
      // a section that is ONE phone-only image (workshops: the pathway infographic shown below
      // 768 only, no desktop copy) → Image with just a `mobile` row (the block shows it on
      // phones only)
      name: "image-phone-only",
      match: (s) => {
        const d = comps(s);
        return d.length === 1 && isImage(d[0]) && d[0].hasAttribute("data-phone-only");
      },
      emit: (s, { document: document2 }) => {
        const i = imageEl(comps(s)[0], document2);
        return i ? [block(document2, "Image", [["mobile", i]])] : [];
      }
    },
    {
      // course cards (workshops): white-outlined cards, each a background photo + title, copy
      // (its authored blank lines kept) and a duration line → Cards (course): one row per card,
      // photo | title (h3), copy, duration (the last short line — the block's pill)
      name: "cards-course",
      match: (s) => comps(s).filter(isCourseCard).length >= 2,
      emit: (s, { document: document2 }) => {
        const rows = comps(s).filter(isCourseCard).map((c) => {
          const img = el(document2, "img");
          img.src = c.querySelector(".cmp-container[data-desktop-background-image]").getAttribute("data-desktop-background-image");
          img.alt = "";
          const body = [];
          deep(c).filter((t) => isText(t) && norm(t.textContent)).forEach((t, i) => body.push(...textEls(t, document2, i === 0 ? { headingLevel: 3 } : {})));
          const last = body[body.length - 1];
          if (last && last.tagName === "P" && last.children.length === 1 && /^(STRONG|B)$/.test(last.firstElementChild.tagName) && norm(last.textContent) === norm(last.firstElementChild.textContent)) last.replaceChildren(...last.firstElementChild.childNodes);
          return [img, body];
        });
        return [block(document2, "Cards (course)", rows)];
      }
    },
    {
      // full-bleed rounded hero: background photo container + H1 (+ subhead, copy, CTA)
      name: "hero-content",
      match: (s) => !!s.querySelector(".cmp-container[data-desktop-background-image]") && !!s.querySelector("h1"),
      emit: (s, { document: document2, pagePath }) => {
        const bg = s.querySelector(".cmp-container[data-desktop-background-image]").getAttribute("data-desktop-background-image");
        const img = el(document2, "img");
        img.src = bg;
        img.alt = "";
        const content = [];
        deep(s).forEach((c) => {
          if (isText(c)) content.push(...textEls(c, document2, { headingLevel: c.querySelector("h1") ? 0 : fontSize(c) >= 32 ? 2 : 0 }));
          else if (isButton(c)) {
            const b = buttonEl(c, document2, pagePath);
            if (b) {
              const p = el(document2, "p");
              p.append(b.querySelector("a"));
              content.push(p);
            }
          }
        });
        const title = !deep(s).some(isButton);
        const panelX = Number(s.querySelector(".cmp-container[data-desktop-background-image]").getAttribute("data-x") || 0);
        const firstCopy = deep(s).find((c) => isText(c) && norm(c.textContent));
        const wide = !title && !!firstCopy && Number(firstCopy.getAttribute("data-x") || 0) - panelX < 48;
        const centered = deep(s).some((c) => isText(c) && !!c.querySelector("h1") && cls(c, "cmp-text--alignment-center"));
        const opts = [...title ? ["title"] : [], ...wide ? ["wide"] : [], ...centered ? ["centered"] : []];
        return [block(document2, opts.length ? `Hero (content, ${opts.join(", ")})` : "Hero (content)", [[img], [content]])];
      }
    },
    {
      // a white-outlined text card (heading, copy, list — no CTA, no image) beside an image:
      // `Columns (media, outlined)`, cells in source order (coaching-workshops top)
      name: "columns-media-outlined",
      match: (s) => {
        const d = comps(s);
        const card = d.find((c) => isContainer(c) && /container--border--white/.test(c.className) && deep(c).some(isText) && !deep(c).some((k) => isButton(k) || isImage(k)));
        return d.length === 2 && !!card && d.some(isImage);
      },
      emit: (s, { document: document2 }) => {
        const cells = comps(s).map((c) => {
          if (isImage(c)) return [imageEl(c, document2)];
          const texts = [];
          deep(c).filter(isText).forEach((t) => texts.push(...textEls(t, document2, { plain: true })));
          return texts;
        });
        const lead = comps(s).some((c) => isContainer(c) && deep(c).some((t) => isText(t) && /text--font-size--24px-16px/.test(t.className)));
        return [block(document2, lead ? "Columns (media, outlined, lead)" : "Columns (media, outlined)", [cells])];
      }
    },
    {
      // the Vue events list (+ lead heading / copy and the "View More" button)
      name: "events-list",
      match: (s) => !!s.querySelector(".v-events-list"),
      emit: (s, { document: document2, pagePath }) => {
        const list = s.querySelector(".v-events-list");
        const host = list.closest(".aem-events-list") || list;
        const before = [];
        let viewMore = null;
        const after = [];
        comps(s).forEach((c) => {
          if (c === host || c.contains(host) || kind(c) === "separator") return;
          const isBefore = !!(c.compareDocumentPosition(host) & 4);
          if (isButton(c) && !isBefore && !viewMore) {
            viewMore = c;
            return;
          }
          if (isText(c)) (isBefore ? before : after).push(...textEls(c, document2));
        });
        return [...before, eventsBlock(list, viewMore, document2, pagePath), ...after];
      }
    },
    {
      // a filled WHITE text card WITH a CTA beside an image (membership-benefits "Not sure which
      // package is right for you?" + Start the Quiz) → Columns (media) — the home page's QUIZ
      // card model: title + copy as paragraphs (the photo sets the row height), CTA link |
      // photo, in source order
      name: "columns-media-card-cta",
      match: (s) => {
        const d = comps(s).filter((c) => kind(c) !== "separator");
        return d.length === 2 && d.some(isImage) && d.some((c) => isContainer(c) && c.getAttribute("data-bg-color") === "rgb(255, 255, 255)" && deep(c).some(isText) && deep(c).filter(isButton).length === 1 && !deep(c).some(isImage));
      },
      emit: (s, { document: document2, pagePath }) => {
        const cells = comps(s).filter((c) => kind(c) !== "separator").map((c) => {
          if (isImage(c)) {
            const i = imageEl(c, document2);
            return i ? [i] : "";
          }
          const cell = [];
          deep(c).forEach((t) => {
            if (isText(t) && norm(t.textContent)) {
              textEls(t, document2, { plain: true }).forEach((n) => {
                if (/^H[1-6]$/.test(n.tagName)) {
                  const q = el(document2, "p");
                  q.append(...n.childNodes);
                  cell.push(q);
                } else cell.push(n);
              });
            } else if (isButton(t)) {
              const b = buttonEl(t, document2, pagePath);
              if (b) {
                const q = el(document2, "p");
                q.append(b.querySelector("a"));
                cell.push(q);
              }
            }
          });
          return cell;
        });
        const crop = cropOptions(comps(s).find(isImage));
        return [block(document2, crop.length ? `Columns (media, ${crop.join(", ")})` : "Columns (media)", [cells])];
      }
    },
    {
      // white-outlined event / promo cards (title + CTA + details) after a lead heading / copy
      name: "columns-promo",
      match: (s) => comps(s).some(isPromoCard),
      emit: (s, { document: document2, pagePath }) => {
        const list = comps(s);
        const cards = list.filter(isPromoCard);
        const before = [];
        const after = [];
        list.forEach((c) => {
          if (cards.includes(c) || kind(c) === "separator") return;
          const isBefore = !!(c.compareDocumentPosition(cards[0]) & 4);
          if (isText(c)) (isBefore ? before : after).push(...textEls(c, document2));
        });
        return [...before, promoBlock(cards, document2, pagePath), ...after];
      }
    },
    {
      // page title + full-width photo + intro (fellowship top): default content (not a
      // media row) — the h1, the photo, the intro (Text Style lead)
      name: "title-photo",
      match: (s) => {
        const d = comps(s).filter((c) => kind(c) !== "separator");
        return d.some((c) => isText(c) && c.querySelector("h1")) && d.some((c) => isImage(c) && /aem-GridColumn--default--12\b/.test(c.className)) && !d.some(isContainer);
      },
      emit: (s, { document: document2, pagePath }) => defaultContent(s, document2, pagePath)
    },
    {
      // a dates list: a blue header panel (heading + subtitle) over white-outlined rows, each
      // a date beside an eyebrow + title (fellowship "IMPORTANT DATES") → Banner (header, blue)
      // + Columns (events, dates): one row per date — date | eyebrow, title
      name: "dates-list",
      match: (s) => {
        const d = comps(s);
        const rows = d.filter((c) => isContainer(c) && /container--border--white/.test(c.className) && !deep(c).some((k) => isButton(k) || isImage(k)) && deep(c).filter(isText).length >= 2);
        return rows.length >= 2 && d.some((c) => isContainer(c) && c.getAttribute("data-bg") === "blue");
      },
      emit: (s, { document: document2 }) => {
        const d = comps(s);
        const head = d.find((c) => isContainer(c) && c.getAttribute("data-bg") === "blue");
        const ht = deep(head).filter(isText);
        const cells = ht.map((t, i) => textEls(t, document2, { headingLevel: i === 0 ? 2 : 0, plain: true }));
        const rows = d.filter((c) => isContainer(c) && /container--border--white/.test(c.className)).map((row) => {
          const texts = deep(row).filter((t) => isText(t) && norm(t.textContent));
          return [[para(document2, norm(texts[0].textContent))], texts.slice(1).map((t) => para(document2, norm(t.textContent)))];
        });
        return [block(document2, "Banner (header, blue)", [cells]), block(document2, "Columns (events, dates)", rows)];
      }
    },
    {
      // a display heading over a consent-gated YouTube / Vimeo embed → Video (title row, consent
      // message row whose link is the video; block sample contract)
      name: "video",
      match: (s) => !!s.querySelector('.embed iframe[data-src*="youtube"], .embed iframe[src*="youtube"], .embed iframe[data-src*="vimeo"], .embed iframe[src*="vimeo"]'),
      emit: (s, { document: document2 }) => {
        const frame = s.querySelector(".embed iframe");
        const src = (frame.getAttribute("data-src") || frame.getAttribute("src") || "").split("?")[0];
        const title = [];
        comps(s).filter(isText).forEach((t) => textEls(t, document2, { plain: true }).forEach((k) => {
          const p = el(document2, "p");
          p.append(...k.childNodes);
          title.push(p);
        }));
        const ph = s.querySelector(".usta-consent-placeholder");
        const msg = [];
        if (ph) {
          ph.querySelectorAll("p").forEach((p) => {
            if (!norm(p.textContent)) return;
            const q = el(document2, "p");
            q.append(...p.childNodes);
            q.querySelectorAll("a, button").forEach((a) => {
              const l = el(document2, "a");
              l.href = src;
              l.textContent = norm(a.textContent);
              a.replaceWith(l);
            });
            msg.push(q);
          });
        }
        if (!msg.length) {
          const p = el(document2, "p");
          const a = el(document2, "a");
          a.href = src;
          a.textContent = src;
          p.append(a);
          msg.push(p);
        }
        const beside = [];
        comps(s).filter((c) => isContainer(c) && !c.querySelector(".embed")).forEach((c) => deep(c).filter((t) => isText(t) && norm(t.textContent)).forEach((t) => beside.push(...textEls(t, document2))));
        if (beside.length) return [block(document2, "Video (split)", [[beside], [msg]])];
        return [block(document2, "Video", [[title], [msg]])];
      }
    },
    {
      // a photo beside a white-outlined quote card (quote glyph + quote + attribution) →
      // Columns (quote); the source's large quote preset (`text--font-size--40px-28px`) → `large`
      name: "columns-quote",
      match: (s) => {
        const d = comps(s);
        const card = d.find((c) => isContainer(c) && /container--border--white/.test(c.className) && deep(c).some((k) => isImage(k) && /quote/i.test((k.querySelector("img") || {}).src || k.innerHTML)));
        return d.length === 2 && !!card && d.some(isImage);
      },
      emit: (s, { document: document2 }) => {
        const d = comps(s);
        const photo = imageEl(d.find(isImage), document2);
        const card = d.find(isContainer);
        const cell = [];
        let large = false;
        deep(card).forEach((k) => {
          if (isImage(k)) {
            const i = imageEl(k, document2);
            if (i) {
              const p = el(document2, "p");
              p.append(i);
              cell.push(p);
            }
          } else if (isText(k)) {
            if (fontSize(k) >= 40) large = true;
            textEls(k, document2, { plain: true }).forEach((x) => {
              const p = el(document2, "p");
              p.append(...x.childNodes);
              cell.push(p);
            });
          }
        });
        return [block(document2, large ? "Columns (quote, large)" : "Columns (quote)", [[[photo], cell]])];
      }
    },
    {
      name: "accordion",
      match: (s) => !!s.querySelector(".cmp-accordion"),
      emit: (s, { document: document2, pagePath }) => {
        const acc = s.querySelector(".accordion");
        const lead = [];
        comps(s).forEach((c) => {
          if (c !== acc && !acc.contains(c) && isText(c)) lead.push(...textEls(c, document2));
        });
        const rows = [...acc.querySelectorAll(".cmp-accordion__item")].map((item) => {
          const title = el(document2, "p", "");
          title.textContent = norm(item.querySelector(".cmp-accordion__title, .cmp-accordion__button")?.textContent);
          const panel = item.querySelector(".cmp-accordion__panel");
          const body = panel ? defaultContent(panel, document2, pagePath) : [];
          return [title, body.length ? body : ""];
        });
        const anyOpen = !!acc.querySelector(".cmp-accordion__item[data-cmp-expanded], .cmp-accordion__button--expanded");
        const locations = [...acc.querySelectorAll(".cmp-accordion__panel .container--border--gray")].filter((c) => c.querySelector(".image img")).length >= 2;
        if (locations) rows.forEach(([, body]) => {
          if (Array.isArray(body)) body.forEach((n) => n.querySelectorAll && n.querySelectorAll('img[src*="location-pin"]').forEach((i) => {
            i.alt = "";
          }));
        });
        const opts = [...anyOpen ? [] : ["closed"], ...locations ? ["locations"] : []];
        return [...lead, block(document2, opts.length ? `Accordion (${opts.join(", ")})` : "Accordion", rows)];
      }
    },
    {
      // the Eligibility & Requirements style panel: rounded dark panel + heading + 2 list columns (+ CTA)
      name: "columns-text-panel",
      match: (s) => /border-radius--top-left-outer/.test(s.className) && comps(s).filter((c) => isContainer(c) && components(c).some(isListRow)).length >= 2,
      emit: (s, { document: document2, pagePath }) => {
        const direct = comps(s);
        const heading = direct.find((c) => isText(c) && fontSize(c) >= 40);
        const cols = direct.filter((c) => isContainer(c) && components(c).some(isListRow));
        const btn = direct.find(isButton);
        const rows = [];
        if (heading) rows.push([textEls(heading, document2, { headingLevel: 2 })]);
        rows.push(cols.map((col) => {
          const cc = components(col);
          const cell = [];
          cc.filter((c) => isText(c) && !isListRow(c)).forEach((c) => {
            textEls(c, document2).forEach((k) => {
              const p = el(document2, "p");
              p.append(...k.childNodes);
              cell.push(p);
            });
          });
          cell.push(listFrom(cc.filter(isListRow), document2));
          return cell;
        }));
        if (btn) {
          const b = buttonEl(btn, document2, pagePath);
          if (b) rows.push([b.querySelector("a")]);
        }
        return [block(document2, "Columns (text)", rows)];
      }
    },
    {
      // bullet rows laid out in two columns without a panel ("How the program works")
      name: "columns-text-plain",
      match: (s) => comps(s).filter(isListRow).length >= 2 && !comps(s).some((c) => isContainer(c) && components(c).some(isListRow)),
      emit: (s, { document: document2 }) => {
        const list = comps(s);
        const lead = [];
        list.filter((c) => !isListRow(c) && isText(c)).forEach((c) => lead.push(...textEls(c, document2)));
        const rows = [];
        let lastX = Infinity;
        list.filter(isListRow).forEach((c) => {
          const x = Number(c.getAttribute("data-x") || 0);
          if (x <= lastX) rows.push([]);
          lastX = x;
          const cell = [];
          textEls(c, document2).forEach((k) => cell.push(k));
          rows[rows.length - 1].push(cell);
        });
        return [...lead, block(document2, "Columns (checklist)", rows)];
      }
    },
    {
      // a rounded colour panel holding only heading / copy / one CTA → centred banner
      name: "banner-centered",
      match: (s) => (/border-radius--top-left-outer/.test(s.className) || s.hasAttribute("data-faq-band") || s.getAttribute("data-bg") === "blue" && /container--border-radius--top-left\b/.test(s.className) && comps(s).every((c) => isText(c) || isButton(c) || kind(c) === "separator")) && !!s.getAttribute("data-bg") && !comps(s).some(isImage) && comps(s).filter(isButton).length === 1,
      // (or the colour band split off after an FAQ accordion — prepareSections)
      emit: (s, { document: document2, pagePath }) => {
        const list = comps(s);
        const text2 = [];
        list.filter(isText).forEach((c, i) => text2.push(...textEls(c, document2, { headingLevel: i === 0 ? 2 : 0 })));
        const b = buttonEl(list.find(isButton), document2, pagePath);
        const lime = list.find(isButton)?.getAttribute("data-btn") === "lime";
        const narrowBody = list.filter(isText).slice(1).some((c) => /aem-GridColumn--default--10\b/.test(c.className));
        const name = s.getAttribute("data-bg") === "blue" && lime && text2[0]?.tagName === "H2" ? `Banner (spotlight${narrowBody ? ", narrow" : ""})` : `Banner (centered${s.getAttribute("data-bg") === "blue" ? ", blue" : ""})`;
        return [block(document2, name, [[text2, b ? b.querySelector("a") : ""]])];
      }
    },
    {
      // an outlined (`container--border--white`) rounded panel: heading + copy stacked in
      // one column, a single CTA in its own column at the right ("Career Center is Live")
      name: "banner-stacked",
      match: (s) => {
        if (!/container--border--white/.test(s.className) || deep(s).some(isImage)) return false;
        const d = comps(s);
        const textCol = d.filter((c) => isContainer(c) && components(c).filter(isText).length >= 2 && !deep(c).some((k) => isButton(k) || isImage(k)));
        return d.filter(isButton).length === 1 && textCol.length === 1 && d.every((c) => isButton(c) || textCol.includes(c) || kind(c) === "separator");
      },
      emit: (s, { document: document2, pagePath }) => {
        const d = comps(s);
        const text2 = [];
        components(d.find(isContainer)).filter(isText).forEach((c, i) => text2.push(...textEls(c, document2, { headingLevel: i === 0 ? 2 : 0 })));
        const b = buttonEl(d.find(isButton), document2, pagePath);
        return [block(document2, "Banner (stacked)", [[text2, b ? b.querySelector("a") : ""]])];
      }
    },
    {
      // a grid of cards: ≥2 sub-containers each with a (large) image + title + copy
      name: "cards-media",
      match: (s) => comps(s).filter((c) => isContainer(c) && components(c).some(isImage) && components(c).some(isText) && !components(c).some((k) => isImage(k) && /default--1\b/.test(k.className))).length >= 2,
      emit: (s, { document: document2, pagePath }) => {
        const out = [];
        const rows = [];
        comps(s).forEach((c) => {
          if (isContainer(c) && components(c).some(isImage)) {
            const cc = components(c);
            const img = imageEl(cc.find(isImage), document2);
            const body = [];
            cc.filter(isText).forEach((t, i) => body.push(...textEls(t, document2, { headingLevel: i === 0 && fontSize(t) >= 24 ? 3 : 0 })));
            rows.push([img || "", body]);
          } else if (!rows.length) {
            if (isText(c)) out.push(...textEls(c, document2));
          }
        });
        const compact = comps(s).some((c) => isContainer(c) && components(c).some((t) => isText(t) && /text--letter-spacing--narrow/.test(t.className)));
        out.push(block(document2, compact ? "Cards (media, stacked, compact)" : "Cards (media, stacked)", rows));
        comps(s).filter((c) => !isContainer(c) && rows.length).forEach((c) => {
          if (isButton(c)) {
            const b = buttonEl(c, document2, pagePath);
            if (b) out.push(b);
          }
        });
        return out;
      }
    },
    {
      // small-icon cards: sub-containers with a 1-column icon image + title/copy text
      name: "cards-icon",
      match: (s) => comps(s).filter((c) => isContainer(c) && components(c).some((k) => isImage(k) && /default--1\b/.test(k.className))).length >= 2,
      emit: (s, { document: document2, pagePath }) => {
        const before = [];
        const after = [];
        const rows = [];
        comps(s).forEach((c) => {
          if (isContainer(c) && components(c).some(isImage)) {
            const cc = components(c);
            const icon = imageEl(cc.find(isImage), document2);
            const texts = [];
            cc.filter(isText).forEach((t) => texts.push(...textEls(t, document2)));
            if (texts[0] && texts[0].tagName === "P") {
              const first = texts[0];
              const lead = first.firstElementChild;
              const h = el(document2, "h3");
              if (lead && /^(STRONG|B)$/.test(lead.tagName) && !norm(first.textContent.slice(0, first.textContent.indexOf(lead.textContent)))) {
                h.append(...lead.childNodes);
                lead.remove();
                while (first.firstChild && (first.firstChild.nodeName === "BR" || first.firstChild.nodeType === 3 && !norm(first.firstChild.textContent))) first.firstChild.remove();
                texts.splice(0, 1, h, ...norm(first.textContent) ? [first] : []);
              } else {
                h.append(...first.childNodes);
                texts[0] = h;
              }
            }
            const iconP = el(document2, "p");
            if (icon) iconP.append(icon);
            rows.push([[iconP, ...texts]]);
          } else if (!rows.length) {
            if (isText(c)) before.push(...textEls(c, document2));
          } else if (isText(c)) after.push(...textEls(c, document2));
          else if (isButton(c)) {
            const b = buttonEl(c, document2, pagePath);
            if (b) after.push(b);
          }
        });
        return [...before, block(document2, "Cards (icons)", rows), ...after];
      }
    },
    {
      // two (or more) side-by-side text columns, each with its own CTA ("Join … today")
      name: "columns-cta",
      match: (s) => comps(s).filter((c) => isContainer(c) && components(c).some(isButton) && components(c).some(isText) && !components(c).some(isImage)).length >= 2,
      emit: (s, { document: document2, pagePath }) => {
        const before = [];
        const cells = [];
        comps(s).forEach((c) => {
          if (isContainer(c) && components(c).some(isButton)) cells.push(defaultContent(c, document2, pagePath));
          else if (!cells.length && isText(c)) before.push(...textEls(c, document2));
        });
        cells.forEach((cell) => {
          if (cell[0] && /^H[23]$/.test(cell[0].tagName)) {
            const h = el(document2, "h3");
            h.append(...cell[0].childNodes);
            cell[0] = h;
          }
        });
        return [...before, block(document2, "Columns (cta)", [cells])];
      }
    },
    {
      // an image beside a gray-bordered text card (`container--border--gray`): the
      // Columns (feature) row — framed in its dark panel, or `unframed` without one
      name: "columns-feature",
      match: (s) => deep(s).some(isImage) && !!s.querySelector(".container--border--gray") && !comps(s).some(isButton),
      emit: (s, { document: document2 }) => {
        const card = s.querySelector(".container--border--gray");
        const img = deep(s).find((c) => isImage(c) && !card.contains(c));
        const texts = [];
        deep(card).filter(isText).forEach((t) => texts.push(...textEls(t, document2)));
        const i = imageEl(img, document2);
        const imgFirst = !!(img.compareDocumentPosition(card) & 4);
        const cells = imgFirst ? [[i], texts] : [texts, [i]];
        const framed = s.getAttribute("data-bg") === "dark";
        const opts = framed ? featureOptions(img) : ["unframed"];
        return [block(document2, opts.length ? `Columns (feature, ${opts.join(", ")})` : "Columns (feature)", [cells])];
      }
    },
    {
      // heading + intro + two photos side by side + CTA ("USTA Coaching Network"); the heading
      // + intro may already be split off as their own narrow section (coachtennis "Find your
      // perfect fit": only the photos + the CTA are left)
      name: "columns-photos",
      match: (s) => {
        const d = comps(s);
        return d.filter(isImage).length === 2 && d.some((c) => isText(c) || isButton(c)) && !d.some(isContainer);
      },
      emit: (s, { document: document2, pagePath }) => {
        const before = [];
        const after = [];
        const imgs = [];
        comps(s).forEach((c) => {
          if (isImage(c)) {
            const i = imageEl(c, document2);
            if (i) imgs.push([i]);
          } else if (isText(c)) (imgs.length ? after : before).push(...textEls(c, document2));
          else if (isButton(c)) {
            const b = buttonEl(c, document2, pagePath);
            if (b) (imgs.length ? after : before).push(b);
          }
        });
        return [...before, block(document2, "Columns (photos)", [imgs]), ...after];
      }
    },
    {
      // dark panel: heading + intro + CTA beside a stack of topic cards → Discussion Boards
      name: "discussion-boards",
      match: (s) => s.getAttribute("data-bg") === "dark" && deep(s).some(isButton) && [...s.querySelectorAll(".container")].filter(isTopicCard).length >= 2,
      emit: (s, { document: document2 }) => {
        const topics = [...s.querySelectorAll(".container")].filter(isTopicCard);
        const intro = [];
        deep(s).filter((c) => !topics.some((t) => t.contains(c))).forEach((c) => {
          if (isText(c)) intro.push(...textEls(c, document2));
          else if (isButton(c)) {
            const a = c.querySelector("a");
            if (a) {
              const p = el(document2, "p");
              const l = el(document2, "a");
              l.href = a.getAttribute("href");
              l.textContent = norm(a.textContent);
              p.append(l);
              intro.push(p);
            }
          }
        });
        const rows = [[intro]];
        topics.forEach((t) => {
          const ps = components(t).filter(isText).map((c) => {
            const p = el(document2, "p");
            p.textContent = norm(c.textContent);
            return p;
          });
          rows.push([[ps[0]], ps.slice(1)]);
        });
        return [block(document2, "Discussion Boards", rows)];
      }
    },
    {
      // testimonial cards (`container--inner-full-height`, italic quote + name + role)
      name: "cards-quote",
      // (quote cards: `container--inner-full-height` cards, or grey-outlined ones — inclusion summit)
      match: (s) => quoteCards(s).length >= 2,
      emit: (s, { document: document2 }) => {
        const quotes = quoteCards(s);
        const lead = [];
        comps(s).forEach((c) => {
          if (isText(c) && !quotes.some((q) => q.contains(c))) lead.push(...textEls(c, document2));
        });
        const rows = quotes.map((q) => [[...q.querySelectorAll(".cmp-text p")].filter((x) => norm(x.textContent)).map((x) => {
          const p = el(document2, "p");
          p.textContent = norm(x.textContent);
          return p;
        })]);
        const outlined = quotes.some((q) => /container--border--/.test(q.className));
        return [...lead, block(document2, outlined ? "Cards (quote)" : "Cards (quote, testimonial)", rows)];
      }
    },
    {
      // a rounded COLOUR panel (blue fill — main's `banner-stacked` handles the white-outlined
      // one): heading + copy on the left, ONE CTA in its own column at the right ("Bring a USTA
      // Coaching Workshop to Your Facility") → Banner (stacked[, blue])
      name: "banner-stacked-colour",
      match: (s) => /container--border-radius--top-left\b/.test(s.className) && ["blue", "lime"].includes(s.getAttribute("data-bg")) && !deep(s).some(isImage) && !deep(s).some(isListRow) && deep(s).filter(isButton).length === 1 && comps(s).some((c) => isContainer(c) && components(c).some(isText) && !components(c).some(isButton)),
      emit: (s, { document: document2, pagePath }) => {
        const cell = [];
        deep(s).filter(isText).forEach((t, i) => textEls(t, document2, { headingLevel: i === 0 ? 2 : 0 }).forEach((k) => {
          if (/^H/.test(k.tagName)) k.innerHTML = k.textContent;
          cell.push(k);
        }));
        const b = buttonEl(deep(s).find(isButton), document2, pagePath);
        return [block(document2, s.getAttribute("data-bg") === "lime" ? "Banner (stacked)" : "Banner (stacked, blue)", [[cell, b ? b.querySelector("a") : ""]])];
      }
    },
    {
      // a filled WHITE text card beside an image component, no CTA (maintenance page "We'll be
      // back to serve you soon!") → Columns (media): cells in source order (card copy | image)
      name: "columns-media-card",
      match: (s) => {
        const d = comps(s).filter((c) => kind(c) !== "separator");
        return d.length === 2 && d.some(isImage) && d.some((c) => isContainer(c) && c.getAttribute("data-bg-color") === "rgb(255, 255, 255)" && deep(c).some(isText) && !deep(c).some(isButton));
      },
      emit: (s, { document: document2 }) => {
        const cells = comps(s).filter((c) => kind(c) !== "separator").map((c) => {
          if (isImage(c)) {
            const i = imageEl(c, document2);
            return i ? [i] : "";
          }
          const cell = [];
          deep(c).filter((t) => isText(t) && norm(t.textContent)).forEach((t) => cell.push(...textEls(t, document2, { plain: true })));
          return cell;
        });
        const crop = cropOptions(comps(s).find(isImage));
        const card = comps(s).find((c) => isContainer(c));
        const firstText = card && deep(card).find((t) => isText(t) && norm(t.textContent));
        const opts = [...firstText && isUstaSans(firstText) ? ["display"] : [], ...crop];
        return [block(document2, opts.length ? `Columns (media, ${opts.join(", ")})` : "Columns (media)", [cells])];
      }
    },
    {
      // a photo tile (container background image, no text) beside a white card with a
      // heading + CTA ("Discover our learning pathway") → Columns (media), in source order
      name: "columns-media-bg",
      match: (s) => {
        const d = comps(s).filter(isContainer);
        return d.length === 2 && !s.querySelector("h1") && d.some((c) => !!c.querySelector(".cmp-container[data-desktop-background-image]") && !deep(c).some(isText)) && d.some((c) => deep(c).some(isText) && deep(c).some(isButton));
      },
      emit: (s, { document: document2, pagePath }) => {
        const cells = comps(s).filter(isContainer).map((c) => {
          const bgC = c.querySelector(".cmp-container[data-desktop-background-image]");
          if (bgC && !deep(c).some(isText)) {
            const img = el(document2, "img");
            img.src = bgC.getAttribute("data-desktop-background-image");
            img.alt = "";
            return [img];
          }
          const cell = [];
          deep(c).forEach((k) => {
            if (isText(k)) cell.push(...textEls(k, document2));
            else if (isButton(k)) {
              const b = buttonEl(k, document2, pagePath);
              if (b) {
                const q = el(document2, "p");
                q.append(b.querySelector("a"));
                cell.push(q);
              }
            }
          });
          return cell;
        });
        return [block(document2, "Columns (media)", [cells])];
      }
    },
    {
      // text column(s) beside an image (the desktop copy of a media row)
      name: "columns-media-row",
      // the image must sit BESIDE the text (another left edge): an image stacked between
      // copy at the same left edge (the courses intro infographic) is default content
      match: (s) => {
        const d = comps(s);
        const imgs = d.filter(isImage);
        const texts = d.filter((c) => isText(c) || isContainer(c) && components(c).some(isText));
        const x = (c) => c.getAttribute("data-x");
        return imgs.length > 0 && texts.length > 0 && imgs.some((i) => texts.some((t) => x(t) !== x(i)));
      },
      emit: (s, { document: document2, pagePath }) => {
        const d = comps(s);
        const imgC = d.find(isImage);
        const textCell = [];
        d.filter((c) => c !== imgC).forEach((c) => {
          if (isText(c)) textCell.push(...textEls(c, document2, { headingLevel: fontSize(c) >= 40 ? 2 : 0 }));
          else if (isContainer(c)) textCell.push(...defaultContent(c, document2, pagePath).map((k) => k));
          else if (isButton(c)) {
            const b = buttonEl(c, document2, pagePath);
            if (b) textCell.push(b);
          }
        });
        const img = imageEl(imgC, document2);
        const imgFirst = Number(imgC.getAttribute("data-x") || 0) < Number((d.find((c) => c !== imgC) || imgC).getAttribute("data-x") || 0);
        const cells = imgFirst ? [img, textCell] : [textCell, img];
        const crop = cropOptions(imgC);
        return [block(document2, crop.length ? `Columns (${crop.join(", ")})` : "Columns", [cells])];
      }
    }
  ];
  function markPhoneImages(main) {
    main.querySelectorAll('.image[class*="aem-GridColumn--default--hide"]').forEach((c) => {
      const next = c.nextElementSibling;
      const img = c.querySelector("img");
      if (!img || !isImage(next) || /aem-GridColumn--default--hide/.test(next.className)) return;
      next.setAttribute("data-phone-image", img.getAttribute("src") || img.getAttribute("data-src") || "");
      next.setAttribute("data-phone-alt", img.getAttribute("alt") || "");
    });
  }
  function markPhoneOnlyImages(main) {
    main.querySelectorAll('.image[class*="aem-GridColumn--default--hide"]').forEach((c) => {
      const siblings = [...c.parentElement.children].filter((k) => k !== c && k.querySelector && (isImage(k) || k.querySelector("img")));
      if (siblings.some((k) => !/aem-GridColumn--default--hide/.test(k.className))) return;
      const panel = c.closest(".cmp-container[data-desktop-background-image]");
      const own = c.parentElement.closest(".container");
      const alone = own && components(own).length === 1;
      if (!panel && !alone) return;
      c.setAttribute("data-phone-only", "");
      c.className = c.className.replace(/aem-GridColumn--default--hide/g, "aem-GridColumn--default--phone-only");
    });
  }
  function splitClauseNumbers(out, document2) {
    const blank = (n) => n.nodeType === 3 && !n.textContent.trim();
    out.querySelectorAll("strong, b").forEach((strong) => {
      const kids = [...strong.childNodes];
      let i = 0;
      while (i < kids.length && (kids[i].nodeName === "BR" || blank(kids[i]))) i += 1;
      const t = kids[i];
      const next = kids.slice(i + 1).find((n) => !blank(n));
      if (!t || t.nodeType !== 3 || !next || next.nodeName !== "U") return;
      const m = t.textContent.match(/^\s*(\d{1,2}|[A-Z])\.\s*$/);
      if (!m) return;
      let prev = strong.previousSibling;
      while (prev && blank(prev)) prev = prev.previousSibling;
      const brInside = kids.slice(0, i).some((n) => n.nodeName === "BR");
      if (prev && prev.nodeName !== "BR" && !brInside) return;
      kids.slice(0, i).forEach((n) => strong.before(n));
      t.remove();
      while (strong.firstChild && blank(strong.firstChild)) strong.firstChild.remove();
      const num = el(document2, strong.tagName.toLowerCase());
      num.textContent = `${m[1]}.`;
      strong.before(num, document2.createTextNode(" "));
    });
  }
  var import_landing_page_v1_default = {
    onLoad: ({ document: document2 }) => {
      const unsub = document2.querySelector(".aem-lead-unsubscribe");
      if (unsub) {
        try {
          const xhr = new (document2.defaultView || window).XMLHttpRequest();
          xhr.open("GET", document2.location.href.split("#")[0], false);
          xhr.send();
          const raw = new DOMParser().parseFromString(xhr.responseText, "text/html");
          const v = raw.querySelector("v-lead-unsubscribe");
          if (v) {
            const o = {};
            [...v.attributes].forEach((x) => {
              o[x.name] = x.value;
            });
            unsub.setAttribute("data-unsubscribe-props", JSON.stringify(o));
          }
          const api = (xhr.responseText.match(/"apiEndpoint"\s*:\s*"(https:\/\/[^"]+)"/) || [])[1];
          if (api) unsub.setAttribute("data-api-endpoint", api);
        } catch (e) {
        }
      }
      if (document2.querySelector(".aem-person-card")) {
        try {
          const xhr = new (document2.defaultView || window).XMLHttpRequest();
          xhr.open("GET", document2.location.href.split("#")[0], false);
          xhr.send();
          const raw = new DOMParser().parseFromString(xhr.responseText, "text/html");
          const live = [...document2.querySelectorAll(".aem-person-card")];
          [...raw.querySelectorAll("v-person-card")].forEach((v, i) => {
            if (!live[i]) return;
            live[i].setAttribute("data-person-props", JSON.stringify({ short: v.getAttribute("description") || "", long: v.getAttribute("long-description") || "" }));
          });
        } catch (e) {
        }
      }
      document2.querySelectorAll(".cmp-text p").forEach((q) => {
        if (q.textContent.replace(/\s/g, "") || q.querySelector("img")) return;
        const host = q.closest(".text");
        if (q.getBoundingClientRect().height === 0 && host && host.getBoundingClientRect().height > 0) q.setAttribute("data-collapsed", "");
        q.textContent = BLANK;
      });
      document2.querySelectorAll(".text").forEach((t) => {
        const q = t.querySelector(".cmp-text > :not(.cmp-text__icon)");
        if (q) t.setAttribute("data-align", getComputedStyle(q).textAlign);
      });
      document2.querySelectorAll(".aem-GridColumn, .cmp-container, .container").forEach((e) => {
        const r = e.getBoundingClientRect();
        e.setAttribute("data-h", String(Math.round(r.height)));
        e.setAttribute("data-x", String(Math.round(r.left)));
      });
      document2.querySelectorAll(".container").forEach((c) => {
        const inner = c.querySelector(":scope > .cmp-container");
        const bg = inner ? getComputedStyle(inner).backgroundColor : "";
        if (bg) c.setAttribute("data-bg-color", bg);
        if (inner && /gradient\(/.test(getComputedStyle(inner).backgroundImage)) c.setAttribute("data-bg", "gradient");
        else if (bg === "rgb(3, 115, 243)") c.setAttribute("data-bg", "blue");
        else if (bg === "rgb(207, 255, 5)") c.setAttribute("data-bg", "lime");
        else if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "rgb(0, 0, 0)") c.setAttribute("data-bg", "dark");
      });
      document2.querySelectorAll(".button").forEach((b) => {
        const a = b.querySelector("a, button");
        const bg = a ? getComputedStyle(a).backgroundColor : "";
        if (bg === "rgba(0, 0, 0, 0)" || bg === "rgb(0, 0, 0)") b.setAttribute("data-btn", "outline");
        else if (bg === "rgb(207, 255, 5)") b.setAttribute("data-btn", "lime");
      });
    },
    transform: (payload) => {
      const { document: document2, params } = payload;
      const url = params.originalURL;
      const pagePath = pathOf(url);
      const main = document2.querySelector("main") || document2.body;
      const leadForm = hasLeadForm(document2);
      transform("beforeTransform", main, payload);
      const theme = themeOf(pagePath);
      if (IMAGE_PAIR_THEMES.includes(theme)) markPhoneImages(main);
      markPhoneOnlyImages(main);
      main.querySelectorAll('[class*="aem-GridColumn--default--hide"]').forEach((e) => e.remove());
      const { root, skip } = contentRoot(main);
      if (!root) throw new Error("landing-page content grid not found");
      prepareSections(root, document2, skip);
      const out = document2.createElement("div");
      const report = [];
      let first = true;
      [...root.children].forEach((s) => {
        if (skip(s) || !norm(s.textContent) && !s.querySelector("img")) return;
        emitSection(s, { document: document2, pagePath }).forEach(({ name, nodes, styles, join, meta }) => {
          if (!nodes.length) return;
          if (join && !first) {
            const last = [...out.children].pop();
            const isMeta = last && last.tagName === "TABLE" && /section metadata/i.test(last.rows[0]?.textContent || "");
            if (isMeta) last.before(...nodes);
            else out.append(...nodes);
            report.push(`+${name}`);
            return;
          }
          if (!first) out.append(document2.createElement("hr"));
          first = false;
          out.append(...nodes);
          const cells = { ...styles.length ? { Style: styles.join(", ") } : {}, ...meta || {} };
          if (Object.keys(cells).length) out.append(block(document2, "Section Metadata", cells));
          report.push(name);
        });
      });
      finalizeOutput(out, document2);
      if (theme === "terms") splitClauseNumbers(out, document2);
      out.querySelectorAll('a[href^="/content/dam/"]').forEach((a) => {
        a.setAttribute("href", `${BASE}${a.getAttribute("href")}`);
      });
      out.append(document2.createElement("hr"), metadata(document2, theme, leadForm));
      transform("afterTransform", out, payload);
      WebImporter.rules.adjustImageUrls(out, url, params.originalURL);
      document2.body.replaceChildren(out);
      transform2("afterTransform", document2.body, payload);
      return [{ element: out, path: pagePath, report: { title: document2.title, template: TEMPLATE, sections: report.join(" | ") } }];
    }
  };
  function prepareSections(root, document2, skip) {
    [...root.children].forEach((k) => {
      if (!isContainer(k) || skip(k) || !/container--outer-gutter-paddings/.test(k.className)) return;
      const kids = components(k);
      const sectionLike = kids.filter((c) => isContainer(c) && /container--(top|bottom)-margin--/.test(c.className) || /^(core-tabs|aem-events-list)\b/.test(c.className || ""));
      const titled = sectionLike.length === 1 && kids.some((c) => isText(c) && c.querySelector("h1"));
      if (sectionLike.length >= 2 || titled) {
        kids.forEach((c) => c.setAttribute("data-in-wrapper", ""));
        if (titled && /container--(top|bottom)-margin--36\b/.test(k.className)) kids.forEach((c) => c.setAttribute("data-margin-36", ""));
        k.replaceWith(...kids);
      }
    });
    const headed = (c) => isContainer(c) && deep(c).some((t) => isText(t) && isUstaSans(t) && fontSize(t) >= 40);
    [...root.children].forEach((k) => {
      if (!isContainer(k) || skip(k) || /container--(padding|border)--/.test(k.className) || k.getAttribute("data-bg")) return;
      const kids = components(k).filter((c) => kind(c) !== "separator");
      if (kids.length >= 2 && kids.every(headed) && !kids.every(isPackageTier)) k.replaceWith(...kids);
    });
    const bannerKind = KINDS.find((kd) => kd.name === "banner-centered");
    [...root.children].forEach((k) => {
      if (!isContainer(k) || skip(k)) return;
      const list = comps(k);
      const ai = list.findIndex((c) => kind(c) === "accordion");
      if (ai < 0) return;
      list.slice(ai + 1).filter((c) => isContainer(c) && /container--border-radius--top-left/.test(c.className)).reverse().forEach((c) => {
        c.setAttribute("data-faq-band", "");
        if (bannerKind.match(c)) k.after(c);
        else c.removeAttribute("data-faq-band");
      });
    });
    const loose = (k) => !isContainer(k) && !skip(k) && /^(text|image|button|separator|embed|iframetext|accordion|tags|core-tabs|aem-events-list)\b/.test(k.className || "");
    [...root.children].forEach((k) => {
      if (!loose(k)) return;
      const prev = k.previousElementSibling;
      if (prev && prev.hasAttribute("data-loose-run")) {
        prev.append(k);
        return;
      }
      const run = document2.createElement("div");
      run.setAttribute("data-loose-run", "");
      k.replaceWith(run);
      run.append(k);
    });
    root.querySelectorAll(":scope > [data-loose-run]").forEach((r) => {
      if (norm(r.textContent)) r.setAttribute("data-loose-text", "");
    });
    return [...root.children];
  }
  function finalizeOutput(out, document2) {
    out.querySelectorAll("table table").forEach((t) => {
      const frag = document2.createDocumentFragment();
      [...t.querySelectorAll("tr")].slice(1).forEach((tr) => [...tr.children].forEach((td) => {
        const kids = [...td.childNodes];
        if (kids.some((n) => n.nodeType === 1 && /^(P|H[1-6]|UL|OL)$/.test(n.tagName))) frag.append(...kids);
        else {
          const q = el(document2, "p");
          q.append(...kids);
          frag.append(q);
        }
      }));
      t.replaceWith(frag);
    });
    out.querySelectorAll("p").forEach((q) => {
      if (q.textContent.includes(BLANK)) {
        q.textContent = q.textContent.replace(BLANK, "");
        if (!norm(q.textContent) && !q.querySelector("img")) q.remove();
      }
    });
    out.querySelectorAll("a[href]").forEach((a) => {
      const m = a.getAttribute("href").match(/^(?:https?:\/\/(?:www\.)?ustacoaching\.com)?(\/(?:en|es)(?:\/[^?#]*)?)\.html([?#].*)?$/);
      if (m) a.setAttribute("href", m[1] + (m[2] || ""));
    });
  }

  // tools/importer/import-news-listing-v1.js
  var SOURCE_ROOT = /^\/content\/coaching(?=\/)/;
  var toEdsPath = (p) => (p || "").replace(SOURCE_ROOT, "").replace(/\.html$/, "");
  var props = (c) => {
    try {
      return JSON.parse(c.getAttribute("data-news-props") || "{}");
    } catch (e) {
      return {};
    }
  };
  var comp = (s, sel) => s.matches && s.matches(sel) ? s : s.querySelector(sel);
  var link = (document2, href) => {
    const a = el(document2, "a");
    a.href = href;
    a.textContent = href;
    return a;
  };
  var text = (html) => {
    const d = document.createElement("div");
    d.innerHTML = html || "";
    return norm(d.textContent);
  };
  var NEWS_KINDS = [
    {
      name: "featured-article",
      match: (s) => !!comp(s, ".aem-featured-article"),
      // (a button sharing the section — news.html "See More" under the last tile — follows it)
      emit: (s, { document: document2, pagePath }) => [...[...s.querySelectorAll(".aem-featured-article"), ...s.matches(".aem-featured-article") ? [s] : []].map((c) => {
        const p = props(c);
        const opts = [p.view === "default" ? "display" : "", p["image-position"] === "right" ? "media-right" : ""].filter(Boolean);
        const rows = [["Item", String((Number(p[":displayed-item-number"]) || 0) + 1)]];
        if (p["button-text"] && p[":hide-button"] !== "true") rows.push(["Button", p["button-text"]]);
        if (p["background-color"]) rows.push(["Background", p["background-color"]]);
        return block(document2, opts.length ? `Featured Article (${opts.join(", ")})` : "Featured Article", rows);
      }), ...comps(s).filter(isButton).map((b) => buttonEl(b, document2, pagePath)).filter(Boolean)]
    },
    {
      name: "article-list",
      match: (s) => !!comp(s, ".aem-latest-articles-list"),
      emit: (s, { document: document2 }) => [...s.querySelectorAll(".aem-latest-articles-list"), ...s.matches(".aem-latest-articles-list") ? [s] : []].map((c) => {
        const p = props(c);
        return block(document2, "Article List", [
          ["Start", String((Number(p[":offset"]) || 0) + 1)],
          ["Count", String(Number(p[":limit"]) || 4)]
        ]);
      })
    },
    {
      name: "article-search",
      match: (s) => !!comp(s, ".aem-search-bar"),
      emit: (s, { document: document2, pagePath }) => {
        const p = props(comp(s, ".aem-search-bar"));
        const results = toEdsPath(p["redirect-page"]) || pagePath;
        const rows = [
          ["Label", p["aria-label"] || ""],
          ["Placeholder", p["placeholder-text"] || ""],
          ["Button", p["button-label"] || ""],
          ["Results Page", link(document2, results)],
          ["All Topics", p["all-topics-label"] || ""]
        ];
        let topics = [];
        try {
          topics = JSON.parse(p[":topics"] || "[]");
        } catch (e) {
          topics = [];
        }
        topics.forEach((t) => {
          const title = typeof t === "string" ? t : t.title || t.label || t.name || "";
          if (title) rows.push(["Topic", title]);
        });
        return [block(document2, "Article Search", rows.filter((r) => r[1]))];
      }
    },
    {
      // the results widget shares its source section with the breadcrumb above it
      name: "article-results",
      match: (s) => !!comp(s, ".aem-article-search-results"),
      emit: (s, { document: document2 }) => {
        const out = [];
        if (comp(s, ".cmp-breadcrumb")) out.push(block(document2, "Breadcrumb", [[""]]));
        const c = comp(s, ".aem-article-search-results");
        const p = props(c);
        let sorters = [];
        let templates = [];
        try {
          sorters = JSON.parse(p[":sorters"] || "[]");
        } catch (e) {
          sorters = [];
        }
        try {
          templates = JSON.parse(p[":templates"] || "[]");
        } catch (e) {
          templates = [];
        }
        sorters.sort((a, b) => (b.appliedByDefault === "true") - (a.appliedByDefault === "true"));
        const sortLabel = norm((c.querySelector(".v-article-search-results__sorting-button") || {}).textContent || "").split(":")[0];
        const article = templates.find((t) => /article-page$/.test(t.templatePath || "")) || templates[0] || {};
        const rows = [["Title", p.title || ""]];
        if (sortLabel) rows.push(["Sort Label", `${sortLabel}:`]);
        sorters.forEach((x) => rows.push(["Sort", x.sorterTitle || "", x.sortOrder || "desc"]));
        rows.push(["Page Size", String(Number(p[":page-size"]) || 10)]);
        rows.push(["Show More", p["pagination-button-text"] || ""]);
        rows.push(["Button", article.articleButtonText || ""]);
        rows.push(["Empty Message", text(p["empty-message"])]);
        out.push(block(document2, "Article Results", rows.filter((r) => r[1])));
        return out;
      }
    }
  ];
  KINDS.unshift(...NEWS_KINDS);
  var WIDGETS = [
    ["v-featured-article", ".aem-featured-article"],
    ["v-latest-articles-list", ".aem-latest-articles-list"],
    ["v-search-bar", ".aem-search-bar"],
    ["v-article-search-results", ".aem-article-search-results"]
  ];
  var import_news_listing_v1_default = {
    onLoad: (payload) => {
      const { document: document2 } = payload;
      try {
        const xhr = new (document2.defaultView || window).XMLHttpRequest();
        xhr.open("GET", document2.location.href.split("#")[0], false);
        xhr.send();
        const raw = new DOMParser().parseFromString(xhr.responseText, "text/html");
        WIDGETS.forEach(([tag, sel]) => {
          const live = [...document2.querySelectorAll(sel)];
          [...raw.querySelectorAll(tag)].forEach((v, i) => {
            if (!live[i]) return;
            const o = {};
            [...v.attributes].forEach((a) => {
              o[a.name] = a.value;
            });
            live[i].setAttribute("data-news-props", JSON.stringify(o));
          });
        });
      } catch (e) {
      }
      const crumb = document2.querySelector("main .cmp-breadcrumb__item--active, .cmp-breadcrumb__item--active");
      if (crumb) document2.body.setAttribute("data-breadcrumb-title", norm(crumb.textContent));
      import_landing_page_v1_default.onLoad(payload);
    },
    transform: (payload) => {
      const crumb = payload.document.body.getAttribute("data-breadcrumb-title");
      const out = import_landing_page_v1_default.transform(payload);
      if (crumb) {
        out.forEach(({ element }) => {
          const meta = [...element.querySelectorAll("table")].find((t) => /^metadata$/i.test(norm(t.rows[0] && t.rows[0].textContent)));
          if (!meta) return;
          const tr = payload.document.createElement("tr");
          [payload.document.createElement("td"), payload.document.createElement("td")].forEach((td, i) => {
            td.textContent = i ? crumb : "Breadcrumb Title";
            tr.append(td);
          });
          (meta.tBodies[0] || meta).append(tr);
        });
      }
      return out;
    }
  };
  return __toCommonJS(import_news_listing_v1_exports);
})();
