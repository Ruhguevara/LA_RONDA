export interface Foto {
  /** nombre + tamaño: permite detectar recargas y volver a unir fotos con un respaldo importado. */
  id: string;
  archivo: string;
  /** Posición mostrada en el mapa. null = "Sin ubicación". */
  lat: number | null;
  lon: number | null;
  /** Posición original del EXIF; nunca se modifica al mover el pin. */
  latGps: number | null;
  lonGps: number | null;
  altitud: number | null;
  /** Grados hacia donde apuntaba la cámara. */
  rumbo: number | null;
  /** Hora local de captura, "2026-10-24T10:51:33". Sin convertir a otra zona horaria. */
  fecha: string | null;
  /** "-06:00" */
  zona: string | null;
  titulo: string;
  estilo: string;
  /** Texto libre: "1940", "CI 1910", "SIGLO XIX". */
  anio: string;
  /** Copia reducida y sin EXIF. */
  miniatura: Blob | null;
}

export type Coordenada = { lat: number; lon: number };

export const ESTILOS = [
  'Virreinal', 'Barroco', 'Neoclásico', 'Ecléctico', 'Art Nouveau', 'Art Déco', 'Regionalista',
  'Funcionalista', 'Contemporáneo', 'Neogótico', 'Neoindigenista', 'Neomudéjar', 'Neovirreinal',
  'Espacio público',
];

export const coordenadaValida = (lat: unknown, lon: unknown): boolean =>
  typeof lat === 'number' && typeof lon === 'number' &&
  Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);

export const idDe = (archivo: string, bytes: number): string => `${archivo}-${bytes}`;
