import { mkdir, readFile, writeFile } from 'node:fs/promises';

const entrada = process.argv[2] ?? 'source/caminos-osm-equipo2.json';
const { elements: elementos, remark, osm3s } = JSON.parse(await readFile(entrada, 'utf8'));
if (remark || !elementos?.length || !osm3s?.timestamp_osm_base) throw new Error(remark || 'La descarga de OpenStreetMap está incompleta.');

const zona = [-8.54, -79.16, -7.58, -77.79];
const clases = [
  /^(motorway|trunk|primary)(?:_link)?$/,
  /^(secondary|tertiary)(?:_link)?$/,
  /^(unclassified|residential|living_street|service)$/,
  /^track$/
];
const permitido = new Set(['yes', 'designated', 'permissive', 'official']);
const puntosOsm = new Map(elementos.filter(e => e.type === 'node').map(nodo => [nodo.id, nodo]));
const indices = new Map();
const puntos = [];
const caminos = new Map();
const vias = [];
const elegibles = [];
const usos = new Map();

function indicePunto(id) {
  if (!indices.has(id)) {
    const nodo = puntosOsm.get(id);
    if (!nodo) throw new Error('Falta el nodo OSM ' + id + '.');
    indices.set(id, puntos.length / 2);
    puntos.push(Math.round(nodo.lat * 1000000), Math.round(nodo.lon * 1000000));
  }
  return indices.get(id);
}

for (const { type, id, tags, nodes, geometry } of elementos) {
  if (type !== 'way' || !tags || !nodes || nodes.length < 2) continue;
  const clase = clases.findIndex(tipo => tipo.test(tags.highway));
  const acceso = tags.motorcar ?? tags.motor_vehicle ?? tags.vehicle ?? tags.access;
  if (clase < 0 || acceso && !permitido.has(acceso) ||
      clase === 3 && /^(grade4|grade5)$/.test(tags.tracktype) ||
      /^(impassable|very_horrible)$/.test(tags.smoothness) || tags.ford === 'yes') continue;
  const sentido = tags['oneway:motorcar'] ?? tags['oneway:motor_vehicle'] ?? tags.oneway;
  if (sentido === 'reversible' || sentido === 'alternating') continue;
  const direccion = sentido === '-1' ? -1 :
    /^(yes|true|1)$/.test(sentido) || !sentido && (tags.junction === 'roundabout' || tags.highway === 'motorway') ? 1 : 0;
  if (geometry) nodes.forEach((nodo, i) => {
    const punto = geometry[i];
    if (punto && !puntosOsm.has(nodo)) puntosOsm.set(nodo, punto);
  });
  for (const nodo of nodes) usos.set(nodo, (usos.get(nodo) ?? 0) + 1);
  elegibles.push({ id, clase, direccion, nodes });
}

const nodosGiro = new Set(elementos.filter(e => e.type === 'relation').flatMap(e =>
  e.members.filter(m => m.role === 'via' && m.type === 'node').map(m => m.ref)));

function simplificar(nodes) {
  const mantener = new Set([0, nodes.length - 1]);
  for (let i = 1; i < nodes.length - 1; i += 1) {
    if (usos.get(nodes[i]) > 1 || nodosGiro.has(nodes[i])) mantener.add(i);
  }
  const cortes = [...mantener].sort((a, b) => a - b);
  const pendientes = cortes.slice(1).map((fin, i) => [cortes[i], fin]);
  while (pendientes.length) {
    const [inicio, fin] = pendientes.pop();
    if (fin <= inicio + 1) continue;
    const a = puntosOsm.get(nodes[inicio]);
    const b = puntosOsm.get(nodes[fin]);
    const dx = b.lon - a.lon;
    const dy = b.lat - a.lat;
    const largo = dx * dx + dy * dy;
    let maximo = 0.00006 ** 2;
    let corte = -1;
    for (let i = inicio + 1; i < fin; i += 1) {
      const punto = puntosOsm.get(nodes[i]);
      const x = punto.lon - a.lon;
      const y = punto.lat - a.lat;
      const t = largo ? Math.max(0, Math.min(1, (x * dx + y * dy) / largo)) : 0;
      const error = (x - t * dx) ** 2 + (y - t * dy) ** 2;
      if (error > maximo) {
        maximo = error;
        corte = i;
      }
    }
    if (corte >= 0) {
      mantener.add(corte);
      pendientes.push([inicio, corte], [corte, fin]);
    }
  }
  return nodes.filter((_, i) => mantener.has(i));
}

for (const { id, clase, direccion, nodes } of elegibles) {
  caminos.set(id, vias.length);
  vias.push([clase, direccion, ...simplificar(nodes).map(indicePunto)]);
}

const giros = [];
for (const { type, tags, members } of elementos) {
  if (type !== 'relation' || !tags || !members || /\b(motorcar|motor_vehicle|vehicle)\b/.test(tags.except ?? '')) continue;
  const regla = tags['restriction:motorcar'] ?? tags['restriction:motor_vehicle'] ??
    tags['restriction:vehicle'] ?? tags.restriction;
  if (!/^(no|only)_/.test(regla)) continue;
  const via = members.filter(m => m.role === 'via');
  if (via.length !== 1 || via[0].type !== 'node' || !indices.has(via[0].ref)) continue;
  const desde = members.filter(m => m.role === 'from' && m.type === 'way' && caminos.has(m.ref));
  const hacia = members.filter(m => m.role === 'to' && m.type === 'way' && caminos.has(m.ref));
  for (const a of desde) for (const b of hacia) {
    giros.push([indices.get(via[0].ref), caminos.get(a.ref), caminos.get(b.ref),
      regla.startsWith('only_') ? 1 : regla === 'no_u_turn' && a.ref === b.ref ? 2 : 0]);
  }
}
if (vias.length < 1000) throw new Error('La descarga contiene muy pocos caminos para la zona.');
await mkdir('navegacion', { recursive: true });
await writeFile('navegacion/red-equipo-2.json', JSON.stringify({
  formato: 1, fuente: '© OpenStreetMap contributors', fecha: osm3s.timestamp_osm_base, zona, puntos, vias, giros
}) + '\n');
console.log(vias.length + ' vías, ' + puntos.length / 2 + ' nodos y ' + giros.length + ' restricciones de giro.');
