import type { Foto } from './tipos';

export const diaDe = (f: Foto): string => f.fecha?.slice(0, 10) ?? '';

const LARGO = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function nombreDia(dia: string): string {
  if (!dia) return 'Sin fecha';
  const s = LARGO.format(new Date(`${dia}T00:00:00Z`));
  return s[0].toUpperCase() + s.slice(1);
}

/** Días del más reciente al más antiguo; dentro de cada día, en el orden en que se caminó. */
export function agruparPorDia(fotos: Foto[]): [string, Foto[]][] {
  const grupos = new Map<string, Foto[]>();
  for (const f of [...fotos].sort((a, b) => (a.fecha ?? '').localeCompare(b.fecha ?? ''))) {
    const d = diaDe(f);
    grupos.set(d, [...(grupos.get(d) ?? []), f]);
  }
  return [...grupos].sort(([a], [b]) => b.localeCompare(a));
}

/** Un trazo [lon, lat][] por día, con las fotos ubicadas en orden de captura. */
export function recorridos(fotos: Foto[]): [number, number][][] {
  return agruparPorDia(fotos)
    .filter(([dia]) => dia)
    .map(([, fs]) => fs.filter((f) => f.lat !== null).map((f): [number, number] => [f.lon!, f.lat!]))
    .filter((t) => t.length > 1);
}
