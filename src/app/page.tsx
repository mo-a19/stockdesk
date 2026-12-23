import { Check, Minus, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import dashboardDark from "@/assets/landing/dashboard-dark.webp";
import dashboardLight from "@/assets/landing/dashboard-light.webp";
import historyDark from "@/assets/landing/history-dark.webp";
import historyLight from "@/assets/landing/history-light.webp";
import lowStockDark from "@/assets/landing/low-stock-dark.webp";
import lowStockLight from "@/assets/landing/low-stock-light.webp";
import orderDark from "@/assets/landing/order-dark.webp";
import orderLight from "@/assets/landing/order-light.webp";
import phoneDark from "@/assets/landing/phone-dark.webp";
import phoneLight from "@/assets/landing/phone-light.webp";
import productDark from "@/assets/landing/product-dark.webp";
import productLight from "@/assets/landing/product-light.webp";
import receiveDark from "@/assets/landing/receive-dark.webp";
import receiveLight from "@/assets/landing/receive-light.webp";
import reportDark from "@/assets/landing/report-dark.webp";
import reportLight from "@/assets/landing/report-light.webp";
import { CostCalculator } from "@/components/app/cost-calculator";
import { TryDemoButton } from "@/components/app/demo-buttons";
import { Logo } from "@/components/app/logo";
import { Screenshot } from "@/components/app/screenshot";
import { Button } from "@/components/ui/button";
import { can, type Permission, roleLabels } from "@/lib/permissions";

export const metadata: Metadata = { title: { absolute: "StockDesk: inventory and purchase orders" } };

const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-8";
const heading = "text-3xl leading-tight font-semibold tracking-tight sm:text-4xl";
const wide = "(min-width: 1152px) 1088px, 100vw";
const half = "(min-width: 1024px) 640px, (min-width: 640px) 100vw, 170vw";

const links = [
  ["#cost", "Real cost"],
  ["#how", "How it works"],
  ["#features", "Features"],
  ["#team", "Team"],
  ["#questions", "Questions"],
];

const steps = [
  {
    title: "See what is running out",
    text: "Give a product a reorder level. When stock drops to it, the product shows up here with the amount to order.",
    points: ["Counts what is already on its way", "Groups products by supplier", "Writes one draft order per supplier"],
    image: { light: lowStockLight, dark: lowStockDark, alt: "The low stock page with products grouped by supplier" },
  },
  {
    title: "Send a clear order",
    text: "Check the draft, approve it and download a PDF for your supplier. The order shows where it is at every moment.",
    points: ["Draft, approved, sent, received", "Late orders stand out", "Copy an old order to buy again"],
    image: { light: orderLight, dark: orderDark, alt: "A purchase order that is partly received, with its deliveries" },
  },
  {
    title: "Book in what arrived",
    text: "Enter the quantities, shipping and duty. Stock, average cost and history all change together.",
    points: ["Receive a part now and the rest later", "Never more than you ordered", "Real cost per piece while you type"],
    image: { light: receiveLight, dark: receiveDark, alt: "Receiving a delivery, with shipping and duty filled in" },
  },
];

const more = [
  ["CSV import", "Bring in your product list. You see which rows have mistakes before anything is saved."],
  ["CSV export", "Download your products and every report, and open them in a spreadsheet."],
  ["Transfers", "Move goods between locations. Both sides change at the same moment."],
  ["Suppliers", "Keep contacts, delivery times, agreed prices and past orders in one place."],
  ["Phone and desktop", "Count stock on your phone in the stockroom and plan orders at your desk."],
  ["Light and dark", "Pick one, or let StockDesk follow your device."],
];

const abilities: [string, Permission][] = [
  ["See stock and its history", "stock.view"],
  ["Adjust stock and receive deliveries", "orders.receive"],
  ["Manage products and locations", "products.manage"],
  ["Move stock between locations", "stock.transfer"],
  ["Create and approve orders", "orders.manage"],
  ["See reports", "reports.view"],
  ["Invite people and change settings", "team.manage"],
];
const roles = ["admin", "manager", "staff"] as const;

const promises = [
  ["Stock can't go below zero", "If two people take the last piece at the same time, only one of them succeeds."],
  ["Every cent is accounted for", "Shipping and duty are split so the parts always add up to the exact total."],
  ["Nothing changes silently", "Each change keeps who, when, why, and the number before and after."],
  ["Your company stays separate", "Every company has its own space. Other companies can't open your data."],
];

const questions = [
  [
    "Is StockDesk a real product?",
    "It is a personal demo project. The app fully works, but there is no company or support team behind it, so please don't run a real business on it.",
  ],
  ["Does it cost anything?", "No. There are no plans and no payments, and you never enter a card."],
  [
    "What happens to what I change in the demo?",
    "Everyone shares the same demo company, so other visitors may see your changes. It goes back to its starting state once a day.",
  ],
  [
    "What if I create my own company?",
    "It gets its own empty space, and the daily reset leaves it alone. You can invite people with a link and delete the company in the settings.",
  ],
  [
    "How is the average cost worked out?",
    "Each delivery adds its goods, shipping and duty to the value of your stock. The average is that value divided by the number of pieces you have.",
  ],
  ["Does it send orders to my supplier?", "No. You download the order as a PDF and send it yourself, then mark it as sent."],
];

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="dark bg-[oklch(0.225_0.034_170)] text-foreground">
        <header className={`${wrap} flex items-center justify-between gap-4 py-4`}>
          <Logo />
          <nav aria-label="Page sections" className="hidden items-center gap-1 lg:flex">
            {links.map(([href, label]) => (
              <Button key={href} asChild variant="ghost">
                <a href={href}>{label}</a>
              </Button>
            ))}
          </nav>
          <Button asChild variant="outline">
            <Link href="/login">Log in</Link>
          </Button>
        </header>
      </div>

      <main className="flex-1">
        <div className="dark bg-[oklch(0.225_0.034_170)] text-foreground">
          <section className={`${wrap} pt-14 pb-56 sm:pt-20 sm:pb-72 lg:pb-96`}>
          <h1 className="max-w-4xl text-[2.75rem] leading-[1.05] font-semibold tracking-[-0.03em] sm:text-6xl lg:text-7xl">
            Know what you have and what it really cost.
          </h1>
          <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-16">
            <p className="max-w-xl text-lg text-muted-foreground sm:text-xl">
              StockDesk keeps stock, purchase orders and deliveries together, for small businesses with more than one
              stockroom.
            </p>
            <div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <TryDemoButton className="w-full bg-sidebar-primary px-5 text-sidebar-primary-foreground hover:bg-sidebar-primary/85" />
                <Button asChild size="lg" variant="outline" className="px-5">
                  <Link href="/signup">Create a company</Link>
                </Button>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">The demo opens right away, without an account.</p>
            </div>
          </div>
          </section>
        </div>
        <div className={`${wrap} -mt-44 sm:-mt-60 lg:-mt-80`}>
          <Screenshot
            light={dashboardLight}
            dark={dashboardDark}
            alt="The StockDesk dashboard with stock value, products to reorder and open orders"
            sizes={wide}
            className="hidden shadow-2xl shadow-black/25 sm:block"
          />
          <Screenshot
            light={phoneLight}
            dark={phoneDark}
            alt="The StockDesk dashboard on a phone"
            sizes="288px"
            className="mx-auto max-w-72 rounded-3xl shadow-2xl shadow-black/25 sm:hidden"
          />
        </div>

        <section id="cost" className={`${wrap} grid gap-10 py-20 sm:py-28 lg:grid-cols-[5fr_7fr] lg:gap-16`}>
          <div>
            <h2 className={heading}>The price on the order isn&apos;t what you paid</h2>
            <p className="mt-5 text-lg text-muted-foreground">
              Shipping and import duty make every piece more expensive. StockDesk shares them over the delivery by value,
              so your margin is the real one.
            </p>
            <p className="mt-4 text-lg text-muted-foreground">
              Move the sliders. This example uses the same calculation as the app.
            </p>
          </div>
          <CostCalculator />
        </section>

        <section id="how" className="border-y bg-card">
          <div className={`${wrap} py-20 sm:py-28`}>
            <h2 className={`${heading} max-w-2xl`}>From nearly empty to back on the shelf</h2>
            <ol className="mt-14 space-y-20 sm:space-y-28">
              {steps.map(({ title, text, points, image }, i) => (
                <li key={title} className={`grid items-center gap-8 lg:gap-16 ${i % 2 ? "lg:grid-cols-[7fr_4fr]" : "lg:grid-cols-[4fr_7fr]"}`}>
                  <div className={i % 2 ? "lg:order-last" : undefined}>
                    <p className="text-lg font-semibold text-primary">Step {i + 1}</p>
                    <h3 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h3>
                    <p className="mt-4 text-lg text-muted-foreground">{text}</p>
                    <ul className="mt-6 space-y-2.5">
                      {points.map((point) => (
                        <li key={point} className="flex gap-3">
                          <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Screenshot {...image} zoom sizes={half} className={i % 2 ? "lg:order-first" : undefined} />
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className={`${wrap} py-20 sm:py-28`}>
          <h2 className={`${heading} max-w-2xl`}>Every number has a story you can check</h2>
          <div className="mt-12 grid gap-x-8 gap-y-14 lg:grid-cols-2">
            <Feature
              title="Stock in every place"
              text="One product, all its locations, with the average cost and the level where you want a warning."
              image={{ light: productLight, dark: productDark, alt: "A product with its stock in three locations" }}
            />
            <Feature
              title="A record of every change"
              text="Sales, deliveries, transfers and corrections, with the person and the quantity before and after."
              image={{ light: historyLight, dark: historyDark, alt: "The stock history with the quantity before and after" }}
            />
            <div className="grid items-center gap-8 border-t pt-14 lg:col-span-2 lg:grid-cols-[7fr_4fr] lg:gap-16">
              <Screenshot
                zoom
                light={reportLight}
                dark={reportDark}
                alt="The stock value report with a chart of the last 13 weeks"
                sizes={half}
              />
              <div>
                <h3 className="text-2xl font-semibold tracking-tight">Reports that answer real questions</h3>
                <dl className="mt-6 space-y-5">
                  {[
                    ["What is my stock worth?", "The value per day and per category, at what you paid."],
                    ["Where does the money go?", "Spending per supplier, with shipping and duty shown apart."],
                    ["What should I stop buying?", "Products that sell fast, slowly or hardly at all."],
                  ].map(([question, answer]) => (
                    <div key={question}>
                      <dt className="font-semibold">{question}</dt>
                      <dd className="mt-1 text-muted-foreground">{answer}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
          <dl className="mt-16 grid gap-x-10 gap-y-8 border-t pt-10 sm:grid-cols-2 lg:grid-cols-3">
            {more.map(([title, text]) => (
              <div key={title}>
                <dt className="font-semibold">{title}</dt>
                <dd className="mt-1 text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="team" className="dark bg-[oklch(0.225_0.034_170)] text-foreground">
          <div className={`${wrap} grid gap-12 py-20 sm:py-28 lg:grid-cols-[5fr_7fr] lg:gap-16`}>
            <div>
              <h2 className={heading}>Everyone sees what they need</h2>
              <p className="mt-5 text-lg text-muted-foreground">
                Invite people with a link and give each one a role. The rules are checked on the server for every action,
                not only hidden from the screen.
              </p>
            </div>
            <table className="w-full text-left">
              <caption className="sr-only">What each role can do</caption>
              <thead>
                <tr className="border-b">
                  <td />
                  {roles.map((role) => (
                    <th key={role} scope="col" className="w-16 px-1 pb-3 text-center text-sm font-semibold sm:w-24 sm:text-base">
                      {roleLabels[role]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {abilities.map(([label, permission]) => (
                  <tr key={permission}>
                    <th scope="row" className="py-3.5 pr-3 font-normal">
                      {label}
                    </th>
                    {roles.map((role) => {
                      const allowed = can(role, permission);
                      const Icon = allowed ? Check : Minus;
                      return (
                        <td key={role} className="text-center">
                          <Icon
                            aria-hidden="true"
                            className={`mx-auto size-5 ${allowed ? "text-sidebar-primary" : "text-muted-foreground/60"}`}
                          />
                          <span className="sr-only">{allowed ? "Yes" : "No"}</span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={`${wrap} py-20 sm:py-28`}>
          <h2 className={`${heading} max-w-2xl`}>Careful with your numbers</h2>
          <dl className="mt-12 grid gap-x-16 gap-y-10 sm:grid-cols-2">
            {promises.map(([title, text]) => (
              <div key={title} className="border-t-2 border-primary pt-5">
                <dt className="text-xl font-semibold tracking-tight">{title}</dt>
                <dd className="mt-2 text-lg text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="questions" className="border-t bg-card">
          <div className={`${wrap} grid gap-10 py-20 sm:py-28 lg:grid-cols-[4fr_7fr] lg:gap-16`}>
            <h2 className={heading}>Questions</h2>
            <div className="divide-y border-y">
              {questions.map(([question, answer], i) => (
                <details key={question} open={i === 0} className="group">
                  <summary className="flex list-none items-center justify-between gap-4 rounded-md py-5 text-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                    {question}
                    <Plus
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-45"
                    />
                  </summary>
                  <p className="max-w-2xl pb-6 text-muted-foreground">{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="dark bg-[oklch(0.225_0.034_170)] text-foreground">
          <div className={`${wrap} grid gap-10 py-20 sm:py-28 lg:grid-cols-[1fr_auto] lg:items-end`}>
            <div>
              <h2 className="max-w-2xl text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
                Look around a shop that is already running
              </h2>
              <p className="mt-5 max-w-xl text-lg text-muted-foreground">
                The demo is a made-up shop with 40 products, 3 locations, 6 suppliers and three months of history. Change
                anything you like.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <TryDemoButton className="w-full bg-sidebar-primary px-5 text-sidebar-primary-foreground hover:bg-sidebar-primary/85" />
              <Button asChild size="lg" variant="outline" className="px-5">
                <Link href="/signup">Create a company</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className={`${wrap} flex flex-col gap-8 py-12 sm:flex-row sm:justify-between`}>
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            A personal demo project. All companies and people are made up.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-12 text-sm">
          {[...links, ["/login", "Log in"], ["/signup", "Create a company"]].map(([href, label]) => (
            <Link key={href} href={href} className="py-1.5 text-muted-foreground hover:text-foreground hover:underline">
              {label}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}

function Feature({
  title,
  text,
  image,
}: {
  title: string;
  text: string;
  image: Pick<React.ComponentProps<typeof Screenshot>, "light" | "dark" | "alt">;
}) {
  return (
    <div>
      <Screenshot {...image} zoom sizes="(min-width: 1024px) 528px, (min-width: 640px) 100vw, 170vw" />
      <h3 className="mt-6 text-2xl font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-lg text-muted-foreground">{text}</p>
    </div>
  );
}
