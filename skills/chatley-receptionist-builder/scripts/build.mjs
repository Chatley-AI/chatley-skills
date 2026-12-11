// src/receptionist.ts
var TRADES = ["hvac", "plumbing", "hvac-plumbing", "electrical", "home-services"];
var SHOP_LIMITS = { name: 80, short: 30, place: 60, item: 60, line: 120, long: 160, places: 30, list: 20, amount: 1e5 };
var LIMITS = SHOP_LIMITS;
function cleanText(raw) {
  if (typeof raw !== "string") return void 0;
  const s = raw.replace(/[\u0000-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]|\uDB40[\uDC00-\uDC7F]/g, "").replace(/\s+/g, " ").trim();
  return s === "" ? void 0 : s;
}
function toAmount(raw) {
  if (raw === void 0 || raw === null) return void 0;
  if (typeof raw === "number") return Number.isFinite(raw) && Math.round(raw * 100) / 100 === raw ? raw : Number.NaN;
  if (typeof raw !== "string") return Number.NaN;
  if (raw.trim() === "") return void 0;
  const m = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?$/.exec(raw.trim());
  return m ? Number(m[1].replace(/,/g, "") + (m[2] ?? "")) : Number.NaN;
}
function toList(raw) {
  const parts = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,\n;]/) : void 0;
  if (!parts) return void 0;
  const cleaned = parts.map(cleanText).filter((x) => Boolean(x));
  return cleaned.length ? cleaned : void 0;
}
var okAmount = (n) => n === void 0 || Number.isFinite(n) && n >= 0 && n <= LIMITS.amount;
function validateShop(raw) {
  const errors = {};
  const text = (key, max, required = false) => {
    const v = cleanText(raw[key]);
    if (v === void 0) {
      if (required) errors[key] = "Fill this in so the script can use it.";
      return void 0;
    }
    if (v.length > max) {
      errors[key] = `Keep this under ${max} characters.`;
      return void 0;
    }
    return v;
  };
  const businessName = text("businessName", LIMITS.name, true);
  const hours = text("hours", LIMITS.line, true);
  const trade = TRADES.find((t) => t === raw.trade);
  if (!trade) errors.trade = "Pick the kind of work you do.";
  const serviceArea = toList(raw.serviceArea);
  if (!serviceArea) errors.serviceArea = "List at least one town or ZIP code you serve.";
  else if (serviceArea.length > LIMITS.places || serviceArea.some((p) => p.length > LIMITS.place)) errors.serviceArea = `Up to ${LIMITS.places} places, each under ${LIMITS.place} characters.`;
  const services = toList(raw.services);
  if (services && (services.length > LIMITS.list || services.some((s) => s.length > LIMITS.item))) errors.services = `Up to ${LIMITS.list} services, each under ${LIMITS.item} characters.`;
  let prices;
  if (Array.isArray(raw.prices) && raw.prices.length) {
    if (raw.prices.length > LIMITS.list) errors.prices = `Up to ${LIMITS.list} prices.`;
    else {
      const parsed = raw.prices.map((p) => typeof p === "object" && p ? p : {}).filter((p) => cleanText(p.name) !== void 0 || toAmount(p.amount) !== void 0).map((p) => ({ name: cleanText(p.name), amount: toAmount(p.amount), from: p.from === true }));
      if (parsed.some((p) => !p.name || p.name.length > LIMITS.item || p.amount === void 0 || !okAmount(p.amount))) {
        errors.prices = "Each price needs a name and a dollar amount, like 149.";
      } else if (parsed.length) prices = parsed;
    }
  }
  const serviceCallFee = toAmount(raw.serviceCallFee);
  if (!okAmount(serviceCallFee)) errors.serviceCallFee = "Enter a dollar amount, like 89.";
  let emergencies;
  if (typeof raw.emergencies === "object" && raw.emergencies) {
    const e = raw.emergencies;
    const when = cleanText(e.when);
    const fee = toAmount(e.afterHoursFee);
    if (when && when.length > LIMITS.long) errors.emergencies = `Keep this under ${LIMITS.long} characters.`;
    else if (!okAmount(fee)) errors.emergencies = "Enter the after-hours fee as a dollar amount, like 75.";
    else emergencies = { offered: e.offered === true, ...when ? { when } : {}, ...fee !== void 0 ? { afterHoursFee: fee } : {} };
  }
  let policies;
  if (typeof raw.policies === "object" && raw.policies) {
    const p = raw.policies;
    const warranty = cleanText(p.warranty);
    if (warranty && warranty.length > LIMITS.line) errors.policies = `Keep the warranty under ${LIMITS.line} characters.`;
    else if (p.licensedInsured === true || p.financing === true || warranty) {
      policies = { ...p.licensedInsured === true ? { licensedInsured: true } : {}, ...warranty ? { warranty } : {}, ...p.financing === true ? { financing: true } : {} };
    }
  }
  const city = text("city", LIMITS.place);
  const agentName = text("agentName", LIMITS.short);
  const ownerName = text("ownerName", LIMITS.short);
  const availability = text("availability", LIMITS.long);
  const afterHoursMode = raw.afterHoursMode === "transfer" ? "transfer" : "book";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      businessName,
      trade,
      hours,
      serviceArea,
      afterHoursMode,
      ...city ? { city } : {},
      ...agentName ? { agentName } : {},
      ...ownerName ? { ownerName } : {},
      ...services ? { services } : {},
      ...prices ? { prices } : {},
      ...serviceCallFee !== void 0 ? { serviceCallFee, serviceCallFeeWaivedWithRepair: raw.serviceCallFeeWaivedWithRepair === true } : {},
      ...emergencies ? { emergencies } : {},
      ...availability ? { availability } : {},
      ...policies ? { policies } : {}
    }
  };
}
var money = (n) => Number.isInteger(n) ? `$${n.toLocaleString("en-US")}` : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
var listJoin = (xs) => xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
var capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
var lowerFirst = (s) => /^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
function withArticle(name) {
  const n = lowerFirst(name);
  const head = n.replace(/\s*\(.*$/, "");
  if (/ing$/i.test(head.split(" ").pop() ?? "")) return n;
  const vowelSound = /^[aeiou]|^(AC|HVAC|RO|UV|LED)\b|^hour|^honest/i.test(n) && !/^(u[bcfhjkqrstn][aeiou]|one|eu)/i.test(n);
  return vowelSound ? `an ${n}` : `a ${n}`;
}
var endSentence = (s) => `${s.replace(/[\s.!?]+$/, "")}.`;
var withStop = (s) => /[.!?]$/.test(s) ? s : `${s}.`;
var EMERGENCY_EXAMPLES = {
  hvac: "no cooling or no heat",
  plumbing: "no hot water, an active leak or a sewer backup",
  "hvac-plumbing": "no cooling, no heat, no hot water, an active leak or a sewer backup",
  electrical: "no power, sparking or a burning smell",
  "home-services": "anything the caller says can't wait until morning"
};
var hasWater = (t) => t === "plumbing" || t === "hvac-plumbing";
var SHUTOFF = "If water is running, tell them the shutoff valve is usually near the water heater or where the main line enters the house.";
function buildReceptionist(raw) {
  const v = validateShop(raw);
  if (!v.ok) throw new RangeError(`Invalid shop details: ${Object.entries(v.errors).map(([k, m]) => `${k}: ${m}`).join("; ")}`);
  const s = v.value;
  const emergency = s.emergencies?.offered === true;
  const fee = s.emergencies?.afterHoursFee;
  const intro = withStop(`Thanks for calling ${s.businessName}${s.agentName ? `, this is ${s.agentName}` : ""}`);
  const greetings = {
    daytime: `${intro} How can I help you today?`,
    // kit 3.1
    afterHours: emergency ? `${intro} Is this an emergency, or can I book you for tomorrow?` : `${intro} We're closed right now. Would you like to book a visit?`
    // NEW
  };
  const voicemail = {
    daytime: `${withStop(`You've reached ${s.businessName}`)} We're on a job right now. Leave your name, number and address and we'll call you back today.${emergency ? " For an emergency, say 'emergency' in your message." : ""}`,
    // kit 3.8
    afterHours: `You've reached ${s.businessName.replace(/[.!?]+$/, "")} after hours.${emergency ? " For an emergency, say 'emergency' in your message." : ""} Otherwise leave your name, number and address and we'll call you first thing in the morning.`
    // kit 3.8, emergency line NEW
  };
  const policyBits = [s.policies?.licensedInsured ? "licensed and insured" : "", s.policies?.warranty ?? "", s.policies?.financing ? "financing available" : ""].filter(Boolean);
  const facts = [
    `Business: ${s.businessName}${s.city ? `, ${s.city}` : ""}`,
    s.ownerName && `Owner: ${s.ownerName}`,
    s.services && `Services: ${s.services.join(", ")}`,
    `Hours: ${s.hours}`,
    s.emergencies && `Emergencies: ${emergency ? s.emergencies.when ?? "yes" : "not handled after hours"}`,
    s.serviceCallFee !== void 0 && `Service call: ${money(s.serviceCallFee)}${s.serviceCallFeeWaivedWithRepair ? ", waived if the customer goes ahead with the repair" : ""}`,
    s.prices && `Common prices: ${s.prices.map((p) => `${p.name} ${p.from ? "from " : ""}${money(p.amount)}`).join("; ")}`,
    emergency && fee !== void 0 && `After-hours fee: ${money(fee)}`,
    `Service area: ${s.serviceArea.join(", ")}`,
    s.availability && `Availability: ${s.availability}`,
    policyBits.length > 0 && `Policies: ${policyBits.join("; ")}`
  ].filter((x) => typeof x === "string").join("\n");
  const quoteRule = "For anything else, the technician will quote on site.";
  const faq = [
    { q: "What are your hours?", a: endSentence(`We're open ${s.hours}`) },
    { q: "Do you come out to my area?", a: endSentence(`We serve ${listJoin(s.serviceArea.map((p) => p.replace(/[.!?]+$/, "")))}`) }
  ];
  if (s.services) faq.push({ q: "What kind of work do you do?", a: endSentence(capFirst(listJoin(s.services.map((x) => lowerFirst(x.replace(/[.!?]+$/, "")))))) });
  if (s.serviceCallFee !== void 0) {
    faq.push({ q: "How much is a service call?", a: `The service call is ${money(s.serviceCallFee)}.${s.serviceCallFeeWaivedWithRepair ? " It's waived if you go ahead with the repair." : ""}` });
  }
  for (const p of s.prices ?? []) {
    const thing = withArticle(p.name);
    faq.push({ q: `How much is ${thing}?`, a: `${capFirst(thing)} ${p.from ? "starts at" : "is"} ${money(p.amount)}. ${quoteRule}` });
  }
  if (emergency) {
    faq.push({
      q: "Do you handle emergencies?",
      a: `Yes.${s.emergencies?.when ? ` ${endSentence(capFirst(s.emergencies.when))}` : ""}${fee !== void 0 ? ` There's an after-hours fee of ${money(fee)}.` : ""}`
    });
  }
  if (s.availability) faq.push({ q: "How soon can someone come out?", a: endSentence(capFirst(s.availability)) });
  if (s.policies?.licensedInsured) faq.push({ q: "Are you licensed and insured?", a: "Yes, we're licensed and insured." });
  if (s.policies?.warranty) faq.push({ q: "Do you offer a warranty?", a: `Yes: ${endSentence(s.policies.warranty)}` });
  if (s.policies?.financing) faq.push({ q: "Do you offer financing?", a: "Yes, we offer financing." });
  const booking = [
    emergency ? `For routine work, offer two windows from tomorrow's schedule. For emergencies, book today's emergency slot${fee !== void 0 ? " and mention the after-hours fee once if it applies" : ""}.` : "For routine work, offer two windows from tomorrow's schedule.",
    "Get the first name, mobile number, address and a short description of the problem.",
    "Read the booking back before you confirm it.",
    "Never promise a price beyond the prices in your notes. For anything else, say the technician will quote on site."
  ].join("\n");
  const examples = EMERGENCY_EXAMPLES[s.trade];
  let afterHours;
  if (!emergency) {
    afterHours = { title: "After hours", text: "After hours, take the caller's first name, mobile number, address and a short description of the problem.\nBook the first open window and read it back." };
  } else if (s.afterHoursMode === "transfer") {
    afterHours = {
      title: "After hours, with transfer to the on-call person",
      text: [
        // kit 3.4, generalised from "On-call plumber"
        `Ask what's happening and the address. Emergencies are ${examples}.`,
        `For an emergency: ${hasWater(s.trade) ? "if water is still running, give the shutoff note. Then " : ""}get first name, address and mobile, and transfer to the on-call person with a one-line summary.`,
        "If the transfer doesn't connect: tell the caller the on-call person will call back, and keep their name, address and mobile.",
        "For anything else, book the first morning window and read it back.",
        ...fee !== void 0 ? ["Mention the after-hours fee once on emergencies."] : [],
        ...hasWater(s.trade) ? [`Shutoff note: ${SHUTOFF.replace(/^If water is running, tell them /, "")}`] : []
      ].join("\n")
    };
  } else {
    afterHours = {
      title: "After hours",
      text: [
        // kit 3.3
        `After hours, ask first whether this is an emergency: ${examples}.`,
        ...hasWater(s.trade) ? [SHUTOFF] : [],
        `For an emergency, book tonight's emergency slot, ${fee !== void 0 ? "mention the after-hours fee once, " : ""}and confirm their address and mobile.`,
        "For anything routine, book the first window tomorrow.",
        "Read the booking back before you confirm it."
      ].join("\n")
    };
  }
  const toConfirm = [
    !s.services && "Your services, so callers hear what you do",
    !s.prices && "Common prices you're happy to give on the phone",
    s.serviceCallFee === void 0 && "Your service-call fee",
    !s.emergencies && "Your emergency rules: what counts, and whether you take calls at night",
    !s.availability && "How soon you can usually come out",
    !s.policies && "Your policies: licensed and insured, warranty, financing"
  ].filter((x) => typeof x === "string");
  return { greetings, voicemail, facts, faq, instructions: [{ title: "Booking a routine visit", text: booking }, afterHours], toConfirm };
}
function receptionistToText(k) {
  return [
    "GREETINGS",
    `Daytime: "${k.greetings.daytime}"`,
    `After hours: "${k.greetings.afterHours}"`,
    "",
    "VOICEMAIL GREETINGS",
    `Daytime: "${k.voicemail.daytime}"`,
    `After hours: "${k.voicemail.afterHours}"`,
    "",
    "SHOP FACTS",
    k.facts,
    "",
    "FAQ",
    ...k.faq.map((f) => `Q: ${f.q}
A: ${f.a}`),
    "",
    ...k.instructions.flatMap((i) => [i.title.toUpperCase(), i.text, ""]),
    ...k.toConfirm.length ? ["STILL TO FILL IN", ...k.toConfirm.map((t) => `- ${t}`)] : []
  ].join("\n").trim();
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

// src/cli-receptionist.ts
var BUNDLED_MANAGED_URL = true ? "" : void 0;
function runReceptionist(jsonText) {
  const parsed = parseJsonObject(jsonText);
  if (!parsed.ok) return { code: 2, output: parsed.output };
  const v = validateShop(parsed.value);
  if (!v.ok) return { code: 2, output: JSON.stringify({ ok: false, errors: v.errors }, null, 2) };
  const kit = buildReceptionist(v.value);
  const ctas = buildCtas({ surface: "skill", tool: "receptionist-builder", managedUrl: BUNDLED_MANAGED_URL, trialLead: COPY.receptionist.pasteLine });
  return { code: 0, output: JSON.stringify({ ok: true, kit, text: receptionistToText(kit), note: COPY.receptionist.noticeNote, ctas }, null, 2) };
}
mainIf(/build\.mjs$|cli-receptionist\.ts$/, runReceptionist);
export {
  runReceptionist
};
