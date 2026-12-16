# How to market and sell Kettles

Written 15 December 2026. This is a go-to-market note for the product as it
ships today: web app, Windows desktop, task-linked timer, reports, and client
invoice drafts. It does not add a price to the site. There is still no billing
code, and [`KETTLES_LANDING_PRD.md`](KETTLES_LANDING_PRD.md) already forbids
inventing a tier.

Prices below are from the vendors' own pricing pages, read December 2026.
Recheck them before you quote a number in public.

## What you are actually selling

Kettles is not a stopwatch and it is not employee monitoring. The buyer is a
solo freelancer with two or more clients who cannot trust that logged hours
match the work, so they underbill.

The thing that makes it stick is the ledger. Time locks to a task, rolls up
by client, and now leaves as a pasteable invoice draft. Once that draft is
how they get paid, the log is the source of truth for income.

The kettle is the reason someone remembers the product. It is not the reason
they pay. Lead with the honest record. Let the companion be the thing they
screenshot.

One line, already on the site: **Put the kettle on. Get to work.**

One line for the money: **Every finished brew can leave as a client draft.**

## Who buys, and who does not

Buy:

- Freelance designers, developers, writers, and consultants billing 2+ clients.
- People who already feel the "I worked all day, where did it go?" problem.
- Windows users who want the timer on top of the work, which the desktop app does.

Do not spend the first push on:

- Teams. Every row in the database is owned by one `user_id`. A team plan is a data-model change, not a pricing page.
- Companies shopping for screenshots and activity scores. That is the opposite of the product.
- People who want a free Clockify clone. Clockify's free plan already covers unlimited tracking for up to 5 people. You will not win that comparison on feature count.

## How the incumbents sell, and the gap

| Product | What they charge (December 2026) | What a freelancer feels |
|---------|----------------------------------|-------------------------|
| [Harvest](https://www.getharvest.com/pricing) | Free: 1 seat, 2 projects, tracking and invoicing. Teams from $11/seat monthly or $9/seat billed annually, plus usage charges as projects and invoices grow. | Real invoices, then a low ceiling. Two projects is not a working freelancer. |
| [Toggl Track](https://toggl.com/pricing) | Free for a limited number of users (their FAQ says up to 3). Starter is $9/user/month and is where billable rates show up. Premium is $16. | Excellent timer. Billing is a paid upgrade. The product feels like a timesheet. |
| [Clockify](https://clockify.me/pricing) | Free for up to 5 users, unlimited tracking. Billable rates start at Basic, $3.99/user/month billed annually. Invoicing starts at Standard, $5.49. | Free and broad. Easy to outgrow emotionally. It does not feel like a ritual, and it does not keep you company. |

Kettles' opening is warmth plus a ledger you can send. Harvest already invoices, but caps the free freelancer at two projects. Toggl holds rates back. Clockify is generous and plain. None of them have the companion, and none of them treat "session complete" as a receipt instead of a celebration.

Do not publish a comparison table until you can defend every cell from the current app. The rows worth claiming, because they are true in this repo:

- Time is tied to a task, and it survives a closed tab.
- Hours split into billed and not-yet-billed from a date on the project.
- A client draft copies to the clipboard, or opens in mail, and then those projects can be marked billed.
- The desktop app keeps the timer and the kettle on top of other work.
- There is no screenshot capture and no keystroke log.

## Do not charge yet

The landing page says the product is free while in beta. Keep it that way until a payment flow exists. Putting "$8/mo" back into the copy, which an earlier draft did, asks people to pay for something the app cannot take money for.

When billing does exist, one paid plan is enough:

- Free: the ritual, for a freelancer finding out if they will actually track. Cap it in a way you can explain in one sentence (for example a client count), and let their data carry over.
- Paid: unlimited clients, the invoice draft, and the desktop app. Sit near Toggl Starter ($9) and under Harvest's team seat ($11). The buyer is one person, so price per person, not per seat of a team they do not have.

Do not gate the draft behind the paid plan on day one. The draft is how the product spreads. Charge for history, reminders, or the desktop installer only after people are already sending drafts every month. Taking the ledger away is how you lose the habit you just built.

## How a sale actually happens

There is no sales team and there should not be one. The motion is:

1. They see the kettle and the line "logged hours that match the work."
2. They track one real client for a few sessions. The timer has to feel instant. That work is already in the optimistic session writes.
3. They open Invoices and see a dollar amount with their notes under each project.
4. They copy the draft into the email they were going to write anyway.
5. The draft ends with "Unbilled time from Kettles." That line is the referral. Leave it in.
6. They mark the projects billed. Next time, only new hours appear. The ledger is now how they know they got paid.

Talk to the first users at step 4. Ask what they deleted from the draft before sending. That edit is the next product change. Do not add Stripe, teams, or a marketplace before you have watched someone send a draft.

## Where to show up, in order

Do these in this order. Skip ahead and you will be writing ads for a habit nobody has yet.

1. **The draft itself.** Every invoice a user sends is a quiet ad, because the footer names Kettles and the body is their real work. This is the cheapest channel and it is already built.
2. **The landing page you have.** [`KETTLES_LANDING_PRD.md`](KETTLES_LANDING_PRD.md) is the page. The holes it already lists are still the holes: real product screenshots, an OG image, a favicon set, and a short demo of the timer. Shoot the invoice screen next to the timer. Do not commission a second brand.
3. **One useful piece, not a blog.** A single public page: "What your week was actually worth." A freelancer picks a rate and a guessed-versus-tracked gap and sees the money. No account required. That matches the pain (underbilling) and ends on "track it next week." Build it when you want inbound. Do not start a content calendar.
4. **Places freelancers already complain.** Indie Hackers, designer Discords, r/freelance, and "day in the life" posts from people who bill hourly. Show a real week: task, timer, draft, the amount. The kettle in the corner is the thumbnail. Do not post a feature list.
5. **The desktop installer.** Web trackers lose to a timer that stays on top. The Windows build is the thing Clockify and Harvest also have, so show the pet and the mini mode, which they do not. Link it from the hero. You already do.
6. **A plain comparison, later.** One page, three columns, only rows you can demonstrate. No "trusted by 120,000 hours" until that number is real. The landing PRD's trust strip is a mock. Do not ship it.
7. **Paid ads, last.** Search ads on "toggl alternative" and "harvest alternative" are expensive and the clicker is comparing feature grids. You lose that grid today. Run ads only after the draft-to-email path converts people who found you for free.

## What to say, and what to leave out

Say:

- Your log matches the task you actually did.
- Unbilled hours are sitting there, with a rate, ready to paste.
- The timer does not watch your screen.
- Close the laptop. The session is still there.

Leave out:

- A price, a team plan, or "Pro from $8."
- Surveillance language: productivity score, distraction report, boss view.
- Orange. The brand is blue. Warmth comes from the copy and the kettle, not from amber.
- Testimonials you do not have. The landing already avoids unbacked ratings. Keep that.

## What to measure

Three numbers, nowhere else:

- People who track a confirmed session on two different days.
- People who copy or email an invoice draft.
- People who mark a project billed after that.

The second number is the sale, even while the app is free. If people track and never open Invoices, the ledger is not the product they think it is, and the next change is to put the dollar amount where they already look (the dashboard card does this). If they copy and never mark billed, the draft is useful and the close action is in the wrong place.

Ignore follower counts and landing-page traffic until those three numbers move.

## What this note refuses

- No new pricing on the marketing site.
- No team tier.
- No claim that Kettles sends a legal tax invoice. The draft says it is not one. Keep that sentence. Freelancers still need their own invoice template, tax line, and payment link. Harvest's lead is that it does collect. Yours is that the hours are honest. Say that plainly when someone asks "does it invoice?" The answer is: it writes the hours and the amount. It does not take the payment.
