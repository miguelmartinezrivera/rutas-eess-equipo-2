# Rutas del Equipo 2

La web muestra 25 establecimientos en 15 días. Los filtros de provincia y día, «Ver detalle» y «Cómo llegar» se pueden usar sin iniciar sesión. El acceso de los integrantes habilita la captura, el avance, las imágenes privadas y la descarga de las fichas.

La ficha organiza sus siete secciones en el mismo orden que el Excel. En **II. Validación de equipamiento informático**, cada sede parte con los 16 ambientes de la plantilla. Puedes quitar los que no existan y agregar otros con su nombre real. Al agregar un ambiente, se abre su formulario con los mismos campos de equipamiento. El Excel incluye los ambientes que siguen en la ficha.

## Preparar el plan sin conexión

### Ver el recorrido dentro de la web

1. Con internet, pulsa **Guardar plan sin conexión** o **Actualizar plan sin conexión** y espera **Mapa de caminos guardado**. La descarga incluye la red de carretera entre Trujillo y las sedes del Equipo 2. La cobertura se limita al mapa descargado.
2. Abre cualquier ficha y pulsa **Cómo llegar sin conexión**. Con **Mi ubicación (GPS)**, concede permiso de ubicación cuando Chrome lo pida. También puedes elegir otro establecimiento como origen manual. La web calcula y dibuja la ruta en el dispositivo.
3. Para probar en el teléfono, cierra Chrome y vuelve a abrir la misma URL en modo avión con el Wi-Fi apagado. Selecciona **Ventanas** como destino y **Sanagorán** como origen. Prueba el GPS por separado en un punto dentro de la zona.

El mapa muestra un recorrido orientativo por los caminos cartografiados. Considera los sentidos de circulación, accesos marcados y restricciones de giro con nodo de paso. La vista muestra el recorrido y la distancia. La señalización, los cierres recientes y las restricciones que no figuren en los datos se comprueban en campo.

### Usar OsmAnd como alternativa

1. Desde Chrome en Android y con internet, abre la URL HTTPS de la web. Pulsa **Guardar plan sin conexión** y espera **Plan guardado sin conexión**. El plan contiene las 15 jornadas, las 25 fichas, el GPX de destinos y las trazas disponibles. Si hay un error, reintenta con señal.
2. Pulsa **Descargar los 25 destinos para OsmAnd**. Abre el archivo desde **Descargas** con OsmAnd e importa los puntos como favoritos. El grupo se llama **Equipo 2 de Trujillo**. Descarga por separado en OsmAnd el mapa que cubra los posibles puntos de partida y los caminos hasta las sedes. Consulta [Favoritos en OsmAnd](https://osmand.net/docs/user/personal/favorites/).
3. En cada ficha, **Navegar con OsmAnd** explica cómo abrir el destino importado. También puedes copiar las coordenadas exactas y buscarlas en OsmAnd. Usa **Mi ubicación** como origen y el perfil de conducción con mapas sin conexión. La web no solicita tu ubicación. Consulta la [preparación de rutas en OsmAnd](https://www.osmand.net/docs/user/navigation/setup/route-navigation/).
4. Antes de salir, cierra Chrome, activa el modo avión y apaga el Wi-Fi. Pega la **misma URL** en una pestaña nueva. Comprueba que puedas cambiar de jornada, abrir **Ver detalle** de Ventanas y descargar el GPX de destinos. Prueba también un enlace directo de **Ver jornada**.
5. En OsmAnd, elige **Sanagorán** como origen manual y **Ventanas** como destino para simular la prueba. En campo cambia el origen a **Mi ubicación** con el GPS activo. Si el mapa no cubre el recorrido o le falta un camino, deja constancia del resultado.

El archivo de destinos contiene 25 puntos GPX (`wpt`). Para seguir un recorrido fijo, usa **Descargar trazado GPX** en el tramo e impórtalo aparte. En OsmAnd elige **Seguir recorrido** para esa traza. Consulta la [navegación por recorrido](https://osmand.net/docs/user/navigation/setup/gpx-navigation/).

La copia se guarda en el mismo navegador y dispositivo. Puedes usar una pestaña normal sin instalar la web. Si el navegador borra sus datos o desaloja el almacenamiento, vuelve a guardar la jornada. La ficha de consulta está disponible sin señal. El levantamiento colaborativo, la validación en campo y el Excel siguen usando su conexión habitual. **Cómo llegar** conserva el enlace externo a Google Maps.

El guardado requiere HTTPS o `http://127.0.0.1` para una prueba en la propia PC. La IP local del router servida por HTTP desde otra máquina sirve para visualizar la web, pero los navegadores no habilitan allí el service worker.

### Cronograma y trazas disponibles

El orden de las 25 visitas de los 15 días coincide con **Cronograma 15 días** en `source/BRECHAS TICS ZONA SIERRA_UPDATE - EQUIPO 2.xlsx`. Los nombres y coordenadas siguen la tabla de destinos del Equipo 2 y se conservan los códigos RENIPRESS existentes. Las jornadas 01 a 05 corresponden a Sánchez Carrión y 06 a 15 a Santiago de Chuco.

El archivo `source/CCSS Trujillo.kmz` y su copia en `source.zip` contienen 266 marcadores de establecimientos y ninguna traza de carretera. Quedan pendientes los tramos de los días **01, 02, 04, 05, 06, 09, 10, 12, 14 y 15**. El piloto es **Choquizonguillo → Puente Piedra**, día 02. En los días 03, 07, 08, 11 y 13 hay una sola visita y el cronograma no especifica un origen de salida.

### Actualizar el mapa de caminos

El mapa descargable en `navegacion/red-equipo-2.json` es un extracto de [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), distribuido bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). El JSON incluye la fecha de corte de los datos y los límites de cobertura. El portal de origen fue [Overpass de VK Maps](https://maps.mail.ru/osm/tools/overpass/). El extracto contiene geometría de vías de conducción y relaciones de giro. Se simplifica la geometría conservando las intersecciones y los nodos de giro.

Para regenerarlo, guarda el resultado de esta consulta Overpass en `source/caminos-osm-equipo2.json` y ejecuta `node scripts/preparar-mapa.mjs`, seguido de `npm.cmd run build`.

```text
[out:json][timeout:45];
way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|track|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"](-8.54,-79.16,-7.58,-77.79)->.v;
.v out geom;
rel(bw.v)["type"~"^restriction"];
out body;
```

### Agregar una traza de carretera

1. Guarda el GPX 1.1 de un recorrido real o enrutado por carretera en `gpx/`. Debe contener `trk`, `trkseg` y puntos distintos `trkpt`. Usa `wpt` solo para cruces, entradas o desvíos verificados. Un archivo con solo marcadores o una línea directa entre ubicaciones no representa la carretera.
2. Agrega la traza en `jornadas.js`. Indica RENIPRESS de origen y destino en el orden del cronograma, el nombre del archivo sin directorio y la fuente concreta con fecha. Usa `propuesta` para una traza pendiente de campo y `validada` cuando el equipo haya comprobado el trazado. Ejemplo de estructura para el piloto cuando se tenga el archivo:

   ```js
   {
     origen: '00005350',
     destino: '00005351',
     archivo: 'choquizonguillo-puente-piedra.gpx',
     fuente: 'Registro del Equipo 2, fecha y responsable de la traza',
     estado: 'propuesta'
   }
   ```

3. Ejecuta `npm.cmd run build`, verifica el archivo en OsmAnd y publica la versión. Después de agregar o corregir un trazado, usa **Actualizar plan sin conexión** en los dispositivos que ya lo habían guardado.

## Ejecutar en la PC

Con Node.js 22.13 o superior, ejecuta desde la raíz del repositorio:

```powershell
npm.cmd ci
npm.cmd run mysql:xampp
```

El comando usa MariaDB de XAMPP en el puerto 3310 y guarda su instancia en `source/.campo-local/mysql-xampp/`. Si XAMPP está en otra ubicación, define `XAMPP_HOME`. En `.env.local` configura `MYSQL_PORT=3310`; para usar una instancia de XAMPP que ya esté activa, indica su puerto y, si hace falta, `MYSQL_HOST`, `MYSQL_USER` y `MYSQL_PASSWORD`. La base del proyecto se llama `eess_equipo2` por defecto.

Con MySQL abierto, ejecuta en otra terminal:

```powershell
npm.cmd run dev
```

Abre `http://127.0.0.1:3000`. Los adjuntos locales se guardan en `source/.campo-local/adjuntos`. Si tienes una instalación anterior con SQLite, detén el servidor anterior y ejecuta `npm.cmd run migrar:mysql` con MySQL iniciado. La migración conserva las cuentas, sus claves y los registros existentes. Luego vuelve a iniciar sesión.

Si es una instalación nueva, crea los tres usuarios con el siguiente comando. Define primero `EQUIPO2_CLAVE_INICIAL` con la clave inicial en tu terminal. Repetir el comando cambia la clave e invalida las sesiones locales de esas cuentas.

```powershell
node --env-file-if-exists=.env.local scripts/crear-usuarios-locales.mjs
Remove-Item Env:EQUIPO2_CLAVE_INICIAL
```

Para compartir los levantamientos entre dispositivos, configura Supabase y crea `.env.local` con estos valores:

```dotenv
SUPABASE_URL=https://TU-PROYECTO.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Reinicia `npm run dev` al cambiar las variables. La web usa la llave publicable de Supabase y el token de cada integrante. Las claves administrativas quedan en Supabase.

### Abrirlo desde un celular

Conecta la PC y el celular a la misma red privada. En PowerShell, detén el servidor anterior con `Ctrl+C` y arráncalo así:

```powershell
$env:PORT = "3100"
$env:EESS_LAN = "1"
npm.cmd run dev
```

En el navegador del celular, abre la URL que la terminal muestra para **Wi-Fi**. Si la PC se conecta por cable al mismo router, usa la URL de **Ethernet**. Si Windows solicita permiso para Node.js, permite el acceso en redes privadas. Mantén el servidor abierto mientras uses el sistema.

Para volver al modo de solo PC, detén el servidor, ejecuta `Remove-Item Env:EESS_LAN` y vuelve a iniciarlo.

## Preparar Supabase

1. En un proyecto Supabase nuevo, ejecuta [supabase/schema.sql](supabase/schema.sql) y luego [supabase/inventario.sql](supabase/inventario.sql) desde **SQL Editor**. Si el esquema base ya está instalado, aplica solo `inventario.sql` una vez.
2. En **Authentication → Users**, crea y confirma las cuentas `frank_ramos@equipo2.com`, `miguel_martinez@equipo2.com` y `nelson_barrios@equipo2.com`. La pantalla de ingreso usa solo la parte anterior a `@`. Asigna una contraseña distinta y robusta para cada cuenta publicada. Deshabilita el alta abierta si el proyecto está dedicado al equipo.
3. Copia el UUID de cada cuenta y asígnale el nombre que se verá en el avance. Ejecuta en **SQL Editor**, reemplazando los valores:

   ```sql
   insert into public.equipo2_integrantes (usuario, nombre) values
     ('UUID_PRIMER_INTEGRANTE', 'Nombre del primer integrante'),
     ('UUID_SEGUNDO_INTEGRANTE', 'Nombre del segundo integrante'),
     ('UUID_TERCER_INTEGRANTE', 'Nombre del tercer integrante');
   ```

4. Genera el índice privado con Python 3:

   ```powershell
   python scripts/preparar_referencias.py
   ```

5. En **Storage**, carga `source/referencias.json` en la raíz del bucket privado **equipo2-plantillas**. Carga allí el contenido de `source/Fichas_Validacion_Equipo_2`, manteniendo el árbol `Provincia/Dia_XX/archivo.xlsx`. Por ejemplo, la clave del primer archivo es `Sanchez_Carrion/Dia_01/01_00005349_HOSPITAL_DE_APOYO_LEONCIO_PRADO.xlsx`. El bucket **equipo2-adjuntos** se llena al capturar planos o fotografías.

El índice toma los antecedentes de `CRUCE` en `source/BRECHAS TICS ZONA SIERRA_UPDATE - EQUIPO 2.xlsx`, los vincula por RENIPRESS y conserva los grupos administrativos y asistenciales. La programación proviene de `Cronograma 15 días` y ya está en `datos.js`. La exportación conserva el nombre de la ficha y su provincia y día de origen en el almacenamiento.

La migración desde SQLite recupera los ambientes que ya se habían guardado. Los nombres de la plantilla que solo se mostraban como ejemplo quedan disponibles como sugerencias. El autor de la captura se toma de la sesión y se guarda por separado de la asignación.

## Comprobar el flujo

- Desde la ruta, cambia provincia y día, abre «Ver detalle» y revisa el destino de «Cómo llegar».
- Abre dos perfiles de navegador con cuentas distintas y entra a la misma ficha. Registra Farmacia con una cuenta y Red con la otra. Verifica que cada guardado modifica su propio bloque y que el responsable coincide con la cuenta activa.
- Abre el mismo ambiente en ambos perfiles. Después de que uno guarde, el segundo debe ver la versión guardada y decidir si abre esa versión o confirma una nueva edición. Revisa el autor inicial y el último editor en «Ver registro».
- Agrega ambientes distintos en dos fichas y genera un Excel de cada sede. Revisa que se exporten sus nombres confirmados, que un ambiente retirado quede fuera y que el cero confirmado siga siendo distinto de una celda vacía.

## Vercel

Importa el repositorio con el preset **Other**. `vercel.json` compila los archivos públicos a `dist/` y Vercel sirve `api/campo.js` como función. Configura las mismas dos variables de Supabase en el entorno elegido. `source/` y `.env.local` quedan fuera de Git, de las subidas con Vercel CLI y de la salida pública.

La página de rutas incluye los nombres de responsables que ya mostraba la web. Si la página completa debe limitarse al equipo, protege también el acceso al sitio en Vercel.
