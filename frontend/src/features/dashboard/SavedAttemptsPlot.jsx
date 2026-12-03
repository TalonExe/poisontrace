import React from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, XAxis, YAxis } from "recharts";

export default function SavedAttemptsPlot({ buckets, series, onNavigate }) {
  const tick = { fill: "var(--ec-text-muted)", fontSize: 12 };

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={buckets} margin={{ top: 12, right: 12, left: 0, bottom: 0 }} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="var(--ec-border)" />
        <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: "var(--ec-border-strong)" }} />
        <YAxis allowDecimals={false} width={32} tick={tick} tickLine={false} axisLine={false} />
        {series.map(({ metric, fill }) => (
          <Area key={metric} dataKey={metric} stackId="attempts" stroke={fill} strokeWidth={2} fill={fill} fillOpacity={0.12}
            activeDot={false} isAnimationActive={false}
            dot={({ key, cx, cy, payload }) => {
              const result = payload.results[metric];
              if (!result) return null;
              return (
                <circle key={key} cx={cx} cy={cy} r={5} fill={fill} className="activity-attempt-point"
                  aria-label={result.label} onClick={() => onNavigate(result.href)}>
                  <title>{result.label}</title>
                </circle>
              );
            }}
          />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}
