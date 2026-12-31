# LA_RONDA

Mapa personal de placas de *La Ronda: Pasea por tu ciudad* (Guadalajara). Cargas tus fotos, la app lee el GPS del EXIF y las coloca en un mapa. Sin servidor, sin cuenta y sin IA: las fotos no salen del navegador.

## Correr en tu computadora

Requiere Node 22.12 o superior.

```bash
npm install
npm run dev        # abre http://localhost:5173
```

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas de EXIF, GeoJSON, días y almacenamiento con las 6 fotos de `imgs/test/LR1.zip` |
| `npm run test:e2e` | Compila y prueba la app completa en Chrome |
| `npm run build` | Genera el sitio estático en `dist/` |

## Publicar en GitHub Pages

1. En GitHub: **Settings > Pages > Source: GitHub Actions**.
2. Une `MVP` a `main`. El flujo `.github/workflows/web.yml` prueba y publica solo desde `main`.

## Cargar fotos desde el teléfono

El selector de fotos de Android borra la ubicación. Elige las fotos con la app **Archivos**, o comprímelas en un `.zip` y sube el zip. Si aun así una foto llega sin GPS, aparece en "Sin ubicación" y se coloca tocando el mapa.

## Dónde viven los datos

En IndexedDB, en ese navegador y dispositivo. Borrar los datos del sitio borra el mapa, así que exporta el GeoJSON como respaldo. El GeoJSON no incluye imágenes: al importarlo, vuelve a cargar las mismas fotos y se reconectan con sus datos.

## Código

| Archivo | Responsabilidad |
|---|---|
| `src/exif.ts` | Lee posición, altitud, rumbo y hora |
| `src/carga.ts` | Abre zips, crea miniaturas de 800 px sin EXIF |
| `src/store.ts` | Almacenamiento detrás de la interfaz `FotoStore` |
| `src/geojson.ts` | Exportar e importar |
| `src/dias.ts` | Agrupar por día y armar recorridos |
| `src/mapa.ts` | MapLibre, agrupación de pines, mover pin |
| `src/main.ts` | Interfaz |

## Créditos

Proyecto personal de restauración, **no oficial**. La Ronda es un proyecto de Mónica del Arenal y Albertina Proyectos Culturales, con diseño de Pe&a (kit de prensa, 2011). Este repositorio no incluye su logotipo ni sus íconos.

Mapa: OpenFreeMap, © OpenMapTiles, datos de OpenStreetMap.
