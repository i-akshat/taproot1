# Taproot evaluator demo

## Start clean

1. Install the project dependencies with `npm install` if needed.
2. Start the app with `npm run dev` and open the local URL it prints.
3. Wait for the synthetic records and return timelines to finish loading, then enter the workspace.

The demo uses the shipped synthetic snapshot. It does not need a Gemini key or a live API call.

## Two-minute walkthrough

### 1. Show the district signal

On **Overview**, point out the reporting window and synthetic-data label. The current snapshot contains 700 complaints and 182 re-filings (26%). Explain that the metric is a same-citizen, same-issue, same-ward re-filing within 30 days after an earlier closure. It is an observed signal, not proof that a service action failed.

### 2. Trace one return to its records

Open **Water supply, Ward 7** (cluster `C01`). Its first selected pair is closed ticket `G-0133` followed by re-filing `G-0152`, 0.5 days later. Open either case ID and show the related-ticket link in the record dialog. The timeline marks re-filings in red and also provides text labels and linked records.

### 3. Separate evidence from explanation

In the cluster view, show the computed signals and the **What may be driving repeat complaints** section. Read one lead as a hypothesis, then point to **How to verify or disprove it** and its cited case IDs. The synthetic records support an investigation lead; they do not establish a real-world cause.

### 4. End with a measurable next step

Show the proposed pilot’s owner, observed baseline, 14-day setup, mature 30-day follow-up measure, and guardrail. Download the pilot brief to show that the action and safeguards travel with the evidence.

Close by saying what the demo cannot establish: its records are synthetic, recent cohorts may not have a full 30-day follow-up, and no pilot result is forecast or guaranteed.

## Submission check

`python scripts/preflight.py` currently reports that `data/outputs/causes.json` is missing. The app and walkthrough work without that optional AI enrichment, but the preflight script treats it as a submission requirement. Do not create a placeholder or fabricated model output to satisfy the check. Resolve this with valid output through the project’s approved workflow before a submission attempt; never include an API key in the repository.

The [published PromptWars × DevLinkHub event page](https://www.devlinkhub.in/events/promptwar-x-delinkhub) asks for a deployed project link, a public GitHub repository, and a brief project description or LinkedIn post. It says a working deployment is required for Top 10 selection, allows any AI tools, and does not publish score weights. Its published checklist does not name `causes.json` as a requirement, so compare the local preflight with the live PS-04 instructions before submitting rather than bypassing either one. The public repository currently has no GitHub About description or website URL; add the short description and deployment URL there once they are ready.
