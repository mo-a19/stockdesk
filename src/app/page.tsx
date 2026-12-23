import { Check, Minus, Plus } from "lucide-react";
import { cn } from "cn";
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
import phoneProductDark from "@/assets/landing/phone-product-dark.webp";
import phoneProductLight from "@/assets/landing/phone-product-light.webp";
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
import { shareAmount } from "@/lib/landed-cost";
import { formatMoney } from "@/lib/money";
import { can, type Permission, roleLabels } from "@/lib/permissions";

export const metadata: Metadata = { title: { absolute: "StockDesk: know what to order, when, and what it really costs" } };

const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-8";
const tints = ["bg-(--tint-peach)", "bg-(--tint-lilac)", "bg-(--tint-sky)"];
const heading = "text-3xl leading-tight font-semibold tracking-tight sm:text-4xl";
const half = "(min-width: 1024px) 640px, (min-width: 640px) 100vw, 145vw";

const links = [
  ["#cost", "Real cost"],
  ["#how", "How it works"],
  ["#features", "Features"],
  ["#team", "Team"],
  ["#questions", "Questions"],
];

const steps = [
  {
    title: "See what runs out, and when",
    text: "StockDesk looks at the last 8 weeks of sales and how long your supplier takes. You see the day a product runs out and how many to order.",
    points: ["Warns you while there is still time", "Counts what is already on its way", "Writes one draft order per supplier"],
    image: { light: lowStockLight, dark: lowStockDark, alt: "The low stock page, with the day each product runs out and how many to order" },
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

const shippingMinor = 4275n;
const split = shareAmount(shippingMinor, [26160n, 28320n]);
const usd = (amount: bigint) => formatMoney(amount, "USD");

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
    "How does it know when something runs out?",
    "It takes what you sold or used in the last 8 weeks, without the days you had none, and compares that speed with your stock. The order allows for the delivery time, a week of safety and about a month of sales. It is an estimate, and it doesn't know about seasons or holidays.",
  ],
  [
    "How is the average cost worked out?",
    "Each delivery adds its goods, shipping and duty to the value of your stock. The average is that value divided by the number of pieces you have.",
  ],
  ["Does it send orders to my supplier?", "No. You download the order as a PDF and send it yourself, then mark it as sent."],
];

export default function LandingPage() {
  return (
    <div className="landing flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className={`${wrap} flex items-center justify-between gap-4 py-3`}>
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
        </div>
      </header>

      <main className="flex-1 overflow-x-clip">
        <section className="pt-16 sm:pt-20">
          <div className={`${wrap} text-center`}>
            <h1 className="enter mx-auto max-w-5xl text-[2.75rem] leading-[1.03] font-semibold tracking-[-0.035em] sm:text-6xl lg:text-[5.25rem]">
              Know what to order, when, and what it really costs
            </h1>
            <p className="enter mx-auto mt-6 max-w-2xl text-lg text-muted-foreground [--delay:80ms] sm:text-xl">
              StockDesk works out when each product runs out, tells you how many to order, and adds shipping and duty to
              what every piece cost you.
            </p>
            <div className="enter mt-9 flex flex-col justify-center gap-3 [--delay:160ms] sm:flex-row sm:items-start">
              <TryDemoButton className="w-full px-6" />
              <Button asChild size="lg" variant="outline" className="px-6">
                <Link href="/signup">Create a company</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">The demo opens right away, without an account.</p>
          </div>

          <div className="mx-auto mt-14 w-full max-w-[88rem] sm:px-6">
            <div className="relative bg-(--tint-sky) px-4 max-sm:overflow-hidden pt-10 sm:rounded-3xl sm:pr-28 sm:pl-6 sm:pt-12 lg:pr-48 lg:pl-12 lg:pt-14">
              <div className="scroll-flatten hidden origin-top sm:block">
                <Screenshot
                  light={dashboardLight}
                  dark={dashboardDark}
                  alt="The StockDesk dashboard with stock value, products to reorder and open orders"
                  sizes="(min-width: 1408px) 1168px, 100vw"
                  className="rounded-b-none border-b-0 shadow-2xl shadow-black/20"
                />
              </div>
              <Screenshot
                light={phoneLight}
                dark={phoneDark}
                alt="The StockDesk dashboard on a phone"
                sizes="288px"
                className="mx-auto max-h-96 max-w-72 rounded-3xl rounded-b-none border-b-0 shadow-2xl shadow-black/30 sm:hidden"
              />
              <div className="absolute right-5 -bottom-10 hidden w-40 sm:block lg:right-10 lg:w-60">
                <div className="scroll-drift">
                  <Screenshot
                    light={phoneProductLight}
                    dark={phoneProductDark}
                    alt="A product on a phone, with its stock in three locations"
                    sizes="240px"
                    className="enter-pop rounded-3xl shadow-2xl shadow-black/30 [--delay:500ms]"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="cost" className={`${wrap} grid gap-10 py-14 sm:py-28 lg:grid-cols-[5fr_7fr] lg:gap-16`}>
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
          <div className="scroll-rise">
            <CostCalculator />
          </div>
        </section>

        <section id="how" className="border-y bg-card">
          <div className={`${wrap} py-14 sm:py-28`}>
            <h2 className={`${heading} max-w-2xl`}>From nearly empty to back on the shelf</h2>
            <ol className="mt-10 space-y-14 sm:mt-14 sm:space-y-28">
              {steps.map(({ title, text, points, image }, i) => (
                <li key={title} className={`grid items-center gap-8 lg:gap-16 ${i % 2 ? "lg:grid-cols-[7fr_4fr]" : "lg:grid-cols-[4fr_7fr]"}`}>
                  <div className={i % 2 ? "lg:order-last" : undefined}>
                    <p className="text-lg font-semibold text-muted-foreground">Step {i + 1}</p>
                    <h3 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h3>
                    <p className="mt-4 text-lg text-muted-foreground">{text}</p>
                    <ul className="mt-6 space-y-2.5 max-sm:hidden">
                      {points.map((point) => (
                        <li key={point} className="flex gap-3">
                          <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Panel tint={tints[i]} className={i % 2 ? "lg:order-first" : undefined}>
                    <Screenshot {...image} zoom sizes={half} />
                  </Panel>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className={`${wrap} py-14 sm:py-28`}>
          <h2 className={`${heading} max-w-2xl`}>Every number has a story you can check</h2>
          <div className="mt-12 grid gap-x-8 gap-y-14 lg:grid-cols-2">
            <Feature
              title="Stock in every place"
              text="One product, all its locations, with the average cost and the level where you want a warning."
              tint="bg-(--tint-sky)"
              image={{ light: productLight, dark: productDark, alt: "A product with its stock in three locations" }}
            />
            <Feature
              title="A record of every change"
              text="Sales, deliveries, transfers and corrections, with the person and the quantity before and after."
              tint="bg-(--tint-lilac)"
              image={{ light: historyLight, dark: historyDark, alt: "The stock history with the quantity before and after" }}
            />
            <div className="grid items-center gap-8 border-t pt-14 lg:col-span-2 lg:grid-cols-[7fr_4fr] lg:gap-16">
              <Panel tint="bg-(--tint-peach)">
                <Screenshot zoom light={reportLight} dark={reportDark} alt="The stock value report with a chart of the last 13 weeks" sizes={half} />
              </Panel>
              <div>
                <h3 className="text-2xl font-semibold tracking-tight">Reports that answer real questions</h3>
                <dl className="mt-5 space-y-2 sm:mt-6 sm:space-y-5">
                  {[
                    ["What is my stock worth?", "The value per day and per category, at what you paid."],
                    ["Where does the money go?", "Spending per supplier, with shipping and duty shown apart."],
                    ["What should I stop buying?", "Products that sell fast, slowly or hardly at all."],
                  ].map(([question, answer]) => (
                    <div key={question}>
                      <dt className="font-semibold">{question}</dt>
                      <dd className="mt-1 text-muted-foreground max-sm:hidden">{answer}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>

        <section id="team" className="dark landing bg-background text-foreground">
          <div className={`${wrap} grid gap-12 py-14 sm:py-28 lg:grid-cols-[5fr_7fr] lg:gap-16`}>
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
                    <th scope="row" className="py-2.5 pr-3 font-normal max-sm:text-sm sm:py-3.5">
                      {label}
                    </th>
                    {roles.map((role) => {
                      const allowed = can(role, permission);
                      const Icon = allowed ? Check : Minus;
                      return (
                        <td key={role} className="text-center">
                          <Icon
                            aria-hidden="true"
                            className={`mx-auto size-5 ${allowed ? "text-foreground" : "text-muted-foreground/60"}`}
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

        <section className={`${wrap} py-14 sm:py-28`}>
          <h2 className={`${heading} max-w-2xl`}>Careful with your numbers</h2>
          <div className="mt-10 grid gap-4 sm:mt-12 sm:gap-6 lg:grid-cols-2">
            <Tile
              tint="bg-(--tint-lilac)"
              title="Stock can't go below zero"
              text="When two people take the last piece at the same time, only one of them succeeds."
            >
              <Row left="Priya sells 1 doormat" right="Saved" ok />
              <Row left="Teo sells 1 doormat" right="None left" />
            </Tile>
            <Tile
              tint="bg-(--tint-sky)"
              title="Every cent is accounted for"
              text="Shipping and duty are split so the parts always add up to the exact total."
            >
              <Row left="Olive wood boards" right={usd(split[0])} />
              <Row left="Glass storage jars" right={usd(split[1])} />
              <Row left="Together" right={usd(shippingMinor)} strong />
            </Tile>
            <Tile
              tint="bg-(--tint-peach)"
              title="Mistakes are caught before they count"
              text="Import your products from a CSV file. You see every problem before anything is saved."
            >
              <Row left="Line 2: Stoneware mug" right="Ready" ok />
              <Row left="Line 3: Serving bowl" right="Check the price" />
            </Tile>
            <Tile
              tint="bg-(--tint-lilac)"
              className="max-sm:hidden"
              title="Both sides move together"
              text="A transfer leaves one location and arrives in the other at the same moment."
            >
              <Row left="Riverside warehouse" right="103 → 83" />
              <Row left="High Street shop" right="0 → 20" />
            </Tile>
          </div>
        </section>

        <section id="questions" className="border-t bg-card">
          <div className={`${wrap} grid gap-10 py-14 sm:py-28 lg:grid-cols-[4fr_7fr] lg:gap-16`}>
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

        <section className="mx-auto w-full max-w-[88rem] py-6 sm:px-6">
          <div className="scroll-rise bg-(--tint-lilac) px-4 py-20 text-center sm:rounded-3xl sm:py-28">
            <h2 className="mx-auto max-w-3xl text-4xl leading-tight font-semibold tracking-[-0.03em] sm:text-6xl">
              Look around a shop that is already running
            </h2>
            <p className="mx-auto mt-6 max-w-xl text-lg">
              The demo is a made-up shop with 40 products, 3 locations, 6 suppliers and three months of history. Change
              anything you like.
            </p>
            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row sm:items-start">
              <TryDemoButton className="w-full px-6" />
              <Button asChild size="lg" variant="outline" className="px-6">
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
  tint,
  image,
}: {
  title: string;
  text: string;
  tint: string;
  image: Pick<React.ComponentProps<typeof Screenshot>, "light" | "dark" | "alt">;
}) {
  return (
    <div>
      <Panel tint={tint}>
        <Screenshot {...image} sizes="(min-width: 1024px) 528px, 100vw" />
      </Panel>
      <h3 className="mt-6 text-2xl font-semibold tracking-tight">{title}</h3>
      <p className="mt-2 text-lg text-muted-foreground">{text}</p>
    </div>
  );
}

/** A soft colour behind a screenshot. The picture slides up into it while you scroll. */
function Panel({ tint, className, children }: { tint: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("overflow-hidden rounded-2xl pt-6 pl-6 sm:rounded-3xl sm:pt-10 sm:pl-10", tint, className)}>
      <div className="scroll-picture origin-bottom-right *:rounded-none *:rounded-tl-xl *:border-r-0 *:border-b-0 *:shadow-xl *:shadow-black/10">
        {children}
      </div>
    </div>
  );
}

/** A statement with a small example of it. */
function Tile({
  tint,
  className,
  title,
  text,
  children,
}: {
  tint: string;
  className?: string;
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("scroll-rise flex flex-col justify-between gap-8 rounded-2xl p-6 sm:rounded-3xl sm:p-10", tint, className)}>
      <div>
        <h3 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h3>
        <p className="mt-2">{text}</p>
      </div>
      <ul className="divide-y rounded-xl bg-card px-4 text-sm shadow-lg shadow-black/5 sm:px-5 sm:text-base">{children}</ul>
    </div>
  );
}

function Row({ left, right, ok, strong }: { left: string; right: string; ok?: boolean; strong?: boolean }) {
  return (
    <li className={cn("flex items-center justify-between gap-4 py-3", strong && "font-semibold")}>
      {left}
      <span className={cn("flex shrink-0 items-center gap-1.5 font-medium", ok && "text-success", strong && "font-semibold")}>
        {ok && <Check aria-hidden="true" className="size-4" />}
        {right}
      </span>
    </li>
  );
}
