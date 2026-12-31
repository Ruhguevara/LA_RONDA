import '@fontsource-variable/sofia-sans';
import '@fontsource-variable/sofia-sans-extra-condensed';
import './estilos.css';
import { expandir, procesar } from './carga';
import { agruparPorDia, diaDe, nombreDia } from './dias';
import { aGeoJSON, desdeGeoJSON, fusionar } from './geojson';
import { Mapa } from './mapa';
import { StoreLocal, type FotoStore } from './store';
import { ESTILOS, idDe, type Coordenada, type Foto } from './tipos';

const store: FotoStore = new StoreLocal();
let fotos: Foto[] = [];
let abierta: string | null = null;
let moviendo: string | null = null;
let ocupado = false;

// --- utilidades de interfaz ---
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Crea elementos sin innerHTML: los textos importados nunca se interpretan como HTML. */
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...hijos: (Node | string)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  Object.assign(el, props);
  el.append(...hijos);
  return el;
}

const urls = new Map<string, { blob: Blob; url: string }>();
function urlDe(f: Foto): string | null {
  const previa = urls.get(f.id);
  if (previa && previa.blob === f.miniatura) return previa.url;
  if (previa) { URL.revokeObjectURL(previa.url); urls.delete(f.id); }
  if (!f.miniatura) return null;
  const url = URL.createObjectURL(f.miniatura);
  urls.set(f.id, { blob: f.miniatura, url });
  return url;
}

const nombreDe = (f: Foto) => f.titulo || 'Placa sin título';
const horaDe = (f: Foto) => f.fecha?.slice(11, 16) ?? '';
const resumen = (f: Foto) => [f.estilo, f.anio].filter(Boolean).join(', ');
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

function avisar(texto: string) {
  $('aviso').textContent = texto;
  $('aviso').hidden = !texto;
}

function confirmar(texto: string, accion: string): Promise<boolean> {
  const d = $<HTMLDialogElement>('confirmar');
  $('confirmar-texto').textContent = texto;
  $('confirmar-si').textContent = accion;
  d.returnValue = 'no';
  d.showModal();
  return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue === 'si'), { once: true }));
}

function foto(f: Foto, clase: string) {
  const url = urlDe(f);
  return url ? h('img', { src: url, className: clase, alt: `Foto de ${nombreDe(f)}` }) : h('span', { className: `${clase} sin-foto` });
}

// --- mapa ---
const mapa = new Mapa({
  contenedor: $('mapa'), urlDe, nombreDe,
  alMover: (id, c) => void mover(id, c),
  alFallarBase: () => avisar('No se pudo cargar el mapa de calles. Revisa tu conexión y recarga la página; tus fotos siguen aquí.'),
  contenidoPopup: (f) => {
    const editar = h('button', { type: 'button', textContent: 'Ver y editar' });
    editar.addEventListener('click', () => { mapa.cerrarPopup(); abrir(f.id); });
    return h('div', { className: 'globo' }, foto(f, 'globo-foto'), h('strong', {}, nombreDe(f)),
      ...(resumen(f) ? [h('span', {}, resumen(f))] : []),
      h('span', {}, f.fecha ? `${nombreDia(diaDe(f))}, ${horaDe(f)}` : 'Sin fecha'), editar);
  },
});

const visibles = () => {
  const dia = $<HTMLSelectElement>('dia').value;
  return dia === 'todos' || !dia ? fotos : fotos.filter((f) => (diaDe(f) || 'sin') === dia);
};

function refrescarMapa() { mapa.mostrar(visibles(), $<HTMLInputElement>('trazo').checked); }

// --- panel ---
function refrescar() {
  const select = $<HTMLSelectElement>('dia');
  const elegido = select.value;
  const dias = agruparPorDia(fotos);
  select.replaceChildren(h('option', { value: 'todos' }, 'Todos los días'),
    ...dias.map(([d, fs]) => h('option', { value: d || 'sin' }, `${nombreDia(d)} (${fs.length})`)));
  if ([...select.options].some((o) => o.value === elegido)) select.value = elegido;
  $('filtros').hidden = !fotos.length || abierta !== null;
  $<HTMLButtonElement>('exportar').disabled = $<HTMLButtonElement>('borrar-todo').disabled = !fotos.length;
  const f = fotos.find((x) => x.id === abierta);
  $('contenido').replaceChildren(...(f ? ficha(f) : lista()));
  refrescarMapa();
}

function lista(): HTMLElement[] {
  if (!fotos.length) {
    return [h('div', { className: 'vacio' },
      h('p', {}, 'Carga fotos de placas y cada una aparecerá en el lugar donde la tomaste.'),
      h('p', {}, 'Desde Android, elige las fotos con la app Archivos o súbelas en un .zip: el selector de fotos del teléfono les quita la ubicación.'))];
  }
  const vs = visibles();
  const sin = vs.filter((f) => f.lat === null);
  const grupos = agruparPorDia(vs.filter((f) => f.lat !== null));
  return [
    ...(sin.length ? [grupo('Sin ubicación', sin)] : []),
    ...grupos.map(([d, fs]) => grupo(nombreDia(d), fs)),
  ];
}

function grupo(titulo: string, fs: Foto[]) {
  return h('section', { className: 'grupo' },
    h('h2', {}, titulo, h('span', {}, plural(fs.length, 'placa', 'placas'))),
    h('ul', {}, ...fs.map((f) => {
      const b = h('button', { type: 'button', className: 'fila' }, foto(f, 'mini'),
        h('span', { className: 'fila-texto' }, h('strong', {}, nombreDe(f)), h('span', {}, resumen(f) || f.archivo)),
        h('time', {}, horaDe(f)));
      b.dataset.id = f.id;
      b.addEventListener('click', () => {
        abrir(f.id);
        if (f.lat === null) empezarAMover(f); else mapa.volarA(f);
      });
      return h('li', {}, b);
    })));
}

function abrir(id: string) {
  terminarDeMover();
  abierta = id;
  refrescar();
  $('contenido').querySelector<HTMLElement>('.volver')?.focus();
  $('panel').scrollTop = 0;
}

function cerrar() {
  terminarDeMover();
  const id = abierta;
  abierta = null;
  refrescar();
  $('contenido').querySelector<HTMLElement>(`[data-id="${CSS.escape(id ?? '')}"]`)?.focus();
}

function ficha(f: Foto): HTMLElement[] {
  const volver = h('button', { type: 'button', className: 'volver' }, 'Volver a la lista');
  volver.addEventListener('click', cerrar);

  const estado = h('p', { className: 'estado' }, 'Los cambios se guardan solos.');
  estado.setAttribute('role', 'status');
  const campo = (clave: 'titulo' | 'estilo' | 'anio', etiqueta: string, ayuda: string) => {
    const i = h('input', { type: 'text', name: clave, value: f[clave], placeholder: ayuda, maxLength: 300, autocomplete: 'off' });
    if (clave === 'estilo') i.setAttribute('list', 'estilos');
    i.addEventListener('change', async () => {
      const ok = await cambiar(f.id, { [clave]: i.value.trim() });
      estado.textContent = ok ? 'Guardado.' : 'No se pudo guardar. Libera espacio en el navegador e inténtalo de nuevo.';
      if (!ok) avisar('No se pudo guardar el último cambio.');
      refrescarMapa();
    });
    return h('label', {}, etiqueta, i);
  };

  const datos: [string, string][] = [
    ['Fecha', f.fecha ? `${nombreDia(diaDe(f))}, ${f.fecha.slice(11)}${f.zona ? ` (UTC${f.zona})` : ''}` : 'La foto no la incluye'],
    ['Coordenadas', f.lat === null ? 'Sin ubicación' : `${f.lat.toFixed(6)}, ${f.lon!.toFixed(6)}`],
    ...(f.altitud !== null ? [['Altitud', `${f.altitud.toFixed(1)} m`] as [string, string]] : []),
    ...(f.rumbo !== null ? [['Rumbo de la cámara', `${Math.round(f.rumbo)}°`] as [string, string]] : []),
    ['Archivo', f.archivo],
  ];

  const ubicar = h('button', { type: 'button' }, f.lat === null ? 'Ubicar en el mapa' : 'Mover el pin');
  ubicar.addEventListener('click', () => empezarAMover(fotos.find((x) => x.id === f.id)!));
  const botones: HTMLElement[] = [ubicar];
  if (f.latGps !== null && f.lonGps !== null && (f.lat !== f.latGps || f.lon !== f.lonGps)) {
    const original = h('button', { type: 'button' }, 'Volver al GPS de la foto');
    original.addEventListener('click', async () => { terminarDeMover(); await mover(f.id, { lat: f.latGps!, lon: f.lonGps! }); });
    botones.push(original);
  }
  const borrar = h('button', { type: 'button', className: 'peligro' }, 'Borrar foto');
  borrar.addEventListener('click', async () => {
    if (!(await confirmar(`¿Borrar "${nombreDe(f)}" de este mapa? El archivo original no se toca.`, 'Borrar foto'))) return;
    await store.borrar(f.id);
    fotos = fotos.filter((x) => x.id !== f.id);
    urlDe({ ...f, miniatura: null });
    cerrar();
  });
  botones.push(borrar);

  return [h('article', { className: 'ficha' }, volver, foto(f, 'grande'),
    campo('titulo', 'Título', 'Hotel del Parque'), campo('estilo', 'Estilo', 'Art Déco'), campo('anio', 'Año', '1940, CI 1910, SIGLO XIX'),
    h('datalist', { id: 'estilos' }, ...ESTILOS.map((e) => h('option', { value: e }))), estado,
    h('dl', {}, ...datos.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    h('div', { className: 'acciones' }, ...botones))];
}

// --- acciones ---
async function cambiar(id: string, cambios: Partial<Foto>): Promise<boolean> {
  // Primero en memoria: así la lista ya está al día aunque se vuelva a ella antes de terminar de guardar.
  fotos = fotos.map((f) => (f.id === id ? { ...f, ...cambios } : f));
  try { await store.cambiar(id, cambios); return true; } catch { return false; }
}

async function mover(id: string, c: Coordenada) {
  if (await cambiar(id, c)) refrescar();
  else avisar('No se pudo guardar la ubicación.');
}

function empezarAMover(f: Foto) {
  moviendo = f.id;
  $('colocar-texto').textContent = f.lat === null ? 'Toca el mapa donde está la placa' : 'Arrastra el pin o toca el lugar correcto';
  $('colocar').hidden = false;
  mapa.empezarAMover(f);
}

function terminarDeMover() {
  if (!moviendo) return;
  moviendo = null;
  $('colocar').hidden = true;
  mapa.terminarDeMover();
}

async function cargar(archivos: File[]) {
  if (ocupado || !archivos.length) return;
  ocupado = true;
  $<HTMLButtonElement>('cargar').disabled = true;
  avisar('');
  $('progreso').hidden = false;
  const barra = $<HTMLProgressElement>('barra');
  barra.value = 0;
  $('progreso-texto').textContent = 'Abriendo archivos';
  let nuevas = 0, repetidas = 0, sinGps = 0, sinMini = 0;
  try {
    const { fotos: lote, ignorados } = await expandir(archivos);
    for (const [i, a] of lote.entries()) {
      $('progreso-texto').textContent = `Leyendo foto ${i + 1} de ${lote.length}`;
      const previa = fotos.find((f) => f.id === idDe(a.name, a.size));
      if (previa?.miniatura) repetidas++;
      else {
        const leida = await procesar(a);
        // Foto que venía de un respaldo: se conservan los datos editados y solo se agrega la imagen.
        const f = previa ? { ...previa, miniatura: leida.miniatura } : leida;
        await store.guardar([f]);
        fotos = [...fotos.filter((x) => x.id !== f.id), f];
        nuevas++;
        if (f.lat === null) sinGps++;
        if (!f.miniatura) sinMini++;
      }
      barra.value = (i + 1) / lote.length;
    }
    avisar([
      nuevas ? plural(nuevas, 'foto cargada.', 'fotos cargadas.') : 'No se agregaron fotos.',
      repetidas ? plural(repetidas, 'ya estaba en el mapa.', 'ya estaban en el mapa.') : '',
      sinGps ? `${plural(sinGps, 'no trae', 'no traen')} ubicación: elígela en la lista y toca el mapa.` : '',
      sinMini ? `${plural(sinMini, 'no se pudo', 'no se pudieron')} previsualizar en este navegador.` : '',
      ignorados.length ? `No son fotos o están dañados: ${ignorados.slice(0, 3).join(', ')}${ignorados.length > 3 ? '…' : ''}.` : '',
    ].filter(Boolean).join(' '));
  } catch (e) {
    avisar(e instanceof Error && e.name.includes('Quota')
      ? 'El navegador se quedó sin espacio. Exporta tus datos y borra fotos antes de seguir.'
      : 'La carga se interrumpió. Las fotos ya leídas están guardadas; vuelve a cargar las demás.');
  } finally {
    ocupado = false;
    $<HTMLButtonElement>('cargar').disabled = false;
    $('progreso').hidden = true;
  }
  if (nuevas) {
    terminarDeMover();
    abierta = null;
    $<HTMLSelectElement>('dia').value = 'todos';
    void navigator.storage?.persist?.();
  }
  refrescar();
  if (nuevas) mapa.ajustar();
}

async function importar(archivo: File) {
  try {
    const nuevas = fusionar(fotos, desdeGeoJSON(await archivo.text()));
    const pisa = nuevas.filter((n) => fotos.some((f) => f.id === n.id)).length;
    if (pisa && !(await confirmar(`El archivo trae datos de ${plural(pisa, 'placa que ya tienes', 'placas que ya tienes')}. ¿Reemplazar los tuyos?`, 'Reemplazar'))) return;
    await store.guardar(nuevas);
    terminarDeMover();
    abierta = null;
    fotos = await store.todas();
    refrescar();
    mapa.ajustar();
    const faltan = nuevas.some((f) => !f.miniatura);
    avisar(`${plural(nuevas.length, 'placa importada.', 'placas importadas.')}${faltan ? ' El GeoJSON no incluye imágenes: carga las mismas fotos para recuperarlas.' : ''}`);
  } catch (e) {
    avisar(`No se pudo importar. ${e instanceof Error ? e.message : ''}`);
  }
}

function exportar() {
  const hoy = new Date().toLocaleDateString('sv-SE');
  const url = URL.createObjectURL(new Blob([JSON.stringify(aGeoJSON(fotos), null, 2)], { type: 'application/geo+json' }));
  h('a', { href: url, download: `la-ronda-${hoy}.geojson` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// --- eventos ---
const alElegir = (id: string, accion: (a: File[]) => void) => {
  const i = $<HTMLInputElement>(id);
  i.addEventListener('change', () => { const a = [...(i.files ?? [])]; i.value = ''; if (a.length) accion(a); });
};
alElegir('archivos', (a) => void cargar(a));
alElegir('respaldo', (a) => void importar(a[0]));
$('cargar').addEventListener('click', () => $('archivos').click());
$('importar').addEventListener('click', () => $('respaldo').click());
$('exportar').addEventListener('click', exportar);
$('ajustar').addEventListener('click', () => mapa.ajustar());
$('dia').addEventListener('change', () => { refrescar(); mapa.ajustar(); });
$('trazo').addEventListener('change', refrescarMapa);
$('colocar-listo').addEventListener('click', terminarDeMover);
$('borrar-todo').addEventListener('click', async () => {
  if (!(await confirmar(`¿Borrar ${plural(fotos.length, 'placa', 'placas')} y sus datos de este navegador? No se puede deshacer. Exporta antes si quieres un respaldo.`, 'Borrar todo'))) return;
  await store.borrarTodo();
  for (const { url } of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  fotos = [];
  terminarDeMover();
  abierta = null;
  avisar('');
  refrescar();
});

const traeArchivos = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
addEventListener('dragover', (e) => { if (traeArchivos(e)) { e.preventDefault(); $('soltar').hidden = false; } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('soltar').hidden = true; });
addEventListener('drop', (e) => {
  if (!traeArchivos(e)) return;
  e.preventDefault();
  $('soltar').hidden = true;
  void cargar([...e.dataTransfer!.files]);
});

// --- inicio ---
try {
  fotos = await store.todas();
} catch {
  avisar('Este navegador no permite guardar datos (¿modo privado?). Lo que cargues podría perderse.');
}
refrescar();
mapa.ajustar();
