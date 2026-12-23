import { ArrowDown } from "lucide-react";
import Link from "next/link";
import { TryDemoButton } from "@/components/app/demo-buttons";
import { Logo } from "@/components/app/logo";
import { OrderBadge } from "@/components/app/orders";
import { StockBadge, StockGauge } from "@/components/app/stock";
import { Button } from "@/components/ui/button";
import { landedCosts } from "@/lib/landed-cost";
import { formatAverageCost, formatMoney } from "@/lib/money";

const usd = (amount: bigint) => formatMoney(amount, "USD");

// The example is worked out by the same code that books real deliveries.
const delivery = [
  { name: "Olive wood board", quantity: 12, unitCostMinor: 2180n },
  { name: "Glass storage jar", quantity: 48, unitCostMinor: 590n },
];
const shipping = 4275n;
const duty = 1830n;
const costs = landedCosts(delivery, shipping, duty);

const features = [
  ["Stock in every location", "See how much is in the shop, the warehouse and the market stall. Move goods between them."],
  ["Orders your supplier can read", "Make a purchase order, approve it and download it as a PDF to send."],
  ["Deliveries in parts", "Receive what arrived today and the rest later. You can't receive more than you ordered."],
  ["A record of every change", "Who changed the stock, when, why, and how much there was before and after."],
  ["Reports you can check", "What your stock is worth, what you spent per supplier, and what sells fast or hardly at all."],
  ["CSV in and out", "Import your product list and see which rows have mistakes. Export any report."],
];

const roles = [
  ["Admin", "Everything, including the team and company settings"],
  ["Manager", "Products, suppliers, orders, receiving and reports"],
  ["Staff", "See stock, receive deliveries and adjust stock"],
];

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-8">
        <Logo />
        <Button asChild variant="ghost">
          <Link href="/login">Log in</Link>
        </Button>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pt-10 pb-20 sm:px-8 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:pt-16">
          <div>
            <h1 className="text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
              Know what you have, where it is, and what it really cost.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              StockDesk tracks stock and purchase orders for small businesses that buy from suppliers and keep goods in
              more than one place.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-start">
              <TryDemoButton className="w-full" />
              <Button asChild size="lg" variant="outline">
                <Link href="/signup">Create a company</Link>
              </Button>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">The demo opens right away. You don&apos;t need an account.</p>
          </div>

          <figure className="rounded-xl border bg-card">
            <figcaption className="border-b px-5 py-4">
              <span className="block font-semibold">One delivery, worked out</span>
              <span className="block text-sm text-muted-foreground">
                Shipping {usd(shipping)} and duty {usd(duty)}, shared by value
              </span>
            </figcaption>
            <ul className="divide-y">
              {delivery.map((item, i) => (
                <li key={item.name} className="px-5 py-4">
                  <p className="font-medium">
                    {item.quantity} × {item.name}
                  </p>
                  <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1 text-muted-foreground tabular-nums">
                    <dt>Price on the order</dt>
                    <dd className="text-right">{usd(item.unitCostMinor)} each</dd>
                    <dt>Its share of shipping and duty</dt>
                    <dd className="text-right">{usd(costs[i].shippingMinor + costs[i].dutyMinor)}</dd>
                    <dt className="font-semibold text-foreground">What it really cost</dt>
                    <dd className="text-right font-semibold text-foreground">
                      {formatAverageCost(costs[i].totalMinor, item.quantity, "USD")} each
                    </dd>
                  </dl>
                </li>
              ))}
            </ul>
          </figure>
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-8">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">From nearly empty to back on the shelf</h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-stretch">
              <Step title="You get a warning" text="A product reaches the level you chose. StockDesk shows it as low.">
                <div className="flex items-center gap-3">
                  <StockGauge quantity={5} reorderLevel={20} />
                  <StockBadge quantity={5} reorderLevel={20} />
                </div>
              </Step>
              <Arrow />
              <Step title="You order in one click" text="It writes one draft per supplier. You check it, approve it and send the PDF.">
                <div className="flex flex-wrap gap-2">
                  <OrderBadge status="draft" />
                  <OrderBadge status="approved" />
                  <OrderBadge status="sent" />
                </div>
              </Step>
              <Arrow />
              <Step title="You receive the goods" text="Enter what arrived. Stock, average cost and history change together.">
                <div className="flex items-center gap-3">
                  <StockGauge quantity={65} reorderLevel={20} />
                  <StockBadge quantity={65} reorderLevel={20} />
                </div>
              </Step>
            </ol>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-8">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">What you can do with it</h2>
          <dl className="mt-8 grid gap-x-12 gap-y-7 sm:grid-cols-2">
            {features.map(([title, text]) => (
              <div key={title} className="border-t pt-4">
                <dt className="font-semibold">{title}</dt>
                <dd className="mt-1 text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="bg-sidebar text-sidebar-foreground">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 sm:px-8 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-sidebar-accent-foreground sm:text-3xl">
                Everyone sees what they need
              </h2>
              <p className="mt-3 max-w-md">
                Invite your team with a link and give each person a role. Every company has its own space, and nobody else
                can look inside.
              </p>
            </div>
            <dl className="divide-y divide-sidebar-border border-y border-sidebar-border">
              {roles.map(([role, text]) => (
                <div key={role} className="grid gap-x-6 py-4 sm:grid-cols-[6rem_1fr]">
                  <dt className="font-semibold text-sidebar-accent-foreground">{role}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-8">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">See it with real-looking data</h2>
          <p className="mt-3 max-w-xl text-muted-foreground">
            The demo is a made-up shop with 40 products, 3 locations and 6 suppliers. Change anything you like. It goes
            back to the start every day.
          </p>
          <div className="mt-6 sm:w-fit">
            <TryDemoButton className="w-full" />
          </div>
        </section>
      </main>

      <footer className="border-t">
        <p className="mx-auto w-full max-w-6xl px-4 py-6 text-sm text-muted-foreground sm:px-8">
          A personal demo project. All companies and people are made up.
        </p>
      </footer>
    </div>
  );
}

function Step({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col">
      <div className="flex h-14 items-center">
        <div className="w-full max-w-64">{children}</div>
      </div>
      <h3 className="mt-2 font-semibold">{title}</h3>
      <p className="mt-1 text-muted-foreground">{text}</p>
    </li>
  );
}

function Arrow() {
  return (
    <li aria-hidden="true" className="flex md:h-14 md:items-center md:px-4">
      <ArrowDown className="size-5 text-muted-foreground md:-rotate-90" />
    </li>
  );
}
