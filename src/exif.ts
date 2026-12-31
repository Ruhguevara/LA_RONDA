import exifr from 'exifr';
import { coordenadaValida } from './tipos';

export interface DatosExif {
  lat: number | null;
  lon: number | null;
  altitud: number | null;
  rumbo: number | null;
  fecha: string | null;
  zona: string | null;
}

const VACIO: DatosExif = { lat: null, lon: null, altitud: null, rumbo: null, fecha: null, zona: null };

const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** "2026:10:24 10:51:33" -> "2026-10-24T10:51:33". Se conserva como texto para no mover la zona horaria. */
export function fechaLocal(v: unknown): string | null {
  const m = typeof v === 'string' && /^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/.exec(v);
  return m && m[1] !== '0000' ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}` : null;
}

/** Lee el EXIF del archivo ORIGINAL. Un archivo sin EXIF o dañado devuelve todo en null. */
export async function leerExif(origen: Blob | ArrayBuffer | Uint8Array): Promise<DatosExif> {
  let t: Record<string, unknown> | undefined;
  try {
    t = await exifr.parse(origen, { tiff: true, exif: true, gps: true, reviveValues: false, translateValues: false });
  } catch {
    return VACIO;
  }
  if (!t) return VACIO;
  const hayGps = coordenadaValida(t.latitude, t.longitude);
  const altitud = numero(t.GPSAltitude);
  const ref = t.GPSAltitudeRef;
  const bajoElMar = (typeof ref === 'number' ? ref : (ref as Uint8Array | undefined)?.[0]) === 1;
  return {
    lat: hayGps ? (t.latitude as number) : null,
    lon: hayGps ? (t.longitude as number) : null,
    altitud: altitud !== null && bajoElMar ? -altitud : altitud,
    rumbo: numero(t.GPSImgDirection),
    fecha: fechaLocal(t.DateTimeOriginal),
    zona: typeof t.OffsetTimeOriginal === 'string' ? t.OffsetTimeOriginal : null,
  };
}
