# Guía de prueba en Meta Quest 3 — CoForma XR (Prototipo MR)

> *Versión en italiano / Versione in italiano:* [`ISTRUZIONI_TEST_QUEST3_IT.md`](./ISTRUZIONI_TEST_QUEST3_IT.md)

Esta carpeta contiene todo lo necesario para instalar y probar el prototipo de **CoForma XR** (Realidad Mixta con Passthrough, pieza 3D `Ingranaggio Z24` y ventana interactiva del plugin) en unas **Meta Quest 3**.

## Contenido de esta carpeta
- `CoFormaXR.apk` — Aplicación compilada para Meta Quest 3 (Android ARM64 / Vulkan / OpenXR / Passthrough).
- `INSTRUCCIONES_PRUEBA_QUEST3.md` — Esta guía paso a paso en español.
- `ISTRUZIONI_TEST_QUEST3_IT.md` — Guía paso a paso en italiano.

---

## Paso 1 — Preparar las Meta Quest 3 (solo la primera vez)

1. En tu móvil, abre la app **Meta Horizon** (iniciada con la misma cuenta que las gafas).
2. Ve a **Menú → Dispositivos → Meta Quest 3 → Ajustes del visor → Modo de desarrollador** y actívalo.
3. Si acabas de activarlo, **reinicia las gafas** una vez para que aplique.
4. Ten a mano un **cable USB-C de datos** para conectar las gafas al ordenador.

---

## Paso 2 — Instalar `CoFormaXR.apk` en las gafas

Elige cualquiera de estas 3 opciones (la **Opción A** es la más rápida si no quieres usar terminal):

### Opción A — Con SideQuest (interfaz gráfica, la más sencilla)
1. Conecta las Meta Quest 3 al ordenador por USB-C.
2. Ponte las gafas y acepta el aviso **"¿Permitir depuración por USB?"** (marca *Permitir siempre desde este ordenador*).
3. Abre **SideQuest** en el ordenador (Windows, macOS o Linux).
4. Haz clic en el icono de **Install APK file from folder** (arriba a la derecha) y selecciona `CoFormaXR.apk`.

### Opción B — Con Meta Quest Developer Hub (MQDH, oficial de Meta)
1. Conecta las gafas por USB-C y acepta la depuración USB dentro del visor.
2. Abre **Meta Quest Developer Hub** → **Device Manager**.
3. Arrastra el archivo `CoFormaXR.apk` dentro de la sección de aplicaciones instaladas.

### Opción C — Por terminal con `adb` (Android Platform Tools)
1. Conecta las gafas por USB-C y acepta la depuración USB dentro del visor.
2. Comprueba que el visor aparece conectado:
   ```bash
   adb devices
   ```
   *(Debe aparecer un dispositivo con estado `device`.)*
3. Instala el APK ejecutando desde esta carpeta:
   ```bash
   adb install -r CoFormaXR.apk
   ```

---

## Paso 3 — Abrir la aplicación en las Meta Quest 3

1. Ponte las gafas y abre la **Biblioteca de aplicaciones** (*App Library*).
2. En el selector de categoría / filtro (arriba a la derecha o barra lateral), elige **Orígenes desconocidos** (*Unknown Sources*).
3. Pulsa en **CoForma XR**.
4. La primera vez, si el sistema solicita permisos de **Passthrough / datos espaciales / seguimiento de manos**, pulsa **Permitir**.

---

## Paso 4 — Controles (Mandos Touch Plus y Manos)

La aplicación funciona tanto con **mandos Touch Plus** como con **seguimiento de manos** (cambia automáticamente al soltar o coger los mandos):

- **Pulsar botones, pestañas, sliders y pins 3D:**
  - *Con mandos:* apunta con el rayo y pulsa el **Gatillo** (Trigger).
  - *Con manos:* apunta con el rayo de la mano y haz **pellizco** (juntar índice y pulgar), o toca directamente los botones de cerca.
- **Mover y rotar la pieza 3D (`Ingranaggio Z24`):**
  - Apunta o acerca la mano/mando a la pieza y mantén pulsado **Grip** (botón lateral del mando) o haz **pellizco** directo para moverla y girarla libremente en 3D.
- **Escalar la pieza 3D o la ventana:**
  - Agarra el objeto con **ambas manos o ambos mandos a la vez** y separa o junta las manos.
- **Mover la ventana de la UI:**
  - Agarra la ventana desde su **barra superior azul oscura** (donde pone `CoForma`) con Grip o pellizco y colócala donde prefieras.

---

## Paso 5 — Checklist de prueba (qué revisar y anotar)

- [ ] **Passthrough (Realidad Mixta):** se ve tu habitación real de fondo y no un fondo negro ni gris.
- [ ] **Posición inicial:** al abrir la app (sentado o de pie), tanto el engranaje como la ventana aparecen delante de ti a una distancia y altura cómodas.
- [ ] **Manipulación 3D:** puedes mover, rotar y escalar con dos manos tanto la pieza como la ventana (con mandos y con manos).
- [ ] **Idioma:** el selector **IT / ES / EN** en la barra superior cambia todos los textos de la interfaz correctamente.
- [ ] **Pestaña 1 (`Vincoli` / Restricciones):** funciona el cambio de proceso (*Fresatura CNC / Stampa 3D*), material y sliders.
- [ ] **Pestaña 2 (`Analisi` / Análisis):**
  - [ ] Se muestran los overlays de color en caras y aristas.
  - [ ] Los **4 pins 3D** sobre la pieza se distinguen bien y **no se solapan** entre sí.
  - [ ] Pulsar un pin 3D selecciona y abre la incidencia correspondiente en la ventana.
  - [ ] Funciona el **mapa de espesores** y el botón de **escala real 1:1** / reset.
- [ ] **Pestaña 3 (`Confronto` / Comparativa):** las casillas finales se marcan bien sin que el scroll salte hacia arriba.
- [ ] **Pestaña 4 (`Chat`) y modales (`Decisioni` / `Aiuto`):** se abren y cierran sin problemas.
- [ ] **Comodidad visual:** legibilidad del texto en la ventana flotante, fluidez general y facilidad para pulsar botones/sliders.

---

## Solución rápida de problemas

- **No aparece `CoForma XR` en Orígenes desconocidos:** confirma que el *Modo de desarrollador* está activado en la app Meta Horizon, reinicia el visor y vuelve a instalar el APK.
- **Se ve fondo negro en vez de la habitación (Passthrough):** entra en *Ajustes de Quest 3 → Aplicaciones → Permisos* (o Privacidad y seguridad) y verifica que **CoForma XR** tiene permiso de datos espaciales / Passthrough.
- **La pieza o la ventana quedaron muy lejos o fuera de sitio:** cierra y vuelve a abrir la app (o usa el botón de reset en la UI para devolver la pieza a su pose inicial).
