# Taproot: Find the cause, not the complaint.

Grievance root-cause intelligence and repeat-complaint prevention for a district grievance officer. Installable as an offline-capable web app.
Built for PromptWars x DevLinkHub (Hack2Skill). **All data is synthetic** (700 generated complaints, no real citizens).

## What it does (mapped to the problem statement)

- **Identify recurring grievance patterns**: the overview opens on the district repeat count and three case-linked return timelines. Clusters rank by repeat rate; the patterns view compares wards, departments filed, closure remarks, transfer counts, and categories.
- **Uncover underlying service-delivery issues**: each cluster turns repeat closures and department handoffs into explicit operational hypotheses, shows the measured evidence, links the case IDs, and says what could disprove each lead. These are investigation leads, not asserted causes.
- **Prevent complaints from recurring**: each cluster has a proposed 14-day pilot, accountable owner, observed baseline, a 30-day follow-up measure that waits for the cohort to mature, and a guardrail against premature closure. Recent tickets may not have a full 30-day observation window, so the brief explicitly requires a fully matured comparison baseline before scoring. Officers can download the plan as a Markdown brief.

Headline metric: **repeat-complaint rate** = share of complaints re-filed by the same citizen, for the same issue and ward, within 30 days after an earlier one was closed (`pipeline/metrics.py`).

## Status

| Piece                                                                                                                                                                                                                                                  | State                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dataset, metrics, clusters, computed signals, false-closure detection, ping-pong view                                                                                                                                                                  | Built; computed offline and shipped as static JSON                                                                                                                                                                                                                                                                                                                       |
| UI: responsive case-file workspace, animated manual launch, interactive complaint return timelines, evidence-linked diagnosis, prevention-pilot and district-brief exports, sortable tables, complaint search, closure/handoff filters and CSV exports | Built                                                                                                                                                                                                                                                                                                                                                                    |
| Installable app: web manifest, 192/512 icons, install prompt, service worker, offline shell and cached same-origin data                                                                                                                                | Implemented in this revision                                                                                                                                                                                                                                                                                                                                             |
| Gemini stages S3 to S6 (`pipeline/llm_stages.py`)                                                                                                                                                                                                      | Written with backoff, retry, schema checks and offline tests with a fake model. The app and demo work without Gemini outputs, but the local submission preflight requires a complete, valid `causes.json`. Live generation was not run for this revision; use it only when challenge rules and the project owner permit it. Results resume by cluster and closure batch. |
| Eval (`pipeline/eval.py`)                                                                                                                                                                                                                              | Cluster match against planted causes runs now; citation precision runs once `causes.json` exists                                                                                                                                                                                                                                                                         |
| What-if ("how much is at stake" per cluster: share of all re-filings, city rate if none re-filed, avoidable vs the rest of the city)                                                                                                                   | Built; counterfactual arithmetic in `pipeline/analyze.py`, labelled as not a forecast                                                                                                                                                                                                                                                                                    |
| Eval of closure judgements (`pipeline/eval.py`)                                                                                                                                                                                                        | Precision and recall of "not addressed" against planted causes; runs once `closure_judgements.json` exists                                                                                                                                                                                                                                                               |
| S1 classify, embeddings, live mode                                                                                                                                                                                                                     | Not built                                                                                                                                                                                                                                                                                                                                                                |

### Hardening (this round)

- Validators match evidence IDs case- and whitespace-insensitively, collapse duplicate hypotheses, cap text length, and reject every spelling of an invented percentage (`%`, `percent`, `per cent`).
- `llm_stages.py` combines root-cause generation and adversarial self-critique into one evidence-bearing call per cluster, then makes one compact prevention call. This removes the former second full-sample prompt per cluster (15 fewer calls for the shipped 15 clusters) without removing the critique step. Output is capped at 4,096 tokens.
- Cache fingerprints include the exact sampled complaint text, computed cluster facts, prompt revision and selected Gemini model. Legacy caches without fingerprints are retained to avoid surprise API spend; use `--force` to regenerate them deliberately.
- Blocked, truncated (`MAX_TOKENS`) and empty Gemini replies are treated as retryable errors, `Retry-After` is honoured, and caches are written atomically; a corrupt cache gives a readable message.
- The UI reads `causes.json` and `closure_judgements.json` through `src/lib/safe.js`, so one malformed entry shows "awaiting analysis" instead of breaking the page; any view that throws shows an error panel instead of a blank screen.

- Prompts include each cluster's computed facts (filing-day and hour concentration, day-14-to-16 closures, top closure remark) as clues. Complaint text is flattened to one line, capped at 500 characters, and the prompt tells the model it is untrusted data, so a hostile complaint cannot fake rows or give orders.
- `llm_stages.py --only` rejects unknown cluster ids, and `--dry-run` prints a rough call and token estimate before you spend quota.
- CI checks that the shipped `analysis.json` is exactly what the pipeline regenerates, and that the dry run works.

- Cached Gemini answers carry a fingerprint of the data they were made from. If the data or cluster changes, `llm_stages.py` regenerates that cluster instead of silently keeping a stale answer.
- `python pipeline/report.py` writes `data/outputs/brief.md`, a one-page officer brief with the headline numbers, the top clusters, the what-if figures and, once generated, the labelled AI cause and prevention action.

- False closures can be filtered by category and ward and downloaded as a spreadsheet-safe CSV (formula characters are neutralised; Devanagari survives Excel). A complaint opened from any table now links along its chain: "closed, then re-filed as" and "re-filing of closed ticket".
- The overview opens on three complaint-return timelines. Each filing is a keyboard-accessible case mark; returned complaints use the red mark and selected closure-to-refiling pairs draw a red hook. Cluster details filter the timeline by filing month and show its linked pairs beside the visualization.
- Complaint dialogs separate the citizen statement, connected repeat records, and handling metadata. **Find a complaint** or **Ctrl+K** searches ticket ID, complaint text, category, ward, or department. The raw synthetic records load for a timeline, search, or opened complaint, then stay cached for the session.
- The cluster detail is the diagnosis-to-action handoff: every hypothesis includes observed signals, real case links and a disconfirming check. Its pilot brief names an accountable owner, setup deadline, mature-cohort metric and an anti-gaming guardrail.
- Evidence-led leads are rule-generated from the shipped computed analysis. They remain visible when optional Gemini files are absent and are never presented as causal proof.

## Architecture

```
data/raw.json              synthetic complaints (pipeline/generate_data.py)
data/ground_truth.json     planted causes; read only by pipeline/eval.py, never sent to a prompt
pipeline/metrics.py        repeat rate, false closures, duplicates, ping-pong
pipeline/analyze.py        clusters, signals, groupings -> data/outputs/analysis.json
pipeline/llm_stages.py     Gemini S3-S6, validated and cached -> causes.json, closure_judgements.json
src/lib/diagnostics.js     measured closure / handoff signals -> reviewable hypotheses and pilot plans
src/lib/return-strip.js    complaint-by-complaint filing and closure-to-refile timelines
src/pwa.js                 install prompt, connection state, and service-worker registration
public/manifest.webmanifest install name, display mode, icons, and app shortcuts
public/sw.js                offline application shell and same-origin runtime cache
pipeline/validate.py       strict validators (evidence IDs must exist, no invented percentages)
pipeline/eval.py           planted vs found -> data/outputs/eval.json
src/                       Vite + vanilla JS; reads static JSON, no runtime API calls
```

## Run

```
pip install -r requirements-dev.txt && pytest          # Python tests
npm install && npm run format:check && npm test && npm run lint # JS tests, format, lint
python pipeline/analyze.py                             # regenerate analysis.json
python pipeline/eval.py                                # planted vs found
python pipeline/report.py                              # one-page officer brief -> data/outputs/brief.md
export GEMINI_API_KEY=... GEMINI_MODEL=...             # model name from AI Studio
python pipeline/llm_stages.py --dry-run                # see what would be sent, no calls
python pipeline/llm_stages.py                          # root causes + self-critique + prevention (cached; --only C01, --force)
python pipeline/llm_stages.py --closures               # S6
npm run dev
python scripts/preflight.py                           # hard-rule check before EVERY submission attempt
```

The Gemini generation commands make live model requests. `--dry-run` makes none. Do not commit API keys or output that was not produced through an authorized workflow. Preflight checks cluster coverage, output fields, and cited complaint IDs; a placeholder file does not pass.

## Security and accessibility

Complaint text is rendered only through text nodes (`src/lib/dom.js`), never `innerHTML`. CSP and security headers are in `netlify.toml`. `.env` is git-ignored; `.env.example` is committed; the key is read only by the offline script. The service worker caches only same-origin GET resources. Semantic landmarks, skip link, visible focus, keyboard navigation, native `<dialog>`, `lang` on complaint text (`hi` for Devanagari), a table alongside every figure, status never shown by colour alone, and reduced motion support are included. The interface uses ink, paper, blue action links, and red return evidence; status shapes and labels supplement color.

## Install Taproot

Serve the app over HTTPS (or `localhost` for local development), then choose **Install app** in the top bar. Browsers that support the native install prompt open it directly. On iPhone/iPad, use Safari’s **Share → Add to Home Screen**. Once the service worker has completed an online cache setup, the app shell and same-origin synthetic case data remain available offline. No live grievance feed is contacted.

## Evaluator demo

See [DEMO.md](DEMO.md) for a short walkthrough from the district repeat signal through linked records, a testable hypothesis, and a measurable prevention pilot. It also records the current submission-preflight requirement and known limitation.
