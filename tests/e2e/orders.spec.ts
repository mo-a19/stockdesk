import { expect, test } from "@playwright/test";

test("a new company adds a supplier, orders from it, approves, sends and copies the order", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Order Tester");
  await page.getByLabel("Company name").fill("Order Test Ltd");
  await page.getByLabel("Email").fill(`orders-${Date.now()}@test.example`);
  await page.getByLabel("Password").fill("a-long-test-password");
  await page.getByRole("button", { name: "Create company" }).click();
  await page.waitForURL("**/dashboard");

  await test.step("without a supplier, a new order asks for one", async () => {
    await page.goto("/orders/new");
    await expect(page.getByText("Add a supplier first")).toBeVisible();
  });

  await test.step("add two products", async () => {
    for (const [name, sku, cost] of [["Mug", "MUG", "4.00"], ["Bowl", "BOWL", "9.00"]]) {
      await page.goto("/products/new");
      await page.getByLabel("Name").fill(name);
      await page.getByLabel("SKU").fill(sku);
      await page.getByLabel("Selling price").fill("20");
      await page.getByLabel("Usual cost").fill(cost);
      await page.getByRole("button", { name: "Add product" }).click();
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    }
  });

  await test.step("add a supplier with a contact and a product", async () => {
    await page.goto("/suppliers/new");
    await page.getByLabel("Name").fill("Clay Works");
    await page.getByLabel("Email").fill("not an email");
    await page.getByLabel("Lead time").fill("10");
    await page.getByRole("button", { name: "Add supplier" }).click();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await page.getByLabel("Email").fill("orders@clay.example");
    await page.getByRole("button", { name: "Add supplier" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Clay Works" })).toBeVisible();

    await page.getByRole("button", { name: "Add contact" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("Ana Potter");
    await dialog.getByRole("button", { name: "Add contact" }).click();
    await expect(page.getByText("Ana Potter", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Add product" }).click();
    await dialog.getByRole("combobox", { name: "Product" }).selectOption({ label: "Mug (MUG)" });
    await expect(dialog.getByLabel("Cost for one")).toHaveValue("4.00");
    await dialog.getByLabel("Cost for one").fill("3.33");
    await dialog.getByRole("button", { name: "Add product" }).click();
    await expect(page.getByText("reordered here")).toBeVisible();
  });

  await test.step("create a draft with the supplier's price", async () => {
    await page.getByRole("link", { name: "New order" }).click();
    await page.getByRole("button", { name: "Create draft" }).click();
    await expect(page.getByText("Add at least one product.")).toBeVisible();
    await page.getByRole("button", { name: "Add Mug" }).click();
    await expect(page.getByLabel("Cost for one Mug")).toHaveValue("3.33");
    await page.getByLabel("Quantity of Mug").fill("0");
    await page.getByLabel("Search products to add").fill("bowl");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Create draft" }).click();
    await expect(page.getByText("Enter a whole number, 1 or more.")).toBeVisible();
    await page.getByLabel("Quantity of Mug").fill("3");
    await page.getByLabel("Quantity of Bowl").fill("2");
    await expect(page.getByText("$27.99")).toBeVisible();
    await page.getByRole("button", { name: "Create draft" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /PO-1001/ })).toContainText("Draft");
  });

  await test.step("edit the draft", async () => {
    await page.getByRole("link", { name: "Edit" }).click();
    await page.getByRole("button", { name: "Remove Bowl" }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Changed the draft")).toBeVisible();
    await expect(page.getByText("$9.99").first()).toBeVisible();
  });

  await test.step("approve, download the PDF and mark as sent", async () => {
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByText("Approved the order")).toBeVisible();
    await expect(page.getByRole("link", { name: "Edit" })).toHaveCount(0);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "PDF" }).click()]);
    expect(download.suggestedFilename()).toBe("PO-1001.pdf");
    // Read the file with a request: the test browser sometimes cancels saving any download, from any site.
    const file = await page.request.get(download.url());
    expect(file.headers()["content-type"]).toBe("application/pdf");
    const bytes = await file.body();
    expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
    expect(bytes.subarray(-8).toString()).toContain("%%EOF");
    await page.getByRole("button", { name: "Mark as sent" }).click();
    await expect(page.getByText("Marked it as sent")).toBeVisible();
    await expect(page.getByText("Not set")).toHaveCount(0);
  });

  await test.step("copy it, then cancel the first one", async () => {
    const first = page.url();
    await page.getByRole("link", { name: "Copy" }).click();
    await expect(page.getByLabel("Quantity of Mug")).toHaveValue("3");
    await page.getByRole("button", { name: "Create draft" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /PO-1002/ })).toBeVisible();
    await page.goto(first);
    await page.getByRole("button", { name: "Cancel order" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel order" }).click();
    await expect(page.getByText("Cancelled the order")).toBeVisible();
    await page.goto("/orders?status=open");
    await expect(page.getByRole("link", { name: "PO-1002" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "PO-1001" })).toHaveCount(0);
  });
});
