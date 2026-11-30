import { visitas } from './datos.js';

// Añade aquí las trazas de carretera disponibles. Los códigos son RENIPRESS.
export const trazas = [];

const porTramo = new Map(trazas.map(traza => [traza.origen + ':' + traza.destino, traza]));
const porDia = new Map();
for (const visita of visitas) {
  if (!porDia.has(visita.dia)) porDia.set(visita.dia, []);
  porDia.get(visita.dia).push(visita);
}

export const jornadas = Array.from(porDia, ([dia, paradas]) => ({
  dia,
  provincias: [...new Set(paradas.map(visita => visita.provincia))],
  visitas: paradas,
  tramos: paradas.slice(1).map((destino, indice) => {
    const origen = paradas[indice];
    const traza = porTramo.get(origen.codigo + ':' + destino.codigo);
    return {
      origen: origen.codigo,
      destino: destino.codigo,
      ...(traza && { archivo: 'gpx/' + traza.archivo, fuente: traza.fuente, estado: traza.estado })
    };
  })
})).sort((a, b) => a.dia - b.dia);
