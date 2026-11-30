import { leerMapaGuardado } from './sin-conexion.js';
import { calcularRuta, prepararRed } from './ruta-local.js';

const dialogo = document.querySelector('#dialogo-mapa');
const titulo = document.querySelector('#titulo-mapa');
const estado = document.querySelector('#estado-ruta');
const origen = document.querySelector('#origen-ruta');
const calcular = document.querySelector('#calcular-ruta');
const visual = document.querySelector('#visual-ruta');
const canvas = document.querySelector('#mapa-ruta');
const km = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });
const gps = valor => valor.split(',').map(Number);
let actual;
let cargarRed;
let mapaActivo;
let cerrarMapa;
let solicitudRuta;

async function redGuardada(clave) {
  if (clave !== mapaActivo) {
    mapaActivo = clave;
    cargarRed = leerMapaGuardado(clave).then(datos => {
      if (!datos) throw new Error('No se encontró el mapa. Vuelve a guardar el plan con internet.');
      return { datos, red: prepararRed(datos) };
    }).catch(error => {
      mapaActivo = undefined;
      throw error;
    });
  }
  return cargarRed;
}

function posicionActual(signal) {
  return new Promise((resolver, rechazar) => {
    const geolocalizacion = navigator.geolocation;
    if (!geolocalizacion) {
      rechazar(new Error('El GPS no está disponible aquí. Elige un establecimiento como origen.'));
      return;
    }
    const esperaGps = 25000;
    let escucha;
    let mejor;
    let terminada = false;
    function terminar(error, ubicacion) {
      if (terminada) return;
      terminada = true;
      clearTimeout(reloj);
      if (escucha !== undefined) geolocalizacion.clearWatch(escucha);
      signal.removeEventListener('abort', cancelar);
      if (error) rechazar(error);
      else resolver(ubicacion);
    }
    function cancelar() {
      terminar(signal.reason);
    }
    const reloj = setTimeout(() => {
      if (mejor?.precision <= 750) {
        terminar(null, mejor);
      } else {
        const mensaje = mejor ? 'El GPS aún no es lo bastante preciso.' : 'No se obtuvo una ubicación a tiempo.';
        terminar(new Error(mensaje + ' Vuelve a intentar al aire libre o elige un establecimiento como origen.'));
      }
    }, esperaGps);
    signal.addEventListener('abort', cancelar, { once: true });
    function recibirPosicion({ coords }) {
      const ubicacion = { salida: [coords.latitude, coords.longitude], precision: coords.accuracy };
      if (!mejor || ubicacion.precision < mejor.precision) mejor = ubicacion;
      if (ubicacion.precision <= 250) terminar(null, ubicacion);
    }
    function recibirError(error) {
      if (error.code === 1) {
        terminar(new Error('Activa el permiso de ubicación precisa para Chrome o elige un establecimiento como origen.'));
      }
    }
    try {
      escucha = geolocalizacion.watchPosition(recibirPosicion, recibirError,
        { enableHighAccuracy: true, timeout: esperaGps, maximumAge: 0 });
    } catch {
      terminar(new Error('Chrome no pudo iniciar el GPS. Elige un establecimiento como origen.'));
    }
  });
}

export function abrirMapaVial(visita, clave, visitas) {
  cerrarMapa?.();
  actual = { visita, clave, visitas };
  titulo.textContent = 'Ruta a ' + visita.nombre;
  origen.replaceChildren(new Option('Mi ubicación (GPS)', ''),
    ...visitas.filter(v => v.codigo !== visita.codigo).map(v => new Option(v.nombre, v.codigo)));
  visual.hidden = true;
  calcular.disabled = !clave;
  estado.textContent = clave ? '' : 'Guarda o actualiza el plan con internet para descargar el mapa de caminos.';
  dialogo.showModal();
}

dialogo.addEventListener('close', () => {
  if (dialogo.open) return;
  solicitudRuta?.abort();
  actual = undefined;
  cerrarMapa?.();
  cerrarMapa = undefined;
});

origen.addEventListener('change', () => {
  solicitudRuta?.abort();
  solicitudRuta = undefined;
  visual.hidden = true;
  cerrarMapa?.();
  cerrarMapa = undefined;
  calcular.disabled = !actual?.clave;
  if (actual?.clave) estado.textContent = 'Pulsa «Calcular ruta» con el origen seleccionado.';
});

calcular.addEventListener('click', async () => {
  if (!actual?.clave) return;
  const { visita, clave, visitas } = actual;
  const solicitud = solicitudRuta = new AbortController();
  const manual = visitas.find(v => v.codigo === origen.value);
  const destino = gps(visita.gps);
  calcular.disabled = true;
  estado.textContent = manual ? 'Calculando ruta…' : 'Buscando GPS. Puedes elegir otro origen sin esperar.';
  try {
    const [{ salida, precision }, { datos, red }] = await Promise.all([
      manual ? { salida: gps(manual.gps) } : posicionActual(solicitud.signal),
      redGuardada(clave)
    ]);
    if (solicitud.signal.aborted || !dialogo.open) return;
    const ruta = calcularRuta(red, salida, destino);
    cerrarMapa?.();
    visual.hidden = false;
    cerrarMapa = mostrarMapa(datos, ruta.camino, salida, destino);
    const separacion = ruta.separacionDestino > 60 ?
      ' El acceso final está a unos ' + Math.round(ruta.separacionDestino) + ' m del camino cartografiado.' : '';
    const salidaSeparada = ruta.separacionOrigen > 60 ?
      ' El recorrido empieza en un camino a unos ' + Math.round(ruta.separacionOrigen) + ' m del origen.' : '';
    const avisoGps = precision > 100 ? ' Precisión estimada del GPS: ' + Math.round(precision) + ' m.' : '';
    estado.textContent = (manual?.nombre ?? 'Mi ubicación') + ' → ' + visita.nombre + ' · ' +
      km.format(ruta.metros / 1000) + ' km por caminos cartografiados.' + salidaSeparada + separacion + avisoGps;
  } catch (error) {
    if (solicitud.signal.aborted || !dialogo.open) return;
    visual.hidden = true;
    cerrarMapa?.();
    cerrarMapa = undefined;
    estado.textContent = error.message;
  } finally {
    solicitud.abort();
    if (solicitudRuta === solicitud && dialogo.open) calcular.disabled = false;
  }
});

function mostrarMapa(datos, camino, salida, destino) {
  const lienzo = canvas.getContext('2d');
  const eventos = new AbortController();
  const opciones = { signal: eventos.signal };
  const puntosRuta = [salida, ...camino, destino];
  const oeste = Math.min(...puntosRuta.map(([, lon]) => lon));
  const este = Math.max(...puntosRuta.map(([, lon]) => lon));
  const sur = Math.min(...puntosRuta.map(([lat]) => lat));
  const norte = Math.max(...puntosRuta.map(([lat]) => lat));
  const limites = datos.vias.map(([, , ...nodos]) => {
    let minLat = Infinity, minLon = Infinity, maxLat = -Infinity, maxLon = -Infinity;
    for (const nodo of nodos) {
      const lat = datos.puntos[2 * nodo] / 1000000;
      const lon = datos.puntos[2 * nodo + 1] / 1000000;
      minLat = Math.min(minLat, lat);
      minLon = Math.min(minLon, lon);
      maxLat = Math.max(maxLat, lat);
      maxLon = Math.max(maxLon, lon);
    }
    return [minLat, minLon, maxLat, maxLon];
  });
  let zoom = 1;
  let x = 0;
  let y = 0;
  let puntero;
  let siguiente;

  function dibujar() {
    siguiente = undefined;
    const ancho = canvas.clientWidth;
    const alto = canvas.clientHeight;
    if (!ancho || !alto) return;
    const densidad = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(ancho * densidad);
    canvas.height = Math.round(alto * densidad);
    lienzo.scale(densidad, densidad);
    lienzo.fillStyle = '#f1f4ee';
    lienzo.fillRect(0, 0, ancho, alto);
    const escala = zoom * Math.min((ancho - 42) / Math.max(0.002, este - oeste),
      (alto - 42) / Math.max(0.002, norte - sur));
    const lon0 = (oeste + este) / 2 - x / escala;
    const lat0 = (sur + norte) / 2 + y / escala;
    const proyectar = (lat, lon) => [ancho / 2 + (lon - lon0) * escala, alto / 2 - (lat - lat0) * escala];
    const colores = ['#a7afa9', '#b1b9af', '#c7cfc4', '#d2d9ca'];
    const clasesVisibles = escala < 3500 ? 2 : 4;
    for (let clase = clasesVisibles - 1; clase >= 0; clase -= 1) {
      lienzo.beginPath();
      for (const [i, via] of datos.vias.entries()) {
        if (clase !== via[0]) continue;
        const [minLat, minLon, maxLat, maxLon] = limites[i];
        if (minLon > lon0 + ancho / (2 * escala) || maxLon < lon0 - ancho / (2 * escala) ||
            minLat > lat0 + alto / (2 * escala) || maxLat < lat0 - alto / (2 * escala)) continue;
        for (let j = 2; j < via.length; j += 1) {
          const nodo = via[j];
          const punto = proyectar(datos.puntos[2 * nodo] / 1000000, datos.puntos[2 * nodo + 1] / 1000000);
          if (j === 2) lienzo.moveTo(...punto);
          else lienzo.lineTo(...punto);
        }
      }
      lienzo.strokeStyle = colores[clase];
      lienzo.lineWidth = clase < 2 ? 1.25 : 0.75;
      lienzo.stroke();
    }
    lienzo.beginPath();
    lienzo.moveTo(...proyectar(...camino[0]));
    for (const punto of camino.slice(1)) lienzo.lineTo(...proyectar(...punto));
    lienzo.lineCap = 'round';
    lienzo.lineJoin = 'round';
    lienzo.strokeStyle = '#fff';
    lienzo.lineWidth = 7;
    lienzo.stroke();
    lienzo.strokeStyle = '#1766bd';
    lienzo.lineWidth = 4;
    lienzo.stroke();
    for (const [punto, color] of [[salida, '#167145'], [destino, '#a84513']]) {
      lienzo.beginPath();
      lienzo.arc(...proyectar(...punto), 6, 0, 2 * Math.PI);
      lienzo.fillStyle = color;
      lienzo.fill();
      lienzo.strokeStyle = 'white';
      lienzo.lineWidth = 2;
      lienzo.stroke();
    }
  }

  function solicitarDibujo() {
    siguiente ??= requestAnimationFrame(dibujar);
  }
  function ajustar(factor) {
    const nuevo = Math.max(0.5, Math.min(zoom * factor, 16));
    x *= nuevo / zoom;
    y *= nuevo / zoom;
    zoom = nuevo;
    solicitarDibujo();
  }
  document.querySelector('#acercar-ruta').addEventListener('click', () => ajustar(1.5), opciones);
  document.querySelector('#alejar-ruta').addEventListener('click', () => ajustar(1 / 1.5), opciones);
  document.querySelector('#centrar-ruta').addEventListener('click', () => {
    zoom = 1;
    x = y = 0;
    solicitarDibujo();
  }, opciones);
  canvas.addEventListener('pointerdown', evento => {
    if (puntero) return;
    canvas.setPointerCapture(evento.pointerId);
    puntero = { id: evento.pointerId, x: evento.clientX, y: evento.clientY };
  }, opciones);
  canvas.addEventListener('pointermove', evento => {
    if (puntero?.id !== evento.pointerId) return;
    x += evento.clientX - puntero.x;
    y += evento.clientY - puntero.y;
    puntero.x = evento.clientX;
    puntero.y = evento.clientY;
    solicitarDibujo();
  }, opciones);
  canvas.addEventListener('lostpointercapture', () => { puntero = undefined; }, opciones);
  const tamanio = new ResizeObserver(solicitarDibujo);
  tamanio.observe(canvas);
  solicitarDibujo();
  return () => {
    cancelarDibujo();
    eventos.abort();
    tamanio.disconnect();
  };
  function cancelarDibujo() {
    if (siguiente !== undefined) cancelAnimationFrame(siguiente);
  }
}
