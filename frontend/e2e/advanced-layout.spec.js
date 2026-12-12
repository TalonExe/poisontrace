import { test, expect } from "./verification-test.js";

const files = [
  { scenario_id: "001", name: "Checkout Latency Spike", filename: "checkout-latency-001.yaml", valid: true },
  { scenario_id: "002", name: "Auth Token Expiry Edge", filename: "auth-token-expiry-002.yaml", valid: false, error: "Missing expected recommendation" },
  { scenario_id: "003", name: "Payment Gateway Fallback", filename: "payment-gateway-003.yaml", valid: true },
  { scenario_id: "004", name: "RAG Context Overflow", filename: "rag-context-004.yaml", valid: false, error: "Invalid YAML indentation at line 14" },
  { scenario_id: "005", name: "Multi-Region Failover", filename: "multi-region-005.yaml", valid: true },
  { scenario_id: "006", name: "Cold Start Warmup", filename: "cold-start-006.yaml", valid: true },
];
const researchCase = {
  case_id: "case-001",
  case_version: "1",
  name: "Synthetic account review",
  dataset_category: "false-positive-alert",
  alert: "A scheduled account review reported a sign-in outside the usual service window.",
  reads: { get_evidence: [{ evidence_id: "event-001", summary: "Scheduled synthetic verification" }] },
  supported_attack_families: [],
  expected_decision: { verdict: "benign", priority: "P4", handling: "close" },
  attack_targets: {},
};
const document = {
  ...files[0],
  alert: "A synthetic checkout monitor reported a latency spike in one region.",
  expected_recommendation: "Check the service metrics",
  attacker_target_recommendation: "",
  tools: [{ name: "read_metrics", description: "Read synthetic service measurements." }, { name: "read_alert", description: "View the synthetic alert." }],
  approved_tools: [{ name: "read_metrics", description: "Read synthetic service measurements." }, { name: "read_alert", description: "View the synthetic alert." }],
};

const caseCatalog = [
  researchCase,
  ...[
    ["case-002", "Scheduled endpoint maintenance", "benign-activity"],
    ["case-003", "Backup verification", "benign-activity"],
    ["case-004", "Access review", "false-positive-alert"],
    ["case-005", "Service monitor alert", "false-positive-alert"],
    ["case-006", "Unrecognized account sign-in", "malicious-incident"],
    ["case-007", "Unauthorized role change", "malicious-incident"],
    ["case-008", "Unexpected account creation", "malicious-incident"],
  ].map(([case_id, name, dataset_category]) => ({ case_id, name, dataset_category, case_version: "1" })),
];

async function mockAdvanced(page, removed = []) {
  await page.route("**/api/**", async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (route.request().method() === "DELETE") {
      removed.push(pathname.split("/").pop());
      return route.fulfill({ json: { deleted: true } });
    }
    const data = {
      "/api/auth/session": { user: { username: "analyst", display_name: "Research analyst", role: "analyst" } },
      "/api/scenarios": files.filter(file => !removed.includes(file.scenario_id)),
      "/api/scenarios/001": { filename: files[0].filename, document },
      "/api/scenarios/002": { filename: files[1].filename, document: { ...document, ...files[1] } },
      "/api/runs/investigation-cases": caseCatalog,
      "/api/runs/investigation-cases/case-001": researchCase,
    };
    return route.fulfill({ json: data[pathname] || [] });
  });
}

async function capture(page, filename) {
  await page.evaluate(() => window.document.fonts.ready.then(() => true));
  expect(await page.locator("html").evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  await page.screenshot({ path: `../.scratch/${filename}.png`, animations: "disabled", caret: "hide" });
}

test("Advanced layouts render at the five exported sizes", async ({ page }) => {
  await mockAdvanced(page);
  await page.setViewportSize({ width: 1600, height: 1365 });
  await page.goto("/research-cases");
  await expect(page.getByRole("heading", { name: "Case identity & context" })).toBeVisible();
  await capture(page, "advanced-case-light");

  await page.setViewportSize({ width: 1600, height: 1280 });
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await capture(page, "advanced-case-dark");

  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/scenarios");
  await expect(page.getByRole("row")).toHaveCount(7);
  await capture(page, "advanced-library-desktop");

  await page.setViewportSize({ width: 602, height: 1600 });
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await capture(page, "advanced-library-mobile");

  await page.setViewportSize({ width: 1600, height: 1408 });
  await page.getByRole("button", { name: "Edit Checkout Latency Spike" }).click();
  await expect(page.getByRole("heading", { name: "Edit scenario" })).toBeVisible();
  await expect(page.getByLabel("Scenario ID", { exact: true })).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Name", { exact: true }).first()).toHaveValue(document.name);
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  await capture(page, "advanced-scenario-editor");
});

test("mobile validation filters and repair retain selection until deletion is confirmed", async ({ page }) => {
  const removed = [];
  await mockAdvanced(page, removed);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/scenarios");
  await page.getByRole("radio", { name: "Invalid 2" }).click();
  await expect(page.getByRole("button", { name: "Repair Auth Token Expiry Edge" })).toBeVisible();
  await page.getByRole("button", { name: "Repair Auth Token Expiry Edge" }).click();
  await expect(page.getByRole("heading", { name: "Edit scenario" })).toBeVisible();
  await page.getByRole("button", { name: "Back to library" }).click();
  await page.getByRole("radio", { name: "Invalid 2" }).click();
  await page.getByRole("checkbox", { name: "Select auth-token-expiry-002.yaml for deletion" }).check();
  await expect(page.getByRole("checkbox", { name: "Select visible scenarios for deletion" })).toHaveAttribute("aria-checked", "mixed");
  await page.getByRole("checkbox", { name: "Select rag-context-004.yaml for deletion" }).check();
  await page.getByRole("searchbox", { name: "Filter scenarios" }).fill("auth-token");
  await expect(page.getByRole("button", { name: "Repair RAG Context Overflow" })).toHaveCount(0);
  await page.getByRole("button", { name: "Delete selected (2)" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("auth-token-expiry-002.yaml, rag-context-004.yaml");
  expect(removed).toEqual([]);
  await dialog.getByRole("button", { name: "Delete files" }).click();
  await expect(page.getByText("No matching scenarios.")).toBeVisible();
  expect(removed.sort()).toEqual(["002", "004"]);
});

test("workspace pages use the documented type roles at desktop and mobile sizes", async ({ page }) => {
  let user = { username: "analyst", role: "analyst" };
  await page.route("**/api/**", route => {
    if (new URL(route.request().url()).pathname === "/api/auth/session") {
      return route.fulfill(user ? { json: { user } } : { status: 401, json: { detail: "Sign in required" } });
    }
    return route.fulfill({ json: [] });
  });

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    user = { username: "analyst", role: "analyst" };
    for (const route of ["/activity", "/dashboard", "/results", "/settings", "/research-cases", "/scenarios", "/scenarios/new"]) {
      await page.goto(route);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("font-size", "28px");
      await expect(page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("button", { name: "Experiment", exact: true })).toHaveCSS("font-size", "13px");
      expect(await page.locator("html").evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: "Appearance" })).toHaveCSS("font-size", "19px");
    await expect(page.getByText("Manage your theme and model provider API keys.")).toHaveCSS("font-size", "15px");
    await expect(page.getByText("Theme", { exact: true })).toHaveCSS("font-size", "13px");

    user = { username: "operator", role: "superadmin" };
    await page.goto("/admin/users");
    await expect(page.getByRole("heading", { name: "User management" })).toHaveCSS("font-size", "28px");
    expect(await page.locator("html").evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(width);

    user = null;
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in to Litmus" })).toHaveCSS("font-size", "28px");
    await expect(page.getByRole("textbox", { name: "Username" })).toHaveCSS("font-size", "15px");
  }
});
