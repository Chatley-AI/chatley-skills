// src/receptionist.ts
function cleanText(raw) {
  if (typeof raw !== "string") return void 0;
  const s = raw.replace(/[\u0000-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]|\uDB40[\uDC00-\uDC7F]/g, "").replace(/\s+/g, " ").trim();
  return s === "" ? void 0 : s;
}

// src/agency.ts
var AGENCY_LINES = {
  "personal-auto": "Personal auto",
  home: "Homeowners",
  renters: "Renters",
  condo: "Condo",
  umbrella: "Personal umbrella",
  "motorcycle-boat-rv": "Motorcycle, boat or RV",
  "general-liability": "Commercial general liability",
  bop: "Business owner's policy",
  "workers-comp": "Workers' compensation",
  "commercial-auto": "Commercial auto",
  "commercial-property": "Commercial property"
};
var INTEGRATION_NOTE = "We can connect Chatley to your agency management system with a custom integration (webhook, workflow or API), so each confirmed intake goes where your team already works.";
var AGENCY_LIMITS = { name: 80, hours: 120, transfer: 80, agent: 30, states: 120, lines: Object.keys(AGENCY_LINES).length };
var PROMISE_WORDS = /[$%]|\b(guarant\w*|sav(e|es|ed|ing|ings)|cheap\w*|lowest|best (rate|price|deal)s?|afford\w*|covered|covers?|coverage|discount\w*|free quotes?|no[- ]cost|bind|binds|bound|approved)\b/i;
var NAME_BLOCK = /[$%]/;
function validateAgency(raw) {
  const errors = {};
  const text = (key, max, required = false, block = PROMISE_WORDS) => {
    const v = cleanText(raw[key]);
    if (v === void 0) {
      if (required) errors[key] = "Fill this in.";
      return void 0;
    }
    if (v.length > max) {
      errors[key] = `Keep this under ${max} characters.`;
      return void 0;
    }
    const m = block.exec(v);
    if (m) {
      errors[key] = `Remove "${m[0]}". Scripts can't mention prices, savings, coverage or binding.`;
      return void 0;
    }
    return v;
  };
  const agencyName = text("agencyName", AGENCY_LIMITS.name, true, NAME_BLOCK);
  const hours = text("hours", AGENCY_LIMITS.hours, true);
  const agentName = text("agentName", AGENCY_LIMITS.agent);
  const transferTo = text("transferTo", AGENCY_LIMITS.transfer);
  const states = text("states", AGENCY_LIMITS.states);
  const afterHoursClaims = raw.afterHoursClaims === "carrier" || raw.afterHoursClaims === "agency" ? raw.afterHoursClaims : void 0;
  if (!afterHoursClaims) errors.afterHoursClaims = "Choose how claims are handled after hours.";
  const lines = Array.isArray(raw.lines) ? [...new Set(raw.lines)] : [];
  if (lines.length === 0) errors.lines = "Choose at least one line of business you write.";
  else if (lines.some((l) => typeof l !== "string" || !Object.hasOwn(AGENCY_LINES, l))) errors.lines = "Choose from the property and casualty lines listed.";
  if (Object.keys(errors).length) return { ok: false, errors };
  const order = Object.keys(AGENCY_LINES);
  return {
    ok: true,
    value: {
      agencyName,
      hours,
      afterHoursClaims,
      lines: order.filter((l) => lines.includes(l)),
      ...agentName ? { agentName } : {},
      ...transferTo ? { transferTo } : {},
      ...states ? { states } : {}
    }
  };
}
var COMMON = ["Caller name", "Best callback number", "Email (optional)", "Best time for a producer to call", "Don't take dates of birth, license numbers or Social Security numbers. The producer collects those."];
var CARRIER = "Current carrier and renewal date (if the caller knows them)";
var FIELDS = {
  "personal-auto": ["Garaging address", "Vehicles: year, make and model", "Drivers in the household: name and age", "Accidents or tickets in the last 3 years, in the caller's words", CARRIER],
  home: ["Property address", "Home type (single-family, townhouse, other)", "Year built", "Roof age, if known", "Recent claims, in the caller's words", CARRIER],
  renters: ["Address", "Move-in date", CARRIER],
  condo: ["Address", "Year built", CARRIER],
  umbrella: ["Policies they have now (auto, home, other)", "Number of drivers and vehicles", CARRIER],
  "motorcycle-boat-rv": ["Type (motorcycle, boat or RV)", "Year, make and model", "Where it is kept", CARRIER],
  "general-liability": ["Business name", "What the business does", "Years in business", "Number of employees", "Business locations", CARRIER],
  bop: ["Business name", "What the business does", "Location", "Building owned or leased", "Number of employees", CARRIER],
  "workers-comp": ["Business name", "What the business does", "Number of employees", "States where employees work", CARRIER],
  "commercial-auto": ["Business name", "Vehicles: year, make, model and what they are used for", "Drivers", CARRIER],
  "commercial-property": ["Business name", "Property address", "Building owned or leased", "Year built", "What is kept at the property", CARRIER]
};
function buildAgencyKit(raw) {
  const v = validateAgency(raw);
  if (!v.ok) throw new RangeError(`Invalid agency details: ${Object.entries(v.errors).map(([k, m]) => `${k}: ${m}`).join("; ")}`);
  const a = v.value;
  const intro = `Thanks for calling ${a.agencyName}${a.agentName ? `, this is ${a.agentName}` : ""}.`;
  const handoff = a.transferTo ? `transfer to ${a.transferTo} during office hours, or take details for a callback` : "take details and say a licensed producer will call them back";
  const callback = a.transferTo ? handoff : "take details and say a licensed producer will call them back";
  const routing = [
    { callType: "New quote", handling: `Use the intake checklist for that line, read the details back, then ${callback}. Never give a price or say what a policy would cover.` },
    { callType: "Policy change", handling: `Take the policy holder's name, policy number if handy, and the change they want. Say: "I can't make changes to a policy, but I'll pass this to a licensed producer."` },
    { callType: "Cancellation request", handling: `Take the name, policy number if handy, and the date they asked for. Say: "I can't cancel a policy, but I'll pass your request to a licensed producer. This call does not cancel your policy."` },
    { callType: "Certificate of insurance (COI)", handling: `Use the COI request form. Say: "I'll pass this request to a licensed producer for review."` },
    { callType: "Claim or accident", handling: "Use the claim script. Safety first." },
    { callType: "Billing or payment", handling: "Take the name, policy number if handy, and the question. Never take card or bank details on the call. Say someone from the agency will call back." },
    { callType: "Coverage question", handling: `Don't answer what is or isn't covered. Say: "That's a question for a licensed producer. I'll pass your question to one." Then ${handoff}.` }
  ];
  const checklists = a.lines.map((line) => ({ line, title: `${AGENCY_LINES[line]} quote intake`, fields: [...COMMON, ...FIELDS[line]] }));
  const coiForm = [
    "Who is asking: name, company and callback number",
    "Insured's name (the agency's client) and policy number if handy",
    "Certificate holder: name and mailing address",
    "What it is for (job, contract or lease)",
    "Any wording the holder asked for (for example additional insured or waiver), noted exactly as the caller says it",
    "When they need it",
    `Close with: "I'll pass this request to a licensed producer for review." Don't promise what the certificate will show.`
  ];
  const fnolScript = [
    "If there is an emergency or immediate danger, tell the caller to call 911.",
    "Take the caller's name, callback number and the policy holder's name.",
    "Policy number, if handy.",
    "Date, time and place it happened.",
    "What happened, in their own words. Anyone hurt? Other people or vehicles involved?",
    "Police or incident report number, if there is one.",
    ...a.afterHoursClaims === "carrier" ? ["After hours, tell them they can also report it using the claims number on their policy or ID card, and pass the details to a licensed producer."] : ["Read the details back and pass them to a licensed producer for a call back."],
    "Never tell the caller what the policy will or won't pay for, and never guess what the carrier will do."
  ];
  const rules = [
    "No coverage advice. Never say what is or isn't covered.",
    "No prices or quotes, and no estimates of premium.",
    "Never bind, change or cancel a policy, or promise that one will be.",
    "Refer coverage, quote and policy questions to a licensed producer.",
    "Don't take Social Security numbers, dates of birth, driver's license numbers, bank or card details on the call. The producer collects what underwriting needs.",
    "Read details back before ending the call.",
    ...a.states ? [`The agency is licensed in ${a.states.replace(/[.!?]+$/, "")}. For anywhere else, take a message for a licensed producer.`] : []
  ];
  const greetings = {
    daytime: `${intro} How can I help today?`,
    // Sample-Call-Scripts Call 3
    afterHours: `${intro} Our office is closed. I can take your details and pass your request to a licensed producer. If you're calling about a claim, I can also share our after-hours reporting instructions.`
    // NEW (codex pass)
  };
  const toConfirm = [
    !a.agentName && "A receptionist name for the greeting (optional)",
    !a.transferTo && "Who callers are transferred to during office hours",
    !a.states && "The states your agency is licensed in"
  ].filter((x) => typeof x === "string");
  return { greetings, routing, checklists, coiForm, fnolScript, rules, integrationNote: INTEGRATION_NOTE, toConfirm };
}
function agencyKitToText(k) {
  return [
    "GREETINGS",
    `Office hours: "${k.greetings.daytime}"`,
    `After hours: "${k.greetings.afterHours}"`,
    "",
    "WHAT TO DO WITH EACH CALL",
    ...k.routing.map((r) => `- ${r.callType}: ${r.handling}`),
    "",
    ...k.checklists.flatMap((c) => [c.title.toUpperCase(), ...c.fields.map((f) => `[ ] ${f}`), ""]),
    "COI REQUEST FORM",
    ...k.coiForm.map((f) => `[ ] ${f}`),
    "",
    "CLAIM OR ACCIDENT SCRIPT",
    ...k.fnolScript.map((s, i) => `${i + 1}. ${s}`),
    "",
    "FRONT DESK RULES",
    ...k.rules.map((r) => `- ${r}`),
    "",
    "WHERE THE INTAKE GOES",
    k.integrationNote,
    ...k.toConfirm.length ? ["", "STILL TO FILL IN", ...k.toConfirm.map((t) => `- ${t}`)] : []
  ].join("\n");
}

// src/links.ts
var DEFAULT_TRIAL_URL = "https://app.chatley.ai/register";
var DEFAULT_DISCOVERY_CALL_URL = "https://links.chatley.ai/widget/booking/CbeuhnRFGqYd2EthTOJ4";
var MANAGED_PLACEHOLDER = "{{CHATLEY_MANAGED_PLAN_URL}}";
function safeHttps(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u : null;
  } catch {
    return null;
  }
}
function withUtm(base, surface, tool) {
  const u = new URL(base.toString());
  u.searchParams.set("source", "tools");
  u.searchParams.set("utm_source", surface);
  u.searchParams.set("utm_medium", "free-tool");
  u.searchParams.set("utm_campaign", tool);
  return u.toString();
}
function ctaLinks(opts) {
  const tool = opts.tool ?? "missed-call-calculator";
  const trialBase = safeHttps(opts.trialUrl) ?? new URL(DEFAULT_TRIAL_URL);
  const managed = safeHttps(opts.managedUrl);
  return {
    trial: { url: withUtm(trialBase, opts.surface, tool), primary: true },
    managed: { url: managed ? managed.toString() : MANAGED_PLACEHOLDER, primary: false, configured: managed !== null }
  };
}

// src/copy.ts
var COPY = {
  titleTag: "Missed-Call Cost Calculator for HVAC and Plumbing | Chatley",
  metaDescription: "Use your own numbers to get a free estimate of what missed calls could cost your shop each month.",
  headline: "What did last week's missed calls cost your shop?",
  subhead: "Your phone rings while you're up in an attic. By the time you check it, there's no voicemail. Put in your own numbers and see how much work you might be missing in a month.",
  labels: {
    missedCallsPerWeek: "How many calls did you miss last week?",
    jobSharePct: "How many of those were about a job?",
    bookingRatePct: "When you do answer a job call, how often does it book?",
    averageTicket: "What do you charge for an average job?",
    noVoicemailPct: "How often do callers you miss hang up without leaving a voicemail?"
  },
  helpers: {
    missedCallsPerWeek: "Check your phone's recent calls for last week.",
    noVoicemailPct: "We start you at 60%, because 3 in 5 callers won't leave a voicemail. Use your own figure if you have it."
  },
  button: "Show my number",
  disclaimer: "An estimate from the numbers you entered, not a promise of results. Some callers do call back later; this estimate doesn't count them.",
  emailGate: {
    heading: "Get the full report as a PDF.",
    body: "It shows your yearly figure, how much of it happens after hours, and the first three fixes to make this week. Easy to forward to your partner or office manager.",
    button: "Email me my report",
    fine: "We'll send the report, plus a few short emails about answering more of your calls. Unsubscribe anytime."
  },
  ctaHeading: "Two ways to stop the leak",
  trial: {
    heading: "Start your free 14-day trial.",
    body: "Chatley is an AI receptionist that answers your shop's calls, nights and weekends included. It can book appointments during the call when you connect your calendar. Card required at signup.",
    button: "Start my free trial"
  },
  managed: {
    heading: "Prefer we do it for you?",
    body: "Chatley Managed: our team sets it up and runs it for you.",
    button: "Start Chatley Managed"
  },
  /** Directory-safe ChatGPT variant: no trial, price or checkout wording (OpenAI guidelines 1.3, 5.1). */
  listing: {
    heading: "Learn about Chatley",
    body: "Chatley is an AI receptionist that answers your shop's calls.",
    button: "Visit chatley.ai",
    url: "https://chatley.ai"
  },
  /** Receptionist Builder (NEW, adapted from the kit's closing page; see specs/002 copy-gate). */
  receptionist: {
    pasteLine: "Use this script when you set up your receptionist.",
    titleTag: "Free Receptionist Script Builder for HVAC and Plumbing | Chatley",
    metaDescription: "Turn your hours, prices and service area into phone greetings, FAQ answers and booking rules you can use today.",
    eyebrow: "Receptionist Script Builder",
    headline: "Your shop's phone script, written from your own details",
    subhead: "Put in your hours, prices and service area. Get greetings, voicemail messages, FAQ answers and booking rules for whoever answers your phone: you, your office or an AI receptionist.",
    button: "Write my script",
    resultHeading: "Your phone script",
    resultNote: "Built only from what you entered. Read it over and change anything that doesn't sound like you.",
    copyAll: "Copy the whole script",
    toConfirmHeading: "Still to fill in",
    /** CPO ruling 2026-11-30: no disclosure line in v1 greetings; this neutral note sits under the output. */
    noticeNote: "Recording and caller notices are set inside Chatley based on where you operate."
  },
  /** Trade Quote Builder (NEW; see specs/003 copy-gate). */
  quote: {
    trialLead: "Chatley can take quote requests on the call and prepare estimates from your price list for you to approve.",
    // CPO 2026-11-30
    titleTag: "Free Estimate Builder for Trades and Auto Shops | Chatley",
    metaDescription: "Build a clean estimate from your own prices: labor, parts, items, fees and tax, with a total you can text or print.",
    eyebrow: "Chatley AI Quote Builder",
    headline: "Build a clean estimate from your own prices",
    subhead: "Add your labor rate, parts, items and fees. Get a line-by-line estimate with tax and a total you can text, email or print. Nothing is filled in for you.",
    button: "Build my estimate"
  },
  /** Chatley Line page and ChatGPT info tool (NEW; see specs/004 copy-gate). */
  line: {
    titleTag: "Give Your AI Agent a Phone Number | Chatley Line",
    metaDescription: "Chatley Line gives your AI agent its own US or Canada number for calls and texts. Free skill for AI agents.",
    eyebrow: "Chatley Line",
    headline: "Give your AI agent a phone number",
    subhead: "Your agent places calls with a task, reads the outcome and transcript, and sends texts. You approve sign-up and spending in your own browser.",
    priceSource: "Source: chatley.ai/skill.md, checked 30 Nov 2026.",
    setupPrompt: "Read https://www.chatley.ai/skill.md and set up a Chatley Line phone number for me. Ask me before every call or text.",
    safety: [
      "It asks you before every call and every text.",
      "It never asks for your card. You sign up, pay and approve in your own browser.",
      "By default, calls to new numbers wait for your approval."
    ]
  },
  /** Agency Front Desk Kit (NEW; see specs/005 copy-gate). Insurance rule: discovery call first, trial second. Never "15-minute". */
  agency: {
    titleTag: "Free Front Desk Kit for Insurance Agencies | Chatley",
    metaDescription: "Call scripts and intake checklists for independent insurance agencies, including quote intake, COI requests, claims intake and front desk guidelines.",
    eyebrow: "Agency Front Desk Kit",
    headline: "Your agency's front desk scripts, written from your own details",
    subhead: "Choose the lines your agency writes, add your hours and how claims are handled after hours. Get greetings, quote intake checklists, a COI request form, a claims intake script and front desk guidelines to review.",
    resultNote: "Drafted from your agency details. Have a licensed producer review it for accuracy and your agency procedures before use.",
    button: "Build my kit",
    /** CPO 2026-11-30: insurance surfaces only. */
    trialBody: "Start a 14-day trial and let Chatley answer your agency's calls. Card required.",
    listingBody: "Chatley is an AI receptionist that answers your agency's calls.",
    discovery: {
      heading: "Talk it through with our team.",
      body: "Book a call to see how Chatley would answer your agency's calls and pass each intake to your licensed producers.",
      button: "Book a call"
    }
  },
  /** Review Request Writer (NEW; see specs/006 copy-gate). */
  reviews: {
    titleTag: "Free Review Request Text Writer for Trades and Auto Shops | Chatley",
    metaDescription: "Write a review request text, two reminders and an email asking customers for honest reviews. Includes sending guidelines.",
    eyebrow: "Review Request Writer",
    headline: "Ask every customer for an honest review",
    subhead: "Add your business, your review link and who it is from. Get a text to send after the job, two reminders, an email version and the rules for sending them.",
    button: "Write my review requests",
    resultNote: "Ask every customer, not only the ones you think will be kind. Never offer anything for a review."
  },
  /** Auto Shop Estimate Follow-up (NEW; see specs/007 copy-gate). */
  followup: {
    titleTag: "Free Estimate Follow-Up Text Writer for Auto Repair Shops | Chatley",
    metaDescription: "Write three follow-up texts and an email for open repair estimates, with sending guidelines.",
    eyebrow: "Estimate Follow-up",
    headline: "Follow up on open estimates without the pressure",
    subhead: "Add the vehicle, the work and how customers book. Get three follow-up texts, an email version and the rules for sending them.",
    button: "Write my follow-ups",
    resultNote: "Check the details before sending. Use only your shop's prices. If a price changes, send a new estimate."
  },
  afterHoursLine: "Calls that come in after you close are the ones nobody hears.",
  fixes: [
    "Forward your line to an answering option when you can't pick up, starting tonight.",
    "Decide what counts as an emergency at night, and who gets the transfer.",
    "Read your missed-call log every morning for one week, and call each one back."
  ]
};
function buildInsuranceCtas(opts) {
  if (opts.mode === "listing") return [{ kind: "trial", configured: true, heading: COPY.listing.heading, body: COPY.agency.listingBody, label: COPY.listing.button, url: COPY.listing.url }];
  let discovery;
  try {
    const u = new URL(opts.discoveryUrl || DEFAULT_DISCOVERY_CALL_URL);
    if (u.protocol === "https:") {
      u.searchParams.set("utm_source", opts.surface);
      u.searchParams.set("utm_medium", "free-tool");
      u.searchParams.set("utm_campaign", "agency-front-desk-kit");
      discovery = u.toString();
    }
  } catch {
    discovery = void 0;
  }
  const links = ctaLinks({ surface: opts.surface, tool: "agency-front-desk-kit", trialUrl: opts.trialUrl });
  const D = COPY.agency.discovery;
  const out = [];
  if (discovery || opts.surface === "web") out.push({ kind: "discovery", configured: Boolean(discovery), heading: D.heading, body: D.body, label: D.button, url: discovery ?? "" });
  out.push({ kind: "trial", configured: true, heading: COPY.trial.heading, body: COPY.agency.trialBody, label: COPY.trial.button, url: links.trial.url });
  return out;
}

// src/cli-shared.ts
var MAX_INPUT = 32 * 1024;
function parseJsonObject(text) {
  const fail = (error) => ({ ok: false, output: JSON.stringify({ ok: false, error }, null, 2) });
  if (text.length > MAX_INPUT) return fail("Input is too large.");
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail("Input must be a JSON object.");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return fail("Input must be a JSON object.");
  return { ok: true, value: raw };
}
async function readStdin() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}
function mainIf(scriptPattern, run) {
  if (typeof process === "undefined" || !process.argv[1] || !scriptPattern.test(process.argv[1])) return;
  const args = process.argv.slice(2);
  const i = args.indexOf("--json");
  const input = i >= 0 ? Promise.resolve(args[i + 1] ?? "") : readStdin();
  void input.then((text) => {
    const { code, output } = run(text);
    process.stdout.write(output + "\n");
    process.exitCode = code;
  });
}

// src/cli-agency.ts
var BUNDLED_DISCOVERY_URL = true ? "" : void 0;
function runAgency(jsonText) {
  const parsed = parseJsonObject(jsonText);
  if (!parsed.ok) return { code: 2, output: parsed.output };
  const v = validateAgency(parsed.value);
  if (!v.ok) return { code: 2, output: JSON.stringify({ ok: false, errors: v.errors }, null, 2) };
  const kit = buildAgencyKit(v.value);
  const ctas = buildInsuranceCtas({ surface: "skill", discoveryUrl: BUNDLED_DISCOVERY_URL }).map(({ heading, body, label, url }) => ({ heading, body, label, url }));
  return { code: 0, output: JSON.stringify({ ok: true, kit, text: agencyKitToText(kit), ctas }, null, 2) };
}
mainIf(/kit\.mjs$|cli-agency\.ts$/, runAgency);
export {
  runAgency
};
