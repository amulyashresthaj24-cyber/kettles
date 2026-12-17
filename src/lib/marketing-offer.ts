/**
 * Public marketing facts for the features and pricing pages.
 *
 * The price is the offer the app can actually honor: free during beta.
 * Competitor figures are their published prices, read December 2026, and
 * are not a Kettles plan. Do not add a dollar amount Kettles charges.
 */

export type FeatureChapter = {
  id: string;
  index: string;
  kicker: string;
  title: string;
  body: string;
  points: readonly string[];
};

export const FEATURE_CHAPTERS: readonly FeatureChapter[] = [
  {
    id: "timer",
    index: "01",
    kicker: "Track",
    title: "The timer attaches to a task.",
    body: "You pick the work first. The minutes that follow stay on that task, including after the tab closes or you open Kettles on another device.",
    points: [
      "Start on a task, or start a draft session and attach the work as you go.",
      "Pause, resume, stop, or discard. Add a session by hand when the work already happened.",
      "The running session is saved, so a refresh does not zero the clock.",
    ],
  },
  {
    id: "projects",
    index: "02",
    kicker: "Organize",
    title: "Clients and projects hold the rate.",
    body: "Work is grouped by client and project. The hourly rate lives on the project, and a billed-through date splits hours you have already sent from hours still open.",
    points: [
      "Unlimited clients and projects while Kettles is in beta.",
      "Billable and not-yet-billed hours come from the project, not from a guessed timesheet.",
      "Archive a project when the work is over. The history stays.",
    ],
  },
  {
    id: "tasks",
    index: "03",
    kicker: "Move",
    title: "The board and the log are the same work.",
    body: "Tasks move from to do, to doing, to done. Starting a timer from the card means the board and the time record describe one piece of work.",
    points: [
      "A kanban for the day, and a list when you want the queue instead.",
      "Due dates, urgency, and tags stay on the task the timer is attached to.",
      "Finish the task and the time already recorded does not need to be retyped.",
    ],
  },
  {
    id: "focus",
    index: "04",
    kicker: "Focus",
    title: "Brews, breaks, and a kettle that stays.",
    body: "Pomodoro sessions are focus brews with a break after. On the desktop app the kettle companion sits with the timer, warm while you work and quiet on a break.",
    points: [
      "A brew has a length. When it ends, the minutes are already on the task.",
      "The companion is a presence, not a score. It does not grade the session.",
      "Mini mode hides the main window and leaves the timer and the kettle on top.",
    ],
  },
  {
    id: "calendar",
    index: "05",
    kicker: "Plan",
    title: "See the week you are actually in.",
    body: "The calendar shows the next 7 or 14 days of tasks, so a deadline and a running timer live in the same week instead of two tools.",
    points: [
      "Switch between a week and two weeks.",
      "Tasks stay tied to the projects you bill.",
      "The view is a plan of your work, not a surveillance feed of your screen.",
    ],
  },
  {
    id: "reports",
    index: "06",
    kicker: "Bill",
    title: "Hours leave as a draft you can send.",
    body: "Reports total the time by client, project, tag, and day. An invoice draft copies the unbilled hours, the rate, and your notes. You paste that into the email you were going to write.",
    points: [
      "Export the report as PDF or Excel.",
      "The draft says it is not a tax invoice. You still add tax, a payment link, and your own template.",
      "Mark the projects billed. The next draft shows only the new hours.",
    ],
  },
  {
    id: "desktop",
    index: "07",
    kicker: "Desktop",
    title: "The timer stays on top of the work.",
    body: "The web app is the full product. The desktop app is a Windows installer: tray, shortcuts, and the kettle overlay so the clock is visible while you are in the file you are billing.",
    points: [
      "Windows desktop, shipping as an installer.",
      "The session still syncs. Close the laptop and open the site — the record is there.",
      "Idle time can be recovered on purpose. Kettles does not silently invent hours.",
    ],
  },
  {
    id: "privacy",
    index: "08",
    kicker: "Privacy",
    title: "It records the hours you start.",
    body: "Kettles does not take screenshots, log keystrokes, or score productivity. Sign in with Google shares your name and email so the account can open. Gmail, Drive, and Calendar stay untouched.",
    points: [
      "You own the clients, projects, tasks, and sessions you create.",
      "The data is not sold and is not used for third-party ads.",
      "Privacy Policy and Terms are public. No account is required to read them.",
    ],
  },
];

/** Four doors on the homepage. Each one opens a chapter above. */
export const FEATURE_PATHS = [
  { id: "timer", index: "01", label: "Track", line: "Time locks to the task" },
  { id: "projects", index: "02", label: "Organize", line: "Clients, rates, billed hours" },
  { id: "reports", index: "03", label: "Bill", line: "A draft you can paste" },
  { id: "focus", index: "04", label: "Focus", line: "Brews, breaks, the kettle" },
] as const;

export const BETA_OFFER = {
  name: "Beta",
  priceUsd: 0,
  cadence: "while Kettles is in beta",
  cardRequired: false,
} as const;

export const INCLUDED_NOW: readonly string[] = [
  "Task-linked timer, including after a closed tab",
  "Clients, projects, and hourly rates",
  "Tasks, kanban, and a 7- or 14-day calendar",
  "Pomodoro brews and breaks",
  "Reports, with PDF and Excel export",
  "Invoice drafts you copy or open in mail",
  "Windows desktop app, tray, and kettle overlay",
  "Web app on any signed-in device",
];

export const NOT_FOR_SALE: readonly { title: string; detail: string }[] = [
  {
    title: "A paid upgrade",
    detail: "There is no second price. Billing is not in the app, so this page does not ask you to pay.",
  },
  {
    title: "Team workspaces",
    detail: "One account owns the records. A shared team is a product change, not a plan you can switch on.",
  },
  {
    title: "Collecting the payment",
    detail: "The draft writes the hours and the amount. It does not charge your client or file a tax invoice.",
  },
];

/** Vendor prices as published on their own pages, read December 2026. */
export const CATEGORY_PRICES: readonly {
  name: string;
  price: string;
  note: string;
  source: string;
}[] = [
  {
    name: "Harvest",
    price: "Free for 1 seat and 2 projects. Teams from $11 per seat monthly, or $9 billed annually.",
    note: "Invoicing is real, then the free plan stops at two projects.",
    source: "https://www.getharvest.com/pricing",
  },
  {
    name: "Toggl Track",
    price: "Free for a limited number of users. Starter is $9 per user each month. Premium is $16.",
    note: "A strong timer. Billable rates start on the paid Starter plan.",
    source: "https://toggl.com/pricing",
  },
  {
    name: "Clockify",
    price: "Free for up to 5 users. Rates from $3.99 per user monthly, billed annually. Invoicing from $5.49.",
    note: "Broad and free to start. The product is a timesheet, not a ritual.",
    source: "https://clockify.me/pricing",
  },
];

export const PRICING_FAQS: readonly [question: string, answer: string][] = [
  [
    "Is Kettles free?",
    "Yes, while it is in beta. The timer, clients, reports, invoice drafts, and the Windows desktop app are included. No card, and no trial clock.",
  ],
  [
    "Will there be a paid plan?",
    "Not one you can buy today. If a paid plan is added later, it will be a price the app can actually charge, and the hours you have already tracked stay in your account.",
  ],
  [
    "Does Kettles send the invoice?",
    "It writes the unbilled hours, the rate, and your notes into a draft you copy or open in mail. The draft says it is not a tax invoice. You add tax, your template, and how the client pays.",
  ],
  [
    "Is there a team price?",
    "No. Kettles is built for one freelancer. Shared team ownership is not available.",
  ],
  [
    "What if I already use Harvest, Toggl, or Clockify?",
    "Those prices are theirs, from their pricing pages in December 2026. Kettles is $0 during beta. The reason to switch is a log that matches the task, and a draft you can paste, not a cheaper cell in their grid.",
  ],
];
