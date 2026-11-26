/**
 * Paisaje ilustrado en SVG (montañas, pinos, cabaña) con distintas paletas.
 * Sirve como "foto" mientras no haya fotos reales y como fondo animado del hero.
 */

export const SCENES = {
  dusk: { sky: ["#2b1d3a", "#c2643c"], sun: "#ffd28a", far: "#5b3a4f", mid: "#3a2c3f", near: "#1f2a24", glow: "#ffb46b" },
  dawn: { sky: ["#f3c7a0", "#f7f3ea"], sun: "#fff2c9", far: "#b9a3a8", mid: "#6b8f4e", near: "#1f3d2b", glow: "#ffe0a3" },
  night: { sky: ["#0b1a2a", "#1f3d55"], sun: "#f5f1d6", far: "#23405a", mid: "#16303f", near: "#0b1a17", glow: "#ffe9a8" },
  day: { sky: ["#8fc3d6", "#e8f2e4"], sun: "#fff6d6", far: "#93b3a3", mid: "#4f7a56", near: "#1f3d2b", glow: "#fff0b3" },
} as const;

export type SceneName = keyof typeof SCENES;
export const SCENE_ORDER: SceneName[] = ["dusk", "day", "night", "dawn"];

function pines(count: number, y: number, h: number, w: number, seed: number) {
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = ((i * 97 + seed * 31) % 100) * 12 + (i % 3) * 7;
    const hh = h * (0.7 + ((i * 13 + seed) % 10) / 25);
    out.push(`M${x} ${y} L${x + w / 2} ${y - hh} L${x + w} ${y} Z`);
  }
  return out.join(" ");
}

export function ForestScene({
  scene = "dusk",
  animated = false,
  className = "",
  showCabin = true,
}: {
  scene?: SceneName;
  animated?: boolean;
  className?: string;
  showCabin?: boolean;
}) {
  const p = SCENES[scene];
  const id = `s-${scene}`;
  const isNight = scene === "night" || scene === "dusk";
  return (
    <svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} />
          <stop offset="1" stopColor={p.sky[1]} />
        </linearGradient>
        <radialGradient id={`${id}-sun`}>
          <stop offset="0" stopColor={p.sun} />
          <stop offset="0.35" stopColor={p.sun} stopOpacity="0.6" />
          <stop offset="1" stopColor={p.sun} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-win`}>
          <stop offset="0" stopColor={p.glow} />
          <stop offset="1" stopColor={p.glow} stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1200" height="700" fill={`url(#${id}-sky)`} />

      {isNight &&
        Array.from({ length: 40 }, (_, i) => (
          <circle
            key={i}
            cx={(i * 173) % 1200}
            cy={(i * 59) % 300}
            r={i % 4 === 0 ? 1.8 : 1}
            fill="#fff"
            className={animated ? "animate-twinkle" : ""}
            style={{ animationDelay: `${(i % 7) * 0.6}s`, opacity: 0.7 }}
          />
        ))}

      <g className={animated ? "animate-sun" : ""}>
        <circle cx="880" cy="230" r="190" fill={`url(#${id}-sun)`} />
        <circle cx="880" cy="230" r="58" fill={p.sun} />
      </g>

      {animated && (
        <g className="animate-clouds" opacity="0.55">
          <ellipse cx="200" cy="160" rx="120" ry="22" fill="#fff" opacity="0.35" />
          <ellipse cx="560" cy="110" rx="160" ry="20" fill="#fff" opacity="0.25" />
          <ellipse cx="1050" cy="180" rx="110" ry="18" fill="#fff" opacity="0.3" />
        </g>
      )}

      <g className={animated ? "parallax-far" : ""}>
        <path d="M0 420 L160 300 L300 380 L470 250 L640 370 L820 270 L1000 360 L1200 290 L1200 700 L0 700 Z" fill={p.far} />
      </g>
      <g className={animated ? "parallax-mid" : ""}>
        <path d="M0 500 L200 400 L380 470 L560 390 L760 480 L960 410 L1200 470 L1200 700 L0 700 Z" fill={p.mid} />
        <path d={pines(26, 520, 120, 40, 3)} fill={p.mid} />
      </g>

      {showCabin && (
        <g className={animated ? "parallax-mid" : ""}>
        <g transform="translate(790 450)">
          {animated && (
            <g className="animate-smoke" fill="#fff" opacity="0.5">
              <circle cx="168" cy="-30" r="10" />
              <circle cx="176" cy="-55" r="14" />
              <circle cx="170" cy="-85" r="18" />
            </g>
          )}
          <rect x="155" y="-20" width="22" height="50" fill={p.near} />
          <path d="M20 60 L120 -15 L220 60 Z" fill={p.near} />
          <rect x="40" y="55" width="160" height="90" fill={p.near} />
          <circle cx="90" cy="95" r="60" fill={`url(#${id}-win)`} className={animated ? "animate-flicker" : ""} />
          <rect x="72" y="80" width="34" height="30" rx="3" fill={p.glow} className={animated ? "animate-flicker" : ""} />
          <rect x="140" y="85" width="34" height="60" rx="3" fill={p.glow} opacity="0.75" />
        </g>
        </g>
      )}

      <g className={animated ? "parallax-near" : ""}>
        <path d={pines(18, 720, 260, 90, 7)} fill={p.near} />
        <path d="M0 640 Q300 600 600 640 T1200 630 L1200 700 L0 700 Z" fill={p.near} />
      </g>
    </svg>
  );
}
