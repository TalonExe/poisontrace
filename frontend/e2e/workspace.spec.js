import { test, expect } from "./verification-test.js";

test.beforeEach(async ({ page }) => {
  let authenticated = false;
  await page.route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/auth/login") authenticated = true;
      const data = path.startsWith("/api/auth/")
        ? {
            user: authenticated
              ? { username: "analyst", role: "analyst", redirect: "/sessions" }
              : null,
          }
        : path === "/api/scenarios"
          ? [{ scenario_id: "002", name: "Synthetic case", valid: true }]
          : [];
      await route.fulfill({ json: data });
    },
  );
  await page.goto("/");
});

async function signIn(page) {
  await page.getByLabel("Username").fill("analyst");
  await page.getByLabel("Passcode").fill("synthetic-only");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/activity$/);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Settings" }),
  ).toBeVisible();
}

test("login accepts the synthetic demo account", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Model provider API keys" })).toBeVisible();
});

test("sidebar navigates to scenarios and back to sessions", async ({
  page,
}) => {
  await signIn(page);
  await page.locator(".workspace-navigation summary").click();
  await page.getByRole("button", { name: "Metadata scenarios (YAML)", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Metadata scenarios (YAML)" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Settings", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Settings" }),
  ).toBeVisible();
});

test("provider cards display masked references without plaintext secrets", async ({
  page,
}) => {
  await page.route("**/api/credentials", async (route) =>
    route.fulfill({
      json: [
        {
          credential_id: "cred-1",
          provider: "gemini",
          label: "Research",
          masked: "••••1234",
        },
      ],
    }),
  );
  await signIn(page);
  const keyCard = page.getByRole("article", { name: "Google Gemini" })
    .getByRole("listitem").filter({ hasText: "Research" });
  await expect(keyCard.getByText("••••1234", { exact: true })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("synthetic-only");
});

test("Settings follows the system theme and remembers explicit choices", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await signIn(page);
  const theme = page.getByRole("combobox", { name: "Theme" });
  const canvas = page.locator("body");
  const dark = "rgb(15, 19, 29)";
  const light = "rgb(245, 247, 253)";

  await expect(theme).toHaveValue("system");
  await expect(canvas).toHaveCSS("background-color", light);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(canvas).toHaveCSS("background-color", dark);

  await theme.selectOption("light");
  await expect(canvas).toHaveCSS("background-color", light);
  await page.reload();
  await expect(theme).toHaveValue("light");
  await expect(canvas).toHaveCSS("background-color", light);

  await page.emulateMedia({ colorScheme: "light" });
  await theme.selectOption("dark");
  await expect(canvas).toHaveCSS("background-color", dark);
  await page.getByRole("button", { name: "Results", exact: true }).click();
  await expect(canvas).toHaveCSS("background-color", dark);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(theme).toHaveValue("dark");
  await page.screenshot({ path: test.info().outputPath("settings-dark-desktop.png") });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(theme).toBeVisible();
  expect(await page.locator("html").evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: test.info().outputPath("settings-dark-mobile.png") });
  await theme.selectOption("system");
  await expect(canvas).toHaveCSS("background-color", light);
});
