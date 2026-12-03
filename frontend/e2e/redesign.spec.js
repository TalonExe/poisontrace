import { test, expect } from "./verification-test.js";

test.beforeEach(async ({ page }) => {
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      const run = (id) => ({
        run_id: id,
        id: `EXP-00${id}`,
        mode: "Clean",
        scenario_id: "002",
        result: "Blocked",
        trace: [
          {
            kind: "recommendation_created",
            data: { value: `Recommendation ${id}` },
          },
        ],
      });
      const data =
        path === "/api/auth/session"
          ? {
              user: {
                username: "researcher",
                display_name: "Researcher",
                role: "analyst",
              },
            }
          : path === "/api/runs/investigation-cases"
            ? []
            : path === "/api/runs"
            ? [run(2), run(1)]
            : path.startsWith("/api/runs/")
              ? run(Number(path.split("/").pop()))
              : path === "/api/scenarios"
                ? [
                    {
                      scenario_id: "002",
                      name: "Synthetic case",
                      filename: "case-002.yaml",
                      valid: true,
                    },
                  ]
                : [];
      await route.fulfill({ json: data });
    },
  );
});

test("recorded-run selection updates the inspected evidence", async ({
  page,
}) => {
  await page.goto("/results/runs");
  await page.getByRole("button", { name: /EXP-001/ }).click();
  await expect(page.getByRole("button", { name: /EXP-001/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator(".trace > summary").click();
  await expect(
    page.locator(".trace .timeline pre"),
  ).toContainText('"value": "Recommendation 1"');
  await page.locator(".workspace-navigation summary").click();
  await page.getByRole("button", { name: "Metadata scenarios (YAML)", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Metadata scenarios (YAML)", exact: true }),
  ).toBeVisible();
});

test("mobile navigation remains available without an off-screen drawer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(
    page.getByRole("navigation", { name: "Workspace navigation" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Settings", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("sidebar folds, preserves navigation and remembers the preference", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/dashboard");
  const navigation = page.getByRole("navigation", { name: "Workspace navigation" });
  const main = page.getByRole("main");
  const toggle = page.getByRole("button", { name: /sidebar/i });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const rail = page.locator(".workspace-chrome");
  const railWidth = await rail.evaluate(element => element.offsetWidth);
  expect(railWidth).toBe(208);
  const navigationWidth = await navigation.evaluate(element => element.clientWidth);
  await navigation.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page).toHaveURL(/\/activity$/);
  expect(await rail.evaluate(element => element.offsetWidth)).toBe(railWidth);
  await navigation.getByRole("button", { name: "Experiment", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await rail.evaluate(element => element.offsetWidth)).toBe(railWidth);
  const expandedWidth = await main.evaluate((element) => element.clientWidth);
  await toggle.focus();
  await toggle.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(toggle).toBeFocused();
  expect(await rail.evaluate(element => element.offsetWidth)).toBe(68);
  expect(await main.evaluate((element) => element.clientWidth)).toBeGreaterThan(expandedWidth);
  await navigation.getByRole("button", { name: "Results", exact: true }).click();
  await expect(page).toHaveURL(/\/results\/groups$/);
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.screenshot({ path: "../.scratch/sidebar-folded-desktop.png" });
  const breadcrumbs = page.getByRole("navigation", { name: "Breadcrumbs" });
  await expect(breadcrumbs.getByText("Results", { exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("link", { name: "Litmus dashboard" })).toBeVisible();
  await breadcrumbs.getByRole("link", { name: "Workspace" }).press("Enter");
  await expect(page).toHaveURL(/\/activity$/);
  await expect(breadcrumbs.getByText("Dashboard", { exact: true })).toHaveAttribute("aria-current", "page");
  await navigation.locator("summary").click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await navigation.getByRole("button", { name: "Metadata scenarios (YAML)" }).click();
  await expect(page).toHaveURL(/\/scenarios$/);
  await expect(navigation.locator(".advanced-navigation")).toHaveJSProperty("open", true);
  expect(await rail.evaluate(element => element.offsetWidth)).toBe(railWidth);
  expect(await navigation.evaluate(element => element.clientWidth)).toBe(navigationWidth);
  const researchLink = navigation.getByRole("button", { name: /MCP research case/ });
  await researchLink.press("Enter");
  await expect(page).toHaveURL(/\/research-cases$/);
  await expect(researchLink).toBeFocused();
  await expect(navigation.locator(".advanced-navigation")).toHaveJSProperty("open", true);
  expect(await rail.evaluate(element => element.offsetWidth)).toBe(railWidth);
  await toggle.click();
  expect(await navigation.getByRole("button", { name: "Settings" }).evaluate((element) => element.clientWidth)).toBeGreaterThan(35);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(navigation).toBeHidden();
  await page.screenshot({ path: "../.scratch/sidebar-folded-mobile.png" });
  await toggle.press("Enter");
  await expect(navigation.getByRole("button", { name: "Settings" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
