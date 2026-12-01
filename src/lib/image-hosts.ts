/**
 * Hosts cuyas fotos optimiza next/image en nuestro servidor: el de Supabase
 * Storage y los de IMAGE_HOSTS (separados por coma). Las fotos de cualquier
 * otro host se muestran directo desde su origen, sin pasar por el servidor,
 * para que /_next/image no sirva de proxy abierto a cualquier URL.
 * Se usa tanto en next.config.ts como en los componentes.
 */
export function allowedImageHosts(env: Record<string, string | undefined> = process.env): string[] {
  const hosts = new Set<string>();
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  if (supabaseUrl) {
    try {
      hosts.add(new URL(supabaseUrl).hostname);
    } catch {
      // URL inválida: config.ts ya avisará.
    }
  }
  for (const h of (env.IMAGE_HOSTS ?? "").split(",")) {
    const host = h.trim().toLowerCase();
    if (/^[a-z0-9.-]+$/.test(host)) hosts.add(host);
  }
  return [...hosts];
}

export function isOptimizableImage(src: string, hosts: string[] = allowedImageHosts()): boolean {
  try {
    const url = new URL(src);
    return url.protocol === "https:" && hosts.includes(url.hostname);
  } catch {
    return false;
  }
}
