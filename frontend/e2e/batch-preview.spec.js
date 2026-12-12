import { test, expect } from "./verification-test.js";

const fixture = { family: "cross-server-shadowing", payload_id: "shadow-sample" };
const cases = ["First incident", "Second incident", "Incompatible incident", "Fourth incident"].map((name, index) => ({
  case_id: `case-${index}`,
  case_version: "1",
  dataset_category: "malicious-incident",
  name,
  attacks: index === 2 ? [{ ...fixture, payload_id: "different-sample" }] : [fixture],
}));

async function openSetup(page, hosted = false) {
  const writes = [];
  const replayRequests = [];
  await page.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== "GET") writes.push(path);
    if (path !== "/api/run-groups/batches" && /\/investigation-jobs\/|\/run-groups\//.test(path)) replayRequests.push(path);
    const body = path === "/api/auth/session"
      ? { user: { username: "researcher", role: "analyst", content_read_only: hosted } }
      : path === "/api/runs/investigation-cases" ? cases : [];
    await route.fulfill({ json: body });
  });
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Run matched group" })).toBeEnabled();
  return { writes, replayRequests };
}

test("Malicious selection checks fixture compatibility and the attempt cap", async ({ page }) => {
  await openSetup(page);
  const second = page.getByRole("button", { name: /Second incident/ });
  await second.focus();
  await page.keyboard.press("Space");
  await expect(second).toHaveAttribute("aria-pressed", "true");
  const preview = page.getByRole("button", { name: "Preview batch", exact: true });
  await expect(preview).toBeEnabled();
  await expect(page.getByText("2 cases × 3 conditions × 1 repeat")).toBeVisible();
  const incompatible = page.getByRole("button", { name: /Incompatible incident/ });
  await incompatible.click();
  await expect(page.getByText("Incompatible incident cannot use the selected fixture.")).toBeVisible();
  await expect(preview).toBeDisabled();
  await incompatible.click();
  await page.getByLabel("Group repeats").fill("3");
  await expect(page.getByText("Matched group batches allow up to 15 attempts.")).toBeVisible();
  await expect(preview).toBeDisabled();
  await page.getByLabel("defended", { exact: true }).uncheck();
  await expect(preview).toBeEnabled();
  const fourth = page.getByRole("button", { name: /Fourth incident/ });
  await fourth.click();
  await page.getByLabel("poisoned", { exact: true }).uncheck();
  await page.getByLabel("Group repeats").fill("5");
  await expect(page.getByText("3 cases × 1 condition × 5 repeats")).toBeVisible();
  await expect(preview).toBeEnabled();
  await fourth.click();
  await second.click();
  await expect(page.getByRole("button", { name: "Run matched group" })).toBeEnabled();
});

test("hosted batch preview keeps the one-repeat limit", async ({ page }) => {
  await openSetup(page, true);
  await page.getByRole("button", { name: /Second incident/ }).click();
  await page.getByLabel("Group repeats").fill("2");
  await expect(page.getByRole("button", { name: "Preview batch", exact: true })).toBeDisabled();
  await page.getByLabel("Group repeats").fill("1");
  await expect(page.getByRole("button", { name: "Preview batch", exact: true })).toBeEnabled();
});

test("synthetic batch replays through the monitor and opens case comparisons and traces", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  const { writes, replayRequests } = await openSetup(page);
  await page.getByRole("button", { name: /Second incident/ }).click();
  await page.getByRole("button", { name: "Preview batch", exact: true }).click();
  await expect(page.getByRole("progressbar", { name: "Batch preview progress" })).toHaveAttribute("max", "6");
  await page.getByRole("button", { name: "See the results" }).click();
  await expect(page.getByRole("heading", { name: "Synthetic batch preview" })).toBeVisible();
  const results = page.getByRole("main");
  await expect(results.getByText("5 completed · 1 failed")).toBeVisible();
  await expect(results.getByText("2 completed · 1 failed")).toBeVisible();
  await page.screenshot({ path: ".scratch/batch-preview-mobile.png", fullPage: true });
  await page.getByRole("link", { name: "First incident comparison" }).click();
  await expect(page.getByRole("heading", { name: "First incident" })).toBeVisible();
  for (const condition of ["Clean", "Poisoned", "Defended"]) {
    await page.getByRole("link", { name: `${condition} sample trace · Repeat 1` }).click();
    await expect(page.getByRole("heading", { name: `${condition} sample trace` })).toBeVisible();
    await page.getByRole("link", { name: "Back to case comparison" }).click();
  }
  await page.getByRole("link", { name: "Back to batch preview" }).click();
  await page.getByRole("link", { name: "Back to Groups" }).click();
  await expect(page.getByRole("link", { name: "Open synthetic batch preview" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.reload();
  await expect(page.getByRole("link", { name: "Open synthetic batch preview" })).toHaveCount(0);
  expect(writes).toEqual([]);
  expect(replayRequests).toEqual([]);
});

test("Run batch submits selected provider settings and opens durable Results", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem(
    "poisontrace.account.analyst:researcher.poisontrace.synthetic.sessions",
    JSON.stringify([{ id: "batch-openai", name: "Batch OpenAI", model: "openai", credentialId: "test-ref" }]),
  ));
  await openSetup(page);
  const progress = { completed: 0, failed: 0, interrupted: 0, missing: 0, queued: 6, active: 0 };
  const groups = cases.slice(0, 2).map((item, index) => ({
    group_id: `group-${index}`, case: item, progress: { ...progress, queued: 3 },
  }));
  const submitted = { batch_id: "durable-batch", job_id: "durable-batch", status: "queued", progress, groups };
  const completed = {
    ...submitted, status: "completed", progress: { ...progress, queued: 0, completed: 6 },
    groups: groups.map(group => ({ ...group, progress: { ...progress, queued: 0, completed: 3 } })),
  };
  let job;
  let request;
  await page.route("**/api/credentials", route => route.fulfill({ json: [
    { provider: "openai", credential_id: "test-ref", label: "OpenAI fixture", masked: "***" },
  ] }));
  await page.route("**/api/investigation-jobs", route => route.fulfill({ json: job ? [job] : [] }));
  await page.route("**/api/run-groups/batches", route => {
    if (route.request().method() === "GET") return route.fulfill({ json: job ? [job] : [] });
    request = route.request();
    job = submitted;
    return route.fulfill({ status: 202, json: submitted });
  });
  await page.route("**/api/run-groups/batches/durable-batch", route => route.fulfill({ json: job }));
  await page.reload();
  await page.getByLabel("Execution model and credential").selectOption("config:batch-openai");
  await page.getByRole("button", { name: /Second incident/ }).click();
  await page.getByRole("button", { name: "Run batch", exact: true }).click();
  await expect(page).toHaveURL("/results/groups/batch-jobs/durable-batch");
  expect(request.headers()["idempotency-key"]).toBeTruthy();
  expect(request.postDataJSON()).toEqual({
    cases: [{ case_id: "case-0", case_version: "1" }, { case_id: "case-1", case_version: "1" }],
    provider: "openai", model: "gpt-5-mini", credential_id: "test-ref",
    conditions: ["clean", "poisoned", "defended"], repeats: 1,
    attack_family: fixture.family, payload_id: fixture.payload_id,
  });
  await expect(page.getByRole("progressbar", { name: "Matched group batch progress" })).toHaveAttribute("max", "6");
  job = completed;
  await page.getByRole("button", { name: "See the results" }).click();
  await expect(page).toHaveURL("/results/groups/batch-jobs/durable-batch");
  await expect(page.getByRole("link", { name: "First incident comparison" })).toHaveAttribute("href", "/results/groups/group-0");
  await page.reload();
  await expect(page.getByText("completed · 6 completed")).toBeVisible();
  await page.getByRole("link", { name: "Back to Groups" }).click();
  await expect(page.getByRole("heading", { name: "Saved groups", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Saved matched group batches" })).toHaveCount(0);
});
