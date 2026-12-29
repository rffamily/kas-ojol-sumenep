"use client";

import { useState } from "react";
import { axisLabel, niceScale } from "../lib/chart";
import { formatRupiah } from "../lib/format";
import { MONTH_NAMES, MONTH_SHORT, type TrendPoint } from "../lib/kas";

/** Grafik pemasukan dan kas keluar per bulan. Ketuk satu bulan untuk melihat total masuk dan keluarnya. */
export default function TrendChart({
  data,
  year,
  initialMonth = 0,
}: {
  data: TrendPoint[];
  year: number;
  initialMonth?: number;
}) {
  const [selected, setSelected] = useState(initialMonth);
  const W = 360;
  const H = 200;
  const padLeft = 40;
  const padRight = 8;
  const padTop = 12;
  const padBottom = 24;
  const innerW = W - padLeft - padRight;
  const innerH = H - padTop - padBottom;
  const { top, ticks } = niceScale(Math.max(0, ...data.flatMap((d) => [d.income, d.expense])));
  const groupW = innerW / 12;
  const barW = Math.min(11, groupW / 2 - 1.5);
  const y = (v: number) => padTop + innerH - (v / top) * innerH;
  const chosen = selected >= 1 && selected <= 12 ? data[selected - 1] : null;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Grafik pemasukan dan kas keluar per bulan" className="h-auto w-full">
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={padLeft}
              x2={W - padRight}
              y1={y(t)}
              y2={y(t)}
              stroke="currentColor"
              opacity={t === 0 ? 0.3 : 0.22}
              strokeDasharray={t === 0 ? undefined : "5 4"}
            />
            <text x={padLeft - 6} y={y(t) + 3} textAnchor="end" fontSize="11" fill="currentColor" opacity="0.7">
              {axisLabel(t)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = padLeft + i * groupW + groupW / 2;
          const hi = (d.income / top) * innerH;
          const he = (d.expense / top) * innerH;
          const r = Math.min(3, barW / 2);
          const active = selected === d.month;
          return (
            <g
              key={d.month}
              role="button"
              tabIndex={0}
              aria-pressed={active}
              aria-label={`${MONTH_NAMES[i]} ${year}`}
              className="chart-month"
              style={{ cursor: "pointer" }}
              onClick={() => setSelected(active ? 0 : d.month)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelected(active ? 0 : d.month);
                }
              }}
            >
              <rect
                x={cx - groupW / 2}
                y={padTop}
                width={groupW}
                height={innerH + padBottom}
                rx={4}
                fill={active ? "currentColor" : "transparent"}
                opacity={active ? 0.1 : 1}
              />
              {hi > 0 ? <rect x={cx - barW - 0.75} y={y(d.income)} width={barW} height={hi} rx={r} fill="var(--accent)" /> : null}
              {he > 0 ? <rect x={cx + 0.75} y={y(d.expense)} width={barW} height={he} rx={r} fill="var(--warn)" /> : null}
              <text
                x={cx}
                y={H - 8}
                textAnchor="middle"
                fontSize="11"
                fill="currentColor"
                opacity={active ? 1 : 0.7}
                fontWeight={active ? 700 : 400}
              >
                {MONTH_SHORT[i]}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="mt-2 min-h-[3.25rem] rounded-xl p-3 text-sm" style={{ background: "var(--border)" }} aria-live="polite">
        {chosen ? (
          <>
            <p className="text-xs font-semibold opacity-80">
              {MONTH_NAMES[chosen.month - 1]} {year}
            </p>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span>
                <i className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: "var(--accent)" }} />
                Kas masuk <b>{formatRupiah(chosen.income)}</b>
              </span>
              <span>
                <i className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: "var(--warn)" }} />
                Kas keluar <b>{formatRupiah(chosen.expense)}</b>
              </span>
            </div>
          </>
        ) : (
          <p className="text-xs opacity-70">Ketuk salah satu bulan pada grafik untuk melihat total kas masuk dan kas keluar.</p>
        )}
      </div>
    </div>
  );
}
