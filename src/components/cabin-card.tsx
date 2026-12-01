import Image from "next/image";
import Link from "next/link";
import { formatMXN } from "@/lib/format";
import { isOptimizableImage } from "@/lib/image-hosts";
import type { Cabin } from "@/lib/types";
import { ForestScene, SCENE_ORDER } from "./forest-scene";
import { Tilt } from "./motion";

/** Foto principal o, si aún no hay fotos, un paisaje ilustrado. */
export function CabinPhoto({
  cabin,
  index = 0,
  className = "",
  priority = false,
  animated = false,
}: {
  cabin: Cabin;
  index?: number;
  className?: string;
  priority?: boolean;
  animated?: boolean;
}) {
  const src = cabin.images[index];
  if (src) {
    return (
      <div className={`relative overflow-hidden bg-line ${className}`}>
        {isOptimizableImage(src) ? (
          <Image src={src} alt={cabin.name} fill sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" priority={priority} />
        ) : (
          // Host no autorizado para optimizar: el navegador la carga directo de su origen.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={cabin.name} className="absolute inset-0 h-full w-full object-cover" loading={priority ? "eager" : "lazy"} referrerPolicy="no-referrer" />
        )}
      </div>
    );
  }
  const scene = SCENE_ORDER[(cabin.sortOrder + index + SCENE_ORDER.length - 1) % SCENE_ORDER.length];
  return (
    <div className={`scene-static relative overflow-hidden ${className}`} role="img" aria-label={`Ilustración de ${cabin.name}`}>
      <ForestScene scene={scene} animated={animated} className="absolute inset-0 h-full w-full transition duration-700 group-hover:scale-110" />
    </div>
  );
}

export function CabinCard({ cabin }: { cabin: Cabin }) {
  return (
    <Tilt className="rounded-2xl">
      <Link href={`/cabanas/${cabin.slug}`} className="group card block overflow-hidden">
        <div className="relative">
          <CabinPhoto cabin={cabin} className="aspect-[4/3]" animated />
          <span className="absolute top-3 left-3 rounded-full bg-black/40 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
            {cabin.location.split(",")[0]}
          </span>
          {cabin.weekendPrice != null && (
            <span className="absolute top-3 right-3 rounded-full bg-clay px-3 py-1 text-xs font-semibold text-white shadow">
              Reserva directa
            </span>
          )}
        </div>
        <div className="p-4">
          <h3 className="font-display text-lg font-semibold text-pine transition group-hover:text-clay">{cabin.name}</h3>
          <p className="mt-1 line-clamp-2 text-sm text-muted">{cabin.shortDescription}</p>
          <div className="mt-3 flex items-end justify-between">
            <p className="text-xs text-muted">
              Hasta {cabin.maxGuests} huéspedes · {cabin.bedrooms} {cabin.bedrooms === 1 ? "recámara" : "recámaras"}
            </p>
            <p className="text-right text-sm">
              <span className="text-muted">desde </span>
              <span className="font-semibold text-ink">{formatMXN(cabin.basePrice)}</span>
            </p>
          </div>
          <p className="mt-3 flex items-center gap-1 text-sm font-semibold text-clay">
            Ver fechas disponibles <span className="transition group-hover:translate-x-1">→</span>
          </p>
        </div>
      </Link>
    </Tilt>
  );
}
