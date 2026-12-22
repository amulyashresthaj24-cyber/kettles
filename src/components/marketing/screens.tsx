import { buildInvoiceLedger, formatInvoiceText } from "@/lib/invoice";
import type { Client, Project, Session } from "@/lib/types";
import { Cat, Digits } from "@/components/marketing/pieces";

/**
 * The app, drawn in its Analog display. Every screen shows one made-up week for
 * three made-up clients, and the figures agree with each other.
 */

function Screen({ title, aside, short, children }: { title: string; aside?: string; short?: boolean; children: React.ReactNode }) {
  return (
    <div className="k-box k-screen" data-short={short ? "" : undefined}>
      <div className="k-screen-bar">
        <span>{title}</span>
        {aside && <span>{aside}</span>}
      </div>
      <div className="k-screen-body">{children}</div>
    </div>
  );
}

// --- One week of work ------------------------------------------------------

const northline: Client = { id: "northline", name: "Northline", hourlyRate: 90 };
const checkout: Project = {
  id: "checkout",
  name: "Checkout rebuild",
  clientId: northline.id,
  color: "blue",
  billable: true,
  hourlyRate: 90,
  billedThrough: "2026-12-11",
};
const day = (date: number, hour: number) => new Date(2026, 11, date, hour).getTime();
const work = (id: string, date: number, minutes: number, note: string): Session => ({
  id,
  taskId: id,
  projectId: checkout.id,
  billable: true,
  startedAt: day(date, 13),
  endedAt: day(date, 16),
  durationSeconds: minutes * 60,
  paused: false,
  state: "confirmed",
  notes: [{ id, timestamp: day(date, 16), text: note }],
});
const WEEK = [
  work("a", 14, 95, "Rebuilt the address form"),
  work("b", 15, 110, "Moved payments to the new API"),
  work("c", 17, 81, "Tested on three phones"),
  work("d", 18, 84, "Fixed coupons applying twice"),
];
const SAMPLE_DRAFT = formatInvoiceText(buildInvoiceLedger(WEEK, [checkout], [northline]).drafts[0], {
  preparedOn: new Date(2026, 11, 18),
});

const TASKS = [
  { title: "Homepage copy", where: "Fern & Co", rate: "$75/hr" },
  { title: "Fix coupons applying twice", where: "Northline, Checkout rebuild", rate: "$90/hr", on: true },
  { title: "Poster, second round", where: "Oat Studio, Rebrand", rate: "$80/hr" },
  { title: "Send Fern the photo list", where: "Fern & Co", rate: "$75/hr", done: true },
];

// --- Screens ---------------------------------------------------------------

export function TasksScreen() {
  return (
    <Screen title="Today" aside="4 tasks">
      <ul className="k-rows">
        {TASKS.map((task) => (
          <li key={task.title} data-on={task.on ? "" : undefined}>
            <span className="k-tick" data-done={task.done ? "" : undefined} />
            <span>
              <strong>{task.title}</strong>
              <small>{task.where}</small>
            </span>
            <span className="k-num">{task.on ? "Start" : task.rate}</span>
          </li>
        ))}
      </ul>
    </Screen>
  );
}

export function TimerScreen() {
  return (
    <Screen title="Timer" aside="Running">
      <div className="grid min-h-[316px] content-between gap-8">
        <div>
          <p className="k-h3">Fix coupons applying twice</p>
          <p className="k-small">Northline, Checkout rebuild</p>
        </div>
        <Digits value="01:24:08" className="text-[52.63px] sm:text-[78.95px]" />
        <div className="flex flex-wrap items-center gap-3">
          <span className="k-btn" data-size="sm">Pause</span>
          <span className="k-btn" data-size="sm" data-quiet="">Stop</span>
          <span className="k-small sm:ml-auto">Started 1:12 PM</span>
        </div>
      </div>
    </Screen>
  );
}

export function ReceiptScreen() {
  const rows = [
    ["This session", "01:24:08"],
    ["Total on this project", "6h 10m"],
    ["Sessions", "4"],
    ["Rate", "$90/hr"],
  ];
  return (
    <Screen title="Session logged" aside="2:36 PM">
      <p className="k-h3">Fix coupons applying twice</p>
      <dl className="k-rows mt-4">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="k-num">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="k-small mt-4 px-3">Note: Fixed coupons applying twice</p>
    </Screen>
  );
}

export function DraftScreen() {
  return (
    <Screen title="Northline" aside="Draft">
      <pre className="k-pre">{SAMPLE_DRAFT}</pre>
      <div className="mt-6 flex flex-wrap gap-3">
        <span className="k-btn" data-size="sm">Copy draft</span>
        <span className="k-btn" data-size="sm" data-quiet="">Mark billed</span>
      </div>
    </Screen>
  );
}

export function ProjectsScreen() {
  const projects = [
    { name: "Checkout rebuild", client: "Northline", rate: "$90/hr", sent: 62, open: 14, value: "6h 10m open" },
    { name: "Rebrand", client: "Oat Studio", rate: "$80/hr", sent: 30, open: 22, value: "9h 40m open" },
    { name: "Website copy", client: "Fern & Co", rate: "$75/hr", sent: 44, open: 0, value: "All billed" },
  ];
  return (
    <Screen title="Projects" aside="3 clients" short>
      <ul className="grid gap-7">
        {projects.map((project) => (
          <li key={project.name}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <strong className="text-[18px]">{project.name}</strong>
              <span className="k-num text-[15px]">{project.rate}</span>
            </div>
            <div className="mt-2 flex h-7">
              <span className="k-solid" style={{ width: `${project.sent}%` }} />
              <span className="k-check" style={{ width: `${project.open}%` }} />
            </div>
            <div className="k-small mt-2 flex justify-between gap-4">
              <span>{project.client}</span>
              <span>{project.value}</span>
            </div>
          </li>
        ))}
      </ul>
      <Legend items={[["k-solid", "Billed"], ["k-check", "Not billed yet"]]} />
    </Screen>
  );
}

export function BoardScreen() {
  const columns: readonly (readonly [string, readonly string[]])[] = [
    ["To do", ["Homepage copy", "Poster, second round"]],
    ["Doing", ["Fix coupons applying twice"]],
    ["Done", ["Photo list to Fern", "Address form"]],
  ];
  return (
    <Screen title="Tasks" aside="Board" short>
      <div className="grid gap-5 sm:grid-cols-3 sm:gap-4">
        {columns.map(([name, cards]) => (
          <div key={name} className="grid content-start gap-3">
            <p className="font-bold">{name}</p>
            {cards.map((card) => (
              <div
                key={card}
                className={name === "Doing" ? "k-solid p-4 text-[color:var(--screen)]" : "border-2 border-[color:var(--ink-line)] p-4"}
              >
                <p className="font-semibold leading-snug">{card}</p>
                {name === "Doing" && <p className="k-num mt-6 text-[15px]">01:24:08</p>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </Screen>
  );
}

export function FocusScreen() {
  const blocks = [25, 5, 25, 5, 25, 15];
  return (
    <Screen title="Focus" aside="Brew 3 of 4" short>
      <Digits value="18:42" className="text-[78.95px] sm:text-[105.26px]" />
      <div className="mt-10 flex h-16 border-2 border-[color:var(--ink)]">
        {blocks.map((minutes, i) => (
          <span key={i} className={i % 2 ? "k-dots" : i < 4 ? "k-solid" : "k-check"} style={{ flexGrow: minutes }} />
        ))}
      </div>
      <Legend items={[["k-solid", "Brew, 25 min"], ["k-check", "Running now"], ["k-dots", "Break"]]} />
    </Screen>
  );
}

export function CalendarScreen() {
  const week: readonly (readonly [string, number, readonly string[]])[] = [
    ["Mon", 14, ["Address form"]],
    ["Tue", 15, ["Payments API"]],
    ["Wed", 16, []],
    ["Thu", 17, ["Phone testing", "Poster, round 2"]],
    ["Fri", 18, ["Fix coupons"]],
    ["Sat", 19, []],
    ["Sun", 20, []],
  ];
  return (
    <Screen title="Calendar" aside="7 days" short>
      <div className="grid gap-2 sm:grid-cols-7">
        {week.map(([name, date, items]) => (
          <div key={name} className="flex gap-4 border-t-2 border-[color:var(--ink)] pt-2 sm:block sm:min-h-[200px]">
            <p className="w-20 flex-none font-bold sm:w-auto">
              {name} <span className="k-num font-medium">{date}</span>
            </p>
            <div className="grid flex-1 content-start gap-2 pb-2 sm:mt-3">
              {items.map((item) => (
                <p
                  key={item}
                  className={`px-2 py-1.5 text-[14px] font-semibold leading-tight ${
                    date === 18 ? "k-solid text-[color:var(--screen)]" : "border-2 border-[color:var(--ink-line)]"
                  }`}
                >
                  {item}
                </p>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Screen>
  );
}

export function ReportScreen() {
  const clients = [
    { name: "Oat Studio", time: "9h 40m", width: 100, fill: "k-solid" },
    { name: "Northline", time: "6h 10m", width: 64, fill: "k-hatch" },
    { name: "Fern & Co", time: "3h 05m", width: 32, fill: "k-dots" },
  ];
  return (
    <Screen title="Report" aside="Dec 14 to 18" short>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <p className="k-fig text-[52.63px] leading-none">18h 55m</p>
        <p className="flex gap-3">
          <span className="k-btn" data-size="sm">PDF</span>
          <span className="k-btn" data-size="sm" data-quiet="">Excel</span>
        </p>
      </div>
      <ul className="mt-9 grid gap-5">
        {clients.map((client) => (
          <li key={client.name}>
            <div className="flex justify-between gap-4 font-semibold">
              <span>{client.name}</span>
              <span className="k-num">{client.time}</span>
            </div>
            <div className={`mt-2 h-8 ${client.fill}`} style={{ width: `${client.width}%` }} />
          </li>
        ))}
      </ul>
    </Screen>
  );
}

export function PrivacyScreen() {
  const columns: readonly (readonly [string, readonly string[]])[] = [
    ["Kept in your account", ["Clients and projects", "Tasks", "Time you started", "Notes you typed"]],
    ["Never collected", ["Screenshots", "Keystrokes", "Productivity scores", "Gmail, Drive or Contacts"]],
  ];
  return (
    <Screen title="What Kettles knows" short>
      <div className="grid gap-8 sm:grid-cols-2">
        {columns.map(([title, items], side) => (
          <div key={title}>
            <p className="font-bold">{title}</p>
            <ul className="mt-3 grid gap-2.5">
              {items.map((item) => (
                <li key={item} className="flex items-center gap-3">
                  <span className="k-tick" data-done={side === 0 ? "" : undefined} aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="k-small mt-8 max-w-[62ch]">
        The Windows app can also list which apps and sites were open during a session. It&apos;s off until you turn it
        on, and the list stays on your PC.
      </p>
    </Screen>
  );
}

/** A client's poster open on the desktop, with the overlay sitting on its title bar. */
export function DesktopScene({ task = "Poster, second round", clock }: { task?: string; clock?: React.ReactNode }) {
  return (
    <div className="k-window" id="scene">
      <div className="k-box k-window-tag">
        <p className="k-small mb-2">{task}</p>
        {clock ?? <Digits value="00:47:12" />}
      </div>
      <Cat state="working" scale={0.6667} beat={320} />
      <div className="k-box k-screen">
        <div className="k-screen-bar">
          <span>oat-studio-poster-v2</span>
          <span>200%</span>
        </div>
        <div className="k-canvas" aria-hidden>
          <div>
            {[70, 100, 84, 100, 56, 78].map((width, i) => (
              <i key={i} className="h-3 bg-[color:var(--ink-rule)]" style={{ width: `${width}%` }} />
            ))}
          </div>
          <div className="k-poster" />
          <div>
            <i className="k-solid h-9" />
            <i className="k-hatch h-9" />
            <i className="k-check h-9" />
            <i className="k-dots h-9" />
          </div>
        </div>
      </div>
    </div>
  );
}

function Legend({ items }: { items: readonly (readonly [string, string])[] }) {
  return (
    <ul className="k-small mt-7 flex flex-wrap gap-x-6 gap-y-2">
      {items.map(([fill, label]) => (
        <li key={label} className="flex items-center gap-2.5">
          <span className={`h-[18px] w-[18px] ${fill}`} aria-hidden />
          {label}
        </li>
      ))}
    </ul>
  );
}
