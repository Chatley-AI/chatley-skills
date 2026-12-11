# Chatley free skills

Free agent skills for small businesses that live on the phone: home services, auto repair and independent insurance agencies. Each one does a real job on its own, from your own numbers, and gives you the full result. No sign-up, no email.

They follow the open Agent Skills format (a folder with a `SKILL.md`), so any agent that reads skills can use them.

## The skills

| Skill | What it does |
|---|---|
| [Missed-Call Cost Calculator](skills/missed-call-cost-calculator/) | Estimate what missed phone calls could cost an HVAC, plumbing or other home-service shop each month, from the owner's own numbers. |
| [Chatley Receptionist Builder](skills/chatley-receptionist-builder/) | Write a phone receptionist script for a home-service business from its own hours, prices and service area. |
| [Chatley AI Quote Builder](skills/chatley-quote-builder/) | Build a clean job estimate for a trade or auto shop from the owner's own prices: labor, parts with markup, flat fees and tax. |
| [Chatley Agency Front Desk Kit](skills/chatley-agency-front-desk-kit/) | Write front desk call scripts and intake checklists for an independent insurance agency: quote intake by line of business, COI requests, claims, routing and front desk rules. |
| [Chatley Review Request Writer](skills/chatley-review-request-writer/) | Write review request texts and an email that ask every customer for an honest review, with a STOP line and the sending rules. |
| [Chatley Estimate Follow-up](skills/chatley-estimate-follow-up/) | Write three calm follow-ups for an open auto repair estimate, with no pressure, scare tactics or deals. |
| [Chatley Line](skills/chatley-line/) | Give an AI agent its own US or Canada phone number, then place calls, read outcomes and transcripts, and send texts. This one uses a paid service; the skill asks before every call or text. |

## Install

1. Copy the skill's folder into your agent's skills directory. For example:

   ```bash
   git clone https://github.com/Chatley-AI/chatley-skills.git
   cp -R chatley-skills/skills/missed-call-cost-calculator ~/.claude/skills/
   ```

2. Ask your agent in plain words, for example "how much do missed calls cost my business?"

Each skill's own README says what to ask it.

## How they're built

- Every skill except Chatley Line runs on your machine. The scripts have no dependencies, read no files and make no network calls.
- Chatley Line talks to Chatley's service to place calls and send texts, and only after you approve each one.
- The math and the wording come from the same code as the web versions at [tools.chatley.ai](https://tools.chatley.ai), so you get the same answer in either place.
- Results end with optional next steps from Chatley, including the free 14-day trial (card required). You can ignore them; the result stands on its own.

## Licence

MIT. Use them, change them, ship them in your own agents.

Made by [Chatley](https://chatley.ai).
