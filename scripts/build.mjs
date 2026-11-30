import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { DOMImplementation, DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { build } from 'esbuild';
import { jornadas, trazas } from '../jornadas.js';
import { archivoDestinos, archivoMapa } from '../sin-conexion.js';

const estaticos = ['index.html', 'estilos.css', 'datos.js', 'app.js', 'levantamiento.js', 'campos.js',
  'jornadas.js', 'sin-conexion.js', 'mapa-vial.js', 'ruta-local.js'];
const archivosWeb = [...estaticos, 'ficha-react.js'];
const archivosGpx = [...new Set(trazas.map(traza => 'gpx/' + traza.archivo))];
export const publicFiles = [...archivosWeb, ...archivosGpx, archivoDestinos, archivoMapa, 'sw.js'];

const tramos = jornadas.flatMap(jornada => jornada.tramos);
const asignados = new Set();
for (const { origen, destino, archivo, fuente, estado } of trazas) {
  const tramo = origen + ':' + destino;
  if (!tramos.some(t => t.origen === origen && t.destino === destino) || asignados.has(tramo) ||
      !/^[a-z0-9-]+\.gpx$/.test(archivo) || 'gpx/' + archivo === archivoDestinos ||
      typeof fuente !== 'string' || !fuente.trim() ||
      !['propuesta', 'validada'].includes(estado)) {
    throw new Error('Revisa la configuración de la traza ' + tramo + '.');
  }
  asignados.add(tramo);
}
for (const archivo of archivosGpx) {
  const doc = new DOMParser().parseFromString(await readFile(archivo, 'utf8'), 'application/xml');
  const raiz = doc.documentElement;
  const ns = 'http://www.topografix.com/GPX/1/1';
  const puntos = [...raiz.getElementsByTagNameNS(ns, 'trkseg')].map(segmento =>
    [...segmento.getElementsByTagNameNS(ns, 'trkpt')].map(punto => {
      const lat = punto.getAttribute('lat') ?? '';
      const lon = punto.getAttribute('lon') ?? '';
      if (!lat.trim() || !lon.trim() || Math.abs(Number(lat)) > 90 || Math.abs(Number(lon)) > 180 ||
          !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) {
        throw new Error('Coordenadas inválidas en ' + archivo + '.');
      }
      return Number(lat) + ',' + Number(lon);
    }));
  if (raiz.localName !== 'gpx' || raiz.namespaceURI !== ns || !raiz.getElementsByTagNameNS(ns, 'trk').length ||
      !puntos.some(segmento => new Set(segmento).size > 1)) {
    throw new Error(archivo + ' debe contener una traza GPX 1.1 con puntos distintos.');
  }
}

const gpxNs = 'http://www.topografix.com/GPX/1/1';
const destinos = new DOMImplementation().createDocument(gpxNs, 'gpx');
const raiz = destinos.documentElement;
raiz.setAttribute('version', '1.1');
raiz.setAttribute('creator', 'Equipo 2 de Trujillo');
for (const visita of jornadas.flatMap(jornada => jornada.visitas)) {
  const [lat, lon] = visita.gps.split(',').map(coordenada => coordenada.trim());
  if (!lat || !lon || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon)) ||
      Math.abs(Number(lat)) > 90 || Math.abs(Number(lon)) > 180) {
    throw new Error('Coordenadas inválidas para ' + visita.nombre + '.');
  }
  const punto = destinos.createElementNS(gpxNs, 'wpt');
  punto.setAttribute('lat', lat);
  punto.setAttribute('lon', lon);
  const campos = [
    ['name', visita.nombre],
    ['desc', 'Día ' + String(visita.dia).padStart(2, '0') + ' · ' + visita.provincia + ' · RENIPRESS ' + visita.codigo],
    ['type', 'Equipo 2 de Trujillo']
  ];
  for (const [nombre, valor] of campos) {
    const campo = destinos.createElementNS(gpxNs, nombre);
    campo.textContent = valor;
    punto.appendChild(campo);
  }
  raiz.appendChild(punto);
}
const gpxDestinos = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(destinos);

await mkdir('dist/gpx', { recursive: true });
await mkdir('dist/navegacion', { recursive: true });
await Promise.all([
  ...[...estaticos, ...archivosGpx, archivoMapa].map(file => copyFile(file, `dist/${file}`)),
  writeFile('dist/' + archivoDestinos, gpxDestinos),
  build({
    entryPoints: ['ficha-react.jsx'],
    outfile: 'dist/ficha-react.js',
    bundle: true,
    format: 'esm',
    jsx: 'automatic',
    minify: true
  })
]);

const hash = createHash('sha256');
for (const archivo of [...archivosWeb, ...archivosGpx, archivoDestinos]) hash.update(await readFile('dist/' + archivo));
hash.update(await readFile('sw.js'));
const versionMapa = createHash('sha256').update(await readFile('dist/' + archivoMapa)).digest('hex').slice(0, 20);
hash.update(versionMapa);
await build({
  entryPoints: ['sw.js'],
  outfile: 'dist/sw.js',
  bundle: true,
  format: 'iife',
  define: { VERSION_WEB: JSON.stringify(hash.digest('hex').slice(0, 16)), VERSION_MAPA: JSON.stringify(versionMapa),
    ARCHIVOS_WEB: JSON.stringify(archivosWeb) }
});
