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

test("local Settings opens the ChatGPT provider consent page", async ({ page }) => {
  await page.route("**/api/chatgpt/availability", (route) => route.fulfill({ json: { available: true } }));
  await page.route("**/api/chatgpt/connect", (route) => {
    expect(route.request().method()).toBe("POST");
    return route.fulfill({ json: { authorization_url: "https://auth.openai.com/api/accounts/authorize?state=synthetic" } });
  });
  await page.route("https://auth.openai.com/api/accounts/authorize?state=synthetic", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Test authorization page</h1>" }),
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page);
  const openai = page.getByRole("article", { name: "OpenAI" });
  await expect(openai.getByText("Sign in with ChatGPT", { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("chatgpt-signed-out-desktop.png") });
  await openai.getByRole("button", { name: "Log in with ChatGPT" }).click();
  await expect(page).toHaveURL("https://auth.openai.com/api/accounts/authorize?state=synthetic");
  await expect(page.getByRole("heading", { name: "Test authorization page" })).toBeVisible();
});

test("Settings links localhost users to the required ChatGPT loopback address", async ({ page }) => {
  await page.route("**/api/chatgpt/availability", (route) => route.fulfill({
    json: { available: true, settings_url: "http://127.0.0.1:4173/settings" },
  }));
  await signIn(page);
  await expect(page.getByRole("link", { name: "Open local Settings to connect ChatGPT" }))
    .toHaveAttribute("href", "http://127.0.0.1:4173/settings");
  await expect(page.getByRole("heading", { name: "OpenAI", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Google Gemini", exact: true })).toBeVisible();
});

test("Settings renders the saved ChatGPT connection and disconnects it", async ({ page }) => {
  await page.route("**/api/chatgpt/availability", (route) => route.fulfill({ json: { available: true } }));
  await page.route("**/api/credentials", (route) => route.fulfill({
    json: [{ credential_id: "chatgpt-test", provider: "openai", kind: "chatgpt-plan", label: "analyst@example.test" }],
  }));
  await page.route("**/api/chatgpt/connections/chatgpt-test", (route) => {
    expect(route.request().method()).toBe("DELETE");
    return route.fulfill({ json: { disconnected: true, remote_revocation_confirmed: true } });
  });

  await page.setViewportSize({ width: 1440, height: 1000 });
  await signIn(page);
  const openai = page.getByRole("article", { name: "OpenAI" });
  await expect(openai.getByText("ChatGPT subscription connected", { exact: true })).toBeVisible();
  await expect(openai.getByText("analyst@example.test", { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("chatgpt-connected-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.screenshot({ path: test.info().outputPath("chatgpt-connected-mobile.png"), fullPage: true });
  await openai.getByRole("button", { name: "Disconnect", exact: true }).click();
  await expect(openai.getByText("Sign in with ChatGPT", { exact: true })).toBeVisible();
  await expect(openai.getByRole("button", { name: "Log in with ChatGPT" })).toBeEnabled();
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

  await expect(theme).toHaveText("System");
  await expect(canvas).toHaveCSS("background-color", light);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(canvas).toHaveCSS("background-color", dark);

  await theme.click();
  await page.getByRole("option", { name: "Light", exact: true }).click();
  await expect(canvas).toHaveCSS("background-color", light);
  await page.reload();
  await expect(theme).toHaveText("Light");
  await expect(canvas).toHaveCSS("background-color", light);

  await page.emulateMedia({ colorScheme: "light" });
  await theme.click();
  await page.getByRole("option", { name: "Dark", exact: true }).click();
  await expect(canvas).toHaveCSS("background-color", dark);
  await page.getByRole("button", { name: "Results", exact: true }).click();
  await expect(canvas).toHaveCSS("background-color", dark);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(theme).toHaveText("Dark");
  await page.screenshot({ path: test.info().outputPath("settings-dark-desktop.png") });

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(theme).toBeVisible();
  expect(await page.locator("html").evaluate(element => element.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: test.info().outputPath("settings-dark-mobile.png") });
  await theme.click();
  await page.getByRole("option", { name: "System", exact: true }).click();
  await expect(canvas).toHaveCSS("background-color", light);
});
