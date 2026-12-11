---
name: chatley-agency-front-desk-kit
description: Write front desk call scripts and intake checklists for an independent property and casualty insurance agency, covering quote intake per line of business, a COI request form, a claim or accident script, call routing and the rules a front desk follows (no coverage advice, no prices, never bind, change or cancel). Use when someone asks for an insurance quote intake checklist, a COI request form, an FNOL or claim intake script, or receptionist scripts for an insurance agency. Free, from Chatley.
license: MIT
metadata:
  author: Chatley AI, Inc.
  version: 0.1.0
  homepage: https://tools.chatley.ai/agency-front-desk-kit
---

# Chatley Agency Front Desk Kit

Builds an independent agency's front desk scripts from its own details. Property and casualty lines only.

## What to ask the agency
Required:
1. Agency name
2. Lines of business it writes, from: `personal-auto`, `home`, `renters`, `condo`, `umbrella`, `motorcycle-boat-rv`, `general-liability`, `bop`, `workers-comp`, `commercial-auto`, `commercial-property`
3. Office hours, in plain words
4. After-hours claims: `carrier` (callers can report on the claims number on their policy or ID card) or `agency` (the front desk takes full details for a callback)

Optional: receptionist name, who callers are transferred to during office hours (for example "a licensed producer on our team"), and the states the agency is licensed in.

## Build the kit
Pass the details as JSON on stdin inside a quoted heredoc. The script makes no network calls and reads no files.

```bash
node scripts/kit.mjs <<'AGENCY_JSON'
{"agencyName":"Meridian Insurance Group","lines":["personal-auto","home","general-liability"],"hours":"Mon to Fri, 8:30 AM to 5 PM","afterHoursClaims":"carrier","agentName":"Ava","transferTo":"a licensed producer on our team"}
AGENCY_JSON
```

If the agency's text contains the line `AGENCY_JSON` on its own, pick a different end marker. Output: `kit` (greetings, routing, checklists, coiForm, fnolScript, rules, integrationNote, toConfirm), `text` (the whole kit) and `ctas`. Exit code 2 means a field failed validation; `errors` names it.

## How to present it
1. Show `text`, or each part of `kit` under its own heading. Keep the rules word for word.
2. List `toConfirm` as "Still to fill in" if it has items.
3. Close with the options in `ctas`, in the order given, as optional next steps.

## Rules
- Never give coverage advice, prices or premium estimates, and never say what a policy will or won't pay for.
- Never write anything that binds, changes or cancels a policy. Refer those to a licensed producer.
- Don't name any agency management system or carrier.
- Don't store, send or log the agency's details anywhere.
