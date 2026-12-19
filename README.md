# Musicala · Regala Arte | v1.0

Aplicativo web responsivo para crear tarjetas de regalo con un diseño fijo de Musicala, una dedicatoria editable e invitación PDF interactiva. Todas las invitaciones incluyen un botón, enlace visible y QR impresos; los bonos emitidos por el equipo permiten además descubrir el regalo y redimirlo por WhatsApp (+57 319 668 0098).

## Inicio rápido en Windows

1. Instala **Node.js 22.13 o superior** (recomendado Node 24 LTS).
2. Descomprime el ZIP. Abre la carpeta Musicala-Regala-Arte.
3. Haz doble clic en **INICIAR-DEMO.cmd** dentro de la carpeta completa del proyecto. Instalará las dependencias solo cuando se necesiten e iniciará el servidor web. La página para los usuarios se abrirá automáticamente en `http://localhost:3000/`.
4. Para emitir bonos, el equipo puede escribir directamente `http://localhost:3000/admin` en el navegador y entrar con la contraseña de ejemplo `musicala-demo`. Mantén disponible el servidor mientras uses el aplicativo.
5. En la página principal, pega una dedicatoria y descarga la invitación PDF o copia su enlace. Si necesitas un bono redimible, emítelo desde /admin, pega la dedicatoria si ya la tienes y pulsa Preparar tarjeta. Finaliza y descarga el PDF con botón, enlace y QR. Puedes guardar también la versión PNG.

**No abras `public/index.html` con Live Server:** Live Server solo sirve archivos estáticos y no ejecuta el backend Node.js que esta aplicación necesita para su API y base de datos. Inicia `INICIAR-DEMO.cmd` y abre `http://localhost:3000/`; deja abierta la ventana del servidor mientras la usas.

El formato fijo funciona localmente y no necesita una conexión de IA. Los enlaces y códigos QR de localhost solo abren desde el mismo equipo. Configura un dominio público antes de enviar invitaciones o bonos reales a clientes.

## Para publicar

### Firebase Hosting de Musicala

El sitio publicado es [musicala-regala-arte.web.app](https://musicala-regala-arte.web.app). Usa `musicala-crm` y el destino independiente `regala-arte`. Para actualizar solo este sitio, ejecuta `npm ci`, `npm run build:firebase` y `firebase deploy --only hosting:regala-arte --project musicala-crm`. La aplicación usa el inicio de sesión de Google y la autorización existente del CRM para `/admin`.

Las colecciones `regalaArteGifts` y `regalaArteAccess` conservan los bonos y sus códigos privados. El archivo `firestore-regala-arte.rules` contiene únicamente el bloque de reglas propio de Regala Arte, diseñado para incorporarse a las reglas vigentes del CRM. No es un conjunto de reglas completo y no debe desplegarse como sustitución de las reglas del proyecto. Los respaldos del CRM se mantienen fuera del repositorio público.

Las invitaciones independientes usan enlaces autocontenidos en el fragmento de la URL; los bonos que emite el equipo tienen un enlace único respaldado por Firestore.

### GitHub Pages

Ejecuta `npm ci` y `npm run build:pages`. Se crea la carpeta `docs/` con la versión estática del editor, PDF interactivo y experiencia del regalo. En GitHub, configura Pages con la rama `main` y la carpeta `/docs`. Los enlaces independientes llevan la dedicatoria comprimida en su fragmento, que queda disponible para cualquier persona que tenga el enlace y no se envía al servidor de alojamiento. Este modo no vincula bonos adquiridos ni habilita la administración de redenciones.

### Servidor de bonos

- Hospeda el servidor de bonos en un servicio con Node.js 22.13+ y HTTPS, con disco persistente (por ejemplo un VPS o servicio de aplicaciones con volumen). Puedes usar el Dockerfile incluido.
- Configura las variables en el panel del host o en `.env` exclusivamente en el servidor. Cambia `DEMO_MODE=0`, `PUBLIC_URL=https://regalos.imusicala.com` (solo cuando apunte al dominio real y exista), `ADMIN_PASSWORD` (única, segura, mínimo 12 caracteres). El servidor rechaza la clave demo en producción; nunca uses una contraseña compartida públicamente.
- Configura `DATA_DIR` en el volumen persistente (SQLite y archivos de imagen). No borres esta carpeta ni la incluyas en Git. Respalda el volumen regularmente de forma consistente con SQLite (incluidos los archivos WAL) o copia la base con la API/comando de backup de SQLite.
- En el panel, captura las condiciones y la vigencia que realmente correspondan a cada bono. Esta app no impone condiciones comerciales no confirmadas por Musicala.
- Antes de entregar bonos reales, configura un dominio definitivo, genera un bono de prueba, escanea el QR desde otro teléfono y verifica que abra el regalo y el WhatsApp correcto.

## El flujo del bono

1. **Equipo Musicala:** emite un bono con nombre, contenido, condiciones opcionales, remitente, destinatario opcional y vencimiento. Se crean dos secretos aleatorios distintos: acceso privado de personalización y enlace público de recepción. El panel permite copiar el enlace o un mensaje de WhatsApp ya redactado para el cliente.
2. **Persona que regala:** abre el acceso privado, pega o edita la dedicatoria y obtiene una vista previa con el diseño fijo. También puede crear una invitación independiente sin código desde el inicio, con su propio enlace y QR. Las invitaciones independientes muestran la dedicatoria y la experiencia de Musicala, mientras que los bonos emitidos desde /admin incluyen los servicios adquiridos y la redención.
3. **Tarjeta:** se finaliza una sola vez para los bonos. La invitación se genera en el navegador con el fondo único, logo, dedicatoria, botón interactivo, URL visible y QR. El PDF de una página tiene tres áreas de enlace y una versión PNG de 1080 × 1440 apta para guardar o imprimir.
4. **Destinatario:** abre el botón del PDF, el enlace directo o escanea el QR. Ve la caja cerrada, descubre el regalo con una nueva ilustración de apertura y confeti, lee la dedicatoria y, en un bono, el contenido, condiciones y vigencia. El botón de WhatsApp prepara el nombre, remitente, servicio y referencia.
5. **Redención real:** WhatsApp no cambia el estado automáticamente. El equipo verifica la referencia y marca el bono redimido. Un bono redimido, anulado o vencido no ofrece redención activa; la base impide confirmar dos veces la misma redención.

## Pruebas

`npm test` ejecuta pruebas de emisión, autenticación, límites concurrentes, persistencia, finalización, QR y doble redención utilizando un servidor temporal. El script no usa una API real. También se comprueba la dedicatoria inicial, la finalización con el formato fijo, la persistencia de invitaciones y la disponibilidad de los recursos.

## Estructura

- server.js: backend HTTP, SQLite, API OpenAI, emisión y generación de QR.
- public/: interfaz responsiva, estilos, logo oficial, ilustraciones, renderizado de las tarjetas y generación del PDF.
- tests/: pruebas automatizadas.
- .env.example: configuración de prueba.
- Dockerfile: contenedor básico con volumen de datos.

Limitaciones: no incluye pagos online, facturación, usuarios de equipo individuales ni publicación del dominio. El panel usa una sola contraseña de administrador y sesiones temporales; para varios operadores, conviene implementar cuentas personales y auditoría detallada. Se necesita una configuración segura de hosting para producción.

## Validación

- Prueba de integración de API aprobada.
- Descarga PDF con la dedicatoria de Navidad, áreas clicables y correspondencia de todas las celdas del QR con el enlace comprobadas.
