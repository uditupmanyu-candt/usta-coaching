#!/usr/bin/env python3
"""
Builds the customer test workbook for the forms work from docs/testing/forms-test-cases.json:
  docs/testing/USTA-Coaching-Forms-Test-Cases.xlsx
Sheets: Read me · Test cases (one row per case, Pass / Fail column) · Package matrix (form × test
user) · Test users · Summary. Standard library only (an .xlsx is a zip of XML files).

Usage: python3 tools/testing/build-test-report.py
"""
import json
import zipfile
from collections import Counter, OrderedDict
from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'docs' / 'testing' / 'forms-test-cases.json'
OUT = ROOT / 'docs' / 'testing' / 'USTA-Coaching-Forms-Test-Cases.xlsx'

PERSONAS = OrderedDict([
    ('signed-out', 'Signed out'),
    ('no-membership', 'Signed in, no membership'),
    ('approved-no-membership', 'Safe Play approved, no membership'),
    ('baseline', 'Baseline member'),
    ('rally', 'Rally member'),
    ('pro', 'Pro member'),
    ('pro-plus', 'Pro Plus member'),
    ('pending-expiration', 'Pro member, cancelled (active until it ends)'),
    ('lapsed', 'Lapsed member (expired)'),
    ('suspended', 'Suspended member (Safe Play)'),
    ('inactive', 'Inactive membership'),
    ('canceled', 'Cancelled membership'),
    ('under-18', 'Under 18, no membership'),
    ('school-partner', 'Pro member, school partner (invitations received)'),
    ('new-school-partner', 'Rally member, school partner (no invitations yet)'),
    ('school-coach', 'Pro member, PE teacher + school team coach'),
])

READY = OrderedDict([
    ('Now', 'Can be tested now on the branch preview.'),
    ('After DA upload', 'Needs the updated form sheet in DA (preview + publish).'),
    ('After the next code push', 'Needs the latest code pushed to the branch.'),
    ('After the next code push + DA upload', 'Needs both of the above.'),
    ('After merge to main', 'Live site (aem.live): needs the code merged to main.'),
])

data = json.loads(SRC.read_text())
# our own pre-check run (docs/testing/results/group*.json), shown next to the customer's columns
PRE = {}
PRE_INFO = []
for f in sorted((ROOT / 'docs' / 'testing' / 'results').glob('group*.json')):
    r = json.loads(f.read_text())
    PRE.update(r.get('results', {}))
    PRE_INFO.append(f"{r.get('tested', '')}: {r.get('where', '')}")
HOST = data['host'].rstrip('/')
cases = data['cases']
matrix = data['matrix']


def full_url(url):
    return url if url.startswith('http') else f'{HOST}{url}'


def col(n):
    s = ''
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


# styles: 0 default · 1 header · 2 wrap · 3 link · 4 title · 5 bold wrap
STYLES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="4">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font>
<font><b/><sz val="14"/><name val="Calibri"/></font>
</fonts>
<fills count="3">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF1F1F1F"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFD0D0D0"/></left><right style="thin"><color rgb="FFD0D0D0"/></right><top style="thin"><color rgb="FFD0D0D0"/></top><bottom style="thin"><color rgb="FFD0D0D0"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>"""


class Sheet:
    def __init__(self, name, widths, freeze=None, autofilter=False):
        self.name = name
        self.widths = widths
        self.freeze = freeze
        self.autofilter = autofilter
        self.rows = []
        self.links = []  # (ref, url)
        self.validations = []  # (sqref, list)

    def add(self, values, style=2, link_cols=()):
        r = len(self.rows) + 1
        cells = []
        for i, v in enumerate(values, start=1):
            ref = f'{col(i)}{r}'
            st = style
            if i in link_cols and v:
                self.links.append((ref, v))
                st = 3
            cells.append((ref, '' if v is None else str(v), st))
        self.rows.append(cells)
        return r

    def xml(self):
        out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
               '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
               'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">']
        if self.freeze:
            out.append(f'<sheetViews><sheetView workbookViewId="0"><pane ySplit="{self.freeze - 1}" '
                       f'topLeftCell="A{self.freeze}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>')
        out.append('<cols>' + ''.join(
            f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(self.widths, 1)) + '</cols>')
        out.append('<sheetData>')
        for idx, cells in enumerate(self.rows, 1):
            out.append(f'<row r="{idx}">')
            for ref, v, st in cells:
                if v == '':
                    out.append(f'<c r="{ref}" s="{st}"/>')
                else:
                    out.append(f'<c r="{ref}" s="{st}" t="inlineStr"><is><t xml:space="preserve">{escape(v)}</t></is></c>')
            out.append('</row>')
        out.append('</sheetData>')
        if self.autofilter and self.rows:
            out.append(f'<autoFilter ref="A{self.autofilter}:{col(len(self.widths))}{len(self.rows)}"/>')
        if self.validations:
            out.append(f'<dataValidations count="{len(self.validations)}">')
            for sqref, items in self.validations:
                formula = escape('"' + ','.join(items) + '"')
                out.append(f'<dataValidation type="list" allowBlank="1" showDropDown="0" sqref="{sqref}">'
                           f'<formula1>{formula}</formula1></dataValidation>')
            out.append('</dataValidations>')
        if self.links:
            out.append('<hyperlinks>' + ''.join(
                f'<hyperlink ref="{ref}" r:id="rId{i}"/>' for i, (ref, _) in enumerate(self.links, 1)) + '</hyperlinks>')
        out.append('<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>')
        out.append('</worksheet>')
        return ''.join(out)

    def rels(self):
        if not self.links:
            return None
        return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                + ''.join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/'
                          f'relationships/hyperlink" Target="{escape(url)}" TargetMode="External"/>'
                          for i, (_, url) in enumerate(self.links, 1))
                + '</Relationships>')


# ---------------------------------------------------------------- Read me
readme = Sheet('Read me', [26, 110])
readme.add(['USTA Coaching — forms test cases (Batches 1–4)', ''], style=4)
readme.add(['', ''], style=0)
rows = [
    ('Where to test', f'{HOST} (branch complex-formsv3: it holds the work of every batch, incl. My Schools and the audit corrections). '
                      'The published site (main) gets it after the merge.'),
    ('Test users', 'Add ?as=<test user> to a link (e.g. ?as=rally). A "Previewing as …" note confirms it. The choice stays '
                   'for that browser tab; ?as=off clears it. Test users only work on the preview (…aem.page), never on the '
                   'live site. See the "Test users" sheet.'),
    ('Sample data', 'On the preview the USTA answers are samples: nothing is saved at USTA and no real account is used. '
                    'Schools: FL / TX / CO / GA (try "lin", "lake"); partners: "ten", "alex"; facilities: "ten", "orlando"; '
                    'any town for "Search by location" (answers as Orlando). Edit records: Team #?id=3101, PE #?id=5201.'),
    ('Address check', 'Add &address-check=suggest (or =none) to imitate USTA\'s address answer; without it no address '
                      'pop-up appears (the real check needs sign-in).'),
    ('How to record', 'Open the link in the "Link" column, follow "Steps", compare with "Expected result", then choose '
                      'Pass / Fail / Blocked in "Result" and add a comment for anything that differs (a screenshot helps).'),
    ('Pre-check', 'The "Pre-check (us)" columns are our own run of every case before handing over ('
                  + '; '.join(sorted(set(PRE_INFO))) + '). The "Result" column is yours.'),
    ('Ready to test', '; '.join(f'{k}: {v}' for k, v in READY.items())),
    ('Not in scope yet', 'Real sign-in, real USTA data and sending saves to USTA (Phase 2); My Schools, Dashboard, '
                         'Learning, My Membership pages (Batch 5). "Search by location" on the live site needs USTA to '
                         'allow our domains on the Google Maps key.'),
    ('Sheets', 'Test cases · Package matrix (what each test user sees on each form) · Source rules (the 102 rules, '
               'their status and the cases that test them) · Test users · Summary.'),
]
for k, v in rows:
    readme.add([k, v], style=5)

# ---------------------------------------------------------------- Test cases
tc = Sheet('Test cases', [13, 16, 18, 34, 22, 46, 26, 60, 60, 20, 14, 36, 12, 40, 12, 34, 12],
           freeze=2, autofilter=1)
tc.add(['ID', 'Batch', 'Area', 'Title', 'Test user', 'Link', 'Before you start', 'Steps', 'Expected result',
        'Ready to test', 'Source rules', 'Notes', 'Pre-check (us)', 'Pre-check note', 'Result', 'Tester comments',
        'Tested on'], style=1)
for c in cases:
    steps = '\n'.join(f'{i}. {s}' for i, s in enumerate(c.get('steps', []), 1))
    expected = '\n'.join(f'• {e}' for e in c.get('expected', []))
    tc.add([c['id'], c['batch'], c.get('area', ''), c.get('title', ''),
            f"{c.get('persona', '')} — {PERSONAS.get(c.get('persona', ''), '')}".strip(' —'),
            full_url(c.get('url', '')), c.get('preconditions', ''), steps, expected, c.get('ready', 'Now'),
            c.get('rules', ''), c.get('notes', ''), PRE.get(c['id'], {}).get('result', 'Not run'),
            PRE.get(c['id'], {}).get('note', ''), '', '', ''], link_cols=(6,))
tc.validations.append((f'O2:O{len(tc.rows)}', ['Pass', 'Fail', 'Blocked', 'Not tested']))

# ---------------------------------------------------------------- Package matrix
forms = list(OrderedDict.fromkeys(m['form'] for m in matrix))
pm = Sheet('Package matrix', [30] + [28] * len(PERSONAS), freeze=2)
pm.add(['Form / entry point'] + [f'{p}\n({PERSONAS[p]})' for p in PERSONAS], style=1)
by = {(m['form'], m['persona']): m for m in matrix}
for f in forms:
    pm.add([f] + [by.get((f, p), {}).get('expected', '') for p in PERSONAS])
pm.add([''] * (len(PERSONAS) + 1), style=0)
pm.add(['Links (one per form, Pro Plus)'] + [''] * len(PERSONAS), style=1)
for f in forms:
    m = by.get((f, 'pro-plus')) or next((x for x in matrix if x['form'] == f), None)
    url = full_url(m.get('url', '')) if m else ''
    pm.add([f, url] + [''] * (len(PERSONAS) - 1), link_cols=(2,))

# ---------------------------------------------------------------- Test users
tu = Sheet('Test users', [26, 46, 60], freeze=2)
tu.add(['Test user (?as=)', 'Who it stands for', 'Example link'], style=1)
for p, label in PERSONAS.items():
    tu.add([p, label, f'{HOST}/en/home/account/edit-profile?as={p}'], link_cols=(3,))
tu.add(['off', 'Clears the test user (back to the real, signed-out state)', f'{HOST}/?as=off'], link_cols=(3,))

# ---------------------------------------------------------------- Summary
sm = Sheet('Summary', [26] + [20] * len(READY) + [10])
sm.add(['Batch'] + list(READY) + ['Total'], style=1)
batches = list(OrderedDict.fromkeys(c['batch'] for c in cases))
counts = Counter((c['batch'], c.get('ready', 'Now')) for c in cases)
for b in batches:
    row = [counts.get((b, r), 0) for r in READY]
    sm.add([b] + row + [sum(row)])
tot = [sum(counts.get((b, r), 0) for b in batches) for r in READY]
sm.add(['All'] + tot + [sum(tot)], style=5)
sm.add([''] * (len(READY) + 2), style=0)
sm.add(['Test users covered', str(len({c.get("persona") for c in cases}))] + [''] * len(READY), style=5)
pre = Counter(PRE.get(c['id'], {}).get('result', 'Not run') for c in cases)
sm.add(['Pre-check (us)', ', '.join(f'{k} {v}' for k, v in pre.items())] + [''] * len(READY), style=5)
sm.add(['Package matrix', f'{len(forms)} forms × {len(PERSONAS)} test users'] + [''] * len(READY), style=5)

# ---------------------------------------------------------------- Source rules (gap analysis)
import re
GAP = (ROOT / 'migration-work' / 'source-logic' / 'gap-analysis.md').read_text()
AREA = {'WP': 'Join wizard & packages', 'QO': 'Quiz, onboarding & Safe Play', 'FG': 'Forms & page gates'}
STATUS = {
    'BUILT': 'Done (works like the source)',
    'PHASE-2': 'Done on our side — waits for sign-in / real USTA data',
    'PARTLY': 'Partly built',
    'MISSING': 'Not built yet',
    'N/A': 'Not applicable',
}
BATCH5 = {'WP-26', 'WP-28', 'WP-29', 'QO-12', 'QO-13', 'FG-2', 'FG-6', 'FG-7', 'FG-38', 'FG-39', 'FG-40', 'FG-41'}
WHY = {
    'WP-22': 'The subscription-vs-checkout choice can be built now; the Stripe step needs sign-in',
    'FG-19': 'Needs payment (Stripe)',
    'WP-31': 'Needs payment (Stripe)',
    'QO-16': 'Needs USTA’s real answer ("already registered")',
    'QO-3': 'Needs sign-in', 'QO-4': 'Needs sign-in', 'QO-17': 'Needs sign-in', 'FG-15': 'Needs sign-in',
    'FG-43': 'Not used by any source page — build only if wanted',
    'QO-24': 'Source editing mode — nothing to build',
}
covered = {}
for c in cases:
    for r in re.findall(r'(?:WP|QO|FG)-\d+', c.get('rules', '')):
        covered.setdefault(r, []).append(c['id'])
rules = []
for m in re.finditer(r'^\| ((?:WP|QO|FG)-\d+) \| ((?:[^|]|\\\|)*?) \| \*{0,2}(BUILT|PARTLY|MISSING|PHASE-2|N/A)', GAP, re.M):
    rid, text, st = m.group(1), m.group(2).replace('\\|', '|').replace('`', ''), m.group(3)
    if rid in WHY:
        why = WHY[rid]
    elif rid in BATCH5:
        why = 'Page not migrated yet (Batch 5: My Schools, Dashboard, membership pages)'
    elif st == 'PHASE-2':
        why = 'Built; the real profile / USTA call comes with sign-in (Phase 2)'
    elif st == 'BUILT':
        why = ''
    else:
        why = ''
    cases_for = covered.get(rid, [])
    how = ', '.join(cases_for) if cases_for else (
        'Checked automatically (USTA request check / form engine)' if st in ('BUILT', 'PHASE-2') else '')
    rules.append((rid, AREA[rid[:2]], text, STATUS[st], why, how))
rs = Sheet('Source rules', [10, 26, 70, 36, 46, 50], freeze=2, autofilter=1)
rs.add(['Rule', 'Area', 'What the current site does (from its code)', 'Status in the new site', 'Why pending',
        'Tested by'], style=1)
order = {'WP': 0, 'QO': 1, 'FG': 2}
for r in sorted(rules, key=lambda x: (order[x[0][:2]], int(x[0][3:]))):
    rs.add(list(r))

sheets = [readme, tc, pm, rs, tu, sm]

# ---------------------------------------------------------------- package
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml',
               '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
               '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
               '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
               '<Default Extension="xml" ContentType="application/xml"/>'
               '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
               '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
               + ''.join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                         for i in range(1, len(sheets) + 1))
               + '</Types>')
    z.writestr('_rels/.rels',
               '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
               '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
               '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
               '</Relationships>')
    z.writestr('xl/workbook.xml',
               '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
               '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
               'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
               + ''.join(f'<sheet name="{escape(s.name)}" sheetId="{i}" r:id="rId{i}"/>' for i, s in enumerate(sheets, 1))
               + '</sheets>'
               + (f'<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">'
                  f"'Test cases'!$A$1:${col(len(tc.widths))}${len(tc.rows)}</definedName></definedNames>")
               + '</workbook>')
    z.writestr('xl/_rels/workbook.xml.rels',
               '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
               '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
               + ''.join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>'
                         for i in range(1, len(sheets) + 1))
               + f'<Relationship Id="rId{len(sheets) + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
               '</Relationships>')
    z.writestr('xl/styles.xml', STYLES)
    for i, s in enumerate(sheets, 1):
        z.writestr(f'xl/worksheets/sheet{i}.xml', s.xml())
        rels = s.rels()
        if rels:
            z.writestr(f'xl/worksheets/_rels/sheet{i}.xml.rels', rels)

print(f'wrote {OUT.relative_to(ROOT)}: {len(cases)} cases, matrix {len(forms)} x {len(PERSONAS)}')
