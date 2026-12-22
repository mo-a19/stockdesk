import { expect, test } from "@playwright/test";

test("a new company adds a product, changes its stock, moves it and imports a file", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Ines Test");
  await page.getByLabel("Company name").fill("End To End Ltd");
  await page.getByLabel("Email").fill(`e2e-${Date.now()}@test.example`);
  await page.getByLabel("Password").fill("only-for-this-test");
  await page.getByRole("button", { name: "Create company" }).click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByText("Start with your products")).toBeVisible();

  // Errors keep what was typed.
  await page.getByRole("link", { name: "Add product" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Blue mug");
  await page.getByLabel("SKU").fill("MUG-1");
  await page.getByLabel("Selling price").fill("abc");
  await page.getByLabel("Usual cost").fill("4.25");
  await page.getByRole("button", { name: "Add product" }).click();
  await expect(page.getByText("Enter an amount, for example 12.50.")).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Blue mug");
  await page.getByLabel("Selling price").fill("12.50");
  await page.getByRole("button", { name: "Add product" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Blue mug" })).toBeVisible();

  // Add ten, then try to remove eleven.
  await page.getByRole("button", { name: "Adjust stock" }).click();
  await page.getByLabel("Quantity", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Save stock change" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("$42.50")).toBeVisible();

  await page.getByRole("button", { name: "Adjust stock" }).click();
  await page.getByText("Remove", { exact: true }).click();
  await page.getByLabel("Quantity", { exact: true }).fill("11");
  await page.getByRole("button", { name: "Save stock change" }).click();
  await expect(page.getByText(/Not enough stock/)).toBeVisible();
  await page.getByLabel("Quantity", { exact: true }).fill("3");
  await page.getByRole("button", { name: "Save stock change" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Add a second location and move four there.
  await page.goto("/locations");
  await page.getByRole("button", { name: "Add location" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Shop");
  await page.getByRole("dialog").getByRole("button", { name: "Add location" }).click();
  await expect(page.getByRole("link", { name: /Shop/ })).toBeVisible();
  await page.goto("/transfers/new");
  await page.getByLabel("To", { exact: true }).selectOption({ label: "Shop" });
  await page.getByLabel("Quantity of Blue mug to move").fill("4");
  await page.getByRole("button", { name: "Transfer stock" }).click();
  await page.waitForURL("**/transfers");
  await expect(page.getByText("4 units, 1 product")).toBeVisible();

  // Import one good row and one bad row.
  await page.goto("/products/import");
  await page.locator('input[type="file"]').setInputFiles({
    name: "list.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("sku,name,price\nCUP-1,Small cup,8\nBAD-1,,nope\n"),
  });
  await expect(page.getByText("1 row ready")).toBeVisible();
  await expect(page.getByText("Name: Enter a name.")).toBeVisible();
  await page.getByRole("button", { name: "Import 1 product" }).click();
  await expect(page.getByText("1 product added, 0 updated")).toBeVisible();

  // Everything is saved, and in the history.
  await page.goto("/history");
  await expect(page.getByText("4 changes")).toBeVisible();
  await page.goto("/products");
  await expect(page.getByRole("link", { name: "Small cup" }).first()).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export" }).click();
  expect((await download).suggestedFilename()).toMatch(/^products-.*\.csv$/);

  // Archiving is blocked while there is stock.
  await page.getByRole("link", { name: "Blue mug" }).first().click();
  await page.getByRole("button", { name: "Archive" }).click();
  await page.getByRole("button", { name: "Archive product" }).click();
  await expect(page.getByText(/still have 7 in stock/)).toBeVisible();
});
