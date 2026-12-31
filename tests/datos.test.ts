import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { agruparPorDia, nombreDia, recorridos } from '../src/dias';
import { aGeoJSON, desdeGeoJSON, fusionar } from '../src/geojson';
import { StoreLocal } from '../src/store';
import type { Foto } from '../src/tipos';

const foto = (id: string, c: Partial<Foto> = {}): Foto => ({
  id, archivo: `${id}.jpg`, lat: 20.67, lon: -103.35, latGps: 20.67, lonGps: -103.35, altitud: 1530, rumbo: 90,
  fecha: '2026-10-24T10:00:00', zona: '-06:00', titulo: 'Hotel del Parque', estilo: 'Art Déco', anio: 'CI 1910', miniatura: null, ...c,
});

describe('GeoJSON', () => {
  it('ida y vuelta conserva todo, incluidas las fotos sin ubicación', () => {
    const fotos = [foto('a'), foto('b', { lat: null, lon: null, latGps: null, lonGps: null, fecha: null, zona: null })];
    expect(desdeGeoJSON(JSON.stringify(aGeoJSON(fotos)))).toEqual(fotos);
  });
  it('rechaza archivos que no son GeoJSON y descarta coordenadas imposibles', () => {
    expect(() => desdeGeoJSON('{')).toThrow();
    expect(() => desdeGeoJSON('{"type":"Point"}')).toThrow();
    const malo = { type: 'FeatureCollection', features: [{ geometry: { type: 'Point', coordinates: [999, 'x'] }, properties: { titulo: 5 } }] };
    expect(desdeGeoJSON(JSON.stringify(malo))[0]).toMatchObject({ lat: null, lon: null, titulo: '' });
  });
  it('importar no borra las miniaturas existentes', () => {
    const miniatura = new Blob(['x']);
    expect(fusionar([foto('a', { miniatura })], [foto('a', { titulo: 'Nuevo' })])[0]).toMatchObject({ titulo: 'Nuevo', miniatura });
  });
});

describe('días y recorridos', () => {
  const fotos = [
    foto('2', { fecha: '2026-10-24T12:00:00', lon: -103.2 }), foto('1', { fecha: '2026-10-24T09:00:00', lon: -103.1 }),
    foto('3', { fecha: '2026-08-29T10:00:00' }), foto('4', { fecha: null }),
  ];
  it('agrupa del día más reciente al más antiguo', () => {
    expect(agruparPorDia(fotos).map(([d, f]) => [d, f.map((x) => x.id)])).toEqual([
      ['2026-10-24', ['1', '2']], ['2026-08-29', ['3']], ['', ['4']],
    ]);
    expect(nombreDia('2026-10-24')).toMatch(/^Sábado.*24 de octubre de 2026$/);
  });
  it('traza cada día por separado, en orden de captura', () => {
    expect(recorridos(fotos)).toEqual([[[-103.1, 20.67], [-103.2, 20.67]]]);
  });
});

it('StoreLocal guarda, cambia y borra', async () => {
  const s = new StoreLocal('prueba');
  await s.guardar([foto('a'), foto('b')]);
  await s.cambiar('a', { titulo: 'Casa' });
  expect((await s.todas()).map((f) => f.titulo)).toEqual(['Casa', 'Hotel del Parque']);
  await s.borrar('a');
  expect(await s.todas()).toHaveLength(1);
  await s.borrarTodo();
  expect(await s.todas()).toHaveLength(0);
});
