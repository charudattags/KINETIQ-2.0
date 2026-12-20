import { useState } from 'react';
import type { DayBucket } from '../../sdk';

export function WeeklyChart({ days }: { days: DayBucket[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 760;
  const height = 240;
  const padX = 36;
  const padTop = 26;
  const padBottom = 42;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const maxReps = Math.max(10, ...days.map((d) => d.reps));
  const step = innerW / Math.max(1, days.length - 1);
  const yFor = (accuracy: number) => padTop + innerH - (accuracy / 100) * innerH;
  const points = days.map((d, i) => ({ x: padX + step * i, y: yFor(d.accuracy) }));
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const latest = days[days.length - 1];

  return (
    <div style={{ width: '100%' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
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
              stroke="#E8E3D6"
              strokeOpacity={tick === 0 ? 0.28 : 0.1}
              strokeDasharray={tick === 0 ? undefined : '2 5'}
            />
            <text
              x={8}
              y={yFor(tick) + 4}
              fill="#8C897F"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
            >
              {tick}
            </text>
          </g>
        ))}

        {days.map((day, i) => {
          const barW = 14;
          const barH = (day.reps / maxReps) * (innerH * 0.55);
          const x = padX + step * i - barW / 2;
          return (
            <g key={day.dateISO}>
              <rect
                x={x}
                y={padTop + innerH - Math.max(2, barH)}
                width={barW}
                height={Math.max(2, barH)}
                fill="#E8E3D6"
                fillOpacity={hover === i ? 0.34 : 0.16}
              />
              <text
                x={padX + step * i}
                y={height - 14}
                textAnchor="middle"
                fill={day.isToday ? '#FF4D1F' : '#8C897F'}
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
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

        <path d={line} fill="none" stroke="#E8E3D6" strokeWidth={1.75} />

        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={hover === i ? 5 : 3} fill={days[i].isToday ? '#FF4D1F' : '#E8E3D6'} />
          </g>
        ))}

        {hover !== null && (
          <g>
            <line
              x1={points[hover].x}
              x2={points[hover].x}
              y1={padTop - 8}
              y2={padTop + innerH}
              stroke="#FF4D1F"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            <text
              x={Math.min(width - 130, Math.max(padX, points[hover].x + 8))}
              y={Math.max(20, points[hover].y - 14)}
              fill="#E8E3D6"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
            >
              {days[hover].reps} reps · {days[hover].accuracy}%
            </text>
          </g>
        )}
      </svg>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          paddingTop: 10,
          borderTop: '1px solid var(--rule)',
          fontSize: 'var(--text-sm)',
          color: 'var(--ash)',
        }}
      >
        <span>Line: form accuracy % / Bars: daily rep volume</span>
        <span className="numeral">
          Today: {latest.reps} reps / {latest.accuracy}%
        </span>
      </div>
    </div>
  );
}
