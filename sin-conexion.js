export const cacheJornadas = 'eess-jornadas-v1';
export const solicitudJornada = dia => new URL('/__jornadas/' + dia, location.origin).href;
export const solicitudPlan = () => new URL('/__plan/equipo-2', location.origin).href;
export const archivoDestinos = 'gpx/destinos-equipo-2.gpx';
export const archivoMapa = 'navegacion/red-equipo-2.json';

export async function leerPlanGuardado() {
  if (!('caches' in globalThis)) return null;
  const respuesta = await caches.match(solicitudPlan(), { cacheName: cacheJornadas });
  if (!respuesta) return null;
  const plan = await respuesta.json();
  if (plan.mapa && !await caches.match(plan.mapa, { cacheName: cacheJornadas })) delete plan.mapa;
  return plan;
}

export async function leerMapaGuardado(clave) {
  if (!clave) return null;
  const respuesta = await caches.match(clave, { cacheName: cacheJornadas });
  return respuesta ? respuesta.json() : null;
}

export async function leerJornadasGuardadas(plan) {
  if (!('caches' in globalThis)) return new Map();
  if (plan) return new Map(plan.jornadas.map(jornada => [jornada.dia, jornada]));
  const cache = await caches.open(cacheJornadas);
  const solicitudes = (await cache.keys()).filter(solicitud => new URL(solicitud.url).pathname.startsWith('/__jornadas/'));
  const guardadas = await Promise.all(solicitudes.map(async solicitud => {
    const respuesta = await cache.match(solicitud);
    return respuesta?.json();
  }));
  return new Map(guardadas.filter(Boolean).map(jornada => [jornada.dia, jornada]));
}

export async function comprobarConexion() {
  if (!navigator.onLine) return false;
  try {
    const respuesta = await fetch('/', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return respuesta.ok && respuesta.headers.get('content-type')?.includes('text/html');
  } catch {
    return false;
  }
}

export function registrarServicio() {
  return navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
}

async function esperarControlador() {
  await registrarServicio();
  const servicio = navigator.serviceWorker;
  if (servicio.controller) return servicio.controller;
  return new Promise((resolver, rechazar) => {
    const espera = setTimeout(() => {
      servicio.removeEventListener('controllerchange', revisar);
      rechazar(new Error('La web aún no está preparada. Vuelve a intentar el guardado.'));
    }, 12000);
    function revisar() {
      if (!servicio.controller) return;
      clearTimeout(espera);
      servicio.removeEventListener('controllerchange', revisar);
      resolver(servicio.controller);
    }
    servicio.addEventListener('controllerchange', revisar);
    revisar();
  });
}

async function enviarGuardado(mensaje) {
  const controlador = await esperarControlador();
  return new Promise((resolver, rechazar) => {
    const canal = new MessageChannel();
    const espera = setTimeout(() => {
      canal.port1.close();
      rechazar(new Error('El guardado tardó demasiado. Vuelve a intentarlo con señal.'));
    }, mensaje.accion === 'guardar-plan' ? 100000 : 35000);
    canal.port1.onmessage = ({ data }) => {
      clearTimeout(espera);
      canal.port1.close();
      if (data.error) rechazar(new Error(data.error));
      else resolver();
    };
    controlador.postMessage(mensaje, [canal.port2]);
  });
}

export function guardarJornada(jornada) {
  return enviarGuardado({ accion: 'guardar-jornada', jornada });
}

export function guardarPlan(jornadas) {
  return enviarGuardado({ accion: 'guardar-plan', jornadas });
}
