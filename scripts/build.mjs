import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { DOMParser } from '@xmldom/xmldom';
import { build } from 'esbuild';
import { jornadas, trazas } from '../jornadas.js';

const estaticos = ['index.html', 'estilos.css', 'datos.js', 'app.js', 'levantamiento.js', 'campos.js',
  'jornadas.js', 'sin-conexion.js'];
const archivosWeb = [...estaticos, 'ficha-react.js'];
const archivosGpx = [...new Set(trazas.map(traza => 'gpx/' + traza.archivo))];
export const publicFiles = [...archivosWeb, ...archivosGpx, 'sw.js'];

const tramos = jornadas.flatMap(jornada => jornada.tramos);
const asignados = new Set();
for (const { origen, destino, archivo, fuente, estado } of trazas) {
  const tramo = origen + ':' + destino;
  if (!tramos.some(t => t.origen === origen && t.destino === destino) || asignados.has(tramo) ||
      !/^[a-z0-9-]+\.gpx$/.test(archivo) || typeof fuente !== 'string' || !fuente.trim() ||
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

await mkdir('dist', { recursive: true });
if (archivosGpx.length) await mkdir('dist/gpx', { recursive: true });
await Promise.all([
  ...[...estaticos, ...archivosGpx].map(file => copyFile(file, `dist/${file}`)),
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
for (const archivo of [...archivosWeb, ...archivosGpx]) hash.update(await readFile('dist/' + archivo));
hash.update(await readFile('sw.js'));
await build({
  entryPoints: ['sw.js'],
  outfile: 'dist/sw.js',
  bundle: true,
  format: 'iife',
  define: { VERSION_WEB: JSON.stringify(hash.digest('hex').slice(0, 16)), ARCHIVOS_WEB: JSON.stringify(archivosWeb) }
});
