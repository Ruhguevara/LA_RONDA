import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fechaLocal, leerExif } from '../src/exif';

// archivo, lat, lon, altitud, rumbo, hora local
const ESPERADO: [string, number, number, number, number, string][] = [
  ['PXL_20261024_165133509.MP.jpg', 20.6742, -103.351083, 1537.72, 172, '10:51:33'],
  ['PXL_20261024_173319819.MP.jpg', 20.673794, -103.348056, 1532.09, 258, '11:33:19'],
  ['PXL_20261024_173925379.MP.jpg', 20.675031, -103.348011, 1533, 185, '11:39:25'],
  ['PXL_20261024_184343458.MP.jpg', 20.67595, -103.342894, 1534.75, 90, '12:43:43'],
  ['PXL_20261024_184833669.MP.jpg', 20.675233, -103.341742, 1529.91, 112, '12:48:33'],
  ['PXL_20261024_185538113.jpg', 20.675236, -103.341536, 1526.8, 107, '12:55:38'],
];

describe('leerExif', () => {
  it.each(ESPERADO)('%s', async (archivo, lat, lon, altitud, rumbo, hora) => {
    const e = await leerExif(readFileSync(`data/seed/${archivo}`));
    expect(Math.abs(e.lat! - lat)).toBeLessThan(1e-5);
    expect(Math.abs(e.lon! - lon)).toBeLessThan(1e-5);
    expect(e.altitud).toBeCloseTo(altitud, 2);
    expect(e.rumbo).toBeCloseTo(rumbo, 2);
    expect(e.fecha).toBe(`2026-10-24T${hora}`);
    expect(e.zona).toBe('-06:00');
  });

  it('una foto sin EXIF o un archivo dañado no rompen nada', async () => {
    const jpegSinExif = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');
    for (const datos of [jpegSinExif, Buffer.from('no soy una foto')]) {
      expect(await leerExif(datos)).toEqual({ lat: null, lon: null, altitud: null, rumbo: null, fecha: null, zona: null });
    }
  });

  it('rechaza fechas vacías', () => {
    expect(fechaLocal('0000:00:00 00:00:00')).toBeNull();
    expect(fechaLocal(undefined)).toBeNull();
  });
});
