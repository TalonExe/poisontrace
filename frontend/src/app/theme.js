const storageKey = "poisontrace.theme";
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");

function readTheme() {
  try {
    const saved = window.localStorage.getItem(storageKey);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

let preference = readTheme();

function applyTheme() {
  document.documentElement.dataset.theme = preference === "system"
    ? systemTheme.matches ? "dark" : "light"
    : preference;
}

export function getThemePreference() {
  return preference;
}

export function saveThemePreference(value) {
  preference = value;
  applyTheme();
  try {
    window.localStorage.setItem(storageKey, value);
  } catch {
    return;
  }
}

systemTheme.addEventListener("change", applyTheme);
applyTheme();
