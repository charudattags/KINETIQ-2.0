import { useState } from 'react';
import type { DayBucket } from '../../sdk';
import { plural } from '../format';

export function WeeklyChart({ days }: { days: DayBucket[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 760;
  const height = 200;
  const padX = 34;
  const padTop = 18;
  const padBottom = 34;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const maxReps = Math.max(10, ...days.map((d) => d.reps));
  const step = innerW / Math.max(1, days.length - 1);
  const yFor = (accuracy: number) => padTop + innerH - (accuracy / 100) * innerH;
  const points = days.map((d, i) => ({ x: padX + step * i, y: yFor(d.accuracy) }));
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const latest = days[days.length - 1];

  return (
    <div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="wc-svg"
        role="img"
        aria-label="Seven-day accuracy and rep volume chart"
      >
        {[0, 25, 50, 75, 100].map((tick) => (
          <g key={tick}>
            <line
              x1={padX}
              x2={width - padX}
              y1={yFor(tick)}
              y2={yFor(tick)}
              className={tick === 0 ? 'wc-grid is-base' : 'wc-grid'}
              strokeDasharray={tick === 0 ? undefined : '2 5'}
            />
            <text x={8} y={yFor(tick) + 4} className="wc-label">
              {tick}
            </text>
          </g>
        ))}

        {days.map((day, i) => {
          const barW = 14;
          const barH = (day.reps / maxReps) * (innerH * 0.5);
          const x = padX + step * i - barW / 2;
          return (
            <g key={day.dateISO} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect
                x={x}
                y={padTop + innerH - Math.max(2, barH)}
                width={barW}
                height={Math.max(2, barH)}
                className={hover === i ? 'wc-bar is-hover' : 'wc-bar'}
              />
              <text
                x={padX + step * i}
                y={height - 12}
                textAnchor="middle"
                className={day.isToday ? 'wc-day is-today' : 'wc-day'}
              >
                {day.label}
              </text>
              <rect
                x={padX + step * i - step / 2}
                y={padTop - 10}
                width={step}
                height={innerH + 26}
                fill="transparent"
                aria-hidden="true"
              />
            </g>
          );
        })}

        <path d={line} fill="none" className="wc-line" />

        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r={hover === i ? 5 : 3}
            className={days[i].isToday ? 'wc-dot is-today' : 'wc-dot'}
          />
        ))}

        {hover !== null && (
          <g aria-hidden="true">
            <line
              x1={points[hover].x}
              x2={points[hover].x}
              y1={padTop - 8}
              y2={padTop + innerH}
              className="wc-hover-line"
              strokeDasharray="3 3"
            />
            <text
              x={Math.min(width - 130, Math.max(padX, points[hover].x + 8))}
              y={Math.max(18, points[hover].y - 12)}
              className="wc-hover-label"
            >
              {plural(days[hover].reps, 'rep')} · {days[hover].accuracy}%
            </text>
          </g>
        )}
      </svg>

      <ul className="sr-only" aria-label="Daily accuracy and rep volume">
        {days.map((day) => (
          <li key={day.dateISO}>
            {day.label}: {plural(day.reps, 'rep')}, {day.accuracy}% accuracy, {plural(day.sessions, 'session')}
          </li>
        ))}
      </ul>

      <div className="chart-legend">
        <span>Line: form accuracy % / Bars: daily rep volume</span>
        <span className="numeral">
          Today: {plural(latest.reps, 'rep')} / {latest.accuracy}%
        </span>
      </div>
    </div>
  );
}
