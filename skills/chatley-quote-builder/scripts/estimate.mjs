// src/receptionist.ts
function cleanText(raw) {
  if (typeof raw !== "string") return void 0;
  const s = raw.replace(/[\u0000-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]|\uDB40[\uDC00-\uDC7F]/g, "").replace(/\s+/g, " ").trim();
  return s === "" ? void 0 : s;
}

// src/estimate.ts
var ESTIMATE_LIMITS = { name: 80, title: 120, details: 500, desc: 80, unit: 20, number: 30, notes: 500, lines: 40, price: 1e6, qtyMin: 0.01, qtyMax: 1e4, hoursMax: 1e3, markupMax: 500, taxMax: 25, validMax: 365 };
var L = ESTIMATE_LIMITS;
var ESTIMATE_LABEL = "This is an estimate based on the job details above.";
var CLAIM_WORDS = /\b(warrant\w*|guarant\w*|insur\w*|cover(s|ed|age)|bond(s|ed)?|lifetime|money[- ]back)\b/i;
var claimError = (word) => `Remove "${word}". Warranty, guarantee or coverage terms stay out of the estimate; put them in your own paperwork.`;
var decimals = (n) => Number.isInteger(n) ? 0 : (String(n).split(".")[1] ?? "").length;
function num(raw) {
  if (raw === void 0 || raw === null) return void 0;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : Number.NaN;
  if (typeof raw !== "string") return Number.NaN;
  const t = raw.trim();
  if (t === "") return void 0;
  const m = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)?(\.\d+)?\s*%?$/.exec(t);
  if (!m || !m[1] && !m[2]) return Number.NaN;
  return Number((m[1] ?? "0").replace(/,/g, "") + (m[2] ?? ""));
}
var inRange = (n, min, max) => n !== void 0 && Number.isFinite(n) && n >= min && n <= max;
function validateEstimate(raw) {
  const errors = {};
  const text = (key, max, required = false) => {
    const v = cleanText(raw[key]);
    if (v === void 0) {
      if (required) errors[key] = "Fill this in.";
      return void 0;
    }
    if (v.length > max) {
      errors[key] = `Keep this under ${max} characters.`;
      return void 0;
    }
    return v;
  };
  const optNum = (key, min, max, msg, maxDecimals = 2) => {
    const n = num(raw[key]);
    if (n === void 0) return void 0;
    if (!inRange(n, min, max) || decimals(n) > maxDecimals) {
      errors[key] = msg;
      return void 0;
    }
    return n;
  };
  const claimCheck = (key, value) => {
    const m = value ? CLAIM_WORDS.exec(value) : null;
    if (m && !errors[key]) errors[key] = claimError(m[0]);
  };
  const businessName = text("businessName", L.name, true);
  const jobTitle = text("jobTitle", L.title, true);
  const customerName = text("customerName", L.name);
  const jobDetails = text("jobDetails", L.details);
  const estimateNumber = text("estimateNumber", L.number);
  const date = text("date", L.number);
  const notes = text("notes", L.notes);
  claimCheck("businessName", businessName);
  claimCheck("jobTitle", jobTitle);
  claimCheck("jobDetails", jobDetails);
  claimCheck("notes", notes);
  const laborRate = optNum("laborRate", 0, L.price, "Enter your hourly labor rate in dollars and cents, like 140.");
  const partsMarkupPct = optNum("partsMarkupPct", 0, L.markupMax, `Enter a markup from 0 to ${L.markupMax}%, up to 2 decimals.`);
  const taxRatePct = optNum("taxRatePct", 0, L.taxMax, `Enter a tax rate from 0 to ${L.taxMax}%, up to 3 decimals.`, 3);
  const validDays = optNum("validDays", 1, L.validMax, `Enter a whole number of days from 1 to ${L.validMax}.`, 0);
  let taxOn;
  if (taxRatePct !== void 0 && taxRatePct > 0) {
    const t = typeof raw.taxOn === "object" && raw.taxOn ? raw.taxOn : {};
    taxOn = { labor: t.labor === true, parts: t.parts === true, items: t.items === true, fees: t.fees === true };
    if (!Object.values(taxOn).some(Boolean)) errors.taxOn = "Choose which lines the tax applies to.";
  }
  const lines = [];
  if (!Array.isArray(raw.lines) || raw.lines.length === 0) errors.lines = "Add at least one line with your price.";
  else if (raw.lines.length > L.lines) errors.lines = `Up to ${L.lines} lines.`;
  else {
    raw.lines.forEach((r, i) => {
      const key = `lines.${i}`;
      const o = typeof r === "object" && r ? r : {};
      const description = cleanText(o.description);
      if (!description || description.length > L.desc) {
        errors[key] = `Line ${i + 1}: describe it in under ${L.desc} characters.`;
        return;
      }
      const claim = CLAIM_WORDS.exec(description) ?? (typeof o.unit === "string" ? CLAIM_WORDS.exec(o.unit) : null);
      if (claim) {
        errors[key] = `Line ${i + 1}: ${claimError(claim[0])}`;
        return;
      }
      const qty = num(o.qty);
      const okMoney = (n) => inRange(n, 0, L.price) && decimals(n) <= 2;
      const okQty = (n, max) => inRange(n, L.qtyMin, max) && decimals(n) <= 2;
      switch (o.kind) {
        case "labor": {
          const hours = num(o.hours);
          if (!okQty(hours, L.hoursMax)) {
            errors[key] = `Line ${i + 1}: enter the hours with up to 2 decimals, like 1.5.`;
            return;
          }
          if (laborRate === void 0 && !errors.laborRate) errors.laborRate = "Enter your hourly labor rate to price labor lines.";
          lines.push({ kind: "labor", description, hours });
          return;
        }
        case "part": {
          const unitCost = num(o.unitCost);
          if (!okMoney(unitCost)) {
            errors[key] = `Line ${i + 1}: enter your cost for this part in dollars and cents.`;
            return;
          }
          if (!okQty(qty, L.qtyMax)) {
            errors[key] = `Line ${i + 1}: enter a quantity with up to 2 decimals.`;
            return;
          }
          lines.push({ kind: "part", description, unitCost, qty });
          return;
        }
        case "item": {
          const unitPrice = num(o.unitPrice);
          if (!okMoney(unitPrice)) {
            errors[key] = `Line ${i + 1}: enter your price in dollars and cents.`;
            return;
          }
          if (!okQty(qty, L.qtyMax)) {
            errors[key] = `Line ${i + 1}: enter a quantity with up to 2 decimals.`;
            return;
          }
          const unit = cleanText(o.unit);
          if (unit && unit.length > L.unit) {
            errors[key] = `Line ${i + 1}: keep the unit short, like "room" or "sq ft".`;
            return;
          }
          lines.push({ kind: "item", description, unitPrice, qty, ...unit ? { unit } : {} });
          return;
        }
        case "fee": {
          const amount = num(o.amount);
          if (!okMoney(amount)) {
            errors[key] = `Line ${i + 1}: enter the fee in dollars and cents.`;
            return;
          }
          lines.push({ kind: "fee", description, amount });
          return;
        }
        default:
          errors[key] = `Line ${i + 1}: choose labor, part, item or fee.`;
      }
    });
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      businessName,
      jobTitle,
      lines,
      ...customerName ? { customerName } : {},
      ...jobDetails ? { jobDetails } : {},
      ...estimateNumber ? { estimateNumber } : {},
      ...date ? { date } : {},
      ...laborRate !== void 0 ? { laborRate } : {},
      ...partsMarkupPct !== void 0 ? { partsMarkupPct } : {},
      ...taxRatePct !== void 0 && taxRatePct > 0 ? { taxRatePct, taxOn } : {},
      ...validDays !== void 0 ? { validDays } : {},
      ...notes ? { notes } : {}
    }
  };
}
var formatCents = (c) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
var toCents = (dollars) => Math.round(Number((dollars * 100).toFixed(6)));
var divRound = (n, d) => Math.floor((2 * n + d) / (2 * d));
var hundredths = (n) => Math.round(Number((n * 100).toFixed(6)));
var qtyText = (n) => Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
var pluralUnit = (unit, n) => n === 1 || /s$/i.test(unit) ? unit : `${unit}s`;
function phoneRange(totalCents) {
  if (totalCents <= 0) return "$0";
  const dollars = totalCents / 100;
  if (dollars < 10) return "under $10";
  const step = dollars < 100 ? 10 : 50;
  const low = Math.floor(dollars / step) * step;
  const high = low + step;
  const fmt = (n) => `$${n.toLocaleString("en-US")}`;
  return `roughly ${fmt(low)} to ${fmt(high)}`;
}
function buildEstimate(raw) {
  const v = validateEstimate(raw);
  if (!v.ok) throw new RangeError(`Invalid estimate: ${Object.entries(v.errors).map(([k, m]) => `${k}: ${m}`).join("; ")}`);
  const e = v.value;
  const markupBp = Math.round(Number(((e.partsMarkupPct ?? 0) * 100).toFixed(6)));
  const taxOn = e.taxOn ?? {};
  const taxableKind = { labor: !!taxOn.labor, part: !!taxOn.parts, item: !!taxOn.items, fee: !!taxOn.fees };
  const lines = e.lines.map((l) => {
    switch (l.kind) {
      case "labor": {
        const rate = toCents(e.laborRate);
        return { kind: "labor", description: l.description, detail: `${qtyText(l.hours)} hr \xD7 ${formatCents(rate)}/hr`, amountCents: divRound(hundredths(l.hours) * rate, 100), taxable: taxableKind.labor };
      }
      case "part": {
        const unit = divRound(toCents(l.unitCost) * (1e4 + markupBp), 1e4);
        return { kind: "part", description: l.description, detail: `${qtyText(l.qty)} \xD7 ${formatCents(unit)}`, amountCents: divRound(hundredths(l.qty) * unit, 100), taxable: taxableKind.part };
      }
      case "item": {
        const unit = toCents(l.unitPrice);
        const qty = qtyText(l.qty);
        return { kind: "item", description: l.description, detail: `${l.unit ? `${qty} ${pluralUnit(l.unit, l.qty)}` : qty} \xD7 ${formatCents(unit)}`, amountCents: divRound(hundredths(l.qty) * unit, 100), taxable: taxableKind.item };
      }
      case "fee":
        return { kind: "fee", description: l.description, detail: "Flat", amountCents: toCents(l.amount), taxable: taxableKind.fee };
    }
  });
  const subtotalCents = lines.reduce((s, l) => s + l.amountCents, 0);
  const taxableCents = lines.filter((l) => l.taxable).reduce((s, l) => s + l.amountCents, 0);
  const rateMilli = e.taxRatePct ? Math.round(Number((e.taxRatePct * 1e3).toFixed(6))) : 0;
  const tax = e.taxRatePct ? { ratePct: e.taxRatePct, taxableCents, amountCents: divRound(taxableCents * rateMilli, 1e5) } : null;
  const totalCents = subtotalCents + (tax?.amountCents ?? 0);
  return {
    title: "Estimate",
    label: ESTIMATE_LABEL,
    businessName: e.businessName,
    jobTitle: e.jobTitle,
    ...e.jobDetails ? { jobDetails: e.jobDetails } : {},
    ...e.customerName ? { customerName: e.customerName } : {},
    ...e.estimateNumber ? { estimateNumber: e.estimateNumber } : {},
    ...e.date ? { date: e.date } : {},
    lines,
    subtotalCents,
    tax,
    totalCents,
    phoneRange: phoneRange(totalCents),
    ...e.validDays ? { validDays: e.validDays } : {},
    ...e.notes ? { notes: e.notes } : {}
  };
}
var validityLine = (days) => `Prices may change after ${days} day${days === 1 ? "" : "s"}.`;
function estimateToText(e) {
  const width = 44;
  const row = (left, right) => `${left}${" ".repeat(Math.max(1, width - left.length - right.length))}${right}`;
  return [
    `ESTIMATE${e.estimateNumber ? ` #${e.estimateNumber}` : ""}`,
    e.businessName,
    ...e.date ? [`Date: ${e.date}`] : [],
    ...e.customerName ? [`Prepared for: ${e.customerName}`] : [],
    "",
    `Job: ${e.jobTitle}`,
    ...e.jobDetails ? [e.jobDetails] : [],
    "",
    ...e.lines.flatMap((l) => [row(l.description, formatCents(l.amountCents)), `  ${l.detail}`]),
    "-".repeat(width),
    row("Subtotal", formatCents(e.subtotalCents)),
    ...e.tax ? [row(`Tax ${e.tax.ratePct}% on ${formatCents(e.tax.taxableCents)}`, formatCents(e.tax.amountCents))] : [],
    row("Estimated total", formatCents(e.totalCents)),
    "",
    e.label,
    ...e.validDays ? [validityLine(e.validDays)] : [],
    ...e.notes ? ["", e.notes] : []
  ].join("\n");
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
function buildCtas(opts) {
  if (opts.mode === "listing") return [{ heading: COPY.listing.heading, body: COPY.listing.body, label: COPY.listing.button, url: COPY.listing.url }];
  const links = ctaLinks({ surface: opts.surface, tool: opts.tool, trialUrl: opts.trialUrl, managedUrl: opts.managedUrl });
  return [
    { heading: COPY.trial.heading, body: opts.trialLead ? `${COPY.trial.body} ${opts.trialLead}` : COPY.trial.body, label: COPY.trial.button, url: links.trial.url },
    ...links.managed.configured ? [{ heading: COPY.managed.heading, body: COPY.managed.body, label: COPY.managed.button, url: links.managed.url }] : []
  ];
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

// src/cli-estimate.ts
var BUNDLED_MANAGED_URL = true ? "" : void 0;
function runEstimate(jsonText) {
  const parsed = parseJsonObject(jsonText);
  if (!parsed.ok) return { code: 2, output: parsed.output };
  const v = validateEstimate(parsed.value);
  if (!v.ok) return { code: 2, output: JSON.stringify({ ok: false, errors: v.errors }, null, 2) };
  const estimate = buildEstimate(v.value);
  const ctas = buildCtas({ surface: "skill", tool: "quote-builder", managedUrl: BUNDLED_MANAGED_URL, trialLead: COPY.quote.trialLead });
  return { code: 0, output: JSON.stringify({ ok: true, estimate, text: estimateToText(estimate), ctas }, null, 2) };
}
mainIf(/estimate\.mjs$|cli-estimate\.ts$/, runEstimate);
export {
  runEstimate
};
