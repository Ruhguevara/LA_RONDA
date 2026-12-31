import { leerExif } from './exif';
import { idDe, type Foto } from './tipos';

const LADO = 800;
const ES_FOTO = /\.(jpe?g|heic|heif|png|webp|avif)$/i;
const MIME: Record<string, string> = { heic: 'image/heic', heif: 'image/heif', png: 'image/png', webp: 'image/webp', avif: 'image/avif' };

/** Re-codificar en canvas reduce la foto y descarta todo el EXIF. null si el navegador no abre el formato. */
async function miniatura(archivo: Blob): Promise<Blob | null> {
  try {
    const img = await createImageBitmap(archivo);
    const escala = Math.min(1, LADO / Math.max(img.width, img.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(img.width * escala);
    lienzo.height = Math.round(img.height * escala);
    const ctx = lienzo.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    img.close();
    return await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.82));
  } catch {
    return null;
  }
}

/** Abre los .zip y deja solo fotos. */
export async function expandir(archivos: File[]): Promise<{ fotos: File[]; ignorados: string[] }> {
  const fotos: File[] = [];
  const ignorados: string[] = [];
  for (const a of archivos) {
    if (/\.zip$/i.test(a.name)) {
      try {
        const { unzip } = await import('fflate');
        const datos = new Uint8Array(await a.arrayBuffer());
        const contenido = await new Promise<Record<string, Uint8Array>>((ok, mal) =>
          unzip(datos, { filter: (f) => ES_FOTO.test(f.name) && !f.name.startsWith('__MACOSX') }, (e, r) => (e ? mal(e) : ok(r))));
        for (const [ruta, bytes] of Object.entries(contenido)) {
          const nombre = ruta.split('/').pop()!;
          const ext = nombre.split('.').pop()!.toLowerCase();
          fotos.push(new File([bytes as BlobPart], nombre, { type: MIME[ext] ?? 'image/jpeg' }));
        }
      } catch {
        ignorados.push(a.name);
      }
    } else if (ES_FOTO.test(a.name) || a.type.startsWith('image/')) fotos.push(a);
    else ignorados.push(a.name);
  }
  return { fotos, ignorados };
}

export async function procesar(archivo: File): Promise<Foto> {
  const e = await leerExif(archivo);
  return {
    id: idDe(archivo.name, archivo.size), archivo: archivo.name,
    ...e, latGps: e.lat, lonGps: e.lon,
    titulo: '', estilo: '', anio: '',
    miniatura: await miniatura(archivo),
  };
}
