import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const AXIS = { fontSize: 10, fill: "hsl(var(--muted-foreground))", fontFamily: "var(--font-mono)" };

const tooltipStyle = {
  border: "1px solid hsl(var(--border))",
  borderRadius: 0,
  fontSize: 11,
  fontFamily: "var(--font-mono)",
  background: "hsl(var(--card))",
  color: "hsl(var(--ink))",
};

const formatValue = (value, currency) =>
  currency ? `₦${Number(value || 0).toLocaleString("en-NG")}` : Number(value || 0).toLocaleString("en-NG");

/**
 * Compact trend chart used across the platform dashboard.
 * `series` is [{ key, label, color }]; currency formats the tooltip as Naira.
 */
export default function TrendChart({ data, xKey = "label", series, type = "area", currency = false, height = 176 }) {
  if (!data?.length) {
    return (
      <div className="h-[176px] flex items-center justify-center text-[11px] text-muted-foreground">
        No data recorded for this period yet.
      </div>
    );
  }

  const common = (
    <>
      <CartesianGrid stroke="hsl(var(--border))" vertical={false} />
      <XAxis dataKey={xKey} tick={AXIS} tickLine={false} axisLine={{ stroke: "hsl(var(--border))" }} interval="preserveStartEnd" />
      <YAxis tick={AXIS} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
      <Tooltip
        contentStyle={tooltipStyle}
        labelStyle={{ color: "hsl(var(--muted-foreground))", fontSize: 10 }}
        formatter={(value, name) => [formatValue(value, currency), name]}
      />
    </>
  );

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {type === "bar" ? (
          <BarChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
            {common}
            {series.map((item) => (
              <Bar key={item.key} dataKey={item.key} name={item.label} fill={item.color} radius={[2, 2, 0, 0]} />
            ))}
          </BarChart>
        ) : (
          <AreaChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
            {common}
            {series.map((item) => (
              <Area
                key={item.key}
                type="monotone"
                dataKey={item.key}
                name={item.label}
                stroke={item.color}
                fill={item.color}
                fillOpacity={0.08}
                strokeWidth={2}
              />
            ))}
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}