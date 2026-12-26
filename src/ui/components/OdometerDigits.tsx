/**
 * Mechanical film / odometer rep counter.
 * Each column is a vertical 0-9 strip that slides to the active digit.
 * Reduced motion is handled in CSS (transitions removed).
 */
export function OdometerDigits({ value, digits = 2 }: { value: number; digits?: number }) {
  const safe = Math.max(0, Math.floor(value));
  const text = String(safe).padStart(digits, '0');
  const columns = text.split('');

  return (
    <span className="odometer" role="img" aria-label={`${safe} ${safe === 1 ? 'rep' : 'reps'}`}>
      {columns.map((digit, i) => (
        <span className="odometer-col" key={`${columns.length}-${i}`} aria-hidden="true">
          <span className="odometer-strip" style={{ transform: `translateY(-${Number(digit)}em)` }}>
            {['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <span className="odometer-glyph" key={d}>
                {d}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
