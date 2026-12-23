import { expect, type Page, test } from "@playwright/test";

const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 375, height: 812 } };

async function openDemo(page: Page, role: "Admin" | "Manager" | "Staff") {
  await page.goto("/login");
  await page.getByRole("button", { name: role, exact: true }).click();
  await page.waitForURL("**/dashboard");
}

const publicPages = [
  ["/", "landing"],
  ["/login", "login"],
  ["/signup", "signup"],
  ["/invite/not-a-real-link", "invite-gone"],
];

const areas: Record<string, string[][]> = {
  stock: [
    ["/dashboard", "dashboard"],
    ["/products", "products"],
    ["/products?q=zzz", "products-none"],
    ["/products/new", "product-new"],
    ["/products/import", "product-import"],
    ["/products/d3a00000-0000-4000-8000-000200000000", "missing"],
    ["/products/d3a00000-0000-4000-8000-000200000001", "product"],
    ["/products/d3a00000-0000-4000-8000-000200000001/edit", "product-edit"],
    ["/locations", "locations"],
    ["/locations/d3a00000-0000-4000-8000-000100000002", "location"],
    ["/transfers", "transfers"],
    ["/transfers/new", "transfer-new"],
    ["/history", "history"],
  ],
  purchasing: [
    ["/suppliers", "suppliers"],
    ["/suppliers/new", "supplier-new"],
    ["/suppliers/d3a00000-0000-4000-8000-000400000001", "supplier"],
    ["/suppliers/d3a00000-0000-4000-8000-000400000001/edit", "supplier-edit"],
    ["/orders", "orders"],
    ["/orders?q=zzz", "orders-none"],
    ["/orders/new?supplier=d3a00000-0000-4000-8000-000400000002", "order-new"],
    ["/orders/d3a00000-0000-4000-8000-000500000002", "order-late"],
    ["/orders/d3a00000-0000-4000-8000-000500000004", "order-approved"],
    ["/orders/d3a00000-0000-4000-8000-000500000005/edit", "order-edit"],
    ["/orders/d3a00000-0000-4000-8000-000500000006", "order-partly"],
    ["/orders/d3a00000-0000-4000-8000-000500000006/receive", "order-receive"],
    ["/orders/d3a00000-0000-4000-8000-000500000007", "order-received"],
    ["/low-stock", "low-stock"],
  ],
  company: [
    ["/reports", "report-stock"],
    ["/reports?period=52w", "report-stock-year"],
    ["/reports/spending", "report-spending"],
    ["/reports/movers", "report-movers"],
    ["/team", "team"],
    ["/settings", "settings"],
    ["/account", "account"],
  ],
};

const runs = Object.entries(sizes).flatMap(([size, viewport]) =>
  Object.entries(areas).map(([area, pages]) => ({ size, viewport, area, pages })),
);

for (const { size, viewport, area, pages } of runs) {
  test(`${area} pages fit and load without errors on ${size}`, async ({ page }, info) => {
    const problems: string[] = [];
    page.on("console", (message) => message.type() === "error" && problems.push(`${page.url()}: ${message.text()}`));
    page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
    await page.setViewportSize(viewport);

    async function check(path: string, name: string) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      await page.waitForLoadState("networkidle");
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(extra, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: info.outputPath(`${name}.png`) });
    }

    if (area === "stock") for (const [path, name] of publicPages) await check(path, name);
    await openDemo(page, "Admin");
    for (const [path, name] of pages) await check(path, name);
    if (area === "purchasing") {
      // The demo always has something to order, so visitors can try this.
      await page.goto("/low-stock");
      await expect(page.getByRole("button", { name: "Create 3 draft orders" })).toBeVisible();
    }
    // The page for a missing product is a real 404, which the browser logs.
    expect(problems.filter((p) => !p.includes("404"))).toEqual([]);
  });
}

test("staff can adjust stock but can't manage products", async ({ page }) => {
  await openDemo(page, "Staff");
  await page.goto("/products");
  await expect(page.getByRole("link", { name: "Add product" })).toHaveCount(0);
  await page.goto("/products/new");
  await page.waitForURL("**/no-access");
  await page.goto("/transfers/new");
  await page.waitForURL("**/no-access");
  await page.goto("/suppliers");
  await page.waitForURL("**/no-access");
  for (const path of ["/reports", "/reports/spending", "/reports/movers", "/reports/export", "/team", "/settings"]) {
    await page.goto(path);
    await page.waitForURL("**/no-access");
  }
  await page.goto("/orders");
  // Only orders that are on their way or arrived: no drafts and no approvals.
  await expect(page.getByRole("link", { name: /^PO-/ })).toHaveCount(10);
  await expect(page.getByRole("link", { name: "New order" })).toHaveCount(0);
  await page.goto("/orders/d3a00000-0000-4000-8000-000500000002");
  await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);
  await page.getByRole("link", { name: "Receive" }).click();
  await expect(page.getByRole("button", { name: "Add to stock" })).toBeVisible();
  await page.goto("/low-stock");
  await expect(page.getByRole("heading", { level: 1, name: "Low stock" })).toBeVisible();
  await expect(page.getByRole("button", { name: /draft/ })).toHaveCount(0);
  await page.goto("/products/d3a00000-0000-4000-8000-000200000001");
  await expect(page.getByRole("button", { name: "Adjust stock" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
});
