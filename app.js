import { abrirConsolidado, abrirLevantamiento, guardarArchivo, iconoEquipo, textoAvance } from './levantamiento.js';
import { jornadas } from './jornadas.js';
import { abrirMapaVial } from './mapa-vial.js';
import { archivoDestinos, comprobarConexion, guardarJornada, guardarPlan, leerJornadasGuardadas, leerPlanGuardado,
  registrarServicio } from './sin-conexion.js';

const provincia = document.querySelector('#provincia');
const dia = document.querySelector('#dia');
const rutas = document.querySelector('#rutas');
const detalle = document.querySelector('#detalle');
const provincias = [...new Set(jornadas.flatMap(jornada => jornada.provincias))];
const formatoDia = numero => String(numero).padStart(2, '0');
const jornadaDirecta = Number(new URLSearchParams(location.search).get('jornada'));
const estadoConexion = document.querySelector('#estado-conexion');
const estadoJornada = document.querySelector('#estado-jornada');
const estadoPlan = document.querySelector('#estado-plan');
const estadoMapa = document.querySelector('#estado-mapa');
const botonPlan = document.querySelector('#guardar-plan');
const indicadorPlan = document.querySelector('#indicador-plan');
const enlaceDestinos = document.querySelector('#descargar-destinos');
const compatible = 'serviceWorker' in navigator && 'caches' in globalThis;
const guardando = new Set();
let guardadas = new Map();
let planGuardado = null;
let guardandoPlan = false;
let sinConexion = !navigator.onLine;

function elemento(etiqueta, texto, clase) {
  const nodo = document.createElement(etiqueta);
  if (texto) nodo.textContent = texto;
  if (clase) nodo.className = clase;
  return nodo;
}

for (const nombre of provincias) provincia.add(new Option(nombre, nombre));

if (jornadaDirecta) {
  document.querySelector('.filters').hidden = true;
  const volver = elemento('a', 'Todas las jornadas', 'volver-jornadas');
  volver.href = '/';
  estadoConexion.before(volver);
}

function jornadasDisponibles() {
  return sinConexion ? [...guardadas.values()].sort((a, b) => a.dia - b.dia) : jornadas;
}

function actualizarDias() {
  const anterior = dia.value;
  dia.length = 1;
  const dias = new Set(jornadasDisponibles().filter(j => !provincia.value || j.provincias.includes(provincia.value)).map(j => j.dia));
  for (const numero of dias) dia.add(new Option('Día ' + formatoDia(numero), numero));
  if (dias.has(Number(anterior))) dia.value = anterior;
}

function descargarDestinos(evento) {
  if (!sinConexion) return;
  evento.preventDefault();
  if (planGuardado) {
    guardarArchivo(new Blob([planGuardado.destinos], { type: 'application/gpx+xml' }), archivoDestinos.split('/').at(-1));
  }
}

function botonRutaLocal(visita) {
  const boton = elemento('button', 'Cómo llegar sin conexión', 'secundario');
  boton.type = 'button';
  boton.addEventListener('click', () => {
    const plan = planGuardado?.jornadas ?? jornadas;
    abrirMapaVial(visita, planGuardado?.mapa, plan.flatMap(jornada => jornada.visitas));
  });
  return boton;
}

function prepararDestino(visita) {
  const panel = document.querySelector('#navegacion-osmand');
  const coordenadas = elemento('input');
  coordenadas.value = visita.gps;
  coordenadas.readOnly = true;
  const etiqueta = elemento('label', 'Coordenadas del destino');
  etiqueta.append(coordenadas);
  const estado = elemento('p', '', 'estado-plan');
  estado.setAttribute('role', 'status');
  const copiar = elemento('button', 'Copiar coordenadas', 'secundario');
  copiar.type = 'button';
  copiar.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(coordenadas.value);
      estado.textContent = 'Coordenadas copiadas.';
    } catch {
      coordenadas.focus();
      coordenadas.select();
      estado.textContent = 'Copia las coordenadas seleccionadas desde el menú del navegador.';
    }
  });
  const guia = elemento('details', '', 'instrucciones-destino');
  guia.append(elemento('summary', 'Navegar con OsmAnd'),
    elemento('p', 'Importa el GPX desde Descargas o Archivos con OsmAnd. En «Mis lugares → Favoritos», elige «' +
      visita.nombre + '» como destino y deja «Mi ubicación» como origen. También puedes buscar por las coordenadas copiadas.'));
  if (!sinConexion || planGuardado) {
    const enlace = elemento('a', 'Descargar los 25 destinos para OsmAnd', 'secundario enlace-gpx');
    enlace.href = '/' + archivoDestinos;
    enlace.download = archivoDestinos.split('/').at(-1);
    enlace.addEventListener('click', descargarDestinos);
    guia.append(enlace);
  }
  const acciones = elemento('div', '', 'acciones-jornada');
  acciones.append(botonRutaLocal(visita), copiar);
  panel.replaceChildren(etiqueta, acciones, estado, guia);
}

function mostrarDetalle(visita) {
  document.querySelector('#contexto').textContent = visita.provincia + ' · Día ' + formatoDia(visita.dia);
  document.querySelector('#titulo-detalle').textContent = visita.nombre;
  const campos = [
    ['RENIPRESS', visita.codigo], ['Categoría / nivel', visita.categoria],
    ['Departamento / DIRESA', visita.diresa], ['Distrito', visita.distrito],
    ['Red', visita.red], ['Microred', visita.microred],
    ['Dirección', visita.direccion], ['Director del establecimiento', visita.director],
    ['Responsable de TI', visita.ti], ['HIS / PAC', visita.his],
    ['Estado del levantamiento', (!sinConexion && textoAvance(visita.codigo)) || visita.estado]
  ];
  const datos = document.querySelector('#datos');
  datos.replaceChildren();
  for (const [nombre, valor] of campos) {
    const campo = elemento('div', '', nombre === 'Dirección' ? 'wide' : '');
    campo.append(elemento('dt', nombre), elemento('dd', valor || 'Por confirmar'));
    datos.append(campo);
  }
  prepararDestino(visita);
  detalle.showModal();
}

function tarjeta(visita, indice) {
  const card = elemento('article', '', 'card');
  const titulo = elemento('div', '', 'estacion');
  titulo.append(elemento('span', 'Visita ' + (indice + 1), 'dia'),
    elemento('h3', visita.nombre));
  const progreso = !sinConexion && textoAvance(visita.codigo);
  if (progreso) titulo.append(elemento('small', progreso, 'avance'));
  const acciones = elemento('div', '', 'acciones');
  const ver = elemento('button', 'Ver detalle', 'secundario');
  ver.type = 'button';
  ver.addEventListener('click', () => mostrarDetalle(visita));
  const llegar = elemento('a', 'Cómo llegar', 'primario');
  const destino = visita.gps.split(',').map(parte => parte.trim()).join(',');
  const params = new URLSearchParams({api: '1', destination: destino, travelmode: 'driving', dir_action: 'navigate'});
  llegar.href = 'https://www.google.com/maps/dir/?' + params;
  llegar.target = '_blank';
  llegar.rel = 'noopener noreferrer';
  const registrar = elemento('button', 'Registrar levantamiento', 'secundario');
  registrar.type = 'button';
  registrar.addEventListener('click', () => abrirLevantamiento(visita));
  acciones.append(ver, llegar, botonRutaLocal(visita));
  if (!sinConexion) acciones.append(registrar);
  const equipos = elemento('button', '', 'secundario boton-consolidado');
  equipos.type = 'button';
  equipos.append(iconoEquipo('pc_actual'), elemento('span', 'Validación de equipos informáticos'));
  equipos.addEventListener('click', () => abrirConsolidado(visita));
  const accionesEstablecimiento = elemento('div', '', 'acciones-establecimiento');
  accionesEstablecimiento.append(acciones);
  if (!sinConexion) accionesEstablecimiento.append(equipos);
  card.append(titulo, accionesEstablecimiento);
  return card;
}

async function guardarEnDispositivo(jornada) {
  guardando.add(jornada.dia);
  estadoJornada.textContent = 'Guardando jornada ' + formatoDia(jornada.dia) + '…';
  renderizar();
  try {
    await guardarJornada(jornada);
    guardadas = await leerJornadasGuardadas(planGuardado);
    if (!guardadas.has(jornada.dia)) throw new Error('No se encontró la copia guardada en el dispositivo.');
    estadoJornada.textContent = 'Jornada guardada · Día ' + formatoDia(jornada.dia) + '.';
  } catch (error) {
    estadoJornada.textContent = 'Día ' + formatoDia(jornada.dia) + ' · ' + error.message + ' Puedes reintentar.';
  } finally {
    guardando.delete(jornada.dia);
    renderizar();
  }
}

async function guardarPlanCompleto() {
  guardandoPlan = true;
  estadoPlan.textContent = 'Guardando las jornadas, el GPX de destinos y el mapa de caminos…';
  renderizar();
  try {
    await guardarPlan(jornadas);
    const plan = await leerPlanGuardado();
    if (!plan?.mapa) throw new Error('No se encontró el mapa en el plan guardado.');
    guardadas = await leerJornadasGuardadas(plan);
    planGuardado = plan;
    estadoPlan.textContent = '';
  } catch (error) {
    estadoPlan.textContent = error.message + ' Puedes reintentar.';
  } finally {
    guardandoPlan = false;
    renderizar();
  }
}

function listaTramos(jornada) {
  const contenedor = elemento('div', '', 'tramos-jornada');
  contenedor.append(elemento('h3', 'Tramos por carretera'));
  if (!jornada.tramos.length) {
    contenedor.append(elemento('p', 'Esta jornada tiene una visita. No hay tramos entre establecimientos.'));
    return contenedor;
  }
  const lista = elemento('ol');
  for (const tramo of jornada.tramos) {
    const origen = jornada.visitas.find(v => v.codigo === tramo.origen);
    const destino = jornada.visitas.find(v => v.codigo === tramo.destino);
    const item = elemento('li');
    item.append(elemento('strong', origen.nombre + ' → ' + destino.nombre));
    if (tramo.archivo) {
      const texto = tramo.estado === 'validada' ? 'Traza validada' : 'Trazado propuesto · Pendiente de validación en campo';
      item.append(elemento('p', texto), elemento('p', 'Fuente: ' + tramo.fuente));
      const descargar = elemento('a', 'Descargar trazado GPX', 'secundario enlace-gpx');
      descargar.href = '/' + tramo.archivo + '?jornada=' + jornada.dia + (sinConexion ? '&guardada=1' : '');
      descargar.download = tramo.archivo.split('/').at(-1);
      const xml = jornada.gpx?.[tramo.archivo];
      if (xml) descargar.addEventListener('click', evento => {
        evento.preventDefault();
        guardarArchivo(new Blob([xml], { type: 'application/gpx+xml' }), descargar.download);
      });
      item.append(descargar);
    } else {
      item.append(elemento('p', 'Trazado pendiente', 'ruta-pendiente'));
    }
    lista.append(item);
  }
  contenedor.append(lista);
  return contenedor;
}

function seccionJornada(jornada) {
  const numero = formatoDia(jornada.dia);
  const seccion = elemento('section', '', 'grupo jornada');
  seccion.append(elemento('h2', 'Día ' + numero + ' · ' + jornada.provincias.join(' / ')));
  const acciones = elemento('div', '', 'acciones-jornada');
  const guardada = guardadas.has(jornada.dia);
  if (guardada) acciones.append(elemento('span', 'Jornada guardada', 'jornada-guardada'));
  if (!jornadaDirecta) {
    const enlace = elemento('a', 'Ver jornada', 'secundario enlace-gpx');
    enlace.href = '/?jornada=' + jornada.dia;
    enlace.setAttribute('aria-label', 'Ver jornada del día ' + numero);
    acciones.append(enlace);
  }
  if (!sinConexion && compatible && !planGuardado && !guardandoPlan) {
    const ocupada = guardando.has(jornada.dia);
    const guardar = elemento('button', ocupada ? 'Guardando…' :
      guardada ? 'Actualizar copia sin conexión' : 'Guardar jornada sin conexión', 'secundario');
    guardar.type = 'button';
    guardar.disabled = ocupada;
    guardar.addEventListener('click', () => guardarEnDispositivo(jornada));
    acciones.append(guardar);
  }
  seccion.append(acciones, ...jornada.visitas.map(tarjeta), listaTramos(jornada));
  return seccion;
}

function renderizar() {
  const filtroDia = jornadaDirecta || Number(dia.value);
  const visibles = jornadasDisponibles().filter(j => (!provincia.value || j.provincias.includes(provincia.value)) &&
    (!filtroDia || j.dia === filtroDia));
  const total = visibles.reduce((suma, j) => suma + j.visitas.length, 0);
  botonPlan.hidden = sinConexion || !compatible;
  botonPlan.disabled = guardandoPlan;
  botonPlan.textContent = guardandoPlan ? 'Guardando plan…' : planGuardado ? 'Actualizar plan sin conexión' : 'Guardar plan sin conexión';
  indicadorPlan.hidden = !planGuardado;
  estadoMapa.textContent = planGuardado ? (planGuardado.mapa ? 'Mapa de caminos guardado.' :
    'Actualiza el plan con internet para añadir el mapa de caminos.') : '';
  enlaceDestinos.hidden = sinConexion && !planGuardado;
  enlaceDestinos.href = '/' + archivoDestinos;
  estadoConexion.textContent = sinConexion ? (planGuardado ? 'Sin conexión. Puedes consultar las 15 jornadas guardadas.' :
    'Sin conexión. Si falta el plan completo, vuelve a guardarlo cuando tengas internet.') :
    compatible ? '' : 'Para guardar jornadas, abre esta web por HTTPS en un navegador compatible.';
  document.querySelector('#resultado').textContent = !visibles.length && sinConexion ?
    'No hay jornadas guardadas para esta selección.' : total + (total === 1 ? ' establecimiento' : ' establecimientos');
  rutas.replaceChildren(...visibles.map(seccionJornada));
}

let comprobacion = 0;
async function actualizarConexion() {
  const turno = ++comprobacion;
  const conectado = await comprobarConexion();
  if (turno !== comprobacion) return;
  sinConexion = !conectado;
  try {
    const plan = await leerPlanGuardado();
    const locales = await leerJornadasGuardadas(plan);
    if (turno !== comprobacion) return;
    guardadas = locales;
    planGuardado = plan;
  } catch {
    estadoJornada.textContent = 'No se pudo leer el almacenamiento de jornadas de este navegador.';
  }
  actualizarDias();
  renderizar();
}

provincia.addEventListener('change', () => { actualizarDias(); renderizar(); });
dia.addEventListener('change', renderizar);
botonPlan.addEventListener('click', guardarPlanCompleto);
enlaceDestinos.addEventListener('click', descargarDestinos);
document.addEventListener('avance-equipo', renderizar);
window.addEventListener('online', actualizarConexion);
window.addEventListener('offline', actualizarConexion);
window.addEventListener('pageshow', actualizarConexion);
actualizarDias();
renderizar();
if (compatible && navigator.onLine) registrarServicio().catch(() => {});
