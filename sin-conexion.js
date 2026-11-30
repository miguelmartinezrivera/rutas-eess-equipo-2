export const cacheJornadas = 'eess-jornadas-v1';
export const solicitudJornada = dia => new URL('/__jornadas/' + dia, location.origin).href;

export async function leerJornadasGuardadas() {
  if (!('caches' in globalThis)) return new Map();
  const cache = await caches.open(cacheJornadas);
  const guardadas = await Promise.all((await cache.keys()).map(async solicitud => {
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

export async function guardarJornada(jornada) {
  const controlador = await esperarControlador();
  return new Promise((resolver, rechazar) => {
    const canal = new MessageChannel();
    const espera = setTimeout(() => {
      canal.port1.close();
      rechazar(new Error('El guardado tardó demasiado. Vuelve a intentarlo con señal.'));
    }, 35000);
    canal.port1.onmessage = ({ data }) => {
      clearTimeout(espera);
      canal.port1.close();
      if (data.error) rechazar(new Error(data.error));
      else resolver();
    };
    controlador.postMessage({ accion: 'guardar-jornada', jornada }, [canal.port2]);
  });
}
