import { expect, test } from "@playwright/test";

test("log in, order what is low, receive a part and the rest, then check stock, cost and history", async ({ page }) => {
  const email = `receiving-${Date.now()}@test.example`;
  const password = "a-long-test-password";
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Delivery Tester");
  await page.getByLabel("Company name").fill("Delivery Test Ltd");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create company" }).click();
  await page.waitForURL("**/dashboard");

  await test.step("log in from a clean browser", async () => {
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await page.waitForURL("**/dashboard");
  });

  const products: Record<string, string> = {};
  await test.step("add two products and a supplier that sells them", async () => {
    for (const [name, cost] of [["Mug", "3.00"], ["Bowl", "10.00"]]) {
      await page.goto("/products/new");
      await page.getByLabel("Name").fill(name);
      await page.getByLabel("SKU").fill(name.toUpperCase());
      await page.getByLabel("Selling price").fill("20");
      await page.getByLabel("Usual cost").fill(cost);
      await page.getByRole("button", { name: "Add product" }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
      products[name] = page.url();
    }
    await page.goto("/suppliers/new");
    await page.getByLabel("Name").fill("Clay Works");
    await page.getByRole("button", { name: "Add supplier" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Clay Works" })).toBeVisible();
    for (const name of ["Mug", "Bowl"]) {
      await page.getByRole("button", { name: "Add product" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("combobox", { name: "Product" }).selectOption({ label: `${name} (${name.toUpperCase()})` });
      await dialog.getByRole("button", { name: "Add product" }).click();
      await expect(dialog).toHaveCount(0);
    }
  });

  await test.step("turn the low-stock alert into a draft", async () => {
    await page.goto("/low-stock");
    await page.getByRole("button", { name: "Create 1 draft order" }).click();
    await page.waitForURL("**/orders?status=draft");
    await page.goto("/low-stock");
    await expect(page.getByText("Already on order")).toBeVisible();
    await page.goto("/orders");
    await page.getByRole("link", { name: "PO-1001" }).first().click();
    await page.getByRole("link", { name: "Edit" }).click();
    await page.getByLabel("Quantity of Mug").fill("10");
    await page.getByLabel("Quantity of Bowl").fill("1");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Changed the draft")).toBeVisible();
  });

  await test.step("approve and send", async () => {
    await expect(page.getByRole("link", { name: "Receive" })).toHaveCount(0);
    await page.getByRole("button", { name: "Approve" }).click();
    await page.getByRole("button", { name: "Mark as sent" }).click();
    await expect(page.getByText("Marked it as sent")).toBeVisible();
  });

  await test.step("receive a part, with shipping and duty", async () => {
    await page.getByRole("link", { name: "Receive" }).click();
    const mug = page.getByLabel("Quantity of Mug that arrived");
    await mug.fill("11");
    await page.getByRole("button", { name: "Add to stock" }).click();
    await expect(page.getByText("Only 10 left to receive.")).toBeVisible();
    await mug.fill("5");
    await page.getByLabel("Quantity of Bowl that arrived").fill("1");
    await page.getByLabel("Shipping").fill("5.00");
    await page.getByLabel("Duty").fill("2.50");
    // Goods 15.00 and 10.00, so 60% and 40% of the 7.50.
    await expect(page.getByText("$32.50")).toBeVisible();
    await page.getByRole("button", { name: "Add to stock" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /PO-1001/ })).toContainText("Partly received");
    await expect(page.getByText("$19.50")).toBeVisible();
  });

  await test.step("receive the rest", async () => {
    await page.getByRole("link", { name: "Receive" }).click();
    await expect(page.getByLabel("Quantity of Bowl that arrived")).toHaveCount(0);
    await page.getByRole("button", { name: "Everything" }).click();
    await page.getByRole("button", { name: "Add to stock" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /PO-1001/ })).toContainText("Received");
    await expect(page.getByText("Received everything")).toBeVisible();
    await expect(page.getByRole("link", { name: "Receive" })).toHaveCount(0);
  });

  await test.step("stock, true cost and history are right", async () => {
    // 19.50 for the first 5 and 15.00 for the rest: 34.50 for 10 mugs.
    await page.goto(products.Mug);
    await expect(page.getByText("$34.50")).toBeVisible();
    await expect(page.getByText("$3.45")).toBeVisible();
    await page.goto(products.Bowl);
    await expect(page.getByText("$13.00").first()).toBeVisible();
    await page.goto("/history");
    await expect(page.getByText("3 changes")).toBeVisible();
    await expect(page.getByRole("row", { name: /Mug.*Delivery.*PO-1001.*5.*\+5.*10.*Delivery Tester/ })).toBeVisible();
    await expect(page.getByRole("row", { name: /Mug.*Delivery.*PO-1001.*0.*\+5.*5.*Delivery Tester/ })).toBeVisible();
  });
});
