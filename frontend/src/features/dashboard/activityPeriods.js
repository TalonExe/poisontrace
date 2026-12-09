const attemptMetrics = ["attempts", "provider"];
const groupMetrics = ["groups", "reruns"];

export function localDate(date, days = 0) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function activityPeriod(date, mode, offset = 0) {
  if (mode === "month") {
    return {
      start: new Date(date.getFullYear(), date.getMonth() + offset, 1),
      end: new Date(date.getFullYear(), date.getMonth() + offset + 1, 1),
    };
  }
  const monday = localDate(date, offset * 7 - (date.getDay() + 6) % 7);
  return { start: monday, end: localDate(monday, 7) };
}

export function activityRange(start, end) {
  const format = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
  return format.formatRange(start, localDate(end, -1));
}

export function activityLink(view, start, end, metric, value) {
  const filter = new URLSearchParams({ start: +start / 1000, end: +end / 1000, metric });
  if (value) filter.set("value", value);
  return `/results/${view}?${filter}`;
}

export function readActivityFilter(search, view) {
  const params = new URLSearchParams(search);
  const metric = params.get("metric");
  const value = params.get("value");
  if (!(view === "runs" ? attemptMetrics : view === "groups" ? groupMetrics : []).includes(metric)) return null;
  if (!/^-?\d+$/.test(params.get("start") ?? "") || !/^-?\d+$/.test(params.get("end") ?? "")) return null;
  const start = Number(params.get("start"));
  const end = Number(params.get("end"));
  if (start < -62135596800 || end > 253402300799 || end <= start || end - start > 32 * 86400) return null;
  return { start, end, metric, value };
}

export function providerLabel(provider) {
  return { openai: "OpenAI", gemini: "Gemini", scripted: "Scripted", unknown: "Unknown" }[provider] ?? provider;
}

function activityRecords(data, { start, end, metric, value }) {
  const records = data?.[attemptMetrics.includes(metric) ? "attempts" : metric] ?? [];
  return records.filter(record => {
    if (record.at != null && !(start <= record.at && record.at < end)) return false;
    if (metric === "provider") return record.provider === value;
    if (metric === "attempts" && value) return record.status === value;
    return true;
  });
}

export function selectActivity(data, filter) {
  if (!filter) return { runIds: null, groupCounts: null, count: 0 };
  const records = activityRecords(data, filter);
  if (attemptMetrics.includes(filter.metric)) {
    const runIds = new Set(records.map(record => record.run_id));
    return { runIds, groupCounts: null, count: runIds.size };
  }
  const groupCounts = new Map();
  for (const record of records) {
    groupCounts.set(record.group_id, (groupCounts.get(record.group_id) ?? 0) + 1);
  }
  return { runIds: null, groupCounts, count: records.length };
}

export function buildActivityBuckets(data, start, end, mode) {
  const range = { start: +start / 1000, end: +end / 1000 };
  const attempts = activityRecords(data, { ...range, metric: "attempts" });
  const providers = new Map();
  let failed = 0;
  for (const attempt of attempts) {
    providers.set(attempt.provider, (providers.get(attempt.provider) ?? 0) + 1);
    if (attempt.status === "failed") failed++;
  }
  const buckets = [];
  const days = mode === "week" ? 1 : 7;
  const labels = new Intl.DateTimeFormat(undefined, mode === "week"
    ? { weekday: "short" } : { month: "short", day: "numeric" });
  for (let date = start; date < end; date = localDate(date, days)) {
    const until = new Date(Math.min(+end, +localDate(date, days)));
    const bucket = { start: +date / 1000, end: +until / 1000 };
    buckets.push({
      start: date, end: until, label: labels.format(date),
      completed: activityRecords(data, { ...bucket, metric: "attempts", value: "completed" }).length,
      failed: activityRecords(data, { ...bucket, metric: "attempts", value: "failed" }).length,
      groups: activityRecords(data, { ...bucket, metric: "groups" }).length,
      reruns: activityRecords(data, { ...bucket, metric: "reruns" }).length,
    });
  }
  return { buckets, providers, failed, attemptCount: attempts.length };
}
