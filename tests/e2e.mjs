// Prueba la app compilada en Chrome real. Requiere Chrome instalado: npm run test:e2e
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const ZIP = 'imgs/test/LR1.zip';
const servidor = await preview({ preview: { port: 4179 } });
const navegador = await chromium.launch({ channel: process.env.CHROME_PATH ? undefined : 'chrome', executablePath: process.env.CHROME_PATH, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
mkdirSync('capturas', { recursive: true });
const errores = [];

async function abrir(viewport, estiloOk = true) {
  const ctx = await navegador.newContext({ viewport, hasTouch: viewport.width < 500, acceptDownloads: true, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(e.stack));
  p.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errores.push(m.text()));
  // Las pruebas no dependen del servicio de mapas.
  if (!process.env.MAPA_REAL) await p.route('**/tiles.openfreemap.org/**', (r) => estiloOk
    ? r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'base', type: 'background', paint: { 'background-color': '#e8e8e8' } }] } })
    : r.abort());
  await p.goto('http://localhost:4179/');
  return p;
}
const texto = (p, s) => p.locator(s).innerText();

try {
  const p = await abrir({ width: 1280, height: 800 });
  await p.screenshot({ path: 'capturas/vacio.png' });

  const t0 = Date.now();
  await p.setInputFiles('#archivos', ZIP);
  await p.waitForSelector('.fila');
  await p.waitForSelector('#progreso', { state: 'hidden' });
  console.log(`6 fotos en ${Date.now() - t0} ms`);
  assert.equal(await p.locator('.fila').count(), 6);
  assert.match(await texto(p, '#aviso'), /^6 fotos cargadas/);

  // Las dos placas a ~21 m se separan al acercar.
  await p.locator('.fila').last().click();
  await p.waitForTimeout(500);
  assert.equal(await p.locator('.pin-foto').evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.left > 400 && r.right < 1280 && r.top > 0 && r.bottom < 800; }).length), 2);
  await p.screenshot({ path: 'capturas/ficha.png' });

  // Editar y persistir tras recargar.
  await p.fill('[name=titulo]', 'Templo de San Juan de Dios');
  await p.fill('[name=estilo]', 'Barroco');
  await p.fill('[name=anio]', '1750');
  await p.locator('.volver').click();
  assert.match(await texto(p, '.fila >> nth=5'), /Templo de San Juan de Dios[\s\S]*Barroco, 1750/);
  await p.reload();
  await p.waitForSelector('.fila');
  assert.match(await texto(p, '.fila >> nth=5'), /Templo de San Juan de Dios/);

  // La miniatura guardada mide 800 px y no lleva EXIF.
  const mini = await p.evaluate(() => new Promise((ok) => {
    const r = indexedDB.open('la-ronda');
    r.onsuccess = () => { const q = r.result.transaction('fotos').objectStore('fotos').getAll(); q.onsuccess = async () => {
      const b = q.result[0].miniatura; const i = await createImageBitmap(b);
      ok({ lado: Math.max(i.width, i.height), exif: new TextDecoder('latin1').decode(await b.arrayBuffer()).includes('Exif\0') }); }; };
  }));
  assert.deepEqual(mini, { lado: 800, exif: false });

  // Recorrido, filtro y popup.
  await p.check('#trazo');
  await p.waitForTimeout(500);
  await p.screenshot({ path: 'capturas/recorrido.png' });
  await p.locator('.pin-foto').first().click();
  await p.waitForSelector('.globo');
  await p.screenshot({ path: 'capturas/popup.png' });

  // Repetidas no se duplican; una foto sin GPS se coloca con un toque.
  await p.setInputFiles('#archivos', [ZIP]);
  await p.waitForFunction(() => /ya estaban/.test(document.querySelector('#aviso').textContent));
  assert.equal(await p.locator('.fila').count(), 6);
  const sinExif = Buffer.from(await p.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = c.height = 50; c.getContext('2d').fillRect(0, 0, 50, 50);
    return [...new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, 'image/jpeg'))).arrayBuffer())];
  }));
  await p.setInputFiles('#archivos', [{ name: 'sin-exif.jpg', mimeType: 'image/jpeg', buffer: sinExif }, { name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }]);
  await p.waitForSelector('h2:has-text("Sin ubicación")');
  assert.match(await texto(p, '#aviso'), /nota\.txt/);
  await p.locator('.fila', { hasText: 'sin-exif' }).click();
  await p.mouse.click(1000, 500);
  await p.waitForFunction(() => /^20\.|^-?\d+\.\d{6}, /.test([...document.querySelectorAll('dd')].map((d) => d.textContent).find((t) => /\d, -/.test(t)) ?? ''));
  await p.locator('#colocar-listo').click();
  await p.locator('.volver').click();
  assert.equal(await p.locator('h2:has-text("Sin ubicación")').count(), 0);

  // Arrastrar un pin y volver al GPS original.
  await p.locator('.fila').first().click();
  const coord = () => texto(p, 'dd >> nth=1');
  const antes = await coord();
  await p.click('text=Mover el pin');
  await p.waitForTimeout(400);
  const caja = await p.locator('.maplibregl-marker[class*=draggable], .maplibregl-marker:not(.pin)').first().boundingBox();
  await p.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await p.mouse.down();
  await p.mouse.move(caja.x + 80, caja.y + 60, { steps: 6 });
  await p.mouse.up();
  await p.waitForSelector('text=Volver al GPS de la foto');
  assert.notEqual(await coord(), antes);
  await p.click('text=Volver al GPS de la foto');
  await p.waitForSelector('text=Volver al GPS de la foto', { state: 'detached' });
  assert.equal(await coord(), antes);
  await p.locator('.volver').click();

  // Exportar, borrar todo, importar y recuperar imágenes conservando los datos.
  const [descarga] = await Promise.all([p.waitForEvent('download'), p.click('#exportar')]);
  const geo = readFileSync(await descarga.path());
  assert.equal(JSON.parse(geo).features.length, 7);
  await p.click('#borrar-todo');
  await p.click('#confirmar button[value=no]');
  assert.equal(await p.locator('.fila').count(), 7);
  await p.click('#borrar-todo');
  await p.click('#confirmar-si');
  await p.waitForSelector('.vacio');
  await p.setInputFiles('#respaldo', { name: 'r.geojson', mimeType: 'application/json', buffer: geo });
  await p.waitForFunction(() => document.querySelectorAll('.fila').length === 7);
  await p.setInputFiles('#archivos', ZIP);
  await p.waitForFunction(() => document.querySelectorAll('.fila img').length === 6);
  assert.equal(await p.locator('.fila', { hasText: 'Templo de San Juan de Dios' }).count(), 1);

  // Borrar una foto.
  await p.locator('.fila', { hasText: 'sin-exif' }).click();
  await p.click('text=Borrar foto');
  await p.click('#confirmar-si');
  await p.waitForFunction(() => document.querySelectorAll('.fila').length === 6);

  // Teléfono, y sin servicio de mapas.
  const m = await abrir({ width: 390, height: 844 }, false);
  await m.setInputFiles('#archivos', ZIP);
  await m.waitForSelector('.fila');
  await m.waitForSelector('#progreso', { state: 'hidden' });
  assert.ok(await m.locator('.pin').count() > 0, 'los pines funcionan sin mapa base');
  assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desborde horizontal');
  await m.screenshot({ path: 'capturas/movil.png' });
  await m.locator('.fila').first().tap();
  await m.click('text=Mover el pin');
  await m.waitForTimeout(400);
  await m.screenshot({ path: 'capturas/movil-ficha.png' });

  assert.deepEqual(errores, []);
  console.log('E2E: todo en orden');
} finally {
  await navegador.close();
  await servidor.close();
}
