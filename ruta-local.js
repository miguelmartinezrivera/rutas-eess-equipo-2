const metrosLatitud = 111200;
const metrosLongitud = 110100;
const velocidades = [72, 48, 28, 14];

const proyectar = ([lat, lon]) => [lon * metrosLongitud, lat * metrosLatitud];
const coordenadas = ([x, y]) => [y / metrosLatitud, x / metrosLongitud];
const distancia = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function comprobarMapa(mapa) {
  return mapa?.formato === 1 && mapa.zona?.length === 4 && mapa.puntos?.length > 2 && mapa.vias?.length > 0 && Array.isArray(mapa.giros);
}

export function prepararRed(mapa) {
  if (!comprobarMapa(mapa)) throw new Error('El mapa guardado está incompleto. Actualiza el plan con internet.');
  const puntos = [];
  for (let i = 0; i < mapa.puntos.length; i += 2) {
    puntos.push(proyectar([mapa.puntos[i] / 1000000, mapa.puntos[i + 1] / 1000000]));
  }
  const enlaces = Array.from(puntos, () => []);
  const segmentos = [];
  for (const [via, [clase, direccion, ...nodos]] of mapa.vias.entries()) {
    for (let i = 1; i < nodos.length; i += 1) {
      const a = nodos[i - 1];
      const b = nodos[i];
      const largo = distancia(puntos[a], puntos[b]);
      if (!(largo > 0)) continue;
      const tramo = { a, b, largo, tiempo: largo / velocidades[clase], via, direccion };
      segmentos.push(tramo);
      if (direccion >= 0) enlaces[a].push({ a: b, tramo });
      if (direccion <= 0) enlaces[b].push({ a, tramo });
    }
  }
  const giros = new Map();
  for (const [nodo, desde, hacia, tipo] of mapa.giros) {
    const reglas = giros.get(nodo) ?? [];
    reglas.push({ desde, hacia, tipo });
    giros.set(nodo, reglas);
  }
  return { puntos, enlaces, segmentos, giros, zona: mapa.zona };
}

function puntoEnRed(red, latlon, maximo) {
  const [lat, lon] = latlon;
  const [sur, oeste, norte, este] = red.zona;
  if (lat < sur || lat > norte || lon < oeste || lon > este) return null;
  const [x, y] = proyectar(latlon);
  let mejor;
  let distanciaCuadrada = maximo * maximo;
  for (const tramo of red.segmentos) {
    const [ax, ay] = red.puntos[tramo.a];
    const [bx, by] = red.puntos[tramo.b];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const punto = [ax + t * dx, ay + t * dy];
    const separacion = (punto[0] - x) ** 2 + (punto[1] - y) ** 2;
    if (separacion < distanciaCuadrada) {
      distanciaCuadrada = separacion;
      mejor = { tramo, punto, t };
    }
  }
  return mejor && { ...mejor, separacion: Math.sqrt(distanciaCuadrada) };
}

function insertar(cola, paso) {
  let i = cola.length;
  cola.push(paso);
  while (i > 0) {
    const padre = Math.floor((i - 1) / 2);
    if (cola[padre].prioridad <= paso.prioridad) break;
    cola[i] = cola[padre];
    i = padre;
  }
  cola[i] = paso;
}

function extraer(cola) {
  const primero = cola[0];
  const ultimo = cola.pop();
  if (!cola.length) return primero;
  let i = 0;
  while (i * 2 + 1 < cola.length) {
    let hijo = i * 2 + 1;
    if (hijo + 1 < cola.length && cola[hijo + 1].prioridad < cola[hijo].prioridad) hijo += 1;
    if (ultimo.prioridad <= cola[hijo].prioridad) break;
    cola[i] = cola[hijo];
    i = hijo;
  }
  cola[i] = ultimo;
  return primero;
}

function permiteGiro(reglas, paso, via, nodo) {
  if (!reglas) return true;
  let solo = false;
  let permitido = false;
  for (const { desde, hacia, tipo } of reglas) {
    if (desde !== paso.via) continue;
    if (tipo === 1) {
      solo = true;
      if (via === hacia) permitido = true;
    } else if (via === hacia && (tipo === 0 || nodo === paso.anterior)) return false;
  }
  return !solo || permitido;
}

export function calcularRuta(red, origenGps, destinoGps) {
  const origen = puntoEnRed(red, origenGps, 1500);
  const destino = puntoEnRed(red, destinoGps, 1000);
  if (!origen) throw new Error('Origen fuera de la cobertura guardada o a más de 1,5 km de un camino del mapa.');
  if (!destino) throw new Error('El establecimiento está fuera de la red de caminos disponible.');

  const { a, b, direccion, via, tiempo, largo } = origen.tramo;
  const llegadas = new Map();
  const fin = destino.tramo;
  if (fin.direccion >= 0 || destino.t === 0) llegadas.set(fin.a, { proporcion: destino.t, siguiente: fin.b });
  if (fin.direccion <= 0 || destino.t === 1) llegadas.set(fin.b, { proporcion: 1 - destino.t, siguiente: fin.a });

  let mejor;
  if (origen.tramo === fin && (destino.t === origen.t ||
      destino.t >= origen.t && direccion >= 0 || destino.t <= origen.t && direccion <= 0)) {
    const proporcion = Math.abs(destino.t - origen.t);
    mejor = { costo: proporcion * tiempo, metros: proporcion * largo, paso: null };
  }

  const cola = [];
  const costos = new Map();
  function agregar(nodo, anterior, camino, costo, metros, previo) {
    const clave = red.giros.has(nodo) ? nodo + ':' + camino + ':' + anterior : nodo;
    if ((costos.get(clave) ?? Infinity) <= costo) return;
    costos.set(clave, costo);
    insertar(cola, { nodo, anterior, via: camino, costo, metros, previo, clave,
      prioridad: costo + distancia(red.puntos[nodo], destino.punto) / velocidades[0] });
  }
  if (direccion <= 0 || origen.t === 0) agregar(a, b, origen.t ? via : -1, origen.t * tiempo, origen.t * largo, null);
  if (direccion >= 0 || origen.t === 1) agregar(b, a, origen.t < 1 ? via : -1, (1 - origen.t) * tiempo, (1 - origen.t) * largo, null);
  while (cola.length) {
    const paso = extraer(cola);
    if (mejor && paso.prioridad >= mejor.costo) break;
    if (costos.get(paso.clave) !== paso.costo) continue;
    const llegada = llegadas.get(paso.nodo);
    const reglas = red.giros.get(paso.nodo);
    if (llegada && (!llegada.proporcion || permiteGiro(reglas, paso, fin.via, llegada.siguiente))) {
      const costo = paso.costo + fin.tiempo * llegada.proporcion;
      if (!mejor || costo < mejor.costo) mejor = {
        costo, metros: paso.metros + fin.largo * llegada.proporcion, paso
      };
    }
    for (const enlace of red.enlaces[paso.nodo]) {
      if (!permiteGiro(reglas, paso, enlace.tramo.via, enlace.a)) continue;
      agregar(enlace.a, paso.nodo, enlace.tramo.via, paso.costo + enlace.tramo.tiempo,
        paso.metros + enlace.tramo.largo, paso);
    }
  }
  if (!mejor) throw new Error('El mapa guardado no contiene un recorrido por carretera entre estos puntos.');
  const camino = [destino.punto];
  for (let paso = mejor.paso; paso; paso = paso.previo) camino.push(red.puntos[paso.nodo]);
  camino.push(origen.punto);
  return {
    camino: camino.reverse().map(coordenadas),
    metros: mejor.metros,
    separacionOrigen: origen.separacion,
    separacionDestino: destino.separacion
  };
}
