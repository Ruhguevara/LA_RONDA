import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { unzipSync } from 'fflate';

/** Extrae imgs/test/LR1.zip en data/seed (carpeta fuera de git) la primera vez. */
export default function () {
  if (existsSync('data/seed') && readdirSync('data/seed').length) return;
  mkdirSync('data/seed', { recursive: true });
  for (const [ruta, bytes] of Object.entries(unzipSync(readFileSync('imgs/test/LR1.zip')))) {
    const nombre = ruta.split('/').pop()!;
    if (/\.jpg$/i.test(nombre) && !ruta.startsWith('__MACOSX')) writeFileSync(`data/seed/${nombre}`, bytes);
  }
}
