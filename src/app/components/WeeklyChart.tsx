import { useState } from 'react';
import { motion } from 'motion/react';
import type { DayBucket } from '../../sdk';

function smoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

export function WeeklyChart({ days, accent }: { days: DayBucket[]; accent: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 760;
  const height = 250;
  const padX = 34;
  const padTop = 28;
  const padBottom = 46;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const maxReps = Math.max(10, ...days.map((d) => d.reps));
  const step = innerW / Math.max(1, days.length - 1);
  const yFor = (accuracy: number) => padTop + innerH - (accuracy / 100) * innerH;
  const points = days.map((d, i) => ({ x: padX + step * i, y: yFor(d.accuracy) }));
  const line = smoothPath(points);
  const area = `${line} L ${padX + innerW} ${padTop + innerH} L ${padX} ${padTop + innerH} Z`;
  const latest = days[days.length - 1];

  return (
    <div className="weekly-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Weekly reps and form accuracy">
        <defs>
          <linearGradient id="week-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.32" />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 25, 50, 75, 100].map((tick) => (
          <g key={tick}>
            <line
              x1={padX}
              x2={width - padX}
              y1={yFor(tick)}
              y2={yFor(tick)}
              stroke="currentColor"
              strokeOpacity={0.08}
              strokeDasharray={tick === 0 ? undefined : '3 6'}
            />
            <text x={8} y={yFor(tick) + 4} className="chart-tick mono">
              {tick}
            </text>
          </g>
        ))}

        {days.map((day, i) => {
          const barW = 26;
          const barH = (day.reps / maxReps) * (innerH * 0.52);
          const x = padX + step * i - barW / 2;
          return (
            <g key={day.dateISO}>
              <motion.rect
                x={x}
                width={barW}
                rx={13}
                fill="currentColor"
                fillOpacity={hover === i ? 0.16 : 0.08}
                initial={{ height: 0, y: padTop + innerH }}
                animate={{ height: Math.max(3, barH), y: padTop + innerH - Math.max(3, barH) }}
                transition={{ type: 'spring', stiffness: 200, damping: 24, delay: i * 0.04 }}
              />
              <text
                x={padX + step * i}
                y={height - 14}
                textAnchor="middle"
                className={`chart-label mono ${day.isToday ? 'is-today' : ''}`}
              >
                {day.label}
              </text>
              <rect
                x={padX + step * i - step / 2}
                y={padTop - 12}
                width={step}
                height={innerH + 30}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${day.label}: ${day.reps} reps, ${day.accuracy}% accuracy`}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              />
            </g>
          );
        })}

        <motion.path
          d={area}
          fill="url(#week-area)"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.25 }}
        />
        <motion.path
          d={line}
          fill="none"
          stroke={accent}
          strokeWidth={3}
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.1, ease: [0.3, 0.7, 0.2, 1] }}
        />

        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={hover === i ? 7 : 4.6} fill={accent} />
            <circle cx={p.x} cy={p.y} r={2} fill="#0E1114" />
          </g>
        ))}

        {hover !== null && (
          <g>
            <line
              x1={points[hover].x}
              x2={points[hover].x}
              y1={padTop - 8}
              y2={padTop + innerH}
              stroke={accent}
              strokeOpacity={0.4}
              strokeDasharray="3 4"
            />
            <text
              x={Math.min(width - 120, points[hover].x + 10)}
              y={Math.max(24, points[hover].y - 16)}
              className="chart-tip mono"
            >
              {days[hover].reps} reps · {days[hover].accuracy}%
            </text>
          </g>
        )}
      </svg>
      <div className="chart-legend">
        <span>
          <i className="legend-dot" style={{ background: accent }} /> Form accuracy
        </span>
        <span>
          <i className="legend-bar" /> Daily reps
        </span>
        <span className="chart-latest mono">
          today {latest.reps} reps · {latest.accuracy}%
        </span>
      </div>
    </div>
  );
}
