"use client";

import type { Insight360Presentation } from "@/types/insight360";
import { formatShortDate, GROUP_ORDER, GROUP_STYLE } from "./format";

interface Props {
  presentation: Insight360Presentation;
  selectedDay: string | null;
  selectedGroup: string | null;
  onDay: (day: string | null) => void;
  onGroup: (group: string | null) => void;
}

const WIDTH = 760;
const HEIGHT = 220;
const LEFT = 34;
const BOTTOM = 30;
const TOP = 10;

/**
 * "On which days are people absent or missing punches?" Every employee of a date is counted once; those not scheduled that day
 * (weekend, holiday) are their own grey segment, so a date where some people work and others rest is drawn as exactly that.
 * The numbers come from the server (`presentation.daily`); this component only draws them.
 */
export function RegisterAnalysis({ presentation, selectedDay, selectedGroup, onDay, onGroup }: Props) {
  const daily = presentation.daily;
  const labels = Object.fromEntries(presentation.status_groups.map((group) => [group.key, group.label]));
  if (!daily || daily.rows.length === 0) {
    return <div className="border-b border-gray-200 bg-gray-50 px-4 py-5 text-sm text-gray-600">There is no daily breakdown for this result.</div>;
  }
  const rows = daily.rows;
  const max = Math.max(1, ...rows.map((row) => row.employees));
  const step = (WIDTH - LEFT) / rows.length;
  const barWidth = Math.max(6, Math.min(44, step - 8));
  const y = (value: number) => HEIGHT - BOTTOM - (value * (HEIGHT - BOTTOM - TOP)) / max;
  const thin = rows.length > 16;
  const present = GROUP_ORDER.filter((group) => rows.some((row) => (row.by_group[group] ?? 0) > 0));

  return (
    <div className="border-b border-gray-200 bg-gray-50 px-4 py-4">
      <h3 className="text-base font-semibold text-brand-900">On which days are people absent or missing punches?</h3>
      <p className="mt-1 max-w-3xl text-sm text-gray-600">Each column is one day. Its height is the number of employees; segments are their status. Choose a day to filter the table, or a status below to focus on it. This chart follows your parameters, not the filters you add here.</p>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mt-3 w-full" role="img" aria-label={`Employees by attendance status for each of ${rows.length} days`}>
        <line x1={LEFT} y1={HEIGHT - BOTTOM} x2={WIDTH} y2={HEIGHT - BOTTOM} stroke="#d9d6e6" />
        {[0, Math.ceil(max / 2), max].map((tick) => (
          <g key={tick}>
            <line x1={LEFT} x2={WIDTH} y1={y(tick)} y2={y(tick)} stroke="#eeedf5" />
            <text x={LEFT - 6} y={y(tick) + 4} fontSize="11" fill="#6b6785" textAnchor="end">{tick}</text>
          </g>
        ))}
        {rows.map((row, index) => {
          const x = LEFT + index * step + (step - barWidth) / 2;
          let top = HEIGHT - BOTTOM;
          const selected = selectedDay === row.date;
          return (
            <g key={row.date}>
              {GROUP_ORDER.map((group) => {
                const count = row.by_group[group] ?? 0;
                if (!count) return null;
                const height = (count * (HEIGHT - BOTTOM - TOP)) / max;
                top -= height;
                const dim = selectedGroup !== null && selectedGroup !== group;
                return <rect key={group} x={x} y={top} width={barWidth} height={height} fill={GROUP_STYLE[group].fill} opacity={dim ? 0.25 : 1}><title>{`${formatShortDate(row.date)}: ${labels[group] ?? group} ${count}`}</title></rect>;
              })}
              <rect
                x={LEFT + index * step} y={TOP} width={step} height={HEIGHT - BOTTOM - TOP} fill="transparent" tabIndex={0} role="button"
                aria-pressed={selected} aria-label={`${formatShortDate(row.date)}: ${row.employees} employees. ${selected ? "Remove day filter" : "Filter the table to this day"}`}
                className="cursor-pointer focus:outline-none focus-visible:stroke-brand-800" stroke={selected ? "#322E53" : "none"} strokeWidth={2}
                onClick={() => onDay(selected ? null : row.date)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onDay(selected ? null : row.date); } }}
              />
              {(!thin || index % Math.ceil(rows.length / 12) === 0) && (
                <text x={x + barWidth / 2} y={HEIGHT - 10} fontSize="11" textAnchor="middle" fill={selected ? "#1f1b3a" : "#6b6785"} fontWeight={selected ? 700 : 400}>{row.date.slice(8)}</text>
              )}
            </g>
          );
        })}
      </svg>
      {daily.truncated && <p className="mt-1 text-xs text-gray-600">Showing the first 92 days of the period.</p>}
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Status groups">
        {present.map((group) => (
          <button key={group} type="button" aria-pressed={selectedGroup === group} onClick={() => onGroup(selectedGroup === group ? null : group)} className={`transition-colors inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-sm ${selectedGroup === group ? "border-brand-800 ring-1 ring-brand-800" : "border-gray-300"} bg-white text-gray-800 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700`}>
            <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm" style={{ backgroundColor: GROUP_STYLE[group].fill }} />
            {labels[group] ?? group}
          </button>
        ))}
      </div>
    </div>
  );
}
