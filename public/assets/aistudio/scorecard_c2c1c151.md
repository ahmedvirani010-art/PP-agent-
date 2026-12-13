# v4 audit scorecard

Use the same rubric for a baseline and its proposed revision. This is an internal editorial assessment. Weights reflect shop priorities and have no empirical relationship to Etsy ranking, AI selection or sales. Do not compare a legacy total with a v4 total. Rescore the archived version if available.

## Evidence and arithmetic

For every check record ID, observation or excerpt, source location, grade, explanation and next action. Grade 1 when the whole test passes, 0.5 when useful but incomplete, 0 when visibly missing, contradicted or unusable. Use null when evidence is unavailable. An inspected description with no preparation details can score zero. An inaccessible description gets null. Award full credit for a justified absence only where the test explicitly permits it. Flag conflicting facts independently even when the total is high.

Run python3 scripts/score_audit.py with JSON on stdin. Supply "current" and/or "proposed" objects keyed by the IDs below. Omission means unknown. Example input follows.

    {"current":{"S1":1,"A1":0.5,"C1":null},"proposed":{"S1":1,"A1":1}}

Each dimension has five equally weighted checks. Report points earned over assessable points, coverage out of 100 and missing evidence by ID. Give a total /100 only at complete coverage. Full dimension scores equal 20 times the sum of its five grades. Compare changes only for shared IDs. In the example the shared criteria improve from 8.5/11 to 11/11. Do not present that as a sales forecast. For unchanged fields carry forward the same evidence and grades. A proposed mockup brief cannot earn credit as an inspected image.

## S — Etsy SEO · 30 points · 6 each

- S1. Match the product form, learning stage and primary shopping intent. Show the query and why it fits. Separate inferred relevance from verified demand.
- S2. Make the item and differentiator easy to scan. Convert the title checklist in SKILL.md to 1 for 22–25, 0.5 for 15–21, 0 for less. An inaccurate title scores zero.
- S3. Cover distinct relevant phrases with valid tags. Check plural, reordered and category duplicates. Accept fewer than 13 when documented truthful alternatives are exhausted. Hidden tags remain unknown.
- S4. Verify the most specific relevant category and available attributes against the actual editor or current taxonomy. Document any unavailable attributes.
- S5. Use important terms naturally near the opening and retain relevant proven queries where supplied. Check shop language, readable phrasing and absence of keyword lists.

## A — Answer readiness · 25 points · 5 each

- A1. Identify the exact item, activity, quantity and digital format in self-contained text. Distinguish unique items from file variants.
- A2. Give a parent a specific, supported readiness cue and first action in everyday language.
- A3. Give a teacher verified scope, lesson fit and preparation. Describe exceptions to decoding patterns when material.
- A4. Address the most consequential comparison or limitation. Help the buyer distinguish between plausible alternatives without unsupported superiority claims.
- A5. Trace the answers to product evidence. Check consistent names, counts, boundaries and terminology across copy, previews and download. Mark unknown when verification is impossible.

## C — Conversion · 25 points · 5 each

- C1. Inspect the first image at a small crop. Can the buyer recognize the item and read the main message? Record the actual crop or inspection limitation.
- C2. Show legible delivered material and enough steps to understand use. Reject misleading props, unrepresentative pages or unsupported variants.
- C3. Make download contents, file sizes or print options where relevant, assembly and any extra supplies clear. Identify physical versus digital delivery.
- C4. Put the main value before repetitive audience lists. Answer likely objections about suitability, workload and use rights where applicable.
- C5. Demonstrate why the buyer would pay using an actual sequence, sample, saved preparation step or useful bundle comparison. Avoid unsupported savings and urgency.

## D — Differentiation · 15 points · 3 each

- D1. Compare with an observed close alternative. Show a material verified difference. Unavailable competitors mean unknown.
- D2. Demonstrate a buyer benefit beyond a generic word list through a real design choice, sequence, illustration or teaching aid. Avoid claims about what AI can or cannot reproduce.
- D3. Show how included materials work together in a concrete session. A single resource may demonstrate a complete activity independently.
- D4. Distinguish the item from adjacent shop listings by skill, format or learning stage. A verified standalone item can pass without a cross-sell.
- D5. Support distinctive claims with contrasting examples or an inspected excerpt. A badge or generic methodology label alone earns zero.

## T — Technical quality · 5 points · 1 each

- T1. Verify title and description types, presence and applicable length limits.
- T2. Validate tag types, permitted punctuation, lengths, uniqueness and count.
- T3. Verify attachment names, formats, counts, sizes and delivery mode against the editor or supplied files.
- T4. Verify images, video and descriptive alt text against current limits. Optional video absence is fine.
- T5. Reconcile listed versions, actual files and buyer-facing download instructions. Check variants for accidental missing or duplicate content.

## Decision

Choose Keep when there is no evidenced material defect. Choose Minor edit for a localized issue, Rewrite for multiple unclear or inconsistent answers, Reposition when the primary intent conflicts with the product. Use a provisional verdict when critical inputs are missing. Policy, factual conflicts and outstanding editorial checks take precedence over all scores. Never lower the baseline to justify a rewrite.
