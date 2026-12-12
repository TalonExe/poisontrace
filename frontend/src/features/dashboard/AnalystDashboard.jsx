import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { useActivityRange } from "./useActivityRange";
import React, { lazy, Suspense, useState } from "react";
import { Sidebar } from "../../components/layout/Sidebar";
import { activityLink, activityPeriod, activityRange, buildActivityBuckets, providerLabel } from "./activityPeriods";
import "./analystDashboard.css";

const SavedAttemptsPlot = lazy(() => import("./SavedAttemptsPlot"));

function ActivityChart({ title, description, buckets, series, onNavigate }) {
  const maximum = Math.max(0, ...buckets.map(bucket => series.reduce((sum, item) => sum + bucket[item.metric], 0)));
  return (
    <article className="card activity-chart">
      <h2>{title}</h2>
      <p>{description}</p>
      {maximum === 0 ? (
        <p className="activity-empty">No matched-group activity in this period.</p>
      ) : (
        <>
          <div className="activity-legend">
            {series.map(item => <span key={item.metric}><i className={item.color} />{item.label}</span>)}
          </div>
          <div className="activity-plot">
            {buckets.map(bucket => (
              <div className="activity-column" key={+bucket.start}>
                <div className="activity-stack">
                  {series.map(item => {
                    const count = bucket[item.metric];
                    const label = `${activityRange(bucket.start, bucket.end)} · ${count} ${item.label.toLowerCase()}`;
                    return count > 0 && (
                      <button key={item.metric} className={item.color} style={{ height: `${count / maximum * 100}%` }}
                        title={label} aria-label={label}
                        onClick={() => onNavigate(activityLink(item.view, bucket.start, bucket.end, item.filter, item.value))}>
                        {count}
                      </button>
                    );
                  })}
                </div>
                <span>{bucket.label}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

const attemptSeries = [
  { metric: "failed", label: "Failed", fill: "var(--ec-danger)" },
  { metric: "completed", label: "Completed", fill: "var(--ec-series)" },
];
const groupSeries = [
  { metric: "groups", label: "Groups created", color: "activity-completed", view: "groups", filter: "groups" },
  { metric: "reruns", label: "Reruns submitted", color: "activity-rerun", view: "groups", filter: "reruns" },
];

function SavedAttemptsChart({ buckets, completed, failed, onNavigate }) {
  const chartBuckets = buckets.map(bucket => ({
    ...bucket,
    results: Object.fromEntries(attemptSeries.filter(({ metric }) => bucket[metric] > 0).map(({ metric }) => [
      metric,
      {
        href: activityLink("runs", bucket.start, bucket.end, "attempts", metric),
        label: `${activityRange(bucket.start, bucket.end)} · ${bucket[metric]} ${metric}`,
      },
    ])),
  }));
  const entries = chartBuckets.flatMap(bucket => Object.values(bucket.results));

  return (
    <article className="card activity-chart" aria-labelledby="saved-attempts-title" aria-describedby="saved-attempts-summary">
      <h2 id="saved-attempts-title">Saved attempts over time</h2>
      <p id="saved-attempts-summary">Standalone and matched-group investigations. {completed} completed, {failed} failed.</p>
      {entries.length === 0 ? <p className="activity-empty">No saved attempts in this period.</p> : <>
        <div className="activity-legend" aria-hidden="true">
          {attemptSeries.map(({ metric, label, fill }) => <span key={metric}><i style={{ background: fill }} />{label}</span>)}
        </div>
        <div className="activity-attempts-plot" aria-hidden="true">
          <Suspense fallback={null}>
            <SavedAttemptsPlot buckets={chartBuckets} series={attemptSeries} onNavigate={onNavigate} />
          </Suspense>
        </div>
        <ul className="activity-results" aria-label="Saved attempts by date and status">
          {entries.map(({ href, label }) => (
            <li key={href}>
              <a href={href} onClick={event => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onNavigate(href);
              }}>{label}</a>
            </li>
          ))}
        </ul>
      </>}
    </article>
  );
}

export function AnalystDashboard({ runner, onNavigate, ...navigation }) {
  const [mode, setMode] = useState("week");
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const { start, end } = activityPeriod(new Date(), mode, offset);
  const current = useActivityRange(runner, +start / 1000, +end / 1000, retry);
  const data = current?.data;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { buckets, providers, failed, attemptCount } = buildActivityBuckets(data, start, end, mode);
  return (
    <main className="app-shell analyst-dashboard">
      <Sidebar active="activity" {...navigation} />
      <section className="welcome activity-heading">
        <div><h1>Analyst dashboard</h1><p>Your investigation activity · {timezone}</p></div>
      </section>
      <div className="activity-controls" role="group" aria-label="Reporting period">
        <SegmentedControl className="activity-period-mode" aria-label="Period length" value={mode}
          onValueChange={value => { setMode(value); setOffset(0); }}>
          {["week", "month"].map(option => (
            <SegmentedControlItem key={option} value={option}
              onClick={() => { if (option === mode) setOffset(0); }}>
              {option === "week" ? "Week" : "Month"}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <div className="activity-period-nav">
          <button type="button" aria-label="Previous period" onClick={() => setOffset(value => value - 1)}>‹</button>
          <span aria-live="polite">{activityRange(start, end)}{offset === 0 && <small>In progress</small>}</span>
          <button type="button" aria-label="Next period" disabled={offset === 0} onClick={() => setOffset(value => value + 1)}>›</button>
        </div>
      </div>
      {!current && <p role="status">Loading dashboard activity…</p>}
      {current?.error && <p role="alert">{current.error} <button className="text-button" onClick={() => setRetry(value => value + 1)}>Retry dashboard</button></p>}
      {data && <>
        <section className="activity-totals" aria-label="Period totals">
          {[
            ["Saved attempts", attemptCount, `${attemptCount - failed} completed · ${failed} failed`],
            ["Groups created", data.groups.length, "New matched plans"],
            ["Group reruns", data.reruns.length, "Submitted against saved plans"],
            ["Interrupted jobs", data.interrupted, "Provider outcome may be unknown"],
          ].map(([label, count, detail]) => (
            <article className="card" key={label}><h2>{label}</h2><strong>{count}</strong><p>{detail}</p></article>
          ))}
        </section>
        <section className="activity-charts" aria-label="Period charts">
          <SavedAttemptsChart buckets={buckets} completed={attemptCount - failed} failed={failed} onNavigate={onNavigate} />
          <article className="card activity-chart">
            <h2>Attempts by provider</h2><p>Saved attempts, including failures</p>
            {providers.size === 0 && <p>No saved attempts in this period.</p>}
            {[...providers].sort(([left], [right]) => left.localeCompare(right)).map(([provider, count]) => (
              <button className="activity-provider" type="button" key={provider}
                onClick={() => onNavigate(activityLink("runs", start, end, "provider", provider))}>
                <span>{providerLabel(provider)}</span>
                <span aria-hidden="true"><i style={{ width: `${count / Math.max(...providers.values()) * 100}%` }} /></span>
                <strong>{count}</strong>
              </button>
            ))}
            <p className="activity-note">Token usage is unavailable in saved records.</p>
          </article>
          <ActivityChart title="Matched-group activity" description="New plans and explicit reruns submitted in the period"
            buckets={buckets} series={groupSeries} onNavigate={onNavigate} />
        </section>
      </>}
    </main>
  );
}
