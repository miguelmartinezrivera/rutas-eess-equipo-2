import { archivoDestinos, cacheJornadas, leerJornadasGuardadas, leerPlanGuardado, solicitudJornada, solicitudPlan } from './sin-conexion.js';

const prefijoWeb = 'eess-web-';
const cacheWeb = prefijoWeb + VERSION_WEB;
const archivosWeb = ['/', ...ARCHIVOS_WEB.map(archivo => '/' + archivo)];

async function prepararWeb() {
  const cache = await caches.open(cacheWeb);
  const existentes = await Promise.all(archivosWeb.map(archivo => cache.match(archivo)));
  if (existentes.some(respuesta => !respuesta)) {
    await cache.addAll(archivosWeb.map(archivo => new Request(archivo, { cache: 'reload', redirect: 'error' })));
  }
  return cache;
}

self.addEventListener('install', evento => {
  evento.waitUntil(prepararWeb().then(() => self.skipWaiting()));
});

self.addEventListener('activate', evento => {
  evento.waitUntil((async () => {
    const cachesAnteriores = (await caches.keys()).filter(nombre => nombre.startsWith(prefijoWeb) && nombre !== cacheWeb);
    await Promise.all(cachesAnteriores.map(nombre => caches.delete(nombre)));
    await self.clients.claim();
  })());
});

async function prepararGuardado() {
  await prepararWeb();
  const conexion = await fetch('/', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (!conexion.ok || !conexion.headers.get('content-type')?.includes('text/html')) throw new Error('Vuelve a intentarlo con conexión.');
}

async function obtenerGpx(archivo) {
  const respuesta = await fetch('/' + archivo, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!respuesta.ok) throw new Error('No se pudo guardar ' + archivo.split('/').at(-1) + '.');
  return respuesta.text();
}

async function descargarJornada(jornada) {
  const archivosGpx = await Promise.all(jornada.tramos.filter(tramo => tramo.archivo).map(async ({ archivo }) => {
    const xml = await obtenerGpx(archivo);
    if (!/<(?:\w+:)?gpx\b/.test(xml) || !/<(?:\w+:)?trk\b/.test(xml)) {
      throw new Error('El GPX de esta jornada no contiene una traza válida.');
    }
    return [archivo, xml];
  }));
  return { ...jornada, gpx: Object.fromEntries(archivosGpx) };
}

async function guardarDatos(solicitud, datos) {
  const cache = await caches.open(cacheJornadas);
  await cache.put(solicitud, new Response(JSON.stringify(datos), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  }));
}

async function guardarPlan(jornadas) {
  await prepararGuardado();
  const [destinos, copias] = await Promise.all([
    obtenerGpx(archivoDestinos),
    Promise.all(jornadas.map(descargarJornada))
  ]);
  const puntos = destinos.match(/<(?:\w+:)?wpt\s/g) ?? [];
  if (!/<(?:\w+:)?gpx\b/.test(destinos) || puntos.length !== 25 || copias.length !== 15 ||
      copias.reduce((total, jornada) => total + jornada.visitas.length, 0) !== puntos.length) {
    throw new Error('El plan o el GPX de destinos está incompleto.');
  }
  await guardarDatos(solicitudPlan(), { jornadas: copias, destinos });
}

async function guardarJornada(jornada) {
  await prepararGuardado();
  await guardarDatos(solicitudJornada(jornada.dia), await descargarJornada(jornada));
}

self.addEventListener('message', evento => {
  const { accion, jornada, jornadas } = evento.data ?? {};
  if (!['guardar-jornada', 'guardar-plan'].includes(accion) || !evento.ports[0]) return;
  const canal = evento.ports[0];
  const esPlan = accion === 'guardar-plan';
  const guardado = esPlan ? guardarPlan(jornadas) : guardarJornada(jornada);
  evento.waitUntil(guardado.then(
    () => canal.postMessage({ guardada: true }),
    error => canal.postMessage({ error: 'No se pudo guardar ' + (esPlan ? 'el plan. ' : 'la jornada. ') + error.message })
  ));
});

async function devolverArchivo(archivo, solicitud) {
  const cache = await caches.open(cacheWeb);
  return await cache.match(archivo) ?? fetch(solicitud);
}

async function descargarGpx(ruta, solicitud, dia, usarGuardada) {
  if (!usarGuardada) {
    try {
      const respuesta = await fetch(solicitud);
      if (respuesta.ok) return respuesta;
    } catch {
      // Si se perdió la señal, intenta con la copia guardada.
    }
  }
  const plan = await leerPlanGuardado();
  const xml = ruta === archivoDestinos ? plan?.destinos :
    (await leerJornadasGuardadas(plan)).get(dia)?.gpx?.[ruta];
  if (xml) return new Response(xml, { headers: {
    'Content-Type': 'application/gpx+xml; charset=utf-8',
    'Content-Disposition': 'attachment; filename="' + ruta.split('/').at(-1) + '"'
  } });
  return new Response('Esta ruta GPX todavía no se ha guardado en el dispositivo.', { status: 503 });
}

self.addEventListener('fetch', evento => {
  const solicitud = evento.request;
  if (solicitud.method !== 'GET') return;
  const url = new URL(solicitud.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/gpx/') && /^\/gpx\/[a-z0-9-]+\.gpx$/.test(url.pathname)) {
    evento.respondWith(descargarGpx(url.pathname.slice(1), solicitud, Number(url.searchParams.get('jornada')),
      url.searchParams.has('guardada')));
  } else if (solicitud.mode === 'navigate' && ['/', '/index.html'].includes(url.pathname)) {
    evento.respondWith(devolverArchivo('/', solicitud));
  } else if (archivosWeb.includes(url.pathname)) {
    evento.respondWith(devolverArchivo(url.pathname, solicitud));
  }
});
