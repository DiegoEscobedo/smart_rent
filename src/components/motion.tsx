"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** Aparece con animación cuando entra a la pantalla. */
export function Reveal({
  children,
  delay = 0,
  effect = "up",
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  effect?: "up" | "left" | "right" | "zoom" | "blur";
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    (window as unknown as { __revealReady?: boolean }).__revealReady = true;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} data-reveal={effect} data-shown={shown} style={{ transitionDelay: `${delay}ms` } as CSSProperties} className={className}>
      {children}
    </div>
  );
}

/** Tarjeta que se inclina en 3D siguiendo el cursor, con brillo. */
export function Tilt({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  function onMove(e: React.PointerEvent) {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--rx", `${(0.5 - y) * 10}deg`);
    el.style.setProperty("--ry", `${(x - 0.5) * 12}deg`);
    el.style.setProperty("--gx", `${x * 100}%`);
    el.style.setProperty("--gy", `${y * 100}%`);
  }
  function onLeave() {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }
  return (
    <div ref={ref} onPointerMove={onMove} onPointerLeave={onLeave} className={`tilt ${className}`}>
      {children}
    </div>
  );
}

/** Mueve las capas `.parallax-*` del hero según el scroll y el mouse. */
export function ParallaxHero({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Sólo con mouse: en pantallas táctiles el scroll va en otro hilo y mover
    // capas desde JavaScript se ve "trabado" detrás del dedo.
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reducedMotion) return;
    let mx = 0;
    let raf = 0;
    const update = () => {
      raf = 0;
      const s = Math.min(window.scrollY, 900);
      el.style.setProperty("--scroll", String(s));
      el.style.setProperty("--mx", String(mx));
    };
    const onScroll = () => (raf ||= requestAnimationFrame(update));
    const onMouse = (e: MouseEvent) => {
      mx = e.clientX / window.innerWidth - 0.5;
      onScroll();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("mousemove", onMouse, { passive: true });
    update();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("mousemove", onMouse);
      cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

/** Número que cuenta hacia arriba al aparecer. */
export function CountUp({ to, suffix = "", duration = 1600 }: { to: number; suffix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  // Empieza con el valor final para que se vea aunque no cargue el JavaScript.
  const [value, setValue] = useState(to);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.getBoundingClientRect().top > window.innerHeight) setValue(0);
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (t: number) => {
        const k = Math.min(1, (t - start) / duration);
        setValue(Math.round(to * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to, duration]);
  return (
    <span ref={ref}>
      {value.toLocaleString("es-MX")}
      {suffix}
    </span>
  );
}

/** Luciérnagas flotando (posiciones fijas para evitar diferencias de hidratación). */
export function Fireflies({ count = 28 }: { count?: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="firefly"
          style={
            {
              left: `${(i * 37) % 100}%`,
              top: `${35 + ((i * 53) % 60)}%`,
              animationDelay: `${(i % 9) * 0.7}s, ${(i % 5) * 0.5}s`,
              animationDuration: `${7 + (i % 6)}s, ${2 + (i % 3)}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
