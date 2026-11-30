# Taproot: Find the cause, not the complaint.

Grievance root-cause intelligence and repeat-complaint prevention for a district grievance officer.
Built for PromptWars x DevLinkHub (Hack2Skill). **All data is synthetic** (700 generated complaints, no real citizens).

## What it does (mapped to the problem statement)

- **Identify recurring grievance patterns**: clusters ranked by repeat rate; repeat complaints grouped by ward, department filed, closure remark, transfer count and category.
- **Uncover underlying service-delivery issues**: per-cluster computed signals (filing days and hours, closure-day spikes, time to re-filing, dominant closure remark), closed-then-re-filed ticket pairs, and AI root-cause hypotheses that cite complaint IDs checked in code. Every ID opens the real complaint.
- **Prevent complaints from recurring**: per-cluster prevention action with owner, deadline and success metric, plus the measured baseline repeat rate and its monthly trend (chart and table).

Headline metric: **repeat-complaint rate** = share of complaints re-filed by the same citizen, for the same issue and ward, within 30 days after an earlier one was closed (`pipeline/metrics.py`).

## Status

| Piece | State |
| --- | --- |
| Dataset, metrics, clusters, computed signals, false-closure detection, ping-pong view | Built; computed offline and shipped as static JSON |
| UI: loading screen, app shell, clusters, case files, patterns, false closures (with filter), ping-pong, method page, complaint viewer | Built |
| Gemini stages S3 to S6 (`pipeline/llm_stages.py`) | Written with backoff, retry, schema checks and offline tests with a fake model. **Never run against the real API**: outputs appear after you run it with a key. Until then the UI shows "awaiting analysis", never invented text |
| Eval (`pipeline/eval.py`) | Cluster match against planted causes runs now; citation precision runs once `causes.json` exists |
| S1 classify, embeddings, what-if estimate, live mode | Not built |

## Architecture

```
data/raw.json              synthetic complaints (pipeline/generate_data.py)
data/ground_truth.json     planted causes; read only by pipeline/eval.py, never sent to a prompt
pipeline/metrics.py        repeat rate, false closures, duplicates, ping-pong
pipeline/analyze.py        clusters, signals, groupings -> data/outputs/analysis.json
pipeline/llm_stages.py     Gemini S3-S6, validated and cached -> causes.json, closure_judgements.json
pipeline/validate.py       strict validators (evidence IDs must exist, no invented percentages)
pipeline/eval.py           planted vs found -> data/outputs/eval.json
src/                       Vite + vanilla JS; reads static JSON, no runtime API calls
```

## Run

```
pip install -r requirements-dev.txt && pytest          # Python tests
npm install && npm test && npm run lint                # JS tests, lint
python pipeline/analyze.py                             # regenerate analysis.json
python pipeline/eval.py                                # planted vs found
export GEMINI_API_KEY=... GEMINI_MODEL=...             # model name from AI Studio
python pipeline/llm_stages.py --dry-run                # see what would be sent, no calls
python pipeline/llm_stages.py                          # S3-S5 (cached; --only C01, --force)
python pipeline/llm_stages.py --closures               # S6
npm run dev
python scripts/preflight.py                           # hard-rule check before EVERY submission attempt
```

## Security and accessibility

Complaint text is rendered only through text nodes (`src/lib/dom.js`), never `innerHTML`. CSP and security headers are in `netlify.toml`. `.env` is git-ignored; `.env.example` is committed; the key is read only by the offline script. Semantic landmarks, skip link, visible focus, keyboard navigation, native `<dialog>`, `lang` on complaint text (`hi` for Devanagari), a table alongside every figure, status never shown by colour alone, reduced motion respected. Palette contrast on paper: ink 15.2:1, slate 5.1:1, oxblood 5.7:1.
