# Phonics Planet OS | Next development release

**Decision proposal • 12 December 2026 • Phases 2 and 6 only**

**Recommendation.** Build one complete path from a buyer problem to a human-approved VA production handbook. Begin with one known opportunity in Phase 2 to prove that the specification is executable. Feed it with Phase 6 discovery and scoring. Expand the automation only after the handoff works.

This plan evaluates the supplied implementation_plan.md against the installed Etsy Phonics Profitability Analyzer v2. It does not certify that the proposed app components, database, account connections, models or free quotas are available. Verify these in the target codebase before implementation. All workflow changes below are proposals.

## 1. What the attachment adds

| Proposal | Decision | Reason |
|---|---|---|
| Catalog, public research, reviews, seller metrics and asset reuse in one queue | Adopt | Makes each recommendation traceable to its inputs. Track unavailable sources explicitly. |
| One-click promotion into Product Master | Adopt with a version link | A retry should reopen the same product. Keep an approved scope and a link to the exact decision. |
| Nine-factor score as the sole opportunity rank | Replace | A curriculum-fit product can score highly while losing money. Reuse v2 profitability and confidence gates. |
| Separate repurposing assessment | Adopt | Compare a derivative with an original idea and a repair. Do not award market demand points just for reusing content. |
| Page-by-page copy, picture traps, keys and onboarding | Extend v2 | v2 already specifies the content. The app adds versioned fields, progress, copy controls and an issue queue. |
| Independent QA and two correction passes | Adopt with restrictions | A second model call is a separate review attempt. It cannot certify educational correctness or remove correlated errors. |
| PDF handbook and persistent checklist | Adopt | A VA can work from an exact version. Include a structured placement register for reconciliation. |
| Provider IDs, automatic quota fallback and styling scheme | Defer | Check available services and cost before wiring them in. Use existing application styles. |
| Automatic write-through to approved product facts | Change | Drafts stay separate. Only approved facts can supersede a prior version. A specification does not prove a feature was built. |

### Explicit boundaries

- **In scope:** research, ranking, commercial evaluation, written instructional specifications, numeric layout instructions, text-only asset briefs, human approvals, QA, checklist, PDF handbook and CSV/JSON export.
- **Out of scope:** creating artwork, printable student pages, worksheet previews, Canva files, mockups, image generation, publication, ad buying and automatic VA dispatch. A formatted handbook is an internal work document.
- Use public market evidence by default. Use private shop metrics only when available and authorized for that run. Keep unavailable channels unknown. Do not initiate sign-in or make a missing channel a mandatory dependency for a public-only review.
- Retain the existing listing audit, Product Master, approvals, research and storage behavior. Add no new paid dependency. A failure to retrieve live sources must produce a visibly incomplete run, never invented examples.

## 2. Proposed build sequence

Phase numbers identify business capabilities. The milestones below describe engineering order. Each milestone must pass its exit test before the next depends on it.

| Milestone | Deliverable | Exit test |
|---|---|---|
| A. Shared records | Inventory current schemas, approved assets, API clients, persistence, export and test coverage. Define immutable versions and a capability check for each optional integration. | Load a backup into an isolated test copy. Existing products and audits round-trip unchanged. Missing services have an explicit disabled state. |
| B. Phase 2 first example | Import the existing Benny P01 case as a clearly marked training fixture. Build the contract, page/item editor, key generator and draft export without live generation. | A novice can find the exact text, order and key for P06. A shortened or reordered key fails. No real Product Master entry is created by testing. |
| C. Phase 6 discovery | Capture five signal streams, generate original ideas, record comparisons and costs, calculate v2 scores and authorize the selected scope. | Reproduce the v2 fixture and failed downside case. Repeated promotion of the same opportunity creates one link. |
| D. Phase 2 generation and QA | Generate a new specification from a selected opportunity. Run structural checks, independent educational review, bounded proposals and human Gate 1. | Inject a wrong ending, a leaked transfer word and an unsupported claim. Each is identified by item ID. A failed or unavailable review cannot unlock handoff. |
| E. Handoff and feedback | Export the approved handbook and register, save per-version VA progress, record feedback and compare estimated with actual effort. | Another user resumes work on the correct approved revision, records a blocker, reopens it and reconciles all placement counts. A stale export cannot be passed off as current. |

**Prioritize B through D over a dashboard redesign.** Use one Opportunities area with a ranked queue and one selected-product workspace. Progress, evidence and revision history belong to the selected record.

## 3. Phase 6 — Opportunity selection

### Evidence and idea generation

1. Define the target buyer, learner prerequisite, task, obstacle, geography, delivery format, owner time budget and decision horizon. Keep seller fee jurisdiction separate from buyer market.
2. Read authorized inputs into a timestamped snapshot. For catalog adjacency record the previous skill, missing practice and next skill. For feedback record the buyer problem and workaround. For metrics record source, date range and denominator. For reuse record the source revision and rights status.
3. Research direct paid Etsy offers, adjacent teacher products, public buyer discussions, free substitutes and contrary examples. Include Teachers Pay Teachers, Pinterest, Reddit and Quora where useful and accessible. Group duplicates by independent seller, product or originating discussion. Track what searches failed.
4. For open discovery generate at least 12 distinct learning activities across at least four obstacles or stages. Theme, paper size and vowel swaps alone do not count. Include an improvement to an existing product, a reuse candidate, an original activity and a separately listed no-build baseline.
5. Keep 3–5 feasible finalists where the evidence supports that many. Record why each discarded idea was rejected, combined or parked. For each finalist compare the same buyer job, evidence quality, price unit and time horizon.
6. For each competitor code features as present, explicitly absent, partial or unknown. A feature missing from the description is unknown. Record sample size and independent seller count. Distinguish an underserved task from weak demand, a merchandising omission or a free workaround.
7. State the strongest reason to buy, the strongest contrary offer, the discovery phrase, the price hypothesis and what evidence could reverse the recommendation. Do not infer Etsy sales from total shop ratings, pins or search position.

### One commercial score

Use the existing v2 calculator as the reference. If the app needs TypeScript, share versioned test inputs and expected outputs across both implementations. Do not maintain two independently calibrated ranking formulas.

| Factor | Points | Evidence expected |
|---|---:|---|
| Buyer problem | 15 | Independent accounts of a specific task and the cost of a workaround |
| Etsy demand | 20 | Relevant paid offers and product-level buyer signals, separately labeled |
| Market gap | 20 | Unresolved need after comparing direct, free and adjacent substitutes |
| Discovery | 10 | Natural purchase wording, parent questions and teacher intent |
| Economics | 20 | Scenario contribution, setup recovery and return on scarce time |
| Differentiation | 10 | A useful, observable activity or decision that alternatives lack |
| Portfolio fit | 5 | Verified adjacency, next step and displacement risk |
| **Total** | **100** | Each factor uses a 0–10 grade with cited reasons and a contrary observation. |

Calculate the sum of weight × grade ÷ 10 without rounding intermediate values. Record raw and capped grades. Show the evidence confidence grade A–E separately. Do not score missing evidence as zero or rescale a partial total into a complete rank. Treat differences under five points as practical ties. Prefer the better-supported, lower-risk experiment.

**Where the attachment's other factors go.** Curriculum readiness and sequence are educational checks. Repurposing informs actual labor costs. Seasonality changes traffic assumptions. Cross-platform evidence informs confidence. Competition is part of gap assessment. Retain these fields without double counting them. The listing optimizer's score remains separate.

**Reuse calculation.** For rights-cleared assets with costed tasks, estimate equivalent fresh-build hours and adapted-build hours including inspection, editing, re-keying and QA. Show signed hours saved and reuse efficiency = 100 × (fresh − adapted) ÷ fresh, clipped to 0–100 for display only. If adaptation is slower, show negative hours saved. If rights or fresh hours are unknown, withhold the reuse score. A high reuse score cannot qualify an idea for development.

### Economics and decision gates

- Itemize owner, VA, educational review, correction, licensing, proof and packaging effort. Separate cash from owner time. Record currency, fee source, effective date, tax assumptions, discount, support, refunds, advertising, foreign exchange, fixed costs and displaced contribution.
- Unit contribution = realized selling price less percentage charges, fixed per-order costs, expected support, refunds and displaced contribution. Monthly orders = relevant monthly visits × conversion. Horizon profit = months × (orders × unit contribution − monthly fixed costs) − setup cost.
- Break-even units = ceiling of (setup + horizon fixed costs) ÷ positive unit contribution. A nonpositive unit is uneconomic. Show the conversion hurdle, price floor, time to recovery, target orders, downside exposure and profit per production hour. Distinguish a shop-wide target from a single product target.
- Test zero orders, lower price, half conversion, double setup, extra fees, displacement and combined shocks. Remove the two strongest positive evidence clusters and rescore. Flag a fragile winner. Show assumptions as illustrative when traffic and conversion are unavailable.
- Apply v2's ordered rules. Fatal constraints mean SKIP. Insufficient evidence means RESEARCH INCOMPLETE. Nonpositive base contribution or failed minimums means SKIP. A failed recovery test or weak dimensions means REPOSITION. BUILD NOW requires at least 78/100, A/B confidence, core factor minima, positive downside unit economics and all required reviews. Otherwise allow only the defined validation scope.
- **Resolve a sequencing risk.** A candidate can be authorized for a limited specification while instruction and rights checks remain pending. Mark it as provisional. Recalculate with actual scope, review findings and revised hours before paid production. A full build recommendation cannot be awarded merely to unlock Phase 2.

### Decision record

Store the opportunity version, buyer job, headline promise, proposed test, references, counterexamples, score breakdown, evidence confidence, reuse provenance, assumptions, downside, expected effort, maximum approved cash and hours, authorization scope, approver and date. A retry uses the same promotion identifier. A changed concept creates a new version.

## 4. Phase 2 — Complete non-visual VA specification

### Generation order

1. Freeze a scope contract including the buyer, actual learner prerequisite, target sound-spelling patterns, instructional order, allowed exceptions, forbidden substitutions, supported dialect, oral vocabulary, completion behavior and what the product cannot claim. Keep standards references separate from broad teaching approaches. Record jurisdiction, code, exact evidence and alignment strength only when verified.
2. Prepare the word and prompt bank, response keys, error handling and transfer set first. Approve the teaching logic before allocating page numbers. Identify the correct grouping for multiletter spellings. Do not derive phoneme counts by counting letters.
3. Generate a complete page index and assign stable placement IDs. Create content in bounded page batches using the same frozen source version. Retry only unfinished batches. Validate the assembled whole for duplicated pages, missing rows, count drift and sequence.
4. Generate the key from ordered placements. Have an independent reviewer solve the underlying prompts with the supplied key hidden, then compare. Generating a key from data alone cannot detect a wrong source answer.
5. Run all gates below and send the exact version for human approval. Export the VA handbook, placement CSV and machine-readable manifest from that same record.

### Mandatory handoff fields

| Level | Required detail |
|---|---|
| Job | Product and version IDs, responsible roles, allowed work, sequence, deadlines if supplied, task-hour budget, stop rules, source folders and expected output names |
| Novice briefing | Explain the teaching task in plain English, correct example, plausible mistake, exact response, prohibited changes and what to escalate |
| Word or text item | Literal printed form, case, punctuation, groups, pronunciation guidance for adults, target, known exceptions, vocabulary support, answer and accepted variants |
| Page | Number, audience, purpose, prerequisite, template, exact title or explicit none, exact adult and child copy, footer, reading order and acceptance test |
| Placement | Unique occurrence ID, reusable content ID, row, column, frame coordinates, dimensions, styling, literal copy, response, key reference, correction branch and next step |
| Optional asset | None or approved asset ID and literal subject, acceptable meaning, forbidden alternatives, placement, rights and ambiguity warning. If ambiguous, stop for approval. No asset generation. |
| Print rules | Requested paper variants, orientation, coordinate origin, safe frame, type and size, spacing, contrast, ruler test and what to do if a frame overflows |
| Activity logic | Setup, role, exact turn, correct and incorrect paths, no response, reset, finish, support and independent check. For readers include every story line and comprehension answer. |
| Checklist | Setup acknowledgement, proof sequence, page-by-page copying, proof status by paper size, key reconciliation, open issues, reviewer, sign-off and export version |

**Prohibit unfinished instructions.** Reject “add suitable CVC words”, “find matching clipart”, “create similar pages”, unresolved placeholders and unexpanded repetitions. If a page has no pupil instructions, specify “none — adult gives the direction”. The VA can report a problem and request a replacement. The VA cannot silently rewrite content.

### Regression example — P06 from the Benny P01 pilot

This is an internal training case. No commercial or educational approval is implied.

- Purpose: revisit four pairs with the order locked. Keep the right word covered while the first word is read. Reverse the cover for the second word.
- Print only the lowercase words below in the word boxes. Do not include slashes, labels or pictures. Use a centered 180 × 250 mm working frame. Left/right box origins are x 0/86 mm. Each is 78 × 44 mm. Use the approved licensed child font at 36 pt. Report fit issues without substitutions.
- Exact adult prompt: “Slide your finger under this word. Read it to the end.” After an error: “Look at the last letter. Say its sound. Now go back and read the whole word.” Model once if needed. A tick indicates participation only.

| Placement pair | Top in mm | Left ID and copy | Right ID and copy | Adult key row including header |
|---|---:|---|---|---:|
| P06.01.L / R | 12 | 10B · cup | 10A · cut | 15 |
| P06.02.L / R | 69 | 06A · fin | 06B · fit | 16 |
| P06.03.L / R | 126 | 02B · mat | 02A · map | 17 |
| P06.04.L / R | 183 | 11A · rug | 11B · run | 18 |

Example: the learner says “cut” for “cup”, then says “cup” after help. Mark H against the left item in row 15. Present the right item separately. Mark I for independent, H for correct after help and R if still unsure. Use a dash for unattempted. Preserve the original mark on a later revisit.

## 5. QA, permissions and revision behavior

| Gate | Block the handoff when |
|---|---|
| Phonics | An untaught spelling, incorrect sound grouping, mislabeled family or leaked independent item appears |
| Content | A page, answer, repeat, permitted response or required version is missing, contradictory or misplaced |
| Instruction | The adult or VA must make an unassigned teaching decision, or a retry/finish condition is missing |
| Print and accessibility | Written dimensions conflict, instructions depend only on color or an inaccessible response has no alternative. Actual printed output stays untested until a proof exists. |
| Standards and claims | An asserted code, alignment, learning outcome or licensing claim lacks support. Optional unclaimed standards may be marked not applicable with a reason. |

Use a separate reviewer context with the frozen specification and curriculum references. Keep creator reasoning and desired score hidden. Run deterministic checks before and after every revision. Any critical or unresolved major defect blocks Gate 1 regardless of the average score. A missing reviewer is pending, never passed.

Allow at most two proposed repairs per revision. Restrict automatic application to mechanical defects that can be reconstructed from the locked contract, such as a missing repeated key row. A word replacement, changed objective, modified scoring method or changed rights claim requires explicit human review. Preserve before/after content, author, reason, affected IDs and full recheck. After two failed passes, stop and escalate.

**Three separate decisions**

1. Owner selects a candidate and authorizes the exact scope of specification work. No implicit spending.
2. Gate 1 signs the reviewed specification version and unlocks its VA handbook. A later change creates a draft revision, retains historical sign-off and invalidates affected approvals and checklist items for the new version.
3. Actual product acceptance remains outside this release. A completed VA checklist does not authorize publishing. Live listing facts must remain tied to verified deliverables.

Keep owner-only economics, customer evidence and account details outside VA exports. A local checkbox list is single-user until shared storage and access controls are tested. Start with a portable PDF and returnable CSV if a separate VA session is unavailable. Optional Drive save must not imply that a file has been shared.

## 6. Acceptance suite and definition of done

| Test | Pass condition |
|---|---|
| v2 parity | Benny P01 yields 66.75/100, C, VALIDATE WITH MVP. At unchanged example rates $33.20 setup requires 14 orders. Six-month base profit is $7.05, half conversion gives −$13.07. These are fixture values only. |
| Weak evidence | Duplicated URLs, same-seller variants, unsupported ratings and stale evidence cannot raise the recommendation. Missing private metrics do not become zero. |
| Ranking reversal | Removing the two specified buyer proxies and revising demand to 5.5 yields 64.75 and REPOSITION. Preserve both runs. |
| Negative economics | A nonpositive base unit or failed recovery test blocks full development even with strong curriculum fit. |
| Scope | A one-pair trial never authorizes six hours of paid work. Revised production hours and price assumptions trigger recalculation. |
| Data integrity | Promoting twice links one product. Interrupted generation resumes from the last valid batch. Failed export keeps the approved specification intact. |
| Answer key | P01 contains 32 distinct words, 40 learner placements, eight pages per paper size and two files. Missing eight repeats or swapping P06 left/right fails. |
| Educational regression | Reject an unapproved “cat” to “car” change in the restricted fixture and a transfer word duplicated in practice. Preserve adult-only language separately. |
| Review | Two failed repairs result in a hold. A stale or failed QA report cannot approve a newly revised specification. |
| VA usability | Give an unfamiliar adult only the handbook and register. They must locate P06, reconstruct all eight positions, identify the key rows and handle a wrong response without inventing content. Log every unresolved question. No worksheet rendering is needed. |
| Non-visual boundary | No request generates art, child-facing PDFs, design assets, listing images or Canva projects. Only internal documents and structured data are exported. |
| Regression and recovery | Existing records, approval history, listing audits, backups and optional storage connections pass the pre-release checks. Roll back the new workspace without deleting prior versions. |

**First development task:** implement the versioned opportunity-to-specification record, import the P01 fixture, and demonstrate the missing-repeat failure and corrected handbook export. Then connect live discovery. A successful demo validates the data flow only. Before expanding, run a fresh product case and a genuine novice usability test.
