import { coordenadaValida, type Foto } from './tipos';

const TEXTOS = ['archivo', 'fecha', 'zona', 'titulo', 'estilo', 'anio'] as const;
const NUMEROS = ['latGps', 'lonGps', 'altitud', 'rumbo'] as const;

/** Las fotos sin ubicación se exportan con geometry: null, que es GeoJSON válido (RFC 7946). */
export function aGeoJSON(fotos: Foto[]) {
  return {
    type: 'FeatureCollection' as const,
    features: fotos.map((f) => ({
      type: 'Feature' as const,
      id: f.id,
      geometry: f.lat === null || f.lon === null ? null : { type: 'Point' as const, coordinates: [f.lon, f.lat] },
      properties: Object.fromEntries([...TEXTOS, ...NUMEROS].map((k) => [k, f[k]])),
    })),
  };
}

export function desdeGeoJSON(texto: string): Foto[] {
  let g: any;
  try { g = JSON.parse(texto); } catch { throw new Error('El archivo no es un JSON válido.'); }
  if (g?.type !== 'FeatureCollection' || !Array.isArray(g.features)) {
    throw new Error('El archivo no es una FeatureCollection de GeoJSON.');
  }
  return g.features.map((f: any, i: number): Foto => {
    const p = f?.properties ?? {};
    const [lon, lat] = f?.geometry?.type === 'Point' ? f.geometry.coordinates ?? [] : [];
    const ok = coordenadaValida(lat, lon);
    const texto = (k: string) => (typeof p[k] === 'string' ? p[k].slice(0, 300) : '');
    const num = (k: string) => (typeof p[k] === 'number' ? p[k] : null);
    const fecha = texto('fecha');
    return {
      id: typeof f?.id === 'string' ? f.id : `importada-${i}-${lat}-${lon}`,
      archivo: texto('archivo'),
      lat: ok ? lat : null,
      lon: ok ? lon : null,
      latGps: num('latGps'), lonGps: num('lonGps'), altitud: num('altitud'), rumbo: num('rumbo'),
      fecha: /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(fecha) ? fecha : null,
      zona: texto('zona') || null,
      titulo: texto('titulo'), estilo: texto('estilo'), anio: texto('anio'),
      miniatura: null,
    };
  });
}

/** Al importar se respetan las miniaturas que ya están en este navegador. */
export function fusionar(actuales: Foto[], importadas: Foto[]): Foto[] {
  const previas = new Map(actuales.map((f) => [f.id, f]));
  return importadas.map((f) => ({ ...f, miniatura: previas.get(f.id)?.miniatura ?? null }));
}
