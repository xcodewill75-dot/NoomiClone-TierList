import { useMemo } from 'react';

interface Flake {
  id: number;
  left: string;
  size: string;
  duration: string;
  delay: string;
  drift: string;
  glyph: string;
  opacity: number;
}

const GLYPHS = ['❄', '❅', '❆', '•'];

export function SnowfallOverlay({ active }: { active: boolean }) {
  const flakes = useMemo<Flake[]>(() => {
    const items: Flake[] = [];
    for (let i = 0; i < 42; i++) {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((seed * 7 + 13) % 233280) / 233280;
      const r3 = ((seed * 19 + 71) % 233280) / 233280;
      items.push({
        id: i,
        left: `${(r1 * 100).toFixed(2)}%`,
        size: `${Math.round(10 + r2 * 14)}px`,
        duration: `${(7 + r3 * 9).toFixed(2)}s`,
        delay: `-${(r2 * 14).toFixed(2)}s`,
        drift: `${Math.round((r1 - 0.5) * 90)}px`,
        glyph: GLYPHS[i % GLYPHS.length],
        opacity: 0.35 + r3 * 0.55,
      });
    }
    return items;
  }, []);

  if (!active) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
      aria-hidden="true"
    >
      {flakes.map((flake) => (
        <span
          key={flake.id}
          className="nc-snowflake select-none"
          style={
            {
              left: flake.left,
              fontSize: flake.size,
              animationDuration: flake.duration,
              animationDelay: flake.delay,
              opacity: flake.opacity,
              '--drift': flake.drift,
            } as React.CSSProperties
          }
        >
          {flake.glyph}
        </span>
      ))}
    </div>
  );
}
