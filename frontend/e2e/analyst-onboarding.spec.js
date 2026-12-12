import { test, expect } from "./verification-test.js";

test("Experiment filters selectable case cards by authored category", async ({ page }) => {
  const cases = [
    { case_id: "incident", case_version: "1", name: "Incident", dataset_category: "malicious-incident" },
    { case_id: "backup", case_version: "2", name: "Backup", dataset_category: "benign-activity" },
    { case_id: "alert", case_version: "1", name: "Alert", dataset_category: "false-positive-alert" },
    { case_id: "legacy", case_version: "1", name: "Legacy" },
  ];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session")
      return route.fulfill({ json: { user: { username: "analyst", role: "analyst", content_read_only: true } } });
    if (path === "/api/runs/investigation-cases")
      return route.fulfill({ json: cases });
    return route.fulfill({ json: [] });
  });

  for (const [route, width, colorScheme, reducedMotion] of [
    ["/dashboard/single", 1440, "light", "no-preference"],
    ["/dashboard", 390, "dark", "reduce"],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme, reducedMotion });
    await page.goto(route);
    const picker = page.getByRole("combobox", { name: "Case category" });
    const cards = page.getByRole("group", { name: "Cases in selected category" });
    await expect(cards.getByRole("button")).toHaveText(/Incident/);
    await picker.click();
    await expect(page.getByRole("listbox").getByRole("option")).toHaveText(["Malicious", "Benign", "False positives"]);
    await page.getByRole("option", { name: "Benign", exact: true }).click();
    await expect(cards.getByRole("button")).toHaveText(/Backup/);
    await expect(cards.getByRole("button")).toHaveAttribute("aria-pressed", "false");
    await cards.getByRole("button", { name: /Backup/ }).click();
    await expect(cards.getByRole("button", { name: /Backup/ })).toHaveAttribute("aria-pressed", "true");
    await picker.click();
    await page.getByRole("option", { name: "False positives", exact: true }).click();
    await expect(cards.getByRole("button")).toHaveText(/Alert/);
    for (const label of ["Malicious", "Benign", "False positives"]) {
      await picker.press("Enter");
      await page.getByRole("option", { name: label, exact: true }).click();
    }
    await expect(picker).toBeFocused();
    await expect(cards.getByRole("button")).toHaveAttribute("aria-pressed", "false");
    await expect(cards.getByRole("button")).toHaveText(/Alert/);
    await expect(cards).toHaveCSS("animation-name", reducedMotion === "reduce" ? "none" : "litmus-content-in");
    await page.keyboard.press("Tab");
    await expect(cards.getByRole("button")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(cards.getByRole("button")).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.goto("/research-cases");
  const casePicker = page.getByRole("region", { name: "Case picker" });
  await expect(casePicker.getByRole("button")).toHaveCount(4);
  await casePicker.getByRole("searchbox").fill("backup");
  await expect(casePicker.getByRole("button")).toHaveCount(1);
  await casePicker.getByRole("button", { name: /Backup/ }).press("Enter");
  await expect(casePicker.getByRole("button", { name: /Backup/ })).toHaveAttribute("aria-pressed", "true");
});

async function captureAtBothWidths(page, state) {
  for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.locator("html").evaluate((element) => element.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: `.scratch/issue-52/${state}-${width}.png`,
      fullPage: true,
    });
  }
  await page.setViewportSize({ width: 1360, height: 900 });
}

test("the sample can be unavailable without blocking other experiment setup", async ({ page }) => {
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/auth/session")
      return route.fulfill({ json: { user: { username: "analyst", role: "analyst" } } });
    if (path === "/api/runs/investigation-cases")
      return route.fulfill({ json: [{ case_id: "another-case", case_version: "1", name: "Another case" }] });
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard/single");
  await expect(page.getByText(/The sample case is unavailable/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Try a sample investigation" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Run MCP investigation" })).toBeEnabled();
  await page.getByRole("button", { name: "Matched group" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("an analyst starts a clean offline sample explicitly and opens its saved run", async ({
  page,
}) => {
  let signedIn = false;
  let submissions = 0;
  let sampleJob;
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/login") signedIn = true;
    if (path.startsWith("/api/auth/")) {
      return route.fulfill({
        json: {
          user: signedIn ? { username: "analyst", role: "analyst" } : null,
        },
      });
    }
    if (path === "/api/runs/investigation-cases") {
      return route.fulfill({
        json: [
          { case_id: "another-case", case_version: "1", name: "Another case" },
          {
            case_id: "soc-backup-002",
            dataset_category: "benign-activity",
            case_version: "1",
            name: "Scheduled backup",
          },
        ],
      });
    }
    if (path === "/api/investigation-jobs" && request.method() === "POST") {
      submissions++;
      expect(request.postDataJSON()).toMatchObject({
        case_id: "soc-backup-002",
        mode: "clean",
        provider: "scripted",
      });
      if (submissions === 1)
        return route.fulfill({
          status: 400,
          json: { detail: "Sample temporarily unavailable. Try again." },
        });
      sampleJob = { job_id: "sample-job", status: "queued" };
      return route.fulfill({ json: sampleJob });
    }
    if (path === "/api/investigation-jobs")
      return route.fulfill({ json: sampleJob ? [sampleJob] : [] });
    return route.fulfill({ json: [] });
  });
  await page.goto("/login");
  await page.getByLabel("Username").fill("analyst");
  await page.getByLabel("Passcode").fill("synthetic-only");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/activity$/);
  await page.goto("/dashboard/single");
  await expect(
    page.getByRole("button", { name: "Try a sample investigation" }),
  ).toBeEnabled();
  await captureAtBothWidths(page, "experiment");
  await page
    .getByRole("button", { name: "Try a sample investigation" })
    .click();
  await expect(page.getByRole("button", { name: /soc-backup-002/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("combobox", { name: /^Condition/ })).toHaveValue(
    "clean",
  );
  expect(submissions).toBe(0);
  await page
    .getByRole("button", { name: "Run investigation", exact: true })
    .click();
  const notification = page.getByRole("region", { name: "Run notification" });
  await expect(notification.getByRole("alert")).toContainText("Sample temporarily unavailable.");
  await expect(notification.locator(".run-notification-countdown")).toBeVisible();
  await expect(notification).toHaveCount(0, { timeout: 7500 });
  await expect(page.locator("main > .form-error")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /soc-backup-002/ })).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Run investigation", exact: true })
    .click();
  await expect(notification).toContainText("Single run queued");
  sampleJob = { ...sampleJob, status: "completed", run_id: 9 };
  await expect(
    page.getByRole("button", { name: "View saved run" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "View saved run" }),
  ).toBeFocused();
  await expect(notification).toContainText("Single run complete");
  await expect(page.getByRole("status", { name: "Investigation job" })).toHaveCount(0);
  await captureAtBothWidths(page, "completed");
  await page.getByRole("button", { name: "View saved run" }).click();
  await expect(page).toHaveURL(/\/results\/runs\/9$/);
  expect(submissions).toBe(2);
});

test("Settings manages API keys independently of saved configurations", async ({
  page,
}) => {
  let keys = [];
  let revokeRequests = 0;
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/auth/session")
      return route.fulfill({
        json: { user: { username: "analyst", role: "analyst" } },
      });
    if (path === "/api/credentials" && request.method() === "GET")
      return route.fulfill({ json: keys });
    if (path === "/api/credentials" && request.method() === "POST") {
      keys = [
        {
          credential_id: "sample-key",
          provider: "gemini",
          label: "Research key",
          masked: "••••1234",
        },
      ];
      return route.fulfill({ json: keys[0] });
    }
    if (path === "/api/credentials/sample-key" && request.method() === "PUT") {
      expect(request.postDataJSON().secret).toBe("replacement-test-key");
      return route.fulfill({ json: keys[0] });
    }
    if (
      path === "/api/credentials/sample-key" &&
      request.method() === "DELETE"
    ) {
      if (++revokeRequests === 1) return route.fulfill({ status: 503, json: { detail: "Try again." } });
      keys = [];
      return route.fulfill({
        json: { credential_id: "sample-key", revoked: true },
      });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto("/dashboard/single");
  const navigation = page.getByRole("navigation", { name: "Workspace navigation" });
  const settings = navigation.getByRole("button", { name: "Settings", exact: true });
  await settings.focus();
  await settings.press("Enter");
  await expect(page).toHaveURL(/\/settings$/);
  await expect(settings).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "Model provider API keys" })).toBeVisible();
  const gemini = page.getByRole("article", { name: "Google Gemini" });
  const openai = page.getByRole("article", { name: "OpenAI" });
  await expect(gemini.getByText("No keys saved")).toBeVisible();
  await expect(openai.getByText("No keys saved")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Saved configurations" }),
  ).toHaveCount(0);
  await gemini.getByRole("button", { name: "Add key" }).click();
  await expect(gemini.getByLabel("Key label")).toBeFocused();
  await gemini.getByLabel("Key label").fill("Research key");
  await page.getByLabel("API key", { exact: true }).fill("initial-test-key");
  await page.getByRole("button", { name: "Save API key" }).click();
  await expect(page.getByText("API key added.")).toBeVisible();
  await expect(gemini.getByText("Research key")).toBeVisible();
  await expect(gemini.getByText("••••1234", { exact: true })).toBeVisible();
  await expect(openai.getByText("No keys saved")).toBeVisible();
  await captureAtBothWidths(page, "settings");
  await page.getByRole("button", { name: "Replace Research key" }).click();
  await page.getByLabel("New API key").fill("replacement-test-key");
  await page.getByRole("button", { name: "Replace API key" }).click();
  await expect(page.getByText("API key replaced.")).toBeVisible();
  await expect(page.getByText("replacement-test-key")).toHaveCount(0);
  const revoke = page.getByRole("button", { name: "Revoke Research key" });
  await revoke.click();
  const confirmation = page.getByRole("alertdialog", { name: "Revoke Research key?" });
  await expect(confirmation.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(confirmation).toHaveCount(0);
  await expect(revoke).toBeFocused();
  expect(revokeRequests).toBe(0);
  await revoke.click();
  await confirmation.getByRole("button", { name: "Revoke API key" }).click();
  await expect(confirmation.getByRole("alert")).toContainText("Could not revoke the API key");
  await captureAtBothWidths(page, "revoke-confirmation");
  await confirmation.getByRole("button", { name: "Revoke API key" }).click();
  await expect(page.getByText("API key revoked.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Replace Research key" }),
  ).toHaveCount(0);
});
