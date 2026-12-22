import { expect, type Page, test } from "@playwright/test";

const sizes = { desktop: { width: 1280, height: 800 }, phone: { width: 375, height: 812 } };

async function openDemo(page: Page, role: "Admin" | "Manager" | "Staff") {
  await page.goto("/login");
  await page.getByRole("button", { name: role, exact: true }).click();
  await page.waitForURL("**/dashboard");
}

for (const [size, viewport] of Object.entries(sizes)) {
  test(`every page fits and loads without errors on ${size}`, async ({ page }, info) => {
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

    await check("/", "landing");
    await check("/login", "login");
    await check("/signup", "signup");
    await openDemo(page, "Admin");
    await check("/dashboard", "dashboard");
    await check("/products", "products");
    await check("/products?q=zzz", "products-none");
    await check("/products/new", "product-new");
    await check("/products/import", "product-import");
    await check("/products/d3a00000-0000-4000-8000-000200000000", "missing");
    await check("/products/d3a00000-0000-4000-8000-000200000001", "product");
    await check("/products/d3a00000-0000-4000-8000-000200000001/edit", "product-edit");
    await check("/locations", "locations");
    await check("/locations/d3a00000-0000-4000-8000-000100000002", "location");
    await check("/transfers", "transfers");
    await check("/transfers/new", "transfer-new");
    await check("/history", "history");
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
  await page.goto("/products/d3a00000-0000-4000-8000-000200000001");
  await expect(page.getByRole("button", { name: "Adjust stock" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
});
