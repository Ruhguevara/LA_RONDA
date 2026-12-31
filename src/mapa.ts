import * as maplibregl from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import Supercluster, { type ClusterProperties } from 'supercluster';
import { recorridos } from './dias';
import type { Coordenada, Foto } from './tipos';

maplibregl.setWorkerUrl(workerUrl);

const ESTILO_URL = 'https://tiles.openfreemap.org/styles/positron';
const GUADALAJARA: [number, number] = [-103.3494, 20.6736];
const ROJO = '#ed3d40';
/** A partir de este zoom ya no se agrupa: dos placas a 20 m quedan a unos 36 px. */
const ZOOM_SUELTO = 17;

const TEXTOS = {
  'AttributionControl.ToggleAttribution': 'Mostrar u ocultar créditos',
  'NavigationControl.ZoomIn': 'Acercar', 'NavigationControl.ZoomOut': 'Alejar',
  'GeolocateControl.FindMyLocation': 'Ver mi ubicación', 'GeolocateControl.LocationNotAvailable': 'Ubicación no disponible',
  'Marker.Title': 'Pin', 'Popup.Close': 'Cerrar', 'Map.Title': 'Mapa',
};

export interface OpcionesMapa {
  contenedor: HTMLElement;
  urlDe(f: Foto): string | null;
  contenidoPopup(f: Foto): HTMLElement;
  nombreDe(f: Foto): string;
  alMover(id: string, c: Coordenada): void;
  alFallarBase(): void;
}

export class Mapa {
  private map: maplibregl.Map;
  private indice = new Supercluster<{ id: string }>({ radius: 46, maxZoom: ZOOM_SUELTO - 1 });
  private marcadores = new Map<string, maplibregl.Marker>();
  private porId = new Map<string, Foto>();
  private popup: maplibregl.Popup | null = null;
  private trazo: [number, number][][] = [];
  private estiloListo = false;
  private pinMovible: maplibregl.Marker | null = null;
  private moviendoId: string | null = null;
  private alTocar: ((c: Coordenada) => void) | null = null;

  constructor(private o: OpcionesMapa) {
    this.indice.load([]); // el mapa puede moverse antes de que lleguen las fotos
    this.map = new maplibregl.Map({
      container: o.contenedor,
      style: { version: 8, sources: {}, layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': '#ececec' } }] },
      center: GUADALAJARA, zoom: 12.5, maxZoom: 20, locale: TEXTOS,
      dragRotate: false, pitchWithRotate: false,
      attributionControl: { compact: false },
    });
    this.map.touchZoomRotate.disableRotation();
    this.map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    this.map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true } }), 'top-right');
    this.map.on('moveend', () => this.pintar());
    this.map.on('style.load', () => { this.estiloListo = true; this.pintarTrazo(); });
    this.map.on('click', (e) => this.alTocar?.({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
    new ResizeObserver(() => this.map.resize()).observe(o.contenedor);
    void this.cargarBase();
  }

  /** El estilo se pide aparte: si el servicio falla, los pines siguen funcionando sobre fondo liso. */
  private async cargarBase() {
    try {
      const r = await fetch(ESTILO_URL);
      if (!r.ok) throw new Error(String(r.status));
      const estilo = await r.json();
      this.estiloListo = false;
      this.map.setStyle(estilo, { diff: false });
    } catch {
      this.o.alFallarBase();
    }
  }

  mostrar(fotos: Foto[], conTrazo: boolean) {
    this.porId = new Map(fotos.map((f) => [f.id, f]));
    this.indice.load(fotos.filter((f) => f.lat !== null).map((f) => ({
      type: 'Feature', properties: { id: f.id }, geometry: { type: 'Point', coordinates: [f.lon!, f.lat!] },
    })));
    this.trazo = conTrazo ? recorridos(fotos) : [];
    for (const m of this.marcadores.values()) m.remove();
    this.marcadores.clear();
    this.pintar();
    this.pintarTrazo();
  }

  ajustar() {
    const puntos = [...this.porId.values()].filter((f) => f.lat !== null);
    if (!puntos.length) return;
    const b = new maplibregl.LngLatBounds();
    for (const f of puntos) b.extend([f.lon!, f.lat!]);
    this.map.fitBounds(b, { padding: 70, maxZoom: 17, duration: this.duracion() });
  }

  volarA(f: Foto) {
    if (f.lat === null) return;
    this.map.easeTo({ center: [f.lon!, f.lat!], zoom: Math.max(this.map.getZoom(), 18), duration: this.duracion() });
  }

  abrirPopup(f: Foto) {
    this.cerrarPopup();
    if (f.lat === null) return;
    this.popup = new maplibregl.Popup({ offset: 30, maxWidth: '240px' })
      .setLngLat([f.lon!, f.lat!]).setDOMContent(this.o.contenidoPopup(f)).addTo(this.map);
  }

  cerrarPopup() { this.popup?.remove(); this.popup = null; }

  /** Deja un pin arrastrable sobre la foto; tocar el mapa también lo coloca. */
  empezarAMover(f: Foto) {
    this.terminarDeMover();
    this.cerrarPopup();
    this.moviendoId = f.id;
    this.o.contenedor.classList.add('colocando');
    const poner = (c: Coordenada) => {
      if (!this.pinMovible) {
        this.pinMovible = new maplibregl.Marker({ color: ROJO, draggable: true, scale: 1.3 }).setLngLat([c.lon, c.lat]).addTo(this.map);
        this.pinMovible.on('dragend', () => {
          const p = this.pinMovible!.getLngLat();
          this.o.alMover(f.id, { lat: p.lat, lon: p.lng });
        });
      } else this.pinMovible.setLngLat([c.lon, c.lat]);
    };
    if (f.lat !== null) { poner({ lat: f.lat, lon: f.lon! }); this.volarA(f); }
    this.alTocar = (c) => { poner(c); this.o.alMover(f.id, c); };
    this.pintar();
  }

  terminarDeMover() {
    this.pinMovible?.remove();
    this.pinMovible = null;
    this.moviendoId = null;
    this.alTocar = null;
    this.o.contenedor.classList.remove('colocando');
    this.pintar();
  }

  private duracion() { return matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700; }

  private pintar() {
    const visibles = new Set<string>();
    const zoom = Math.floor(this.map.getZoom());
    for (const g of this.indice.getClusters([-180, -85, 180, 85], zoom)) {
      const [lon, lat] = g.geometry.coordinates;
      const grupo = 'cluster' in g.properties ? (g.properties as ClusterProperties) : null;
      const id = grupo ? '' : (g.properties as { id: string }).id;
      if (id && id === this.moviendoId) continue;
      const clave = grupo ? `g${zoom}-${grupo.cluster_id}` : id;
      visibles.add(clave);
      if (this.marcadores.has(clave)) continue;
      const el = grupo ? this.botonGrupo(grupo, lon, lat) : this.botonFoto(this.porId.get(id)!);
      this.marcadores.set(clave, new maplibregl.Marker({ element: el }).setLngLat([lon, lat]).addTo(this.map));
    }
    for (const [clave, m] of this.marcadores) if (!visibles.has(clave)) { m.remove(); this.marcadores.delete(clave); }
  }

  private botonGrupo(g: ClusterProperties, lon: number, lat: number) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'pin pin-grupo';
    el.textContent = String(g.point_count);
    el.setAttribute('aria-label', `${g.point_count} fotos juntas. Acercar`);
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.alTocar) return;
      this.map.easeTo({ center: [lon, lat], zoom: Math.min(this.indice.getClusterExpansionZoom(g.cluster_id), 20), duration: this.duracion() });
    });
    return el;
  }

  /** El pin es la propia foto de la placa recortada en círculo. */
  private botonFoto(f: Foto) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'pin pin-foto';
    el.dataset.id = f.id;
    el.setAttribute('aria-label', this.o.nombreDe(f));
    const url = this.o.urlDe(f);
    if (url) el.style.backgroundImage = `url("${url}")`;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.alTocar) this.abrirPopup(f);
    });
    return el;
  }

  private pintarTrazo() {
    if (!this.estiloListo) return;
    const datos = { type: 'Feature' as const, properties: {}, geometry: { type: 'MultiLineString' as const, coordinates: this.trazo } };
    const fuente = this.map.getSource('trazo') as maplibregl.GeoJSONSource | undefined;
    if (fuente) { fuente.setData(datos); return; }
    this.map.addSource('trazo', { type: 'geojson', data: datos });
    this.map.addLayer({
      id: 'trazo', type: 'line', source: 'trazo',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': ROJO, 'line-width': 4, 'line-dasharray': [0.1, 1.8] },
    });
  }
}
