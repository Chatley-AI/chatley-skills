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

// src/reviews.ts
var REVIEW_TRADES = ["hvac", "plumbing", "hvac-plumbing", "electrical", "home-services", "auto-repair"];
var REVIEW_LIMITS = { name: 80, sender: 30, first: 30, job: 60, link: 200, address: 160 };
var INCENTIVE = /[$%]|\b(discount\w*|gift ?cards?|gift certificates?|free (estimates?|service|tune[- ]?ups?|visits?|inspections?|months?|gifts?|stuff|things?)|raffle\w*|prize\w*|coupon\w*|reward\w*|giveaway\w*|enter to win|credit toward|percent|\d+ ?off|bonus\w*|promo\w*|voucher\w*|cash back|complimentary)\b/i;
var STEERING = /[\u2B50\u2605\u2606]|\b(happy (with|customers?)|satisfied|pleased|positive (reviews?|feedback|experiences?)|stars?|5[- ]?star|five[- ]star|rate us|your rating|star rating|only if|lov(e|ed|ing)|awesome|amazing|great|excellent|best|perfect|good experience|glad|recommend\w*)\b/i;
var LINKISH = /https?:|www\.|\.(com|net|org|io|ly|co|us|biz)\b|\d{3}[-. )]+\d{3}[-. ]\d{4}/i;
var NAME_BLOCK = /[$%]/;
var REVIEW_HOSTS = ["g.page", "google.com", "goo.gl", "facebook.com", "angi.com", "bbb.org", "nextdoor.com", "houzz.com", "thumbtack.com"];
var YELP = /(^|\.)yelp\.[a-z.]+$|^yelp\.(to|link)$/;
function validateReviewInput(raw) {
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
      const m = re.exec(foldForMatch(v));
      if (m) {
        errors[key] = `Remove "${m[0]}". Review requests can't offer anything or steer what people say.`;
        return void 0;
      }
    }
    return v;
  };
  const businessName = text("businessName", REVIEW_LIMITS.name, true, [NAME_BLOCK, LINKISH]);
  const senderName = text("senderName", REVIEW_LIMITS.sender, true, [INCENTIVE, STEERING, LINKISH]);
  const customerFirstName = text("customerFirstName", REVIEW_LIMITS.first, false, [INCENTIVE, STEERING, LINKISH]);
  const jobDone = text("jobDone", REVIEW_LIMITS.job, false, [INCENTIVE, STEERING, LINKISH, /\bif you\b|[!?]/i]);
  const businessAddress = text("businessAddress", REVIEW_LIMITS.address, false, [INCENTIVE, LINKISH]);
  const trade = REVIEW_TRADES.find((t) => t === raw.trade);
  if (!trade) errors.trade = "Pick the kind of work you do.";
  let reviewLink;
  const rawLink = cleanText(raw.reviewLink);
  if (!rawLink) errors.reviewLink = "Paste your review link (it starts with https://).";
  else {
    try {
      const u = new URL(rawLink);
      if (u.protocol !== "https:" || u.username || u.password || u.toString().length > REVIEW_LIMITS.link) throw new Error("bad");
      const h = u.hostname.replace(/\.$/, "").replace(/^www\./, "").toLowerCase();
      if (YELP.test(h)) {
        errors.reviewLink = "Yelp asks businesses not to ask customers for reviews. Use your Google or other review link instead.";
      } else reviewLink = u.toString();
    } catch {
      errors.reviewLink = "Use the full https:// link to your review page.";
    }
  }
  if (cleanText(raw.sampleReview)) errors.sampleReview = "We can't write review text for customers. Reviews have to be in their own words.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: { businessName, trade, reviewLink, senderName, ...customerFirstName ? { customerFirstName } : {}, ...jobDone ? { jobDone } : {}, ...businessAddress ? { businessAddress } : {} }
  };
}
var segments = (s) => smsSegments(s).segments;
var MAX_SEGMENTS = 2;
function buildReviewRequests(raw) {
  const v = validateReviewInput(raw);
  if (!v.ok) throw new RangeError(`Invalid details: ${Object.entries(v.errors).map(([k, m]) => `${k}: ${m}`).join("; ")}`);
  const r = v.value;
  const biz = r.businessName.replace(/[.!?]+$/, "");
  const hi = r.customerFirstName ? `Hi ${r.customerFirstName}` : "Hi";
  const people = r.trade === "auto-repair" ? "other drivers" : "other people";
  const notes = [];
  const first = (withJob) => `${hi}, this is ${r.senderName} from ${biz}. Thanks for choosing us${withJob && r.jobDone ? ` for ${r.jobDone}` : ""}. If you have a minute, we'd appreciate an honest review: ${r.reviewLink} ${STOP_LINE}`;
  const reminder = (withJob) => `${hi}, ${r.senderName} from ${biz} again. An honest review${withJob && r.jobDone ? ` of ${r.jobDone}` : ""} helps ${people} in the area decide who to call. ${r.reviewLink} ${STOP_LINE}`;
  const final = () => `Last note from ${biz}: if you'd like to share an honest review, here's the link: ${r.reviewLink} Thanks again. ${STOP_LINE}`;
  const fit = (make) => {
    const full = make(true);
    return segments(full) <= MAX_SEGMENTS ? full : make(false);
  };
  const bodies = [fit(first), fit(reminder), final()];
  if (bodies.some((b) => segments(b) > MAX_SEGMENTS)) notes.push('Some texts run past 2 segments. A shorter review link (for example your Google "g.page" link) keeps them short.');
  const host = new URL(r.reviewLink).hostname.replace(/^www\./, "");
  if (!REVIEW_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) notes.push(`Check the link: ${host} isn't a review site we recognise. Make sure it opens your public review page.`);
  const when = ["About 1 hour after the job", "2 days later, only if they haven't clicked or replied", "5 days later, only if they still haven't clicked or replied"];
  const texts = bodies.map((body, i) => {
    const s = smsSegments(body);
    return { when: when[i], body, characters: body.length, segments: s.segments, encoding: s.encoding };
  });
  if (texts.some((t) => t.encoding === "UCS-2")) notes.push("A special character (like an emoji or an accented letter) makes these texts use a longer, costlier format. Plain letters keep each text cheaper.");
  const email = {
    subject: `A quick favor from ${biz}`,
    body: [
      `${hi},`,
      "",
      `Thanks for choosing ${biz}${r.jobDone ? ` for ${r.jobDone}` : ""}. If you have a minute, we'd appreciate an honest review. It helps ${people} in the area decide who to call.`,
      "",
      `Leave a review: ${r.reviewLink}`,
      "",
      "Thanks,",
      r.senderName,
      biz,
      r.businessAddress ?? "[Your business mailing address]",
      "",
      `Don't want these emails? Reply "unsubscribe" and we'll stop.`
    ].join("\n")
  };
  if (!r.businessAddress) notes.push("Add your business mailing address to the email footer before you send it.");
  const rules = [
    "Invite every customer after every job to leave an honest review, whatever their experience. Don't ask only happy customers, and never screen them by satisfaction first.",
    "No incentives of any kind for a review: no discounts, gift cards, raffle entries or credits.",
    "Never write, edit or suggest review text. Reviews have to be in the customer's own words.",
    "Get permission to send review-request texts and keep a record of it. Follow the consent rules for how you send. Keep promotions out of review requests.",
    "Send only between 8 AM and 8 PM in the customer's time zone, and follow any stricter state or local limits.",
    'Stop the reminders after any click or reply. Honor any clear request to stop (STOP, "no more texts" and the like), and send no more review texts unless they give permission again.',
    "Don't ask family, staff or friends to review the business."
  ];
  return { texts, email, rules, notes };
}
function reviewRequestsToText(r) {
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

// src/cli-reviews.ts
var BUNDLED_MANAGED_URL = true ? "" : void 0;
function runReviews(jsonText) {
  const parsed = parseJsonObject(jsonText);
  if (!parsed.ok) return { code: 2, output: parsed.output };
  const v = validateReviewInput(parsed.value);
  if (!v.ok) return { code: 2, output: JSON.stringify({ ok: false, errors: v.errors }, null, 2) };
  const requests = buildReviewRequests(v.value);
  const ctas = buildCtas({ surface: "skill", tool: "review-request-writer", managedUrl: BUNDLED_MANAGED_URL });
  return { code: 0, output: JSON.stringify({ ok: true, requests, text: reviewRequestsToText(requests), ctas }, null, 2) };
}
mainIf(/write\.mjs$|cli-reviews\.ts$/, runReviews);
export {
  runReviews
};
