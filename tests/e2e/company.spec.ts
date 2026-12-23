import { expect, test } from "@playwright/test";

const password = "a-long-test-password";

test("an admin sets up the company, invites a teammate, changes their role, removes them and deletes the company", async ({
  page,
  browser,
}) => {
  await page.goto("/signup");
  await page.getByLabel("Your name").fill("Ada Admin");
  await page.getByLabel("Company name").fill("Invite Test Ltd");
  await page.getByLabel("Email").fill(`admin-${Date.now()}@test.example`);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create company" }).click();
  await page.waitForURL("**/dashboard");

  await test.step("change company details and currency", async () => {
    await page.goto("/settings");
    await page.getByLabel("Company name").fill("Invite Test Oy");
    await page.getByLabel("Currency").selectOption("EUR");
    await page.getByLabel("Address").fill("1 Test Street");
    await page.getByRole("button", { name: "Save company" }).click();
    await expect(page.getByText("Company saved")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Company name")).toHaveValue("Invite Test Oy");
    await expect(page.getByLabel("Currency")).toHaveValue("EUR");
  });

  let link = "";
  await test.step("create an invite link", async () => {
    await page.goto("/team");
    await page.getByLabel("Who is it for?").fill("Sam");
    await page.getByRole("button", { name: "Create invite link" }).click();
    link = await page.getByLabel("Invite link").inputValue();
    expect(link).toContain("/invite/");
    await page.reload();
    await expect(page.getByText("Sam", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Invite link")).toHaveCount(0);
  });

  const guest = await (await browser.newContext()).newPage();
  await test.step("the teammate joins as staff, and the link works only once", async () => {
    await guest.goto(link);
    await expect(guest.getByRole("heading", { level: 1, name: "Join Invite Test Oy" })).toBeVisible();
    await guest.getByLabel("Your name").fill("Sam Staff");
    await guest.getByLabel("Email").fill(`staff-${Date.now()}@test.example`);
    await guest.getByLabel("Password").fill(password);
    await guest.getByRole("button", { name: "Join company" }).click();
    await guest.waitForURL("**/dashboard");
    await guest.goto("/team");
    await guest.waitForURL("**/no-access");
    await guest.goto(link);
    await expect(guest.getByRole("heading", { level: 1, name: /doesn't work any more/ })).toBeVisible();
  });

  await test.step("the teammate changes their password", async () => {
    await guest.goto("/account");
    await guest.getByLabel("Current password").fill("wrong-password-123");
    await guest.getByLabel("New password").fill("another-long-password");
    await guest.getByRole("button", { name: "Change password" }).click();
    await expect(guest.getByText("That isn't your current password.")).toBeVisible();
    await guest.getByLabel("Current password").fill(password);
    await guest.getByRole("button", { name: "Change password" }).click();
    await expect(guest.getByText(/Password changed/)).toBeVisible();
  });

  await test.step("make them a manager, then remove them", async () => {
    await page.reload();
    await page.getByLabel("Role of Sam Staff").selectOption("manager");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Sam Staff is now manager")).toBeVisible();
    await guest.goto("/suppliers");
    await expect(guest.getByRole("heading", { level: 1, name: "Suppliers" })).toBeVisible();
    await page.getByRole("button", { name: "Remove Sam Staff" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText("Sam Staff was removed")).toBeVisible();
    await guest.goto("/dashboard");
    await guest.waitForURL("**/setup");
  });

  await test.step("delete the company", async () => {
    await page.goto("/settings");
    await page.getByLabel(/to confirm/).fill("something else");
    await page.getByRole("button", { name: "Delete company" }).click();
    await expect(page.getByText('Type "Invite Test Oy" to confirm.')).toBeVisible();
    await page.getByLabel(/to confirm/).fill("Invite Test Oy");
    await page.getByRole("button", { name: "Delete company" }).click();
    await page.waitForURL("**/setup");
  });
});

test("demo limits, report files and the protected daily reset", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).first().click();
  await page.waitForURL("**/dashboard");
  await page.goto("/team");
  await expect(page.getByText(/switched off in the demo/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Create invite link|Remove/ })).toHaveCount(0);
  await page.goto("/settings");
  await expect(page.getByRole("button", { name: "Delete company" })).toHaveCount(0);
  await page.goto("/account");
  await expect(page.getByLabel("New password")).toHaveCount(0);

  for (const [report, column] of [["stock", "stock_value"], ["spending", "duty"], ["movers", "units_out"]]) {
    const file = await page.request.get(`/reports/export?report=${report}&period=52w`);
    expect(file.headers()["content-type"]).toContain("text/csv");
    const text = await file.text();
    expect(text).toContain(column);
    expect(text.split("\r\n").length).toBeGreaterThan(5);
  }
  await page.goto("/reports/spending");
  await page.getByLabel("Period").selectOption("4w");
  await page.waitForURL("**/reports/spending?period=4w");
  await expect(page.getByRole("img", { name: "Received per week" }).or(page.locator("svg.recharts-surface")).first()).toBeVisible();

  const reset = "/api/cron/reset-demo";
  expect((await request.get(reset)).status()).toBe(401);
  expect((await request.get(reset, { headers: { authorization: "Bearer wrong" } })).status()).toBe(401);
  expect((await request.get(reset, { headers: { authorization: "Bearer e2e-secret" } })).status()).toBe(200);
  await page.goto("/orders");
  await expect(page.getByText("13 orders")).toBeVisible();
});
