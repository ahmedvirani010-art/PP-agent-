# Etsy Phonics Profitability Analyzer v2 — Complete skill bundle

This single document contains the installed skill instructions, references, scripts and examples. It is a readable export. The installed skill uses separate files, so importing this single document alone will require reconstructing those files.

---

## File SKILL.md

---
name: etsy-phonics-product-profitability-analyzer
description: Discover original phonics printable opportunities for Etsy and Phonics Planet, audit market gaps, generate and rank product ideas, model profit and break-even, and create page-by-page production specifications for a VA with no phonics experience. Use for next product searches, product roadmaps, comparisons, paid pilots, pricing, go/no-go decisions and production handoffs for readers, games, cards, assessments and bundles.
---

# Etsy Phonics Profitability Analyzer v2.0

Return a decision an owner can defend and a work order a beginner can execute. For open requests such as "find my next big product" generate the candidate set yourself. Do not ask the seller to supply ideas. Preserve user limits, evidence permissions and explicit scope. Never publish, send a brief to a VA, buy anything or modify a shop without authorization.

## Select scope

- Discovery or next product. Run all phases. Default to one lead with a complete specification for the smallest justified scope, a fallback and a ranked shortlist. Generate detailed specifications even for a research-only prototype when requested. Label any unapproved work HOLD.
- Single idea or price test. Challenge the premise, include two alternatives, cost the pilot and expansion, and identify the cheapest decisive experiment.
- Portfolio. Map learning stage, neighboring products, prior decisions, ownership of buyer questions, incremental margin and cannibalization. Compare a new product with improving an existing one.
- Existing listing. Separate offer viability from traffic, conversion and order value using matched periods if available. Use the listing optimizer for copy and measured AEO testing. Do not attribute a slowdown to AI from public sales counts.
- VA brief only. Respect an already chosen concept, lock every instructional decision and deliver the production packet. Do not require new marketplace research unless making current commercial claims.
- Offline. Offer labeled hypotheses, cost thresholds, a research plan and provisional prototype as useful. Withhold live market conclusions. Never use a sample file as current proof.

For Phonics Planet consider US and Canadian early readers, parents, teachers and English learners where relevant. Check learner readiness rather than forcing a grade. Use only free resources unless authorized. Confirm seller geography separately from buyer market. Preserve supplied target, labor rate and time budget at their actual scope. If missing, show labeled scenarios instead of presenting rates as known facts.

## 1. Find opportunities

Read [gap-lab](references/gap-lab.md) and [research protocol](references/research-protocol.md). Assemble a stage-by-stage problem map. Generate at least 12 distinct mechanisms in full discovery. Record the nearest existing product, user action, proof artifact and reason to pay. Screen first, then compare three to five serious candidates on matched evidence and cost assumptions. Avoid twelve variants of the same worksheet. Include a no-build option. Reject copied assets, superficial reskins and misleading teaching claims.

## 2. Verify demand and attack the proposed gap

Browse for current commercial claims. Observe Etsy paid listings and product-specific feedback, Teachers Pay Teachers, Pinterest, Reddit, Quora and free or DIY substitutes where accessible. State which sources were unavailable, stale, snippet-only or irrelevant. Record query, date, exact URL, observation, role, seller cluster, buyer relevance, counterevidence and limits. Respect source boundaries and paraphrase. Deduplicate across mirrored sites and variants. Do not convert seller totals, rankings, pins or votes into demand or sales. Separate own shop, external competing sellers and adjacent markets.

Build the competitor feature matrix and quantify explicit presence, verified absence, partial support and unknowns. Distinguish a gap in an offer from a gap in its description. Identify an existing substitute that could defeat the idea. Compare the specific job, not raw page counts. Call out weak demand, free substitution, prep burden, ink, curriculum boundaries and translation or accent issues. Show why a buyer would pay after free alternatives and simple AI-generated materials are considered.

## 3. Compute the business case

Read [profit model](references/profit-lab.md). Build a separate cost sheet per finalist. Include owner, paid VA and independent review hours, setup, support, discounts, payment and listing charges, FX, advertising, taxes where applicable, refunds, lost existing contribution and maintenance. Show source and status for every uncertain input. Calculate low, planning, high and zero-sales exposure, price floor, contribution, break-even visits and units, payback, horizon profit and target contribution. Show the cost of the smallest experiment separately. Use scripts/economics.py. No forecast from public listings alone.

Read [decision model](references/scoring-model.md) and [evidence schema](references/evidence-schema.md). Run python3 scripts/score_opportunity.py INPUT.json --pretty for each scored finalist. See examples/opportunity.json and examples/costs.json for shape only. Explain seven grades with named evidence and opposing observations. Report score /100 and confidence separately. Challenge the leader by removing two strongest proxies, changing prices, conversion, scope and cannibalization. Apply the most conservative justified decision. Do not let a high score override missing evidence or a negative unit contribution. If tools cannot run, show equivalent arithmetic and label checks manual.

## 4. Produce the VA work order

Read [VA handoff](references/va-handoff.md). For the selected scope deliver an owner decision memo and a separate self-contained VA packet. Provide a matching editable item manifest, page map, keys and acceptance sheet. Use [demonstration](references/example-job.md) and examples/packet.json as a precision benchmark, never a mandatory theme. Create a fresh manifest and run python3 scripts/check_packet.py PACKET.json. Use per-component manifests for complex products. Check all released variants against the master. Report omissions, validation results, required review and exact release status. Never infer actual print quality from structural checks.

Write every learner-facing string, grouping, adult line, correct answer, correction branch and page instruction. Resolve vocabulary, exceptions and sequence before delegating. Do not assign phonics judgments to the VA. Include a plain-language worked example, a likely error and retry path, exact design coordinates, proof order, full file inventory and acceptance tests. Permit only explicit mechanical substitutions. Never imply the sample has passed independent review.

Respect existing Phonics Planet Product Creator standards and approved visual references when available. For actual asset creation hand off the frozen teaching plan, word bank, answer key and design spec. Keep curriculum, accessibility, rights, AI use and disclosure checks independent of scoring. Verify current official policies for launch. A ready specification is not an approved or completed product.

## 5. Deliver and learn

Lead with the proposed opportunity, buyer, decision, evidence confidence, strongest counterargument, estimated capital and time at risk and next decision. Keep the report navigable.

1. Opportunity funnel and ranked comparison with alternatives screened out and why.
2. Evidence ledger, feature gaps, contradictions and price sample with dates and direct links.
3. Seven-factor scorecard, commercial scenarios, break-even, sensitivity and conditions that change the decision.
4. VA packet, editable manifest, proof requirements, release holds, hours and cost ceiling.
5. Test plan with exposure, stop, expand and revise rules. Store history only in an authorized seller record. Never claim an experiment, owner approval or market result that did not occur.

For substantial discovery work supply reusable files when supported. For a narrow request give only the relevant parts. Label all proposed content, estimates and assumptions. Never promise sales, educational efficacy or AI visibility.

---

## File references/evidence-schema.md

# Version 2 input

Run python3 scripts/score_opportunity.py examples/opportunity.json --pretty. The example is a dated design demonstration, never fresh evidence. Copy into a separate working file per concept. Never write customer research into the installed skill.

Supply idea, as_of (ISO date no later than today), dimensions (all seven scoring-model keys, numeric 0–10), economics (profit-lab model), constraints and evidence. Read old inputs as provisional. Legacy records without roles or dedupe_key remain context. Old inputs without economics cannot trigger a build. Version 2 uses new weights and confidence out of 100. Do not compare legacy scores without rescoring.

Each evidence record contains platform (etsy, tpt, reddit, pinterest, quora, free or other), url, observed_at, fact, relevance, reliability, freshness, role, signal (supports, contradicts, neutral), dedupe_key, query, source_type and limitation. Put rationale and source IDs for every grade in the report. Require a meaningful seller or author cluster across languages, affiliates and repeated content. Keep multiple observations from a seller in the ledger, then submit one representative cluster per independent source to the calculator, strongest qualifying evidence first. Preserve contradictions in the report and constraints. Use the item URL for actual Etsy listings. Never substitute shop totals for product evidence.

Use a single strongest role per independent cluster. offer is a paid Etsy comparable, buyer a product-specific Etsy customer signal, measure a verified item-level Etsy demand metric with period and provenance, pain a first-person problem, alternative a demonstrated substitute, context everything else. A seller description can establish offer terms, never demand. Mark adjacent products or general classroom problems as adjacent and limit their influence. A hypothesis is not an observation. Supply source URLs only when verified. Never publish private links, personal data or credentials.

Quality grades 1–5 are judgments. Relevance goes from unrelated through nearby task (3) to exact buyer and job (5). Reliability goes from marketing claim (1), snippet (2), first-person anecdote (3), inspected offer terms or item review (4), to verified quantitative measure (5). Freshness concerns the claim itself. Use 1 for obsolete terms, 3 for still-applicable but older evidence, 5 for current verified terms. Never reset a historical observation date to make evidence appear current. Record content date separately. Describe stale caches and avoid using them as live pricing.

Set each constraints flag to true or false. fatal_issue covers irreparable instructional, legal or safety issues. unresolved_contradictions covers material conflicting evidence. Confirm gap_reviewed only after confronting substitutes, costs_reviewed after fee and labor review, instruction_reviewed after independent educational review, rights_reviewed after asset and platform checks, scope_reviewed after a credible production estimate, volume_supported after comparable volume evidence, sensitivity_passed only if the opportunity remains defensible after shocks and loss of strong proxies. False or unknown checkpoints block BUILD NOW. Never mark pending work complete.

The scorer checks arithmetic, source shapes, independence keys and explicit gates. It cannot inspect pages, authenticate claims or decide whether a signal is correctly classified. The analyst must name unsupported ratings and explicitly override toward caution when evidence is weaker than the calculation suggests.

Use exact_demand only for direct purchasing evidence for the same job. Use residual_need_supported only when the gap criteria in gap-lab.md are met. Otherwise the program caps those scores at 6.5. Use an Etsy listing URL containing /listing/ and numeric ID for offer or buyer. Document price, reviewer and publication date separately from the observation date where known.

---

## File references/example-job.md

# Sample internal job P01 • Benny’s Last-Letter Mail

Design proposal for a paper trial only. The seller and literacy reviewer must clear content, rights, eligibility and launch. This example is deliberately narrow. Use examples/packet.json as the locked data. Use new identifiers for a different product. The theme is optional and carries no instructional information.

## Objective

A child reads two printed words whose last letters differ. The adult covers one word, listens to the other and marks the route. If a child substitutes the ending, the adult guides one reread and saves that row for another turn. This targets attention to final letters during whole-word reading. It cannot diagnose reading difficulties. An adult fluent in these sound patterns is required.

CVC here means three letters, each representing one sound. Read from left to right. The vowels are the short sounds in cat, sit and sun. The child must already know the printed letters and sounds and be able to join three sounds. For the VA only, all items have three one-letter groups. Spell c as printed in cat, with the /k/ sound. Keep g hard as in pig. Have a reviewer check dialect, nasal vowels and unfamiliar words. Do not mark an accent wrong. Preteach meanings orally where needed, away from the printed choices. Keep the six transfer words out of the demonstration.

## Exact build

Print two portrait variants with a 180 × 250 mm centered working frame. Start the frame at x 15, y 23.5 mm on A4 and x 17.95, y 14.7 mm on Letter. Measure all further positions in millimeters from that frame’s upper left. No bleed. Black on white. Use licensed Poppins for adult headings 16 pt bold and prose 11 pt on 15 pt leading. Use licensed KG Primary Penmanship at 36 pt regular for all child words. Check lowercase a and g. No substitutions. No artwork, sound dots, logo, colored letters or picture prompts. Use 0.6 pt black rectangle outlines. Keep words centered horizontally and vertically. Hide design guides. A learner may point to a letter or track it with a finger. No writing required from the child.

Use the exact page order in packet.json. On child pages the copy field names the internal page, never print that field. Print only the words and frames in the body. Put P02 through P07 at bottom right in 9 pt Poppins, x 160 y 241 w 20 h 6. Add one 7 mm empty square at x 167 centered vertically alongside each row on P03–P06. Adult marks the square after both words have been attempted. Leave it blank for reuse if using a separate log.

- P01 adult. Print “Benny’s Last-Letter Mail” as title, then the five adult paragraphs below. Title at x 0 y 0 w 180 h 13. Paragraph frames x 0 w 180 h 40 at y 18, 62, 106, 150, 194. Reject overflow. Adult copy needs seller review before any sale.
- P02 model. Two boxes x 40 w 100 h 54 at y 47 and 129. Print rat then ran. No slashes, IDs or answer hints inside.
- P03–P06 pairs. Left x 0, right x 86. Boxes w 78 h 44 at y 12, 69, 126, 183. Fill across then down. Do not sort the words. P03 cat/cap, map/mat, bag/bat, sad/sat. P04 sit/sip, fin/fit, pig/pin, lip/lid. P05 sun/sub, cut/cup, rug/run, mud/mug. P06 cup/cut, fin/fit, mat/map, rug/run. These are eight review instances, no new items.
- P07 transfer. Six boxes x 40 w 100 h 31 at y 5, 44, 83, 122, 161, 200. Print tap, rag, dig, bin, pup, tub in that order. Keep this page separate until the check.
- P08 adult. Title “Route record” at x 0 y 0 w 180 h 12. Line below “I = independent   H = helped   R = revisit   — = not tried”. Set 24 rows at y 24 plus 8.5 times zero-based row index. Use an 8.5 mm row height, 0.5 pt rules, 1 mm inset, 10 pt Poppins and columns x 0, 20, 76, 99, 154 with widths 20, 56, 23, 55, 26. First row reads Page | Word 1 | Mark | Word 2 | Mark. Second row P02 rat and ran with both marks printed “model”. Then copy 16 practice and review rows in exact printed order with empty marks. Last six rows each have P07, one word in Word 1 and a blank Mark. Put a dash in the last two columns. Footer at y 232 reads “Next time revisit these rows _________”. Do not prefill learner marks.

## P01 proposed adult copy

1. You need a pencil, a blank card to cover a word, and one practice page. Keep the record and new words out of sight. Start only when your reader can join three sounds and knows the letters on today’s page. Choose short a on P03, short i on P04 or short u on P05.
2. Show P02. Say “Benny has two letters to deliver. Listen as I read each address.” Point across rat and read it aloud. Show ran. Say “The last letter changed. I will read all the way to the end.” Read ran. Let the child try both.
3. Cover the right box. Say “Slide your finger under this word. Read it to the end.” Cover the first word and show the second. Repeat. On P03–P06 wait until the first supported attempt ends before marking. Tick the delivery box after both attempts. Try four rows or stop sooner if the child is tired.
4. If the ending changes or the child pauses, say “Look at the last letter. Say its sound. Now go back and read the whole word.” If needed, model once and invite one echo. Record I for correct before help, H for correct after help or echo, R for still unsure. Keep the mark when revisiting. Return to a tricky row after another delivery.
5. Use P06 after all three vowels. On another day show P07 one word at a time. Ask “Read this word.” Mark I for correct alone or R for incorrect or unsure. Save help until all first attempts are recorded. Revisit the vowel pages for words needing help. If all six were independent, try a short phrase with known words. This is practice, not a reading level.

## Acceptance

A child says cap for cat. Cover cap. Use the correction prompt. If cat follows, mark H for cat, then present cap independently. A blank response after modeling is R. For P07 retain the first record even if later corrected. An unattempted item receives a dash. Start each new session with clean paper or a fresh record. If a word's meaning or accent creates doubt, record a note for the reviewer and defer interpretation.

Proof P03, P06 and P08 in both formats before continuing. Check 2 model + 24 practice + 8 review + 6 transfer = 40 displayed word instances and 32 distinct words. Compare each printed word against P08. Check the frame width with a ruler at actual size. Keep the two paper variants separate. First preview shows cat/cap with a cover card, second shows the repeated review row and adult record, third shows exactly what to print. Use only approved work. Standard first-line label “Read both words to the end”. Never market this as all five vowels or independent self-checking.

Budget example. Limit initial paper trial to one owner hour and one pair. Hold paid work until usability and fee assumptions are reviewed. The expanded pilot estimate is six hours including paid review and two layouts, not a guaranteed production time. The data file demonstrates a planning scenario. It is not evidence of demand.

## Owner calibration for this example

This is an illustrative single-concept test, separate from a full market search. Grades are judgments. Buyer problem 6.5 reflects one parent describing guessing, with no verification that final sounds were the specific difficulty. Etsy demand 6.5 reflects reviews of adjacent sound games. Gap 6.5 is a hypothesis about hiding choices and recording a retry, weakened by existing partner checks. Discovery 7 reflects recognizable CVC and ending-sound terminology, with no search volume. Economics 6.5 reflects narrow scope and fragile recovery. Differentiation 7 is a proposed sequence of masking, correction, mixed review and unseen transfer. It can be recreated manually. Portfolio 8 reflects a plausible next task after blending cards. No sales projection.

A score of 66.75/100 with C confidence justifies a paper experiment only. For a two-proxy removal, drop PlayfulTapir and TheLearningPandaClub, reduce demand to 5.5 and the score falls to 64.75, REPOSITION. At half conversion, planning profit falls below zero. Do not fund a full release on this example.

---

## File references/gap-lab.md

# From a buyer problem to a testable offer

## 1. Build the opportunity map before naming products

For open discovery make a grid of learner stage × observable obstacle × setting × constraint × current workaround. Look one step before and after the seller's strongest activity. For Phonics Planet consider print-light US/Canadian home and small-group practice, learners acquiring English, and readiness before age. Include one unrelated adjacency so historic sales do not lock the shop into one skill. Use actual inventory and previous tests where authorized. Never equate an absent listing with an unmet need.

Start with behavior. "Says /m/ /a/ /t/ separately but cannot put them together" differs from "reads mat as map", "decodes mat but cannot explain it", and "reads mat on a card but guesses in a sentence". Give each a distinct candidate action. Do not diagnose a disorder. For English learners check oral vocabulary and pronunciation variation separately from print reading.

For a full search draft at least 12 genuinely different candidate mechanisms across at least four stages or obstacles, subject to user scope. Include one repair of an existing resource, a low-effort extension, a stand-alone original game, a parent routine, a classroom tool, a higher-value sequence and a do-nothing control outside the 12. A new theme, more sheets, an A4 variant or another vowel alone does not qualify. A single-concept request needs its closest substitutes and two design alternatives, not a forced catalog.

For each record ID, buyer task in their language, triggering situation, what the adult and child do, visible artifact, correction loop, measurable response, differentiating mechanism, nearest current SKU, smallest sellable unit, effort range and the observation that would kill it. Label inventions as proposed. Mark each observed pain, inferred need or unresolved assumption.

## 2. Attack the gap

Follow research-protocol.md. Use exact, plain-language, synonym, competing-mechanism, free and disconfirming searches. Check both missing-feature and already-solved searches. For each finalist record query, source, currency, price, comparable unit, buyer, setting, seller cluster, date, proof type, review object, scope, print/prep cost, corrective support, progression, sample access and counterexample. Track failed searches separately. Avoid scraping private data or using paid subscriptions.

Create a feature comparison with one row per independent offer and a column per buyer requirement. Use Y (explicit), N (explicit absence or complete inspected scope excludes it), ? (not visible), partial (describe). Report Y/N/partial/? counts and denominator. A missing phrase proves only a communication gap. Count same-shop variants once for seller breadth. Do not calculate market share. Compare at least one well-established offer, one simpler or cheaper option, one non-Etsy alternative, one free method and the shop's own nearest substitute where available. Record inaccessible sources as such.

For each proposed gap write a short falsifiable case.

- Demand. Identify a recurring obstacle and separately show evidence of paying for a solution. Distinguish the exact mechanism from a neighboring paid category.
- Supply. Which existing alternatives already handle the task? What must the buyer still make, teach or check? Name the strongest contrary offer and its price.
- Cause. Is this an underserved job, a packaging or discoverability issue, an excessive preparation cost, a licensing problem, or weak willingness to pay? A thin market can reflect weak demand.
- Advantage. Specify one observable step removed or decision improved and where a buyer can see it before purchase. Show what an adult with blank paper or a free generator could do in five minutes. Retain a commercial claim only when a demonstrable benefit remains.
- Test. Name the smallest working prototype, who tests it, observable result, spend ceiling, stopping rule and next change. Never claim exclusivity from a sample.

Classify as supported within sample, plausible but unverified, crowded, already met, no demonstrated demand or unknown. Reserve supported for at least two independent buyer signals specific to the problem, a relevant paid comparison, a reviewed alternative and explicit evidence of the residual need. Even a supported gap is not proof of future sales.

## 3. Select finalists consistently

Screen all ideas for stage fit, evidence, identifiable purchase reason, originality, feasibility, rights and overlap. Give each a retain, combine, park or reject reason. Take three to five feasible finalists to matched research, scoring and separate economics. Never transfer one concept's reviews to a different mechanism. Flag adjacent evidence. If fewer qualify explain why. Compare against improving a proven SKU at the same time budget. Price singles, packs and extended systems separately.

Rank by eligible decision first, then comparable evidence grade, opportunity points, downside loss and return per scarce owner hour. For scores less than five points apart treat as tied and show the deciding evidence or lower-risk experiment. Repeat after removing two strongest supportive clusters and after losing the price premium. If the leader changes explain why. Offer one lead and one fallback. Do not choose a build winner by force.

## 4. Make the launch falsifiable

Write one search phrase describing an item, one parent problem and one teacher decision. Draft a first-image proof, a sample interaction and one supported answer for each buyer. Keep AEO an input to discovery. No points for imagined AI recommendations. Hand approved positioning to the Etsy Phonics Listing Optimizer. Keep listing, shop and product facts distinct.

Before a paid test set a fixed build budget and review dates. Never list an unfinished product. First test a paper prototype with a consenting adult, without a sales claim. Observe preparation time, whether the adult knows what to do after an error, whether the child could guess from visual clues, and whether the activity can reset. Do not collect identifying child data. An adult usability test does not demonstrate learning or sales.

For a completed pilot choose a primary metric (incremental contribution), exposure requirement, conversion hurdle derived from break-even, guardrail for displaced sales, decision date and stop-loss. Use matched listing cohorts and school calendar. Record baseline → proposed → approved → built → live → reviewed with actual dates, evidence and version. Sparse visits imply an inconclusive test. Sufficient exposure but low conversion calls for checking the offer and preview. Stop at loss cap, correct accuracy errors immediately, and expand only when real contribution supports the next tranche.

---

## File references/profit-lab.md

# Commercial model and sensitivity

Separate the minimum test from the full build. Cost each finalist at the same horizon and use the same rate basis for like work. Give all dollar figures a currency. Seller bank country determines the relevant processing schedule. A US customer base or shop display location alone does not establish the seller's fee basis. Default to public evidence when requested. Confirm changing rates with official sources before using them as facts.

- Fees and renewal terms — https://www.etsy.com/legal/fees/
- Processing — https://help.etsy.com/hc/en-us/articles/115015628847
- Offsite ads — https://help.etsy.com/hc/en-us/articles/360000338367

Quote the observed offer range for comparable format, scope and license, and regular and sale prices separately. Use median and quartiles only for five or more comparable offers. Identify a price floor from costs, buyer anchor from alternatives and ceiling to test. A floor above the plausible ceiling requires narrowing scope or declining the product. Page count is not a price formula.

## Inputs and definitions

Run python3 scripts/economics.py examples/costs.json or pass the object under economics in the scoring input. Replace every example number. Tag each assumption observed, seller supplied, derived, illustrative or unknown with source/date. If a fee is unknown offer explicitly hypothetical alternate cases. Always state exclusions. Do not silently set omitted expenses to zero. Do not treat a modeled scenario as observed profitability.

- currency, months (positive integer), monthly_target (incremental contribution after recovering setup over horizon), fee_basis, volume_basis, cost_basis. Use the user's target only at the stated scope. A shop-wide target is not a per-product obligation.
- setup_cash covers up-front expenses including initial listing, proofs, unique artwork and licensing. tasks is a list of task, kind (owner or paid), hours and hourly. Include writing, illustration, design, review, corrections, preview, dual-size export, listing work and management. Allocate reused assets once. Separate cash commitments and owner time. Zero-pay owner labor is not economically free unless explicitly modeled.
- Each low/base/high scenario requires all fields. price is regular price. discount, transaction, processing, fx, other_rate, offsite_share, offsite_rate, refund_loss, conversion and displaced_share use fractions 0 to 1. Apply rates to discounted gross as an approximation. Model handling of credits and applicable tax bases explicitly if materially different. Use refund_loss for net expected unrecovered amount on gross. Include recoveries once.
- renewal and processing_fixed are cash per unit/order. Assume one unit per order, one replenishment following each sale and no shipping. Adjust externally for multi-item fees, taxes, VAT on fees, FX, deposits and payout charges. paid_cac is blended paid acquisition cost per order excluding offsite fees. Avoid counting the same spend as monthly_fixed. support_minutes × support_hourly / 60 estimates expected support. other_variable covers remaining unit burden. lost_margin is the displaced SKU contribution when a full replacement occurs. Use only incremental loss and disclose overlap. monthly_fixed includes ongoing costs, maintenance and unsold renewal reserve. effort_factor scales all setup costs and build hours together. visits are expected relevant visits per month. Volume and conversion must have matching denominators.

## Reconcile and challenge

Expected orders = visits × conversion. Keep fractional expectations. Unit contribution = discounted price less blended percentage costs and fixed per-order costs including displaced contribution. Monthly contribution = orders × unit contribution less monthly fixed cost. Horizon profit = months × monthly contribution less setup including owner time. ROI = horizon profit / setup. Report horizon profit per actual build hour, monthly orders needed for target, break-even orders, required visits, conversion hurdle, price floor and payback months. Round required counts and price floor upward. Null means unavailable or impossible, never zero. Negative contribution cannot be cured by scale. These are pre-income-tax economic estimates, not accounting net income. Distinguish cash flow from economic return. Where useful recalculate without owner labor cost for cash break-even.

Keep traffic and conversion conservative. With no history include zero-sales cash and time exposure, a low-volume loss case and a viable threshold instead of claiming a most likely result. Show a matched conservative, planning and strong case. Report the cost of doing nothing and a repair alternative. For each finalist change one assumption at a time from the planning case, then combine shocks. Suggested stress checks are 20% price erosion, half the conversion, double design time, added 15% attributed ad cost where applicable and one lost existing order per four new ones. Replace illustrative rates with actual ones when available. State where the verdict flips. Scenario odds, forecasts and seller-specific profits require their own evidence.

Scale only against remaining investment. Calculate incremental full-version cost and contribution net of the pilot, cannibalization and support. Do not use sunk labor as a reason to continue. Cap a loss-making downside with a stated time, spend and exit limit.

---

## File references/research-protocol.md

# Cross-Platform Research Protocol

Use this protocol for live reviews and concept comparisons. Its purpose is comparable evidence, not arbitrary volume. Expand the sample when results are heterogeneous; stop when new sources repeat existing feature and pain themes.

## 1. Define the query families

Create three to six query families before browsing. Keep the concept constant while varying buyer language:

| Family | Pattern | Example |
| --- | --- | --- |
| Core product | skill + format + grade | `CVC decodable readers kindergarten` |
| Teaching job | skill + setting/job | `CVC small group intervention printable` |
| Buyer pain | problem + learner | `child cannot blend CVC words` |
| Benefit | outcome + format | `no prep phonics fluency passages` |
| Differentiator | skill + feature | `decodable readers with progress tracker` |
| Alternative | free/substitute/workaround | `free CVC decodable books PDF` |

Preserve the exact query in the evidence ledger. For comparisons, use the same number and type of query families for each idea.

## 2. Platform roles and capture fields

### Etsy — primary commercial market

Use native search or web search to sample relevant listings. Capture visible facts only:

- Listing title, URL, shop, current and original price, currency, sale/bundle status.
- Product scope, page/book/card count, format, grade/age, skill sequence, use cases.
- Visible rating/review count and review themes. A shop's sales total is not product sales.
- Promise and differentiators in the first image/title/description.
- Repeated conventions and missing features across listings.
- Search context and access date. Rank is personalized and volatile; describe a result as “visible in this observed search,” not universally ranked.

Where practical, sample roughly 12–20 independent listings across at least three query families. Include strong incumbents, mid-market offers, newer/low-review products, and a free or low-cost substitute. Increase the sample if one shop dominates or the results mix several different product types.

Use current official Etsy guidance for current search mechanics. Do not preserve old rules merely because they once appeared in a seller blog.

### Teachers Pay Teachers — adjacent purchase validation

Use TPT to identify what teachers pay for, how products are organized, and which instructional details buyers expect. Capture:

- Price, bundle discount, grade band, subject/category, standards shown.
- Scope, sequence, resource type, preview depth, teacher directions, answer keys, differentiation.
- Visible rating/review count and the exact object to which it applies.
- Seller positioning and cross-sell structure.
- Feature gaps that repeat across independent sellers.

Aim for roughly 8–15 independent products across the same core queries used on Etsy. Separate paid products from freebies and single resources from bundles. TPT validates an adjacent teacher market; it does not prove Etsy demand or justify copying TPT price points one-for-one.

### Pinterest — intent, language, seasonality, and visual packaging

Prefer the official Pinterest Trends tool when accessible; otherwise use public search/idea pages and clearly downgrade confidence. Capture:

- Related searches and language clusters.
- Trend direction, seasonality, geography, and period when the tool exposes them.
- Repeated visual hooks: cover composition, demonstrations, before/after, page previews, classroom context.
- Visible engagement only when clearly tied to a specific Pin. Reposts and near-identical Pins are one cluster.
- Dominance of free content, blogs, marketplaces, or seller-created promotion.

Collect about 5–10 independent trend/search observations. Pinterest is an upper-funnel discovery signal; high attention may reflect freebie hunting rather than willingness to pay.

### Reddit — first-person pain and objections

Search relevant communities such as teacher, kindergarten, early-childhood, homeschool, parenting, tutoring, reading, dyslexia, or ELL communities. Choose communities based on the actual buyer. Capture:

- Thread URL, date, community, question/problem, apparent role of the poster.
- First-person pain, current workaround, objection, constraint, and desired outcome.
- Engagement as context only; votes and comments are not market size.
- Whether comments agree, contradict, or reveal segment differences.

Seek roughly 5–10 independent discussions across multiple query families and, where possible, more than one community. Avoid treating a highly emotional thread as representative. Prefer recent first-person accounts, while allowing older evergreen classroom problems when still corroborated.

### Quora — problem framing and novice language

Use Quora to supplement—not duplicate—Reddit. Search for questions from parents, tutors, new teachers, and adult buyers seeking explanations or resource guidance. Capture the question wording, role, date if visible, answer themes, objections, and workarounds.

Quora pages may be blocked or only visible through search snippets. If so:

1. Try two or three precise web-search variants, including `site:quora.com`.
2. Use a snippet only for the narrow fact visible in the snippet and label it as snippet-only.
3. Do not infer answer quality, views, or consensus from an inaccessible page.
4. Mark Quora “not independently verified” and do not penalize the product merely because access failed.

Three to eight independent questions are normally enough for supplemental language themes. Quora is not purchase proof.

## 3. Evidence hierarchy

Classify each observation:

| Class | Examples | Use |
| --- | --- | --- |
| Direct | User-supplied shop statistics; current Etsy price/review tied to a listing; current TPT product facts | Demand, economics, competition |
| Behavioral proxy | Pinterest Trends; current related searches; visible engagement tied to one item | Discovery and seasonality |
| Qualitative | First-person Reddit/Quora problem; specific buyer review | Pain, objections, language |
| Seller claim | “bestseller,” “research based,” “Science of Reading aligned” in seller copy | Hypothesis only until corroborated |
| Inference | Analyst conclusion from several observations | Explain reasoning and uncertainty |

Ratings and reviews are cumulative, affected by listing age, and not equivalent to recent sales. Search visibility is personalized. Prices may be temporary. Record these limitations once and apply them consistently.

## 4. Deduplication and independence

Use one `dedupe_key` for the same underlying product, seller campaign, cross-post, or copied claim across platforms. Examples:

- `shop-product-slug` for an Etsy product and its Pinterest Pins.
- `seller-series-name` for several bundle variants that provide the same evidence.
- `thread-crosspost-id` for a discussion reposted across communities.

Do not count a TPT listing, the seller's Pinterest Pin, and a blog roundup containing that listing as three independent validations. Do count independent buyers describing the same pain, but preserve segment differences.

## 5. Contradictions and saturation

For every major thesis, actively record at least one contradiction or failed search. Examples:

- Many products but little visible review evidence.
- Strong Pinterest interest dominated by “free printable.”
- Teachers value comprehensiveness, while parents want a shorter guided routine.
- A gap exists because the product would be expensive to produce or hard to use.

Stop when additional independent sources repeat the same price corridor, feature set, and pain themes without adding a new segment or contradiction. Counts are guidance, not permission to stop early.

## 6. Analysis artifacts

Create these compact tables before scoring:

### Competitor matrix

`platform | seller/product | price | scope | buyer | sequence | use case | proof proxy | promise | differentiators | missing/weak | dedupe key`

### Pain ledger

`segment | pain statement | frequency in sample | severity | workaround | desired outcome | willingness-to-pay clue | sources | contradiction`

### Query map

`query | Etsy signal | TPT signal | Pinterest signal | Reddit signal | Quora signal | interpretation`

Use medians and interquartile ranges for prices when at least five genuinely comparable offers exist. Otherwise report the observed range and explain why it is not a stable market corridor.

---

## File references/scoring-model.md

# Scoring and Decision Model

The Opportunity Score measures commercial attractiveness. Evidence Confidence measures how much trust to place in it. Never combine them into one opaque number.

## Opportunity Score

Score each dimension from 0–10 in half-point increments when possible. Cite the observations that justify the score and name the strongest contradiction.

| Dimension | Weight | 0–2 | 3–4.5 | 5–6.5 | 7–8.5 | 9–10 |
| --- | ---: | --- | --- | --- | --- | --- |
| Buyer problem evidence | 15% | No defined pain | Vague/low-cost problem | Real but occasional or weakly evidenced | Repeated, costly pain with poor workarounds | Urgent, repeated pain with explicit search/buying behavior |
| Etsy demand validation | 20% | No relevant paid market | Sparse or mainly free results | Paid market exists; mixed proof | Multiple independent sellers with meaningful visible traction | Broad, current, resilient demand across queries and segments |
| Competitive whitespace | 20% | Commodity; no gap | Gap is cosmetic or easily copied | Some underserved feature/segment | Clear recurring gap with buyer support | Large, durable gap with few credible substitutes |
| Search and discovery fit | 10% | Buyer language unclear | Mostly generic/seller-created terms | Several relevant phrases but uncertain intent | Clear high-intent phrase clusters plus discovery support | Strong multi-query intent, seasonality understood, attractive visual hook |
| Product economics | 20% | Price cannot cover effort/fees | Heavy scope or support burden | Viable with tight scope | Attractive price-to-effort, reusable system, good bundle path | Strong margins, modular production, repeatable cross-sell, low support burden |
| Differentiation and defensibility | 10% | Copycat offer | Cosmetic distinction only | Useful feature combination | Distinct outcome/system difficult to compare directly | Proprietary-quality system, brand fit, proof, and cumulative product advantage |
| Portfolio and channel fit | 5% | Conflicts with audience/catalog | Isolated one-off | Some cross-sell | Strong ladder, reuses assets, serves existing buyer | Fills a strategic catalog gap and unlocks multiple coherent follow-ons |

## Reproducible decision

Use keys buyer_problem, etsy_demand, market_whitespace, discovery_fit, unit_economics, differentiation and portfolio_fit in the table order. Sum grade × weight and multiply by ten for the /100 display. Score with unrounded totals. Differences under 5/100 are practical ties. Every grade needs a factual reason, counterpoint and named uncertainty. Keep raw evidence, score and decision distinct. A score is an editorial assessment, not a probability.

Until supported by direct evidence cap broad adjacent pain and demand at 6.5/10, unknown competing features at 6.5 for gap, speculative economics at 6.5 and untested defensibility at 7. A missing critical fact can require RESEARCH INCOMPLETE even if a thought experiment scores well. Do not invent a complete score where a dimension cannot be assessed. Return the assessed contributions and missing fields instead. Apply the same standards to all contenders.

## Evidence confidence

Use independent records with a cluster key, observed within 90 days of analysis and all quality fields at least 3. Etsy offer, buyer and measure roles also need reliability at least 4. Count one role per record. A supporting Etsy buyer or measure also counts toward coverage of paid alternatives. The 90 days are a research refresh rule, not a marketplace fact.

| Evidence | Points |
|---|---:|
| Paid Etsy clusters | 3 each up to 30 |
| Supporting item-specific buyer or measure clusters | 5 each up to 20 |
| Supporting first-person pain clusters | 5 each up to 15 |
| Actual substitute | 10 |
| Disconfirming evidence | 5 |
| Independent non-Etsy source categories excluding other | 5 each up to 10 |
| Supporting verified Etsy measure with reliability 5 | 10 |

A starts at 85, B at 70, C at 50, D at 30 and E below 30. Report points and capped grade. E if no eligible paid evidence or neither buyer nor pain evidence. D maximum when buyers or pains absent, fewer than three paid clusters, or economics missing. C maximum for fewer than six paid, two supporting buyers or two secondary source categories, missing substitute or challenge, unresolved contradictions or rejected input records. B maximum without measured support. More mentions alone cannot authorize a build.

## Ordered gates

1. SKIP for a confirmed fatal issue.
2. RESEARCH INCOMPLETE for E, missing economics or fewer than two eligible paid clusters. Do not mistake missing observations for a bad market.
3. SKIP the current offer for nonpositive base unit contribution, problem or demand below 4.5, or total below 55.
4. REPOSITION if base fails to recover within the horizon, total below 66 or gap, discovery, economics or differentiation below 5.5. Recalculate the modified offer separately.
5. BUILD NOW requires at least 78, A/B, problem, demand and gap at least 7 each, economics and differentiation at least 6, positive downside unit contribution, all seven review gates and explicit clearance of fatal risk. This is a commercial decision, never publication approval.
6. Otherwise VALIDATE WITH MVP. A minimum viable product must be useful and complete within a narrow scope. For D restrict work to paper validation until stronger evidence is obtained. For C specify a loss cap before a paid pilot.

Test the change in verdict on removal of two strongest supportive clusters and under the economic shocks in profit-lab.md. Rescore any dimension whose justification changed. Show a downside loss when present even if the recommendation is favorable.

---

## File references/va-handoff.md

# Production handoff for a VA with no phonics training

## Deliver two separate audiences

Keep commercial estimates, source notes, instructions to the VA and public buyer copy separate. Give the VA an editable work order and a matching content manifest. A product specification is a proposed design. Never call it a finished printable, released file or owner-approved copy. Give each candidate a one-page decision brief and the selected scope a complete production packet. When instructed to specify a larger pack, deliver every row and page. A template plus “repeat with more words” is incomplete. If blocked, deliver the exact safe subset, enumerate blocked IDs, mark HOLD and explain the missing decision.

### 1. Job ticket

Specify project ID, version, stage, owner, VA, independent content reviewer, scope freeze, dependencies, hours by task, currency, stop point, source-file location, expected outputs, forbidden changes and sign-off. Use role names if people are unknown. Separate paper prototype, paid pilot and expansion. On weak evidence prepare a reversible sample only unless explicitly asked for a full proposal. No publication, purchasing, dispatch or rights assertion is implied.

### 2. Explain the teaching job in ordinary language

Give one example and one near miss, with the adult's exact next line for each. Define only terms used. For instance CVC means consonant sound, vowel sound, consonant sound in this activity. A phoneme is a speech sound. A grapheme is the letter or letters representing one sound. Blending joins sounds into a word. Segmenting separates sounds. Decoding reads print. Encoding spells a spoken word. A digraph such as sh uses two letters for one sound. A sound box holds one sound, not necessarily one letter. “ship” has three sounds but is outside a single-letter CVC pack. A word family shares a vowel and ending. A review word has been taught. A transfer word uses familiar patterns in a new word.

List what learners must know before starting, what this activity teaches, what it measures and what it cannot establish. Specify accent, taught sound-spelling correspondences, excluded patterns, irregular parts to preteach and allowed adult-only vocabulary. For English learners preteach meanings orally without revealing scored answers. Separate word reading, vocabulary and comprehension. Avoid medical or outcome claims. Verify material teaching claims against reliable primary guidance such as https://ies.ed.gov/ncee/wwc/PracticeGuide/21 and applicable standards when requested. A reference alone does not certify a product.

### 3. Freeze the instructional content before artwork

Write every exact learner string and adult line. Provide literal lower/uppercase spelling, punctuation, directions, examples, prompts, correction prompts, keys, distractors and answer coordinates. Supply a row per word, sentence, story line, choice, card, tile and key. Never ask the VA to invent examples, select words or decide whether an answer is correct.

For each word give an ID, exact print form, grapheme groups, sound groups in declared notation, target pattern, prerequisite exceptions, meaning note, position in sequence and acceptable variants. The reviewer checks every mapping, including titles and labels. Do not mechanically infer sounds from characters. For basic single-letter materials exclude unintroduced digraphs, blends, silent letters, inflections, ambiguous homographs, unstated exceptions, unintended r-controlled vowels and multi-sound letters. Check local pronunciations, nasal variation and pen/pin mergers. Do not penalize accents. Hold uncertain items for review.

- Readers. Map every token to taught spelling or named exception. Provide all pages and illustrations, repeated words, page turns, introduction, word preview, exact comprehension questions, acceptable answers and evidence sentence. Audit pictures for answer leakage and title/word-family consistency.
- Cards and sorting. Number every card and back. Give cut grid, exact left/right and front/back orientation, sound markers, distractor rationale, expected destination and collision check. Specify single-sided alternative if duplex alignment matters.
- Worksheets. Specify example, exact field widths, handwriting space, directions, completion order, answer overlay and print check. Provide an alternative response for fine-motor barriers.
- Games. Provide inventory and counts, setup diagram or coordinates, roles, legal moves, adult language, turn example, wrong response, tie, no response, finish, reset, missing piece and low-prep version. Simulate one full round and an error path. Chance must not determine literacy credit.
- Progress checks. Supply independent baseline, guided practice and withheld transfer items where suitable. State scoring rules, prompts that invalidate independence, equivalent versions, record grid, stop rule and next practice route. Label internal thresholds as design choices. No diagnosis or validated mastery claim.

### 4. Production map

Use references in Phonics Planet Product Creator when available, especially the visual system and approved supplied resources. Record conflicts instead of guessing. Unless an approved reference overrides it, propose white paper, black text, cool gray #EBEDEE only for adult headers. Poppins Bold/Regular for adults, licensed KG Primary Penmanship for pupil words, KG Primary Dots Lined only for tracing. Confirm commercial rights, character shapes and embedded glyphs. No font substitution without approval. Do not reuse competitor art or layouts.

Give exact mm or inch coordinates from the top-left, paper orientation and size, safe margins, bleed, column count, gutters, text frames, point sizes, leading, stroke weights, color codes and layer order. Include minimum actual-size readability and a physical ruler check. Use a shared centered safe frame for Letter 215.9 × 279.4 mm and A4 210 × 297 mm when feasible. Layout each size deliberately. Never count alternate sizes as additional activities.

Deliver a numbered page map for every PDF including covers, blank backs and answer pages. Each row states ID, visible header, exact content IDs in reading order, coordinates/template, illustration ID or “none”, correct response, destination, adult/child audience and pass test. For each illustration define subject, action, pose, distractor exclusion, crop, contrast, source/license and alt description. Never rely on generated text inside art. Keep child prompts free of answer clues, honor colorblind and grayscale use and test directionality. List exact assets that are intentionally absent.

### 5. VA assembly sequence

1. Copy the approved editable master, lock the source data and use versioned folders 01_Source, 02_Proofs, 03_Print, 04_Previews and 05_QA. No overwrite of the last approved release.
2. Create the first master with named layers for guides, frames, approved art, words, identifiers and teacher material. Lock guides. Place the first content row verbatim. Turn off autocorrect, automatic capitalization, hyphenation and decorative substitutions.
3. Produce one hard page, one ordinary page and its matching key at actual size for each paper format. Pause bulk duplication until sample checks pass. State exactly which IDs constitute the sample.
4. Duplicate by page ID. Fill in reading order from the manifest. Never improvise after a missing word, ill-fitting text or unmatched asset. Log ID, screenshot, discrepancy and action needed. Default to HOLD on conflicting phonics, licensing, safety or formatting directions.
5. Reconcile expected and actual counts by component and variant. Export print PDFs with selectable text and embedded licensed fonts where possible, correct trim sizes, no hidden answers or crop marks unless required. Reopen and inspect every page, print hardest pages at 100%, test grayscale, cut/fold and play. Run the specified response and error paths. Verify keys independently.
6. Specify delivery names, actual sizes, package contents, revision number and preview frames. Verify current Etsy file and disclosure rules before publishing. Record human authorship, rights, AI involvement by component, promotional imagery and ambiguity over functional instructions. Escalate unclear eligibility. A commercial recommendation is not permission to sell.
7. Give exact preview copy, screenshot crop and evidence page for each mockup. Show at least one real excerpt when available. Do not manufacture proof of a completed deliverable. Keep previews, answer keys and source files out of child practice unless explicitly included.

### 6. Acceptance and sign-off

Use scripts/check_packet.py to validate a JSON manifest. See examples/packet.json for a complete miniature. Record ID, expected, actual, evidence, pass/revise/hold, owner and retest date. Reconcile content rows, learner instances, unique items, reusable components, answer coverage, page counts, print variants and files separately. The script checks structure, never pedagogy, rights, alignment or actual print quality.

A reviewer independent of layout must check all words, reading order, sequence, answers, scoring and instructional claims. A VA must be able to execute without selecting a single instructional item. Test that an unfamiliar adult can start, handle an error and choose the next step without asking the creator. Reject missing keys, ambiguous answers, unapproved edits, inaccessible or clipped pages, incorrect labels, broken gameplay, contradictory instructions or unsupported claims. Record a separate owner release decision. Anything untested remains pending.

Declare key_required as a Boolean. Use true whenever responses require keys. Give each adult key a key_for array of child page IDs in order. Repeat every item ID in the key's items array in exact page and response order including repeats. Use literal_reading true only for oral reading where the answer must match the print string. With no key, document why. Group each paper variant's files in reading order. List declared_sizes alphabetically. Template instructions and coordinates accompany the JSON.

---

## File scripts/check_packet.py

```python
"""Check page/item references and answer coverage, never instructional correctness."""
import json
import sys
from pathlib import Path


def require(ok, why):
    if not ok:
        raise ValueError(why)


def strings(row, names):
    require(isinstance(row, dict), "Object required")
    for name in names.split():
        require(isinstance(row.get(name), str) and row[name].strip(), f"Missing {name}")


def check(data):
    strings(data, "project version status")
    for key in ("pages", "items", "files"):
        require(isinstance(data.get(key), list) and data[key], key)
    items, held, practice = {}, set(), set()
    for item in data["items"]:
        strings(item, "id text answer role check")
        key = item["id"]
        require(key not in items, f"Duplicate item {key}")
        require(item["role"] in ("demo","practice","transfer","review"), key)
        if "groups" in item:
            groups = item["groups"]
            require(isinstance(groups, list) and groups and all(isinstance(g, str) and g.strip() for g in groups)
                    and "".join(groups)==item["text"], f"Check groups {key}")
        (held if item["role"]=="transfer" else practice).add(item["text"].casefold().strip())
        if data.get("literal_reading"):
            require(item["answer"] == item["text"], f"Incorrect literal key {key}")
        items[key] = item
    require(not held.intersection(practice), "Transfer content leaked into practice")
    page_ids, used = [], set()
    for page in data["pages"]:
        strings(page, "id template audience copy check")
        pid = page["id"]
        require(pid not in page_ids, f"Duplicate page {pid}")
        page_ids.append(pid)
        ids = page.get("items")
        require(isinstance(ids,list) and all(isinstance(i,str) and i in items for i in ids), f"Unknown item on {pid}")
        if page["audience"]=="child":
            require(ids, f"Empty learning page {pid}")
            used.update(ids)
            if any(items[i]["role"]=="transfer" for i in ids):
                require(all(items[i]["role"]=="transfer" for i in ids), f"Mixed transfer page {pid}")
        else:
            require(page["audience"]=="adult", f"Invalid audience {pid}")
    require(set(items)==used,"Missing child items")
    child = {p["id"]:p["items"] for p in data["pages"] if p["audience"]=="child"}
    covered = []
    for p in data["pages"]:
        if "key_for" in p:
            ids=p["key_for"]
            require(p["audience"]=="adult" and isinstance(ids,list) and ids and
                    all(isinstance(k,str) and k in child for k in ids), "Unknown answer page")
            require(p["items"]==[i for k in ids for i in child[k]], "Key order or repeat count mismatch")
            covered.extend(ids)
    require(type(data.get("key_required")) is bool, "Declare key_required")
    if data["key_required"]:
        require(sorted(covered)==sorted(child), "Incomplete key coverage")
    files, variants = set(), {}
    for f in data["files"]:
        strings(f,"name size")
        require(f["name"].casefold() not in files, "Duplicate filename")
        require(f["size"] in ("A4","Letter"), "Unknown paper format")
        files.add(f["name"].casefold())
        seq = f.get("pages")
        require(isinstance(seq,list) and seq, "Missing page list")
        variants.setdefault(f["size"],[]).extend(seq)
    require(all(v==page_ids for v in variants.values()), "Missing, extra or reordered pages")
    require(data.get("declared_sizes")==sorted(variants), "Missing paper variant")
    return {"items":len(items),"instances":sum(map(len,child.values())),"pages_per_size":len(page_ids),"files":len(files),
            "structure":"PASS","release":"PENDING HUMAN CHECKS"}


if __name__ == "__main__":
    try:
        print(json.dumps(check(json.loads(Path(sys.argv[1]).read_text()))))
    except (ValueError, OSError, IndexError) as exc:
        sys.exit(str(exc))

```
---

## File scripts/economics.py

```python
"""One unit per order. Decimal arithmetic. Demand is a scenario, never a forecast."""
from decimal import Decimal as D, ROUND_CEILING, ROUND_HALF_UP
import json
from copy import deepcopy
import sys
from pathlib import Path


def number(row, key, rate=False, positive=False):
    value = row.get(key)
    if type(value) not in (int, float):
        raise ValueError(f"Missing or nonnumeric {key}")
    x = D(str(value))
    if not x.is_finite() or x < 0 or (rate and x > 1) or (positive and x == 0):
        raise ValueError(f"Invalid {key}")
    return x


def money(x):
    return float(x.quantize(D("0.01"), rounding=ROUND_HALF_UP))


def ceiling(n, d):
    return int((n / d).to_integral_value(rounding=ROUND_CEILING)) if d > 0 else None


def model(data):
    if not isinstance(data, dict) or not all(isinstance(data.get(k), str) and data[k].strip()
          for k in ("currency", "fee_basis", "volume_basis", "cost_basis")):
        raise ValueError("Document currency, fee_basis, volume_basis and cost_basis")
    horizon = number(data, "months", positive=True)
    if horizon != int(horizon):
        raise ValueError("Use whole months")
    target = number(data, "monthly_target")
    tasks = data.get("tasks")
    if not isinstance(tasks, list) or not tasks:
        raise ValueError("Itemize production tasks")
    cash = number(data, "setup_cash")
    owner = D(0)
    hours = D(0)
    for task in tasks:
        if not isinstance(task, dict) or not str(task.get("task") or "").strip() or task.get("kind") not in ("owner", "paid"):
            raise ValueError("Give each task a name and kind")
        h = number(task, "hours")
        cost = h * number(task, "hourly")
        hours += h
        if task["kind"] == "owner":
            owner += cost
        else:
            cash += cost
    scenarios = data.get("scenarios")
    if not isinstance(scenarios, dict) or set(scenarios) != {"low", "base", "high"}:
        raise ValueError("Supply low, base and high scenarios")
    results = {}
    for label in ("low", "base", "high"):
        row = scenarios[label]
        if not isinstance(row, dict):
            raise ValueError("Scenario must be an object")
        n = lambda k: number(row, k)
        r = lambda k: number(row, k, rate=True)
        price = number(row, "price", positive=True) * (1 - r("discount"))
        orders = n("visits") * r("conversion")
        row_factor = number(row, "effort_factor", positive=True)
        build = (cash + owner) * row_factor
        fixed = n("monthly_fixed")
        rate = (r("transaction") + r("processing") + r("fx") + r("other_rate") +
                r("offsite_share") * r("offsite_rate") + r("refund_loss"))
        per_order = (n("renewal") + n("processing_fixed") + n("paid_cac") +
                     n("support_minutes") * n("support_hourly") / 60 +
                     n("other_variable") + r("displaced_share") * n("lost_margin"))
        unit = price * (1 - rate) - per_order
        monthly = orders * unit - fixed
        profit = horizon * monthly - build
        required = fixed + build / horizon
        results[label] = dict(realized_price=money(price), orders_month=float(orders),
            monthly_sales=money(orders * price), percentage_drag=float(rate),
            fixed_per_order=money(per_order), unit_contribution=money(unit),
            margin_pct=money(100 * unit / price) if price else None,
            build_cost=money(build), monthly_contribution=money(monthly),
            horizon_profit=money(profit), roi_pct=money(profit / build * 100) if build else None,
            break_even_orders=ceiling(build + horizon * fixed, unit),
            monthly_visits_to_break_even=ceiling(required, unit * r("conversion")),
            conversion_to_break_even=float(required/(unit*n("visits"))) if unit>0 and n("visits") else None,
            monthly_orders_for_target=ceiling(required + target, unit),
            minimum_list_price=float(((per_order + required/orders) / ((1-rate)*(1-r("discount")))).quantize(
                D("0.01"), rounding=ROUND_CEILING)) if orders and rate<1 and r("discount")<1 else None,
            payback_months=money(build/monthly) if monthly>0 else None,
            profit_per_build_hour=money(profit/(hours*row_factor)) if hours else None,
            viable_unit=unit>0, recovers_within_horizon=profit>=0 and unit>0)
    return dict(currency=data["currency"], months=int(horizon), build_hours=float(hours),
                cash_setup=money(cash), owner_time_cost=money(owner), scenarios=results)


def sensitivity(data):
    results = {}
    for label in ("zero_sales", "price_minus_20", "conversion_half", "double_setup",
                  "extra_15pct_cost", "quarter_displaced", "combined"):
        revised = deepcopy(data)
        row = revised["scenarios"]["base"]
        if label == "zero_sales":
            row["visits"] = 0
        if label in ("price_minus_20", "combined"):
            row["price"] *= .8
        if label in ("conversion_half", "combined"):
            row["conversion"] /= 2
        if label in ("double_setup", "combined"):
            row["effort_factor"] *= 2
        if label in ("extra_15pct_cost", "combined"):
            row["other_rate"] = min(1, row["other_rate"] + .15)
        if label in ("quarter_displaced", "combined"):
            row["displaced_share"] = max(.25, row["displaced_share"])
        outcome = model(revised)["scenarios"]["base"]
        results[label] = {k:outcome[k] for k in ("horizon_profit","unit_contribution","recovers_within_horizon")}
    return results


if __name__ == "__main__":
    try:
        data = json.loads(Path(sys.argv[1]).read_text())
        result = model(data)
        result["stress"] = sensitivity(data)
        print(json.dumps(result, indent=2))
    except (ValueError, OSError, IndexError, ArithmeticError) as exc:
        sys.exit(str(exc))

```
---

## File scripts/score_opportunity.py

```python
#!/usr/bin/env python3
"""Validate and score a phonics product opportunity evidence file."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import date
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit
import re
if __package__:
    from .economics import model
else:
    from economics import model


DIMENSIONS = {
    "buyer_problem": 0.15,
    "etsy_demand": 0.20,
    "market_whitespace": 0.20,
    "discovery_fit": 0.10,
    "unit_economics": 0.20,
    "differentiation": 0.10,
    "portfolio_fit": 0.05,
}

PLATFORMS = {"etsy", "tpt", "pinterest", "reddit", "quora", "free", "other"}
ROLES = {"offer", "buyer", "pain", "alternative", "context", "measure"}
GRADE_ORDER = {"E": 0, "D": 1, "C": 2, "B": 3, "A": 4}


class InputError(ValueError):
    pass


def load_json(path: Path) -> dict[str, Any]:
    try:
        value = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise InputError(f"File not found: {path}") from exc
    except json.JSONDecodeError as exc:
        raise InputError(f"Invalid JSON at line {exc.lineno}, column {exc.colno}: {exc.msg}") from exc
    if not isinstance(value, dict):
        raise InputError("Top-level JSON value must be an object")
    return value


def validate_dimensions(raw: Any) -> dict[str, float]:
    if not isinstance(raw, dict):
        raise InputError("dimensions must be an object")
    missing = [key for key in DIMENSIONS if key not in raw]
    extra = [key for key in raw if key not in DIMENSIONS]
    if missing:
        raise InputError(f"Missing dimension scores: {', '.join(missing)}")
    if extra:
        raise InputError(f"Unknown dimension scores: {', '.join(extra)}")

    scores: dict[str, float] = {}
    for key in DIMENSIONS:
        value = raw[key]
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise InputError(f"Dimension {key} must be numeric")
        value = float(value)
        if not 0 <= value <= 10:
            raise InputError(f"Dimension {key} must be between 0 and 10")
        scores[key] = value
    return scores


def valid_iso_date(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def validate_evidence(raw: Any, cutoff: date) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    if raw is None:
        raw = []
    if not isinstance(raw, list):
        raise InputError("evidence must be an array")

    accepted: list[dict[str, Any]] = []
    rejected: list[dict[str, Any]] = []
    seen_urls: set[tuple[str, str]] = set()
    seen_cluster_keys: set[str] = set()

    for index, item in enumerate(raw):
        reasons: list[str] = []
        if not isinstance(item, dict):
            rejected.append({"index": index, "reasons": ["record must be an object"]})
            continue

        platform = str(item.get("platform", "")).strip().lower()
        if platform not in PLATFORMS:
            reasons.append("invalid platform")
        url = item.get("url")
        if not isinstance(url, str) or not url.startswith(("https://", "http://")):
            reasons.append("url must start with http:// or https://")
        if not valid_iso_date(item.get("observed_at")):
            reasons.append("observed_at must be an ISO date")
        elif date.fromisoformat(item["observed_at"]) > cutoff:
            reasons.append("future observation")
        role = item.get("role", "context")
        if not isinstance(role, str) or role not in ROLES:
            reasons.append("invalid role")
        fact = item.get("fact")
        if not isinstance(fact, str) or not fact.strip():
            reasons.append("fact is required")

        quality: dict[str, float] = {}
        for field in ("relevance", "reliability", "freshness"):
            value = item.get(field)
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not 1 <= float(value) <= 5:
                reasons.append(f"{field} must be between 1 and 5")
            else:
                quality[field] = float(value)

        if reasons:
            rejected.append({"index": index, "reasons": reasons})
            continue

        explicit_key = str(item.get("dedupe_key") or "").strip().lower()
        try:
            parts = urlsplit(url)
            host = (parts.hostname or "").lower().removeprefix("www.")
        except ValueError:
            host = ""
        if not host or "." not in host or any(c.isspace() for c in url) or (
                platform == "etsy" and not (host == "etsy.com" or host.endswith(".etsy.com"))):
            rejected.append({"index": index, "reasons": ["invalid source host"]})
            continue
        match = re.search(r"/listing/([0-9]+)", parts.path) if platform == "etsy" else None
        if platform == "etsy" and not match and role in ("offer", "buyer"):
            rejected.append({"index": index, "reasons": ["use direct Etsy listing for offer or buyer"]})
            continue
        canonical = "etsy:" + match[1] if match else host + parts.path.rstrip("/")
        if (explicit_key and explicit_key in seen_cluster_keys) or (platform, canonical) in seen_urls:
            rejected.append({"index": index, "reasons": ["duplicate cluster or URL"]})
            continue
        if explicit_key:
            seen_cluster_keys.add(explicit_key)
        seen_urls.add((platform, canonical))
        normalized = dict(item)
        normalized.update(platform=platform, role=role, cluster=explicit_key,
            age_days=(cutoff-date.fromisoformat(item["observed_at"])).days)
        normalized.update(quality)
        accepted.append(normalized)

    return accepted, rejected


def score_opportunity(scores: dict[str, float]) -> tuple[float, dict[str, float]]:
    contributions = {key: scores[key] * weight for key, weight in DIMENSIONS.items()}
    total = sum(contributions.values())
    return round(total, 6), {key: round(value, 3) for key, value in contributions.items()}


def analyze(data):
    if not isinstance(data, dict) or not valid_iso_date(data.get("as_of")):
        raise InputError("Supply as_of date")
    cutoff = date.fromisoformat(data["as_of"])
    if cutoff > date.today():
        raise InputError("Future analysis date")
    dims = validate_dimensions(data.get("dimensions"))
    records, rejected = validate_evidence(data.get("evidence"), cutoff)
    flags = data.get("constraints", {})
    if not isinstance(flags, dict) or any(type(v) is not bool for v in flags.values()):
        raise InputError("Constraints must be Boolean fields")
    econ = model(data["economics"]) if data.get("economics") is not None else None
    scenarios = econ["scenarios"] if econ else {}
    base = scenarios.get("base", {})
    usable = [r for r in records if r["cluster"] and r["relevance"] >= 3 and
              r["reliability"] >= 3 and r["freshness"] >= 3 and r["age_days"] <= 90]
    paid = {r["cluster"] for r in usable if r["platform"] == "etsy" and
            r["role"] in ("offer", "buyer", "measure") and r["reliability"] >= 4}
    buyers = {r["cluster"] for r in usable if r["platform"] == "etsy" and
              r["role"] in ("buyer", "measure") and r["reliability"] >= 4 and r.get("signal")=="supports"}
    pains = {r["cluster"] for r in usable if r["role"]=="pain" and r.get("signal")=="supports"}
    alt = any(r["role"]=="alternative" for r in usable)
    negative = any(r.get("signal")=="contradicts" for r in usable)
    channels = {r["platform"] for r in usable if r["platform"] not in ("etsy","other")}
    measured = any(r["role"]=="measure" and r["platform"]=="etsy" and r["reliability"]==5
                   and r.get("signal")=="supports" for r in usable)
    points = (min(len(paid),10)*3 + min(len(buyers),4)*5 + min(len(pains),3)*5 +
              10*alt + 5*negative + 5*min(2,len(channels)) + 10*measured)
    grade = next(g for t,g in [(85,"A"),(70,"B"),(50,"C"),(30,"D"),(0,"E")] if points>=t)
    caps = []
    def cap(maximum, reason):
        nonlocal grade
        if GRADE_ORDER[grade] > GRADE_ORDER[maximum]:
            grade = maximum
        caps.append(reason)
    if not paid or not (buyers or pains):
        cap("E","No current Etsy comparison or no independent buyer evidence")
    if not buyers or not pains or len(paid)<3:
        cap("D","Thin buyer, pain or seller coverage")
    if not alt or not negative or len(channels)<2 or len(paid)<6 or len(buyers)<2:
        cap("C","Limited triangulation, sellers, buyer signals or counterevidence")
    if not measured:
        cap("B","No direct comparable demand measurement")
    required = ("gap_reviewed","costs_reviewed","instruction_reviewed","rights_reviewed",
                "scope_reviewed","volume_supported","sensitivity_passed")
    missing = [k for k in required if flags.get(k) is not True]
    if flags.get("unresolved_contradictions", True) or rejected:
        cap("C","Resolve conflicts or rejected evidence before scaling")
    if not econ:
        cap("D","No economics model")
    if not measured and dims["unit_economics"]>6.5 and flags.get("volume_supported") is not True:
        dims["unit_economics"]=6.5
        caps.append("Economics score capped at 6.5 for unsubstantiated volume")
    if flags.get("exact_demand") is not True and dims["etsy_demand"]>6.5:
        dims["etsy_demand"]=6.5
        caps.append("Demand score capped at 6.5 for adjacent evidence")
    if flags.get("residual_need_supported") is not True and dims["market_whitespace"]>6.5:
        dims["market_whitespace"]=6.5
        caps.append("Gap score capped at 6.5 until residual need is documented")
    total, parts = score_opportunity(dims)
    if flags.get("fatal_issue"):
        verdict, reason = "SKIP","Fatal constraint"
    elif grade=="E" or not econ or len(paid)<2:
        verdict, reason = "RESEARCH INCOMPLETE","Insufficient independent evidence or missing economics"
    elif not base["viable_unit"] or min(dims["buyer_problem"],dims["etsy_demand"])<4.5 or total<5.5:
        verdict, reason = "SKIP","Base unit loss or core commercial gate failed"
    elif not base["recovers_within_horizon"] or total<6.6 or min(dims[k] for k in (
            "market_whitespace","discovery_fit","unit_economics","differentiation"))<5.5:
        verdict, reason = "REPOSITION","Revise price, cost, offer or discovery and rescore"
    elif (total>=7.8 and grade in ("A","B") and not missing and flags.get("fatal_issue") is False
          and min(dims["buyer_problem"],dims["etsy_demand"],dims["market_whitespace"])>=7
          and min(dims["unit_economics"],dims["differentiation"])>=6
          and scenarios["low"]["viable_unit"]):
        verdict, reason = "BUILD NOW","Commercial and documented review gates passed"
    else:
        verdict, reason = "VALIDATE WITH MVP","Use a capped test before scaling"
    return dict(idea=data.get("idea"), as_of=data["as_of"], opportunity_score=round(total,2),
        score_100=round(10*total,2), weighted_contributions=parts, dimension_scores=dims,
        evidence=dict(accepted_records=len(records), rejected_records=len(rejected), rejections=rejected,
          paid_clusters=len(paid), buyer_clusters=len(buyers), pain_clusters=len(pains),
          channels=sorted(channels), confidence_points_out_of_100=points, confidence_grade=grade,
          confidence_caps=caps), economics=econ, missing_reviews=missing, indicative_verdict=verdict,
        verdict_reasons=[reason])


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Score an Etsy phonics opportunity JSON evidence file."
    )
    parser.add_argument("input", type=Path, help="Path to analysis JSON")
    parser.add_argument("--pretty", action="store_true", help="Pretty-print JSON output")
    args = parser.parse_args()

    try:
        result = analyze(load_json(args.input))
    except (ValueError, ArithmeticError, OSError) as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 2

    print(json.dumps(result, indent=2 if args.pretty else None, sort_keys=args.pretty))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

```
---

## File examples/costs.json

```json
{
  "currency": "USD",
  "months": 6,
  "monthly_target": 25,
  "fee_basis": "Illustration using Pakistan processing and USD, 6.5% transaction, 0.20 renewal. Verify seller jurisdiction. No tax, FX or advertising in base.",
  "volume_basis": "Hypothetical qualified visits and conversion only. No seller data.",
  "cost_basis": "Proposed 6-hour cap. Example rates only. Setup includes initial listing, no license purchases. Support valued at $5/h.",
  "setup_cash": 0.2,
  "tasks": [
    {
      "task": "Content and prototype",
      "hours": 1.5,
      "hourly": 5,
      "kind": "owner"
    },
    {
      "task": "Layout and two exports",
      "hours": 2.5,
      "hourly": 5,
      "kind": "paid"
    },
    {
      "task": "Independent instructional check",
      "hours": 1,
      "hourly": 8,
      "kind": "paid"
    },
    {
      "task": "Corrections, proof and preview",
      "hours": 1,
      "hourly": 5,
      "kind": "owner"
    }
  ],
  "scenarios": {
    "low": {
      "price": 4.5,
      "discount": 0.15,
      "transaction": 0.065,
      "processing": 0.065,
      "processing_fixed": 0.3,
      "renewal": 0.2,
      "fx": 0,
      "other_rate": 0,
      "other_variable": 0,
      "offsite_share": 0,
      "offsite_rate": 0,
      "refund_loss": 0.02,
      "paid_cac": 0,
      "support_minutes": 2,
      "support_hourly": 5,
      "displaced_share": 0.05,
      "lost_margin": 2,
      "monthly_fixed": 0,
      "visits": 30,
      "conversion": 0.01,
      "effort_factor": 1.5
    },
    "base": {
      "price": 4.5,
      "discount": 0.15,
      "transaction": 0.065,
      "processing": 0.065,
      "processing_fixed": 0.3,
      "renewal": 0.2,
      "fx": 0,
      "other_rate": 0,
      "other_variable": 0,
      "offsite_share": 0,
      "offsite_rate": 0,
      "refund_loss": 0.02,
      "paid_cac": 0,
      "support_minutes": 2,
      "support_hourly": 5,
      "displaced_share": 0.05,
      "lost_margin": 2,
      "monthly_fixed": 0,
      "visits": 90,
      "conversion": 0.03,
      "effort_factor": 1
    },
    "high": {
      "price": 4.5,
      "discount": 0.15,
      "transaction": 0.065,
      "processing": 0.065,
      "processing_fixed": 0.3,
      "renewal": 0.2,
      "fx": 0,
      "other_rate": 0,
      "other_variable": 0,
      "offsite_share": 0,
      "offsite_rate": 0,
      "refund_loss": 0.02,
      "paid_cac": 0,
      "support_minutes": 2,
      "support_hourly": 5,
      "displaced_share": 0.05,
      "lost_margin": 2,
      "monthly_fixed": 0,
      "visits": 160,
      "conversion": 0.05,
      "effort_factor": 1
    }
  }
}

```
---

## File examples/opportunity.json

```json
{
  "idea": "Benny\u2019s Last-Letter Mail | illustrative prototype only",
  "as_of": "2026-12-12",
  "dimensions": {
    "buyer_problem": 6.5,
    "etsy_demand": 6.5,
    "market_whitespace": 6.5,
    "discovery_fit": 7,
    "unit_economics": 6.5,
    "differentiation": 7,
    "portfolio_fit": 8
  },
  "constraints": {
    "fatal_issue": false,
    "unresolved_contradictions": false,
    "gap_reviewed": true,
    "costs_reviewed": false,
    "instruction_reviewed": false,
    "rights_reviewed": false,
    "scope_reviewed": true,
    "volume_supported": false,
    "sensitivity_passed": false,
    "exact_demand": false,
    "residual_need_supported": false
  },
  "economics": {
    "currency": "USD",
    "months": 6,
    "monthly_target": 25,
    "fee_basis": "Illustration using Pakistan processing and USD, 6.5% transaction, 0.20 renewal. Verify seller jurisdiction. No tax, FX or advertising in base.",
    "volume_basis": "Hypothetical qualified visits and conversion only. No seller data.",
    "cost_basis": "Proposed 6-hour cap. Example rates only. Setup includes initial listing, no license purchases. Support valued at $5/h.",
    "setup_cash": 0.2,
    "tasks": [
      {
        "task": "Content and prototype",
        "hours": 1.5,
        "hourly": 5,
        "kind": "owner"
      },
      {
        "task": "Layout and two exports",
        "hours": 2.5,
        "hourly": 5,
        "kind": "paid"
      },
      {
        "task": "Independent instructional check",
        "hours": 1,
        "hourly": 8,
        "kind": "paid"
      },
      {
        "task": "Corrections, proof and preview",
        "hours": 1,
        "hourly": 5,
        "kind": "owner"
      }
    ],
    "scenarios": {
      "low": {
        "price": 4.5,
        "discount": 0.15,
        "transaction": 0.065,
        "processing": 0.065,
        "processing_fixed": 0.3,
        "renewal": 0.2,
        "fx": 0,
        "other_rate": 0,
        "other_variable": 0,
        "offsite_share": 0,
        "offsite_rate": 0,
        "refund_loss": 0.02,
        "paid_cac": 0,
        "support_minutes": 2,
        "support_hourly": 5,
        "displaced_share": 0.05,
        "lost_margin": 2,
        "monthly_fixed": 0,
        "visits": 30,
        "conversion": 0.01,
        "effort_factor": 1.5
      },
      "base": {
        "price": 4.5,
        "discount": 0.15,
        "transaction": 0.065,
        "processing": 0.065,
        "processing_fixed": 0.3,
        "renewal": 0.2,
        "fx": 0,
        "other_rate": 0,
        "other_variable": 0,
        "offsite_share": 0,
        "offsite_rate": 0,
        "refund_loss": 0.02,
        "paid_cac": 0,
        "support_minutes": 2,
        "support_hourly": 5,
        "displaced_share": 0.05,
        "lost_margin": 2,
        "monthly_fixed": 0,
        "visits": 90,
        "conversion": 0.03,
        "effort_factor": 1
      },
      "high": {
        "price": 4.5,
        "discount": 0.15,
        "transaction": 0.065,
        "processing": 0.065,
        "processing_fixed": 0.3,
        "renewal": 0.2,
        "fx": 0,
        "other_rate": 0,
        "other_variable": 0,
        "offsite_share": 0,
        "offsite_rate": 0,
        "refund_loss": 0.02,
        "paid_cac": 0,
        "support_minutes": 2,
        "support_hourly": 5,
        "displaced_share": 0.05,
        "lost_margin": 2,
        "monthly_fixed": 0,
        "visits": 160,
        "conversion": 0.05,
        "effort_factor": 1
      }
    }
  },
  "evidence": [
    {
      "platform": "etsy",
      "url": "https://www.etsy.com/listing/1705119139",
      "dedupe_key": "SweetAndSaor",
      "role": "offer",
      "fact": "Ending sound clip activity listed",
      "signal": "neutral",
      "observed_at": "2026-12-12",
      "relevance": 3,
      "reliability": 4,
      "freshness": 3,
      "query": "site:etsy.com CVC minimal pairs final sound change one letter CVC words cards printable",
      "source_type": "public page",
      "limitation": "Adjacent evidence only. No specific demand measurement."
    },
    {
      "platform": "etsy",
      "url": "https://www.etsy.com/listing/1572199402",
      "dedupe_key": "PlayfulTapir",
      "role": "buyer",
      "fact": "Item feedback visible on missing-sound game",
      "signal": "supports",
      "observed_at": "2026-12-12",
      "relevance": 3,
      "reliability": 4,
      "freshness": 3,
      "query": "site:etsy.com CVC minimal pairs final sound change one letter CVC words cards printable",
      "source_type": "public page",
      "limitation": "Adjacent evidence only. No specific demand measurement."
    },
    {
      "platform": "etsy",
      "url": "https://www.etsy.com/listing/1371242860",
      "dedupe_key": "TheLearningPandaClub",
      "role": "buyer",
      "fact": "Item reviews visible on tap and read cards",
      "signal": "supports",
      "observed_at": "2026-12-12",
      "relevance": 3,
      "reliability": 4,
      "freshness": 3,
      "query": "site:etsy.com cvc word picture match self checking printable cards blending short vowel hide picture",
      "source_type": "public page",
      "limitation": "Adjacent evidence only. No specific demand measurement."
    },
    {
      "platform": "etsy",
      "url": "https://www.etsy.com/listing/1846686882",
      "dedupe_key": "EarlyYearsEmporium",
      "role": "offer",
      "fact": "Word-picture matching sheets offered",
      "signal": "neutral",
      "observed_at": "2026-12-12",
      "relevance": 3,
      "reliability": 4,
      "freshness": 3,
      "query": "site:etsy.com cvc word picture match self checking printable cards blending short vowel hide picture",
      "source_type": "public page",
      "limitation": "Adjacent evidence only. No specific demand measurement."
    },
    {
      "platform": "etsy",
      "url": "https://www.etsy.com/listing/4498119008",
      "dedupe_key": "OrganisedTeacherAus",
      "role": "offer",
      "fact": "Lift-the-flap blending activity offered",
      "signal": "neutral",
      "observed_at": "2026-12-12",
      "relevance": 3,
      "reliability": 4,
      "freshness": 3,
      "query": "site:etsy.com CVC phonics reading game post office mail cards self checking CVC reading words",
      "source_type": "public page",
      "limitation": "Adjacent evidence only. No specific demand measurement."
    },
    {
      "platform": "etsy",
      "url": "https://www.etsy.com/listing/1879318245",
      "dedupe_key": "SimplyKinderJen",
      "role": "offer",
      "fact": "Race and read practice exists",
      "signal": "neutral",
      "observed_at": "2026-12-12",
      "relevance": 3,
      "reliability": 4,
      "freshness": 3,
      "query": "site:etsy.com CVC phonics reading game post office mail cards self checking CVC reading words",
      "source_type": "public page",
      "limitation": "Adjacent evidence only. No specific demand measurement."
    },
    {
      "platform": "etsy",
      "url": "https://www.etsy.com/listing/1167978079",
      "dedupe_key": "BluebellsandBells",
      "role": "buyer",
      "fact": "Item feedback for a moveable alphabet product including ending cards",
      "signal": "supports",
      "observed_at": "2026-12-12",
      "relevance": 3,
      "reliability": 4,
      "freshness": 3,
      "query": "site:etsy.com CVC minimal pairs final sound change one letter CVC words cards printable",
      "source_type": "public page",
      "limitation": "Adjacent evidence only. No specific demand measurement."
    },
    {
      "platform": "tpt",
      "url": "https://www.teacherspayteachers.com/Product/CVC-Word-Chains-Sound-Change-Trails-Partner-Cards-Grades-K-1-17975336",
      "dedupe_key": "chain-trails",
      "role": "alternative",
      "fact": "One-letter changes with partner correction already offered",
      "signal": "contradicts",
      "observed_at": "2026-12-12",
      "relevance": 3,
      "reliability": 4,
      "freshness": 3,
      "query": "site:teacherspayteachers.com CVC word chains change final sound CVC final letter",
      "source_type": "public page",
      "limitation": "Adjacent evidence only. No specific demand measurement."
    },
    {
      "platform": "reddit",
      "url": "https://www.reddit.com/r/ClassOf2037/comments/1p19sza/child_constantly_guessing_while_reading/",
      "dedupe_key": "guess-thread",
      "role": "pain",
      "fact": "One parent reports guessing from context during reading",
      "signal": "supports",
      "observed_at": "2026-12-12",
      "relevance": 3,
      "reliability": 3,
      "freshness": 3,
      "query": "site:reddit.com kindergarten child \"last\" \"guess\" first letter guessing rest word reading CVC",
      "source_type": "public page",
      "limitation": "Adjacent evidence only. No specific demand measurement."
    },
    {
      "platform": "free",
      "url": "https://cvcwords.co/cvc-words-with-pictures/",
      "dedupe_key": "free-reveal",
      "role": "context",
      "fact": "Snippet advertises free picture reveal",
      "signal": "contradicts",
      "observed_at": "2026-12-12",
      "relevance": 3,
      "reliability": 2,
      "freshness": 3,
      "query": "free printable CVC flip reveal picture cards words ending sounds",
      "source_type": "snippet",
      "limitation": "Adjacent evidence only. No specific demand measurement."
    }
  ]
}

```
---

## File examples/packet.json

```json
{
  "project": "Benny\u2019s Last-Letter Mail",
  "version": "P01",
  "status": "HOLD",
  "items": [
    {
      "id": "D1",
      "text": "rat",
      "answer": "rat",
      "groups": [
        "r",
        "a",
        "t"
      ],
      "role": "demo",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "D2",
      "text": "ran",
      "answer": "ran",
      "groups": [
        "r",
        "a",
        "n"
      ],
      "role": "demo",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "01A",
      "text": "cat",
      "answer": "cat",
      "groups": [
        "c",
        "a",
        "t"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "01B",
      "text": "cap",
      "answer": "cap",
      "groups": [
        "c",
        "a",
        "p"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "02A",
      "text": "map",
      "answer": "map",
      "groups": [
        "m",
        "a",
        "p"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "02B",
      "text": "mat",
      "answer": "mat",
      "groups": [
        "m",
        "a",
        "t"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "03A",
      "text": "bag",
      "answer": "bag",
      "groups": [
        "b",
        "a",
        "g"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "03B",
      "text": "bat",
      "answer": "bat",
      "groups": [
        "b",
        "a",
        "t"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "04A",
      "text": "sad",
      "answer": "sad",
      "groups": [
        "s",
        "a",
        "d"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "04B",
      "text": "sat",
      "answer": "sat",
      "groups": [
        "s",
        "a",
        "t"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "05A",
      "text": "sit",
      "answer": "sit",
      "groups": [
        "s",
        "i",
        "t"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "05B",
      "text": "sip",
      "answer": "sip",
      "groups": [
        "s",
        "i",
        "p"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "06A",
      "text": "fin",
      "answer": "fin",
      "groups": [
        "f",
        "i",
        "n"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "06B",
      "text": "fit",
      "answer": "fit",
      "groups": [
        "f",
        "i",
        "t"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "07A",
      "text": "pig",
      "answer": "pig",
      "groups": [
        "p",
        "i",
        "g"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "07B",
      "text": "pin",
      "answer": "pin",
      "groups": [
        "p",
        "i",
        "n"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "08A",
      "text": "lip",
      "answer": "lip",
      "groups": [
        "l",
        "i",
        "p"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "08B",
      "text": "lid",
      "answer": "lid",
      "groups": [
        "l",
        "i",
        "d"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "09A",
      "text": "sun",
      "answer": "sun",
      "groups": [
        "s",
        "u",
        "n"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "09B",
      "text": "sub",
      "answer": "sub",
      "groups": [
        "s",
        "u",
        "b"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "10A",
      "text": "cut",
      "answer": "cut",
      "groups": [
        "c",
        "u",
        "t"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "10B",
      "text": "cup",
      "answer": "cup",
      "groups": [
        "c",
        "u",
        "p"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "11A",
      "text": "rug",
      "answer": "rug",
      "groups": [
        "r",
        "u",
        "g"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "11B",
      "text": "run",
      "answer": "run",
      "groups": [
        "r",
        "u",
        "n"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "12A",
      "text": "mud",
      "answer": "mud",
      "groups": [
        "m",
        "u",
        "d"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "12B",
      "text": "mug",
      "answer": "mug",
      "groups": [
        "m",
        "u",
        "g"
      ],
      "role": "practice",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "T1",
      "text": "tap",
      "answer": "tap",
      "groups": [
        "t",
        "a",
        "p"
      ],
      "role": "transfer",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "T2",
      "text": "rag",
      "answer": "rag",
      "groups": [
        "r",
        "a",
        "g"
      ],
      "role": "transfer",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "T3",
      "text": "dig",
      "answer": "dig",
      "groups": [
        "d",
        "i",
        "g"
      ],
      "role": "transfer",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "T4",
      "text": "bin",
      "answer": "bin",
      "groups": [
        "b",
        "i",
        "n"
      ],
      "role": "transfer",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "T5",
      "text": "pup",
      "answer": "pup",
      "groups": [
        "p",
        "u",
        "p"
      ],
      "role": "transfer",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    },
    {
      "id": "T6",
      "text": "tub",
      "answer": "tub",
      "groups": [
        "t",
        "u",
        "b"
      ],
      "role": "transfer",
      "check": "Three lowercase letters. Spoken response matches printed word, allowing accent."
    }
  ],
  "pages": [
    {
      "id": "P01",
      "template": "Adult",
      "audience": "adult",
      "items": [],
      "copy": "Start here",
      "check": "Use adult script from example-job.md"
    },
    {
      "id": "P02",
      "template": "Model",
      "audience": "child",
      "items": [
        "D1",
        "D2"
      ],
      "copy": "rat / ran",
      "check": "Two separate rows. No slash printed."
    },
    {
      "id": "P03",
      "template": "Pairs",
      "audience": "child",
      "items": [
        "01A",
        "01B",
        "02A",
        "02B",
        "03A",
        "03B",
        "04A",
        "04B"
      ],
      "copy": "Short a",
      "check": "Four pairs in specified order"
    },
    {
      "id": "P04",
      "template": "Pairs",
      "audience": "child",
      "items": [
        "05A",
        "05B",
        "06A",
        "06B",
        "07A",
        "07B",
        "08A",
        "08B"
      ],
      "copy": "Short i",
      "check": "Four pairs in specified order"
    },
    {
      "id": "P05",
      "template": "Pairs",
      "audience": "child",
      "items": [
        "09A",
        "09B",
        "10A",
        "10B",
        "11A",
        "11B",
        "12A",
        "12B"
      ],
      "copy": "Short u",
      "check": "Four pairs in specified order"
    },
    {
      "id": "P06",
      "template": "Pairs",
      "audience": "child",
      "items": [
        "10B",
        "10A",
        "06A",
        "06B",
        "02B",
        "02A",
        "11A",
        "11B"
      ],
      "copy": "Mixed route",
      "check": "Preserve reversed order in rows one and three"
    },
    {
      "id": "P07",
      "template": "Transfer",
      "audience": "child",
      "items": [
        "T1",
        "T2",
        "T3",
        "T4",
        "T5",
        "T6"
      ],
      "copy": "New route",
      "check": "Keep out of sight until independent check"
    },
    {
      "id": "P08",
      "template": "Key",
      "audience": "adult",
      "items": [
        "D1",
        "D2",
        "01A",
        "01B",
        "02A",
        "02B",
        "03A",
        "03B",
        "04A",
        "04B",
        "05A",
        "05B",
        "06A",
        "06B",
        "07A",
        "07B",
        "08A",
        "08B",
        "09A",
        "09B",
        "10A",
        "10B",
        "11A",
        "11B",
        "12A",
        "12B",
        "10B",
        "10A",
        "06A",
        "06B",
        "02B",
        "02A",
        "11A",
        "11B",
        "T1",
        "T2",
        "T3",
        "T4",
        "T5",
        "T6"
      ],
      "copy": "Adult record",
      "check": "Match page sequence, including eight repeated words on page six",
      "key_for": [
        "P02",
        "P03",
        "P04",
        "P05",
        "P06",
        "P07"
      ]
    }
  ],
  "declared_sizes": [
    "A4",
    "Letter"
  ],
  "files": [
    {
      "name": "Benny_Mail_A4_P01.pdf",
      "size": "A4",
      "pages": [
        "P01",
        "P02",
        "P03",
        "P04",
        "P05",
        "P06",
        "P07",
        "P08"
      ]
    },
    {
      "name": "Benny_Mail_Letter_P01.pdf",
      "size": "Letter",
      "pages": [
        "P01",
        "P02",
        "P03",
        "P04",
        "P05",
        "P06",
        "P07",
        "P08"
      ]
    }
  ],
  "key_required": true,
  "literal_reading": true
}

```