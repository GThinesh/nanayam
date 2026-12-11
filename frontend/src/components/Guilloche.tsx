import { useMemo } from "react";

interface Ring {
  radius: number;
  wobble: number;
  petals: number;
  phase: number;
}

const RINGS: Ring[] = [
  { radius: 186, wobble: 0.045, petals: 48, phase: 0 },
  { radius: 170, wobble: 0.05, petals: 40, phase: 0.3 },
  { radius: 154, wobble: 0.055, petals: 34, phase: 0.6 },
  { radius: 138, wobble: 0.05, petals: 28, phase: 0.9 },
  { radius: 122, wobble: 0.055, petals: 22, phase: 1.2 },
  { radius: 106, wobble: 0.05, petals: 16, phase: 1.5 },
];

const SIZE = 400;
const CENTER = SIZE / 2;
const STEPS = 2600;

export function Guilloche({ className = "guilloche" }: { className?: string }) {
  const paths = useMemo(
    () =>
      RINGS.map((ring) => {
        let d = "";
        for (let i = 0; i <= STEPS; i += 1) {
          const t = (i / STEPS) * Math.PI * 2 + ring.phase;
          const radius = ring.radius * (1 + ring.wobble * Math.cos(ring.petals * t));
          const x = CENTER + radius * Math.cos(t);
          const y = CENTER + radius * Math.sin(t);
          d += `${i === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
        }
        return d;
      }),
    [],
  );

  return (
    <svg className={className} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
      {paths.map((d, index) => (
        <path
          key={index}
          d={d}
          fill="none"
          stroke="currentColor"
          strokeWidth={0.65}
          opacity={0.65}
        />
      ))}
    </svg>
  );
}
