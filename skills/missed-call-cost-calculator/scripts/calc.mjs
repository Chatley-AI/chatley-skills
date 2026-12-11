// src/missed-call.ts
var WEEKS_PER_MONTH = 4.33;
var DEFAULT_NO_VOICEMAIL_PCT = 60;
var MAX_MISSED_CALLS_PER_WEEK = 500;
var MAX_AVERAGE_TICKET = 1e6;
var RULES = [
  { field: "missedCallsPerWeek", min: 0, max: MAX_MISSED_CALLS_PER_WEEK, required: true, message: "Enter a number from 0 to 500." },
  { field: "jobSharePct", min: 0, max: 100, required: true, message: "Enter a percentage from 0 to 100." },
  { field: "bookingRatePct", min: 0, max: 100, required: true, message: "Enter a percentage from 0 to 100." },
  { field: "averageTicket", min: 0, max: MAX_AVERAGE_TICKET, required: true, message: "Enter a dollar amount, like 350." },
  { field: "noVoicemailPct", min: 0, max: 100, required: false, message: "Enter a percentage from 0 to 100." },
  { field: "afterHoursPct", min: 0, max: 100, required: false, message: "Enter a percentage from 0 to 100." }
];
function toNumber(raw) {
  if (raw === void 0 || raw === null) return void 0;
  if (typeof raw === "number") return raw;
  if (typeof raw !== "string") return Number.NaN;
  const trimmed = raw.trim();
  if (trimmed === "") return void 0;
  const m = /^\$?\s*(-?(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d*)?)\s*%?$/.exec(trimmed);
  if (!m || !m[1] || !/\d/.test(m[1])) return Number.NaN;
  return Number(m[1].replace(/,/g, ""));
}
function validateInput(raw) {
  const errors = {};
  const values = {};
  for (const rule of RULES) {
    const n = toNumber(raw[rule.field]);
    if (n === void 0) {
      if (rule.required) errors[rule.field] = "Enter an answer so we can work out your estimate.";
      continue;
    }
    if (!Number.isFinite(n) || n < rule.min || n > rule.max) {
      errors[rule.field] = rule.message;
      continue;
    }
    values[rule.field] = n;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      missedCallsPerWeek: values.missedCallsPerWeek,
      jobSharePct: values.jobSharePct,
      bookingRatePct: values.bookingRatePct,
      averageTicket: values.averageTicket,
      noVoicemailPct: values.noVoicemailPct ?? DEFAULT_NO_VOICEMAIL_PCT,
      ...values.afterHoursPct !== void 0 ? { afterHoursPct: values.afterHoursPct } : {}
    }
  };
}
var formatDollars = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
var formatMoney = (n) => Number.isInteger(n) ? formatDollars(n) : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
var formatCount = (n) => Math.round(n).toLocaleString("en-US");
var plural = (n, word) => `${formatCount(n)} ${word}${Math.round(n) === 1 ? "" : "s"}`;
function calculateMissedCallCost(raw) {
  const v = validateInput(raw);
  if (!v.ok) {
    throw new RangeError(`Invalid input: ${Object.entries(v.errors).map(([k, m]) => `${k}: ${m}`).join("; ")}`);
  }
  const input = v.value;
  const missedJobCalls = input.missedCallsPerWeek * (input.jobSharePct / 100) * WEEKS_PER_MONTH;
  const neverHeardFrom = missedJobCalls * (input.noVoicemailPct / 100);
  const jobsPerMonth = Math.round(neverHeardFrom * (input.bookingRatePct / 100));
  const monthlyDollars = Math.round(jobsPerMonth * input.averageTicket);
  const yearlyDollars = monthlyDollars * 12;
  const afterHoursMonthlyDollars = input.afterHoursPct === void 0 ? null : Math.round(monthlyDollars * (input.afterHoursPct / 100));
  const steps = [
    `You missed ${plural(input.missedCallsPerWeek, "call")} a week, and ${input.jobSharePct}% were about a job. Over a month (4.33 weeks) that's about ${plural(missedJobCalls, "job call")}.`,
    `${input.noVoicemailPct}% of those callers don't leave a voicemail, so about ${plural(neverHeardFrom, "caller")} may never reach you.`,
    `You book ${input.bookingRatePct}% of the job calls you answer, so those callers could have been about ${plural(jobsPerMonth, "job")}.`,
    `At ${formatMoney(input.averageTicket)} for an average job, that's about ${formatDollars(monthlyDollars)} a month, or ${formatDollars(yearlyDollars)} a year.`
  ];
  return {
    input,
    missedJobCallsPerMonth: Math.round(missedJobCalls),
    neverHeardFromPerMonth: Math.round(neverHeardFrom),
    jobsPerMonth,
    monthlyDollars,
    yearlyDollars,
    afterHoursMonthlyDollars,
    steps
  };
}

// src/links.ts
var DEFAULT_TRIAL_URL = "https://app.chatley.ai/register";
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
function resultSentences(r) {
  const jobs = `${r.jobsPerMonth.toLocaleString("en-US")} job${r.jobsPerMonth === 1 ? "" : "s"} a month`;
  return {
    headline: `Your missed calls could add up to ${jobs}. At what you charge for an average job, that's about ${formatDollars(r.monthlyDollars)} a month in potential work.`,
    disclaimer: COPY.disclaimer
  };
}
function buildCtas(opts) {
  if (opts.mode === "listing") return [{ heading: COPY.listing.heading, body: COPY.listing.body, label: COPY.listing.button, url: COPY.listing.url }];
  const links = ctaLinks({ surface: opts.surface, tool: opts.tool, trialUrl: opts.trialUrl, managedUrl: opts.managedUrl });
  return [
    { heading: COPY.trial.heading, body: opts.trialLead ? `${COPY.trial.body} ${opts.trialLead}` : COPY.trial.body, label: COPY.trial.button, url: links.trial.url },
    ...links.managed.configured ? [{ heading: COPY.managed.heading, body: COPY.managed.body, label: COPY.managed.button, url: links.managed.url }] : []
  ];
}

// src/cli.ts
var BUNDLED_MANAGED_URL = true ? "" : void 0;
var FLAGS = {
  "--calls": "missedCallsPerWeek",
  "--job-share": "jobSharePct",
  "--booking": "bookingRatePct",
  "--ticket": "averageTicket",
  "--no-voicemail": "noVoicemailPct",
  "--after-hours": "afterHoursPct"
};
function parseArgs(argv) {
  const values = {};
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i] ?? "";
    const key = FLAGS[flag];
    if (!key) return { ok: false, error: `Unknown option ${flag}. Use: ${Object.keys(FLAGS).join(" ")}` };
    const value = argv[i + 1];
    if (value === void 0) return { ok: false, error: `${flag} needs a value.` };
    values[key] = value;
  }
  return { ok: true, values };
}
function run(argv) {
  const parsed = parseArgs(argv);
  if (!parsed.ok) return { code: 2, output: JSON.stringify({ ok: false, error: parsed.error }, null, 2) };
  const v = validateInput(parsed.values);
  if (!v.ok) return { code: 2, output: JSON.stringify({ ok: false, errors: v.errors }, null, 2) };
  const r = calculateMissedCallCost(v.value);
  const s = resultSentences(r);
  return {
    code: 0,
    output: JSON.stringify(
      {
        ok: true,
        result: { ...r, input: void 0 },
        input: r.input,
        sentence: s.headline,
        disclaimer: s.disclaimer,
        afterHoursLine: r.afterHoursMonthlyDollars === null ? null : COPY.afterHoursLine,
        fixes: COPY.fixes,
        ctas: buildCtas({ surface: "skill", tool: "missed-call-calculator", managedUrl: BUNDLED_MANAGED_URL })
      },
      null,
      2
    )
  };
}
var isMain = typeof process !== "undefined" && process.argv[1] && /calc\.mjs$|cli\.ts$/.test(process.argv[1]);
if (isMain) {
  const { code, output } = run(process.argv.slice(2));
  process.stdout.write(output + "\n");
  process.exitCode = code;
}
export {
  parseArgs,
  run
};
