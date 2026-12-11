// src/receptionist.ts
function cleanText(raw) {
  if (typeof raw !== "string") return void 0;
  const s = raw.replace(/[\u0000-\u001F\u007F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]|\uDB40[\uDC00-\uDC7F]/g, "").replace(/\s+/g, " ").trim();
  return s === "" ? void 0 : s;
}

// src/sms.ts
var STOP_LINE = "Reply STOP to opt out.";
var CONFUSABLES = { "\u0430": "a", "\u0435": "e", "\u043E": "o", "\u0440": "p", "\u0441": "c", "\u0443": "y", "\u0445": "x", "\u0456": "i", "\u0455": "s", "\u0458": "j", "\u03BF": "o", "\u03B1": "a", "\u0410": "A", "\u0415": "E", "\u041E": "O", "\u0420": "P", "\u0421": "C", "\u0425": "X" };
var foldForMatch = (s) => s.normalize("NFKC").replace(/[\u0400-\u04FF\u0370-\u03FF]/g, (c) => CONFUSABLES[c] ?? c);
var plainQuotes = (s) => s.normalize("NFKC").replace(/[\u2018\u2019\u201B\u2032]/g, "'").replace(/[\u201C\u201D\u2033]/g, '"').replace(/[\u2013\u2014]/g, "-");
var GSM_BASIC = `@\xA3$\xA5\xE8\xE9\xF9\xEC\xF2\xC7
\xD8\xF8\r\xC5\xE5\u0394_\u03A6\u0393\u039B\u03A9\u03A0\u03A8\u03A3\u0398\u039E\xC6\xE6\xDF\xC9 !"#\xA4%&'()*+,-./0123456789:;<=>?\xA1ABCDEFGHIJKLMNOPQRSTUVWXYZ\xC4\xD6\xD1\xDC\xA7\xBFabcdefghijklmnopqrstuvwxyz\xE4\xF6\xF1\xFC\xE0`;
var GSM_EXTENDED = "^{}\\[~]|\u20AC";
function smsSegments(s) {
  let units = 0;
  for (const ch of s) {
    if (GSM_BASIC.includes(ch)) units += 1;
    else if (GSM_EXTENDED.includes(ch)) units += 2;
    else {
      const len = s.length;
      return { units: len, segments: len <= 70 ? 1 : Math.ceil(len / 67), encoding: "UCS-2" };
    }
  }
  return { units, segments: units <= 160 ? 1 : Math.ceil(units / 153), encoding: "GSM-7" };
}

// src/followup.ts
var FOLLOWUP_LIMITS = { name: 80, sender: 30, first: 30, vehicle: 40, work: 80, address: 160, total: 1e6, days: 365, url: 200 };
var L = FOLLOWUP_LIMITS;
var PRESSURE = /\b(unsafe|dangerous|danger|risk\w*|safety|critical|failing|fail(s|ed)?|shot|must|limited|last chance|act (now|fast|today)|hurry|expir\w*|price (goes|will go|going) up|only \d+ left|won'?t last|supplies last|urgent\w*|asap|immediately|don'?t wait|too late|before it'?s gone|today only)\b/i;
var INCENTIVE = /[$%]|\b(discount\w*|free|coupon\w*|promo\w*|voucher\w*|percent|\d+ ?off|bonus\w*|deal|special offer|gift ?cards?|rebate\w*|no charge|complimentary|save|savings|lowest price|price match\w*)\b/i;
var WORK_EXCEPTIONS = /\b(safety|state|annual|emissions) inspection\b/gi;
var SHORTENERS = ["bit.ly", "tinyurl.com", "t.co", "ow.ly", "is.gd", "buff.ly", "rebrand.ly", "cutt.ly"];
var LINKISH = /https?:|www\.|\.(com|net|org|io|ly|co|us|biz)\b|\d{3}[-. )]+\d{3}[-. ]\d{4}/i;
var NAME_BLOCK = /[$%]/;
function money(raw) {
  if (raw === void 0 || raw === null || raw === "") return void 0;
  if (typeof raw === "number") return Number.isFinite(raw) && Math.round(raw * 100) / 100 === raw ? raw : Number.NaN;
  if (typeof raw !== "string") return Number.NaN;
  const m = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?$/.exec(raw.trim());
  return m ? Number(m[1].replace(/,/g, "") + (m[2] ?? "")) : Number.NaN;
}
function validateFollowUp(raw) {
  const errors = {};
  const text = (key, max, required, blocks) => {
    const c = cleanText(raw[key]);
    const v = c === void 0 ? void 0 : plainQuotes(c);
    if (v === void 0) {
      if (required) errors[key] = "Fill this in.";
      return void 0;
    }
    if (v.length > max) {
      errors[key] = `Keep this under ${max} characters.`;
      return void 0;
    }
    for (const re of blocks) {
      const m = re.exec(foldForMatch(v).replace(WORK_EXCEPTIONS, "inspection"));
      if (m) {
        errors[key] = `Remove "${m[0]}". Follow-ups stay calm: no pressure or deals. Put any safety finding in the estimate itself.`;
        return void 0;
      }
    }
    return v;
  };
  const shopName = text("shopName", L.name, true, [NAME_BLOCK, LINKISH]);
  const senderName = text("senderName", L.sender, true, [PRESSURE, INCENTIVE, LINKISH]);
  const customerFirstName = text("customerFirstName", L.first, false, [PRESSURE, INCENTIVE, LINKISH]);
  const vehicle = text("vehicle", L.vehicle, false, [PRESSURE, INCENTIVE, LINKISH]);
  const workRaw = text("work", L.work, true, [PRESSURE, INCENTIVE, LINKISH, /[!?]/]);
  const work = workRaw?.replace(/[\s.,;:]+$/, "");
  const shopAddress = text("shopAddress", L.address, false, [INCENTIVE, LINKISH]);
  const estimateTotal = money(raw.estimateTotal);
  if (estimateTotal !== void 0 && !(Number.isFinite(estimateTotal) && estimateTotal > 0 && estimateTotal <= L.total)) errors.estimateTotal = "Enter the estimate total in dollars and cents, like 836.24.";
  let validDays;
  if (raw.validDays !== void 0 && raw.validDays !== null && raw.validDays !== "") {
    const n = Number(raw.validDays);
    if (!Number.isInteger(n) || n < 1 || n > L.days) errors.validDays = `Enter a whole number of days from 1 to ${L.days}.`;
    else validDays = n;
  }
  let booking;
  const b = typeof raw.booking === "object" && raw.booking ? raw.booking : {};
  if (b.method === "reply") booking = { method: "reply" };
  else if (b.method === "call") {
    const digits = String(b.phone ?? "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (!/^[2-9]\d{2}[2-9]\d{6}$/.test(digits) || /^[2-9]11/.test(digits)) errors.booking = "Enter a US phone number customers can call, like (813) 555-0142.";
    else booking = { method: "call", phone: `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` };
  } else if (b.method === "link") {
    try {
      const u = new URL(String(b.url ?? ""));
      if (u.protocol !== "https:" || u.username || u.password || u.toString().length > L.url) throw new Error("bad");
      booking = { method: "link", url: u.toString() };
    } catch {
      errors.booking = "Use the full https:// link to your booking page.";
    }
  } else errors.booking = "Choose how customers book: reply to the text, call, or a booking link.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      shopName,
      senderName,
      work,
      booking,
      ...customerFirstName ? { customerFirstName } : {},
      ...vehicle ? { vehicle } : {},
      ...estimateTotal !== void 0 ? { estimateTotal } : {},
      ...validDays ? { validDays } : {},
      ...shopAddress ? { shopAddress } : {}
    }
  };
}
var usd = (n) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
var MAX_SEGMENTS = 2;
function buildEstimateFollowUps(raw) {
  const v = validateFollowUp(raw);
  if (!v.ok) throw new RangeError(`Invalid details: ${Object.entries(v.errors).map(([k, m]) => `${k}: ${m}`).join("; ")}`);
  const f = v.value;
  const shop = f.shopName.replace(/[.!?]+$/, "");
  const hi = f.customerFirstName ? `Hi ${f.customerFirstName}` : "Hi";
  const car = f.vehicle ? `your ${f.vehicle}` : "your vehicle";
  const how = f.booking.method === "reply" ? "Reply to this text to book or ask a question." : f.booking.method === "call" ? `To book or ask a question, call us at ${f.booking.phone}.` : `Book here: ${f.booking.url}`;
  const notes = [];
  const first = (detail) => {
    const est = f.estimateTotal !== void 0 ? `your ${usd(f.estimateTotal)} estimate` : "your estimate";
    const onCar = detail >= 1 ? ` on ${car}` : "";
    return `${hi}, ${f.senderName} at ${shop} here. Following up on ${est} for ${f.work}${onCar}. ${how} ${STOP_LINE}`;
  };
  const second = (withCar) => `${hi}, ${f.senderName} at ${shop} again. Happy to answer any questions about the estimate for ${withCar ? car : "your vehicle"}. ${how} ${STOP_LINE}`;
  const third = (withCar) => `One more note from ${shop} about the estimate for ${withCar ? car : "your vehicle"}. ${how} Thanks! ${STOP_LINE}`;
  const fit = (make) => smsSegments(make(true)).segments <= MAX_SEGMENTS ? make(true) : make(false);
  const fitFirst = () => {
    for (const d of [1, 0]) {
      const s = first(d);
      if (smsSegments(s).segments <= MAX_SEGMENTS) return s;
    }
    return first(0);
  };
  const bodies = [fitFirst(), fit(second), fit(third)];
  if (bodies.some((b) => smsSegments(b).segments > MAX_SEGMENTS)) notes.push("Some texts run past 2 segments. A shorter booking link or shorter job description keeps them short.");
  if (bodies.some((b) => smsSegments(b).encoding === "UCS-2")) notes.push("A special character (like an emoji or an accented letter) makes these texts use a longer, costlier format. Plain letters keep each text cheaper.");
  if (f.booking.method === "link") {
    const h = new URL(f.booking.url).hostname.replace(/^www\./, "");
    if (SHORTENERS.includes(h)) notes.push("Link shorteners like this one are often filtered by carriers. Use your own booking link instead.");
  }
  if (!f.shopAddress) notes.push("Add your shop mailing address to the email footer before you send it, and watch for unsubscribe replies and honor them promptly.");
  const when = ["1 day after the estimate, if they haven't replied or booked", "3 days after, if they still haven't replied or booked", "7 days after the estimate, if they still haven't replied or booked; the final follow-up"];
  const texts = bodies.map((body, i) => {
    const s = smsSegments(body);
    return { when: when[i], body, characters: body.length, segments: s.segments, encoding: s.encoding };
  });
  const email = {
    subject: `Your estimate from ${shop}`,
    body: [
      `${hi},`,
      "",
      `Following up on ${f.estimateTotal !== void 0 ? `your ${usd(f.estimateTotal)} estimate` : "your estimate"} for ${f.work} on ${car}.${f.validDays ? ` This estimate is valid for ${f.validDays} day${f.validDays === 1 ? "" : "s"} from the estimate date.` : ""}`,
      "",
      `If you have questions or want to book, ${f.booking.method === "reply" ? "reply to this email" : f.booking.method === "call" ? `call us at ${f.booking.phone}` : `book here: ${f.booking.url}`}.`,
      "",
      "Thanks,",
      f.senderName,
      shop,
      f.shopAddress ?? "[Your shop mailing address]",
      "",
      `Don't want these emails? Reply "unsubscribe" and we'll stop.`
    ].join("\n")
  };
  const rules = [
    "Text only customers who asked for the estimate and agreed to these follow-ups from your shop. Keep proof. Automated marketing texts need written consent.",
    "Keep promotions and discounts out of follow-ups, and follow the consent and opt-out rules that apply to each message.",
    "Send only between 8 AM and 8 PM in the customer's time zone, and follow any stricter state or local limits.",
    "End the follow-ups as soon as they reply or book. Honor any clear request to stop, not only STOP, and send nothing more that the request covers.",
    "Send no more than three follow-ups per estimate, counting texts and emails together.",
    "Keep urgency, scarcity, fear and deadlines out of follow-ups. If the technician found a safety issue, state it plainly in the estimate itself. If a price changes, send a new estimate."
  ];
  return { texts, email, rules, notes };
}
function followUpsToText(r) {
  return [
    ...r.texts.flatMap((t, i) => [`TEXT ${i + 1} (${t.when}; ${t.characters} characters, ${t.segments} segment${t.segments === 1 ? "" : "s"})`, t.body, ""]),
    "EMAIL",
    `Subject: ${r.email.subject}`,
    "",
    r.email.body,
    "",
    "SENDING RULES",
    ...r.rules.map((x) => `- ${x}`),
    ...r.notes.length ? ["", "NOTES", ...r.notes.map((x) => `- ${x}`)] : []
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

// src/cli-followup.ts
var BUNDLED_MANAGED_URL = true ? "" : void 0;
function runFollowUp(jsonText) {
  const parsed = parseJsonObject(jsonText);
  if (!parsed.ok) return { code: 2, output: parsed.output };
  const v = validateFollowUp(parsed.value);
  if (!v.ok) return { code: 2, output: JSON.stringify({ ok: false, errors: v.errors }, null, 2) };
  const followUps = buildEstimateFollowUps(v.value);
  const ctas = buildCtas({ surface: "skill", tool: "estimate-follow-up", managedUrl: BUNDLED_MANAGED_URL });
  return { code: 0, output: JSON.stringify({ ok: true, followUps, text: followUpsToText(followUps), ctas }, null, 2) };
}
mainIf(/followup\.mjs$|cli-followup\.ts$/, runFollowUp);
export {
  runFollowUp
};
