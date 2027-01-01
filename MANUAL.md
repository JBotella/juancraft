# Manual de JuanCraft

JuanCraft (proyecto `mcrf`) es una réplica de Minecraft Classic que funciona en el navegador.
Este manual explica cómo arrancarlo, cómo gestionar las partidas y, sobre todo, **cómo cambiar
sus parámetros**: tamaño y altura del mundo, velocidad del personaje, alcance para construir, etc.

Índice:

1. [Arrancar el juego](#1-arrancar-el-juego)
2. [Controles](#2-controles)
3. [Partidas guardadas y copias de seguridad](#3-partidas-guardadas-y-copias-de-seguridad)
4. [Cómo cambiar la configuración](#4-cómo-cambiar-la-configuración)
5. [Todos los parámetros](#5-todos-los-parámetros)
6. [Recetas: cambios habituales](#6-recetas-cambios-habituales)
7. [Rendimiento y límites](#7-rendimiento-y-límites)
8. [Solución de problemas](#8-solución-de-problemas)
9. [Para ir más allá: dónde está cada cosa en el código](#9-para-ir-más-allá-dónde-está-cada-cosa-en-el-código)

---

## 1. Arrancar el juego

**Forma recomendada:** doble clic en `Juancraft.vbs`.

- El juego se abre en **su propia ventana** (Chrome o Edge en modo aplicación: sin pestañas ni barra
  de direcciones) y el servidor funciona escondido, sin ventana negra.
- Al **cerrar la ventana del juego** el servidor se para solo.
- Las partidas se guardan como archivos en la carpeta `saves\`.
- Necesita [Node.js](https://nodejs.org) instalado. No hay que instalar nada más.
- Para tenerlo a mano: clic derecho en `Juancraft.vbs` → *Enviar a → Escritorio (crear acceso directo)*.
- **F11** pone la ventana a pantalla completa.

**Para otro PC (sin instalar nada):** doble clic en `crear-exe.bat`. Crea `distJuancraft` con
`Juancraft.exe` (el juego entero en un programa, unos 73 MB) y lo mismo comprimido en `distJuancraft.zip`
(unos 28 MB). Copia esa carpeta o el zip al otro PC y haz doble clic en `Juancraft.exe`: no necesita Node.js.

- Las partidas se guardan en `saves` **junto al .exe**. Para llevarte las tuyas, copia tus `.mcrf` ahí.
- `jsconfig.js` junto al .exe se puede editar como siempre. Cualquier otro archivo del juego que pongas
  junto al .exe (con la misma ruta, p. ej. `jsgame.js`) se usa en vez del de dentro.
- El .exe es una **foto** del código en el momento de crearlo: si cambias el código, vuelve a ejecutar
  `crear-exe.bat`. Mientras desarrollas, usa `Juancraft.vbs`, que lee los archivos directamente (F5 basta).
- Windows puede avisar "Windows protegió su PC" la primera vez (el programa no está firmado):
  *Más información → Ejecutar de todas formas*.

**Para un Mac:** doble clic en `crear-app-mac.bat` (en este PC, con Windows). Crea
`dist\Juancraft-Mac\Juancraft.app` y lo mismo comprimido en `dist\Juancraft-Mac.zip` (unos 68 MB): lleva
el zip al Mac, descomprímelo con doble clic y arrastra `Juancraft.app` a *Aplicaciones*. No hace falta
instalar nada en el Mac: la aplicación lleva dentro el Node.js oficial, para Macs con chip Apple (M1, M2...)
y con Intel, con macOS 11 o más nuevo. La primera vez descarga ese Node.js de nodejs.org (y comprueba que es
idéntico al oficial); después reutiliza la descarga.

- El juego se abre en su propia ventana con Chrome, Edge, Brave o Chromium; si el Mac no tiene ninguno,
  se abre en Safari.
- Al cerrar la ventana del juego, el programa se para solo a los pocos segundos. En Mac, cerrar la
  ventana no cierra el navegador, así que la página avisa cada 5 s de que sigue abierta y el servidor se
  para cuando deja de avisar.
- Las partidas se guardan en **Documentos/Juancraft/saves** (dentro de una aplicación de Mac no se puede
  escribir). Ahí también están `config.js` (se edita con TextEdit), `MANUAL.md` y `registro.txt`
  (lo que hace el servidor, por si algo falla).
- La aplicación no está firmada por Apple: la primera vez el Mac avisa. En macOS 15 o más nuevo se abre
  desde *Ajustes del Sistema → Privacidad y seguridad → Abrir igualmente*; en macOS 14 o anterior, con
  clic derecho → *Abrir*. Si dice que "está dañada": en Terminal, `xattr -cr /Applications/Juancraft.app`.
  Todo esto viene explicado en el `LEEME.txt` del zip.
- Como el .exe, es una foto del código: si lo cambias, vuelve a ejecutar `crear-app-mac.bat`.

**Para Linux:** doble clic en `crear-linux.bat` (en este PC). Crea `dist\Juancraft-Linux` y lo mismo comprimido
en `dist\Juancraft-Linux.tar.gz` (unos 77 MB). En el Linux, descomprímelo en tu carpeta personal y ejecuta
`./Juancraft` dentro de la carpeta. Para tenerlo en el menú de aplicaciones y en el escritorio, ejecuta una vez
`./crear-acceso-directo.sh`. Tampoco hace falta instalar nada: lleva dentro el Node.js oficial para Linux de
64 bits, de PC normal (x86-64) y ARM (por ejemplo, una Raspberry Pi 4 o 5 con sistema de 64 bits), y necesita
una distribución de 2019 o más nueva (Ubuntu 20.04, Debian 10, Fedora 29 o posteriores).

- Se abre en su propia ventana con Chrome, Chromium, Edge o Brave (también los de snap y flatpak); si no
  hay ninguno, en el navegador normal. Al cerrar la ventana, el programa se para solo (con el mismo latido
  que en Mac).
- Las partidas se guardan en `saves` **dentro de la carpeta** del juego, como con el .exe. Ahí se crean
  también `config.js` y `registro.txt` (los mensajes del servidor).
- Instrucciones para el jugador en el `LEEME.txt` de la carpeta. Si cambias el código, vuelve a ejecutar
  `crear-linux.bat`.

**Si algo falla:** usa `jugar.bat`. Hace lo mismo, pero deja visible la ventana negra del servidor
con sus mensajes (útil para ver errores). También para el servidor al cerrar el juego.

> La ventana del juego usa un perfil de navegador propio (en `%LOCALAPPDATA%\Juancraft`), separado
> de tu Chrome normal. Las partidas no dependen de eso (están en `saves\`), pero las *Opciones* del
> juego se recuerdan por separado en cada navegador.

**Forma alternativa:** doble clic en `index.html`.

- Funciona igual, pero las partidas se guardan **dentro del navegador**, no en la carpeta.
  Puedes pasarlas a archivo con *Cargar mundo → Exportar*.

Navegadores probados: Chrome y Edge. Firefox también debería funcionar.

---

## 2. Controles

Las teclas de esta tabla son las de siempre. Casi todas se pueden **cambiar** en el menú de pausa → *Controles...* (ver
*Cambiar las teclas*, debajo de la tabla), y allí salen también las del modo construcción.

| Tecla | Acción |
|---|---|
| W A S D (o flechas) | Moverse |
| Doble toque de W, o mantener Q | **Correr** (1,5 veces más rápido; volando, el doble). Se deja de correr al soltar W o al agacharse |
| Espacio | Saltar / nadar hacia arriba |
| Doble espacio o V | Activar o desactivar el vuelo |
| Espacio / Mayús (volando) | Subir / bajar |
| Mayús (andando) | Agacharse: vas más despacio y **no te caes por los bordes** |
| Clic izquierdo | Romper bloque (mantener pulsado para repetir) |
| Clic derecho | Colocar bloque (mantener pulsado para repetir) |
| Clic derecho en puerta o trampilla | Abrirla o cerrarla (agachado, coloca el bloque en vez de abrir) |
| Clic derecho en otros bloques | Hoguera: encender/apagar · TNT: encender · cama: dormir · cartel: escribir · cuadro: cambiar dibujo · maceta: plantar · botón/palanca: accionar |
| Clic central (rueda) | Copiar a la mano el bloque al que apuntas. Si está pintado, el primer clic copia la pintura y otro clic en la misma cara, el bloque (y otro, la pintura otra vez). Agachado, siempre el bloque |
| Rueda del ratón / 1 a 9 | Elegir bloque de la barra inferior |
| B o E | Menú con todos los bloques |
| F | Cambiar la distancia de visión |
| R | Volver al punto de aparición |
| Intro | Fijar el punto de aparición donde estás |
| N | Hora: ciclo automático / siempre de día / siempre de noche |
| J | Agua y lava: modernos / clásicos / quietos |
| Y | Clima: variable / despejado / lluvia |
| K | Derrumbes realistas: no / con armas y explosiones / siempre (en modo construcción, K sigue vaciando la selección) |
| M | Sonido: efectos y música / solo efectos / silencio |
| G | Activar o desactivar las herramientas de construcción |
| T | Mapa del mundo |
| P | **Progreso, mejoras y logros** (en modo construcción, P sigue pegando) |
| O | **Museo de tus obras** |
| H | **Silbar:** viene tu caballo |
| L | **Luz del casco de minero:** encender o apagar (en modo construcción, L sigue rellenando) |
| Clic izquierdo en un animal | Darle un golpe (se pone rojo y huye) |
| F1 | **Modo foto:** oculta la barra, la cruz, la mano y el minimapa (otra vez F1 para volver) |
| F4 | Muestra u oculta el minimapa |
| F6 | Cómo se usa lo que llevas en la mano (otra vez F6, o Esc, la cierra) |
| F7 | **Calidad de gráficos:** Baja → Media → Alta → Ultra → Automática. Si tenías una mezcla propia (*Personalizada*), se recuerda y vuelve a salir después de Automática |
| F9 | Muestra u oculta la **mini brújula** de la esquina (ver *Mini brújula*) |
| F8 | **Estación del año:** automática → primavera → verano → otoño → invierno |
| F10 | **Modo de decoración:** ninguna → Navidad → Año Nuevo → Carnaval → Halloween → Del Revés → Bajo el mar → Cyberpunk |
| X | **Trineo de Papá Noel** (con el modo Navidad) o **submarino** (con Bajo el mar) o **coche volador** (con Cyberpunk): subir o bajar (en modo construcción, X sigue marcando la esquina 2) |
| F2 | **Captura de pantalla:** se guarda en `savescapturas` (sin servidor, se descarga) |
| F3 | Datos técnicos (posición, FPS, distancia y nombre de lo apuntado, velocidad, rumbo, hora, luz, bioma, semilla…) |
| Esc | Pausa: guardar, cargar, mundo nuevo, opciones, mapa, hora, líquidos, sonido, clima y derrumbes |

### Mini brújula

En la esquina de arriba a la derecha (a la izquierda del minimapa, si está puesto). La marca amarilla de arriba es hacia donde
miras y la esfera gira contigo: la aguja roja y la **N** señalan el norte. Debajo, el rumbo en letras y en grados (0° norte,
90° este, 180° sur, 270° oeste), el mismo que da el F3. Se pone y se quita con **F9** o en *Opciones → Vista → Mini brújula
en la esquina*; el modo foto (F1) la esconde.

### Cambiar las teclas

En el menú de pausa → *Controles...* está la lista de todas las teclas, también las del **modo construcción** (Z, X, L, K,
C, P...). Haz clic en una y pulsa la nueva; con **Esc** se deja como estaba.

- Si la nueva ya la usaba otra acción, **se cambian entre sí**: ninguna se queda sin tecla, y te dice cuál ha pasado a cuál.
- Las del modo construcción van aparte: la misma letra puede hacer una cosa construyendo y otra fuera (como Z, C o K).
  Solo las de moverse no se pueden repetir en construcción, porque allí también se anda.
- Las cambiadas salen en amarillo. **Teclas de siempre** las devuelve todas a como estaban.
- No se pueden elegir Esc, los números, Ctrl, Alt, F11, F12 ni los corchetes. El ratón no se cambia.
- Se guardan en este navegador, como las demás opciones, y los avisos del juego dicen la tecla que tengas puesta.

### Menú de bloques

Con **B** o **E** se abre el menú. A la izquierda están las **categorías** (*Construcción*, *Formas*,
*Tejados*, *Rampas*, *Puertas y ventanas*, *Luces*, *Muebles*...), cada una con el icono de uno de sus
bloques; arriba, las **subcategorías** de la elegida (por ejemplo *Piedra y roca*, *Ladrillo*, *Madera*...),
y encima de todo el **buscador**, que mira en todas las categorías a la vez.
Al hacer clic en un bloque, se pone en la casilla seleccionada de la barra inferior. La fila
**Recientes** guarda los últimos 12 bloques que has elegido, para volver a cogerlos sin buscarlos.

Cada bloque está en un solo sitio: los tablones, escaleras y losas de madera están en *Construcción* y
*Formas* (no en *Tejados*), y la piedra, la tierra, la hierba, la grava... en su categoría de siempre,
no en *Rampas*; en *Tejados* y *Rampas* solo están las piezas propias de tejado y de rampa.

### Materiales

Además de los del clásico:
- **Maderas:** roble, abedul, abeto, roble oscuro, jungla, acacia, cerezo y mangle. Cada una tiene
  tablones, tronco, hojas, escaleras, losa, valla y puerta.
- **Piedras:** arenisca, ladrillos de piedra (normales y musgosos), cuarzo, granito, diorita y andesita
  (también pulidos), pizarra profunda (normal, pulida y en ladrillo), toba (normal, pulida y en ladrillo),
  calcita, basalto (normal y pulido) y piedra negra (normal, pulida y en ladrillo).
- **Barro:** bloque de barro y ladrillos de barro (con escaleras y losa).
- **Cobre:** se **oxida solo** con el tiempo: cobre → expuesto → desgastado → oxidado (verde).
  Puedes poner directamente cualquiera de las cuatro fases.
- **Colores:** lana, hormigón, cristal tintado, paneles de cristal tintado y terracota, en 16 colores cada uno.
- **Cristal espejo** (plateado, azul y dorado, y panel de cristal espejo): para fachadas de edificios.
  Refleja lo que hay alrededor (cielo, nubes, árboles, edificios) y cambia con la hora: azul de día,
  rosado al atardecer, oscuro de noche. El reflejo se calcula desde donde estás tú, así que es una
  aproximación, no un espejo exacto. Se puede desactivar o ajustar la calidad (`mirrorReflections`,
  `mirrorResolution`).
- Terracota, nieve, hielo (transparente), arcilla, ladrillos del Nether, prismarina, bloque de musgo
  y bloques de diamante, esmeralda y lapislázuli.

### Plantas (pestaña *Naturaleza*)

- Hierba alta, helecho, arbusto seco y flores: diente de león, rosa, orquídea azul, allium, cuatro
  tulipanes, margarita, aciano y lirio de los valles.
- **Cactus:** solo sobre arena; crece hasta 3 bloques.
- **Caña de azúcar:** necesita agua junto a su base; crece hasta 3 bloques.
- Calabaza, linterna de calabaza (da luz; la cara mira hacia ti), sandía y nenúfar (sobre el agua).
- Tipos de hierba de cada bioma (seca, de pantano, nevada), podzol, barro y capa de nieve.

### Escaleras

En el menú de bloques (B) hay escaleras de madera, roca, piedra, ladrillo y roca musgosa.
Funcionan como en las versiones modernas de Minecraft:

- **Orientación:** la parte alta queda en el lado hacia el que miras. Si colocas varias seguidas
  avanzando, la escalera sube alejándose de ti.
- **Boca abajo:** se colocan invertidas si las pones contra un techo (en la cara inferior de un
  bloque) o apuntando a la mitad superior del lateral de un bloque. Sirven para arcos y aleros.
- **Esquinas automáticas:** al juntar dos escaleras perpendiculares (de la misma mitad, normal o
  boca abajo), la de la esquina cambia de forma sola, como en Minecraft moderno. En una **esquina
  exterior** solo queda alto un cuarto del escalón. En una **esquina interior** quedan altos tres cuartos.
  No hay que hacer nada especial: basta con colocarlas en L; la forma se recalcula al poner o
  quitar escaleras vecinas.
- **Se suben andando**, sin saltar: el personaje sube solo cualquier escalón de hasta 0,6 bloques
  (parámetro `stepHeight`).
- Se puede apuntar a través del hueco libre de una escalera al bloque que hay detrás.
- El clic central sobre una escalera colocada la pone en la mano, sea cual sea su orientación.
- Hay escaleras de madera, roca, piedra, ladrillo, roca musgosa, arenisca, ladrillo de piedra y cuarzo.

### Otros bloques con forma (pestaña *Formas*)

- **Losas:** medio bloque. Van abajo o arriba según dónde apuntes, igual que las escaleras boca
  abajo. Si pones una losa sobre otra igual (o debajo de una losa de arriba), se juntan en el
  **bloque entero**. Se suben andando. Hay de piedra, roca, madera, ladrillo, ladrillo de piedra,
  arenisca, cuarzo y abeto.
- **Vallas** (madera, abedul, abeto y Nether), **muros** (roca, roca musgosa y ladrillo de piedra),
  **paneles de cristal** y **barrotes de hierro**: se **unen solos** con sus vecinos del mismo tipo,
  con los bloques macizos y con las **columnas y postes** (el brazo llega hasta tocarlos). Las vallas y los muros
  no se pueden saltar (miden 1,5 bloques al chocar). Las **puertas de valla** solo se unen por sus postes, no por
  delante ni por detrás. Más vallas y barandillas en *Novedades de la versión 10 → Púas, verjas y balaustradas*.
- **Puertas** (de cada madera): ocupan dos bloques y necesitan suelo firme. Quedan en el borde más
  cercano a ti. Clic derecho para abrirlas o cerrarlas. Si rompes una mitad, se quita entera.
- **Puertas dobles:** coloca una puerta y después otra igual **justo a su derecha** (mirando hacia el
  mismo lado). La segunda lleva las bisagras al otro lado, así que cada hoja se abre hacia su lado,
  como en Minecraft. Si las colocas al revés (primero la de la derecha), las dos se abrirán hacia el
  mismo lado: rómpelas y colócalas de izquierda a derecha.
- **Puertas más altas:** con una puerta en la mano, haz clic derecho **encima** de otra puerta y se
  apila sobre ella con la misma orientación y bisagras. Toda la pila se abre y se cierra a la vez, con
  la mano o con energía. Se ve como una sola puerta alta: sin marcos entre tramos, ventanas arriba del
  todo y pomo en el tramo de abajo.
- Hay escaleras y losas de las 8 maderas y de las piedras modernas (pizarra, toba, piedra negra, barro),
  y vallas de todas las maderas.
- **Trampilla de madera:** se coloca abajo o arriba del hueco según dónde apuntes; clic derecho
  para abrirla.

### Adornos, luces y cosas de pared

(En el menú están repartidos por pestañas: las antorchas, faroles y velas en *Luces*; los carteles en *Carteles*;
las alfombras, la cama y la mesa de trabajo en *Muebles*; las macetas, los cuadros y los adornos sueltos en
*Adornos*.)


- **Antorcha:** en el suelo o en una pared (apunta al lateral de un bloque). Da luz de nivel 14.
- **Farol:** apoyado en el suelo o colgando del techo (apunta a la cara de abajo de un bloque). Luz 15.
- **Piedra luminosa** y **linterna marina:** bloques enteros que dan luz 15.
- **Alfombras** de 16 colores: una capa fina sobre cualquier bloque.
- **Escalera de mano:** se pega a una pared. Para subir, avanza contra ella o pulsa espacio; para
  quedarte quieto, agáchate (Mayús); si no haces nada, bajas despacio.
- **Mesa de trabajo** y **cofre:** decorativos (el cierre del cofre mira hacia ti).
- **Velas** de 16 colores: dan luz y una pequeña llama.
- **Cuadros:** se cuelgan en una pared. Salen con un dibujo al azar; clic derecho para cambiarlo
  (paisaje, mar con barco, flores y abstracto).
- **Carteles:** de pie (sobre el suelo o en un poste) o en la pared. Al colocarlo se abre una ventana
  para escribir; clic derecho para cambiar el texto. El texto se guarda con la partida y **se agranda
  solo**: si escribes una sola línea se ve grande, y si es largo se encoge para caber. Modelos
  (pestaña *Carteles*):
  - **Cartel de madera:** hasta 4 líneas de 15 letras.
  - **Placas de calle** (azul, verde, granate y blanca): 1 o 2 líneas de hasta 24 letras, con borde.
    En la pared o sobre un poste; en el poste se leen por los dos lados.
  - **Placas de estancia** (blanca, dorada y negra): pequeñas, para "Cocina", "Baño", "Despacho"...
  - **Letreros luminosos** (rojo, cian y amarillo): hasta 3 líneas; el texto brilla de noche y
    iluminan alrededor **con su color**.

  **Carteles largos:** pon varias placas de calle o letreros luminosos *iguales* seguidos (en la pared
  o en postes en fila) y escribe solo en el de la izquierda: se unen en un único cartel con un solo
  borde. Si escribes en otro de la fila, ahí empieza un cartel nuevo. Haciendo clic derecho en
  cualquiera del grupo se edita su texto.
- **Cama:** ocupa dos bloques (la cabecera queda hacia donde miras). Clic derecho de noche para
  **dormir hasta el amanecer**; también fija el punto de aparición.
- **Macetas:** con una planta en la mano, clic derecho en la maceta para plantarla; con la mano vacía de
  plantas, la quita. Caben las flores (rosa, rosa blanca, diente de león, orquídea azul, allium, los tulipanes,
  margarita, margarita amarilla, aciano, lirio de los valles, lavanda, amapola, peonía, campanilla, clavel y
  girasol), los champiñones, el helecho y el helecho grande, el arbusto seco, el arbusto de bayas, el cactus y
  todos los brotes. No caben la caña de azúcar ni el trigo (se cultivan en el suelo), el musgo colgante (cuelga
  del techo), ni la hierba alta y los juncos. Hasta la versión 10 solo cabían siete de ellas; las flores
  nuevas de las versiones 8 y 9 no tenían maceta.
- **Lámparas, botones y palancas:** la lámpara se enciende si tiene al lado un botón o palanca
  activados, o si está junto al bloque en el que están pegados. La palanca se queda encendida;
  el botón se apaga solo al segundo. (No hay cables: tiene que estar cerca).

**Romper bloques:** manteniendo el clic izquierdo se golpea el bloque y salen grietas hasta que se rompe.
Cada material tarda lo suyo (con la rapidez normal): tierra, arena y hojas 0,3 s, madera 0,55 s, piedra
0,8 s, metal 1 s, obsidiana 2,5 s; las plantas y las piezas pequeñas, casi al momento. En *Opciones →
Construir* puedes cambiar la **rapidez al romper** o activar la **rotura instantánea** (como antes).

Las antorchas, faroles, escaleras de mano, cuadros, carteles, botones y palancas se caen si quitas
el bloque que los sujeta. Además de en paredes enteras, se pueden poner en **muros, vallas, columnas...**: ver
*Novedades de la versión 10 → Colgar cosas de columnas, muros y vigas*.

### Tejados (pestaña *Tejados*)

Para tejas rojas, pizarra, tejas marrones, tejas verdes, paja y chapa, y **madera** de roble, abeto, abedul,
roble oscuro, cerezo, acacia, mangle y jungla (con la textura de sus tablones):
- **Tejado liso:** pendiente que sube 1 bloque por bloque, hecha de escalones finos, así que se ve lisa.
  Se coloca como una escalera (la parte alta queda hacia donde miras) y **las esquinas exteriores e
  interiores se forman solas** al juntar piezas.
- **Tejado suave (bajo)** y **(alto):** pendiente más tendida, que sube medio bloque por bloque. Se ponen
  alternando: bajo, alto, bajo, alto...
- **Cumbrera:** el remate en pico de arriba, para tejados de anchura impar.
- **Agujas de torre:**
  - **Aguja empinada (baja)** y **(alta):** pendiente muy empinada, que sube 2 bloques por cada bloque: la baja
    va debajo y la alta encima. Las esquinas se forman solas, como en el tejado liso.
  - **Aguja estrecha (base, medio, punta):** para torreones de un bloque de ancho; se apilan las tres.
- **Remates:** **bola de remate dorada** y **veleta**, y los pináculos, agujas y cruz de remate de antes.
- También están las tejas en bloque, las escaleras de tejado de antes y los aleros (losas).

**Tejado automático:** en el modo construcción (**G**) marca con **Z** y **X** la casa hasta lo alto de los
muros, pulsa **Tab** y en *Tejado* elige material, forma (**a dos aguas**, **a cuatro aguas**, **a un agua** o **mansarda**),
inclinación (**empinado**, **suave** o **aguja**, muy empinado y acabado en punta, para torres) y si quieres **alero** de un bloque. *Hacer tejado* lo construye
encima, con sus esquinas y su cumbrera, sobre la planta de la casa (también en L, en U o en T: ver la versión 12). En el tejado a dos aguas, si tienes en la mano un bloque normal
(tablones, piedra...), cierra con él los triángulos de los extremos (hastiales). Solo ocupa huecos vacíos y se
deshace con **Ctrl+Z**.

### Rampas (pestaña *Rampas*)

Rampas lisas que se suben andando, sin saltar, de **piedra, roca, ladrillo de piedra, ladrillos, arenisca,
sillería, adoquines, losas de piedra, asfalto, acera, hormigón, roble, roble oscuro, tierra, hierba, grava,
ladrillos de toba, toba y toba pulida**,
con 4 inclinaciones:

| Inclinación | Sube | Piezas |
|---|---|---|
| **45°** | 1 bloque por cada bloque | una |
| **27°** | 1 bloque cada 2 | tramo 1 y tramo 2, seguidos |
| **18°** | 1 bloque cada 3 | tramos 1, 2 y 3 |
| **14°** | 1 bloque cada 4 | tramos 1 a 4 |

Se colocan como las escaleras (suben hacia donde miras) y las esquinas se forman solas.

**Rampa automática:** en el modo construcción (**G**) marca con **Z** y **X** el suelo donde va la rampa (el largo
y el ancho), **mira hacia donde quieres que suba**, pulsa **Tab** y en *Rampa* elige material e inclinación.
*Hacer rampa* la construye a lo largo de la selección, rellena por debajo (se puede quitar) y sin romper nada
(solo pisa aire, agua y plantas). Se deshace con **Ctrl+Z**.

### Interiores y medieval (versión 8)

Lo de dentro de casa (desde la versión 9 está repartido por la pestaña *Muebles* y sus subcategorías; los
globos, mapas, libros sueltos y la calavera, en *Adornos*):
- **Librerías** de 8 maderas (roble, abeto, abedul, roble oscuro, cerezo, acacia, mangle, jungla) y 9 estilos:
  antigua (lomos de piel con franjas doradas), desordenada, con pergaminos, con frascos, con adornos, de
  colores, archivador, casi vacía y de brujo (velas, calavera y telarañas). **Media librería** (roble y roble
  oscuro), **pilas de libros**, **libro abierto**, **globo terráqueo**, **escritorio** y **lámpara de escritorio**.
- **Cofre con herrajes**, **alacena con vasijas**, **despensa** (quesos, panes, embutidos), **tonel tumbado**,
  **mesa con comida**, **cama de paja**, **tapices** (del león, de la cruz, ajedrezado, del árbol), **mapa antiguo**,
  **jarra y copas**, **plato con pan y queso** y **cestos** de manzanas, panes y pescado.

Estaban en la pestaña Medieval, que desde la versión 11 se reparte por lo que es cada cosa (ver *La pestaña Medieval, repartida*):
- Construcción: **sillería con hiedra**, **ladrillo viejo** (con escaleras, losa y muro), **losas de piedra**
  (con escaleras y losa), **ventana emplomada**, **contraventanas** (madera, negra, verde, roja, azul y blanca; se cuelgan en la pared, a los lados
  de la ventana) y **suelo de juncos**.
- Oficios y patio: **fragua** (brilla y echa humo), **muela de afilar**, **diana de tiro con arco**, **maniquí
  de entrenamiento**, **cepo**, **jaula colgante** (cuelga de un bloque o una cadena), **tocón con hacha**,
  **rueca** y **colmena de paja**.

### Bancos

Bancos de roble, abeto, abedul, roble oscuro, cerezo, **mangle**, **acacia** y **jungla** (pestaña *Muebles*).

### Antorcha de poste

En el suelo es un poste con antorcha. Si la colocas **contra una pared** (clic en la cara lateral de un bloque) es el
mismo poste sujeto al muro con dos abrazaderas. Al romperla, en los dos casos, se recupera la antorcha de poste.
Las que se pusieron en una pared antes de existir esta versión (y flotaban junto al muro) se cambian solas al cargar
la partida.

### Lámparas de araña, candelabros y cadenas

- La **lámpara de araña de hierro** tiene 4 velas encendidas, la **dorada** 8 y los **candelabros** (de pie y de pared) 3.
- Se cuelgan del techo o de una **cadena** (de hierro o **dorada**), con tantos tramos de cadena como quieras.

### Fuentes y cascadas (*Naturaleza → Agua y líquidos*)

- **Surtidor de fuente** y **Surtidor de fuente alto:** lanzan gotas de agua hacia arriba que caen en
  arco. Ponlos en el fondo de un estanque, con el agua alrededor.
- **Cascada** (bloque entero) y **Chorro de agua** (fino): agua que cae, animada, que **no se extiende ni
  inunda nada** y se puede atravesar. Apílalos para hacer cascadas altas; abajo salen gotas.
- Cerca de surtidores y cascadas se oye el agua.
- **Burbujeador:** ponlo en el fondo del agua (acuarios, fuentes, manantiales) y suelta una columna de burbujas
  que suben hasta la superficie.

### Fuego, hogueras y chimeneas

- **Fuego:** animado, da luz y suelta humo. Se propaga a lo que arde (madera, lana, hojas, plantas,
  libros) y **lo destruye**; se apaga solo, antes si no tiene nada que quemar debajo. La lluvia apaga
  el fuego a cielo abierto. Se puede desactivar o hacer solo decorativo (ver `fireSpreads`).
- **Hoguera:** troncos con fuego encima; da luz y echa una **columna de humo** de unos 10 bloques.
  Clic derecho para encenderla o apagarla. No quema nada.
- **Conductos de chimenea** (ladrillo y piedra; en *Tejados → Chimeneas*): bloques huecos con un tiro de medio bloque. Ponlos
  encima de la hoguera y apílalos atravesando los suelos de cada planta y el tejado: el humo **sube
  por dentro** de una planta a otra. No te puedes caer por el tiro.
- **Remates de chimenea**, para el final:
  - **Abierto** (ladrillo o piedra): borde grueso arriba; el humo sale recto.
  - **Con tapa** (ladrillo o piedra): pilares con tapa; el humo sale por los huecos de los lados.
  - **De metal:** tubo con sombrerete cónico; el humo sale por los lados.
- La lluvia no entra por las chimeneas ni apaga las hogueras: no hace falta taparlas.
- El humo también sube por cualquier hueco libre y se para al tocar un techo macizo.

### TNT

Clic derecho en una TNT (o que le llegue el fuego) para encenderla: parpadea unos 3 segundos y
explota, rompiendo una esfera de bloques (radio `tntPower`, 4 por defecto). Enciende las TNT cercanas
(reacción en cadena) y empuja al jugador. No rompe el lecho de roca ni la obsidiana, y bajo el agua
no rompe bloques. Se puede desactivar con `tntExplodes: false` (entonces el clic coloca bloques).

### Luz, día y noche

La luz de los bloques tiene **color**: antorchas y lámparas, cálida; la lava, naranja; los letreros
luminosos, de su color (rojo, cian o amarillo).

- La luz de las antorchas, faroles, piedra luminosa, linterna marina y **lava** se propaga por el
  aire y se va apagando con la distancia, igual que en Minecraft (15 niveles). Los bloques macizos
  la frenan. Es una luz cálida, que se nota sobre todo de noche y en las cuevas.
- Hay **sol, luna, estrellas y atardeceres**. El cielo, la niebla, las nubes y el océano cambian
  de color según la hora.
- Tres modos, con el botón *Hora* del menú de pausa o la tecla **N**:
  - **Ciclo automático:** un día completo dura 20 minutos (se cambia con `dayLengthMinutes`).
  - **Siempre de día.**
  - **Siempre de noche:** ideal para ver la iluminación.
- El modo y la hora se guardan con cada partida.

### Agua y lava

Tres modos, con el botón *Líquidos* del menú de pausa o la tecla **J** (se guarda con cada partida):

- **Modernos** (por defecto), como en Minecraft actual:
  - El agua avanza hasta **7 bloques** desde su origen y la lava hasta **3**. Cuanto más lejos,
    más fina se ve la capa.
  - Caen por los huecos y siguen extendiéndose al llegar al suelo.
  - Si quitas el bloque de origen (el que colocaste o el del mar), **se retiran solas**.
  - Arrastran plantas, antorchas y alfombras.
- **Clásicos:** se extienden **sin límite**, como en Minecraft Classic. Cuidado: pueden inundar
  mucho terreno.
- **Quietos:** no se mueven nada. Útil para construir junto al mar o la lava sin sustos.

Cuando se encuentran, como en Minecraft: el agua sobre lava de origen la convierte en
**obsidiana**, sobre lava que corre en **roca**, y la lava que entra en el agua forma **piedra**.
La **esponja** absorbe el agua de alrededor.

**Bloques con forma y agua** (losas, escaleras, vallas, muros, macetas, carteles...): pueden tener
**agua dentro**, como en el Minecraft moderno. El agua **pasa a través de ellos solo por donde tienen
hueco**: si el lado que da al agua es una pared completa (una escalera del revés, una losa doble...), no
entra, así que los bordes de fuentes y piscinas no gotean. Por dentro se ven llenos de agua en el hueco
que dejan, se nada y se ve como bajo el agua.
- Si colocas una losa o escalera dentro del agua, se queda mojada; si la rompes, queda el agua.
- Si quitas el origen, el agua se retira también de las piezas. La esponja y el drenado (**H**) las secan.
- Las **puertas** no dejan pasar el agua (si no, inundarían las casas).
- Se guarda con la partida. En las partidas de antes, al cargarlas se mojan las piezas a las que puede
  llegar el agua por un hueco.

Para quitar una inundación: modo construcción (**G**), selecciona la zona con **Z** y **X** y pulsa
**H** (drenar). Si vuelve a crecer, pon antes los líquidos en *Quietos* (**J**).

Los cambios de modo afectan al agua cuando algo la toca. El mar ya existente no se mueve hasta que
alguien rompe o coloca un bloque a su lado.

### El mundo: biomas, cuevas y pueblos (mundos nuevos)

- **Biomas:** llanura (flores, calabazas), bosque (robles y abedules), bosque de abedules, bosque
  oscuro (robles oscuros de tronco doble y setas), taiga (abetos, helechos, podzol), tundra nevada
  (nieve, agua helada, abetos sueltos), desierto (arena, arenisca, cactus), sabana (hierba seca y
  acacias), jungla (árboles muy altos, arbustos, sandías), pantano (mangles, barro, nenúfares) y
  cerezal (cerezos rosas en zonas altas). Las cumbres altas se cubren de nieve.
- **Montañas:** aprovechan la altura del mundo: cuanto más alto es (`height`), más altas salen.
- **Subsuelo:** túneles y **cavernas grandes**, lava en el fondo, pizarra profunda en las capas
  bajas y manchas de granito, diorita, andesita, toba y calcita, además de los minerales.
- **Pueblos:** casas con tejado a cuatro aguas, puertas, ventanas, antorchas, mesa de trabajo y cofre,
  alrededor de un pozo y unidos por caminos. Su estilo depende del bioma (roble, acacia, abeto o
  arenisca). Si hay un pueblo cerca del centro, apareces en él.
- **Elegir bioma:** en *Nuevo mundo* (menú de pausa) hay un desplegable *Bioma*. "Variado" mezcla
  todos los biomas; si eliges uno (por ejemplo "Solo desierto" o "Solo tundra nevada"), todo el mundo
  será de ese bioma, con sus árboles, plantas y clima, y con pueblos.
- Las partidas creadas antes de esta versión no tienen biomas (todo cuenta como llanura).

### Clima: lluvia y nieve

Cuatro modos, con el botón *Clima* del menú de pausa o la tecla **Y** (se guarda con cada partida):
- **Variable:** alterna ratos despejados (unos 10 minutos de media) y de lluvia (unos 3); una de cada
  tres lluvias, más o menos, es **tormenta** (`weather.stormChance` en `config.js`).
- **Despejado**, **Lluvia** y **Tormenta** fijos.

**Tormenta:** llueve más fuerte e inclinado, el cielo se pone muy oscuro y caen **rayos** cada pocos
segundos, quebrados y con ramas, desde lo más alto hasta el suelo: un fogonazo que ilumina todo y el **trueno**, que llega más tarde y más flojo cuanto más lejos
cae. De serie, los rayos no queman nada.

**Rayos con consecuencias** (*Opciones → Reglas del mundo → Los rayos prenden árboles*; apagado al principio): un rayo que cae a
menos de 6 bloques de un árbol se va a él y, uno de cada tres, más o menos, lo prende. La lluvia apaga el fuego a cielo abierto,
pero antes puede propagarse a lo que arda al lado, **también a tus casas de madera**. Para protegerlas, pon una **punta de remate**
(*Tejados → remates*, de cualquier metal) en lo alto: hace de **pararrayos** y se lleva, con unas chispas, los que caigan a 24 bloques o
menos. Si el fuego no se propaga (*El fuego se propaga*, quitado), los rayos no prenden nada. En red, manda la opción del anfitrión.

**Auroras boreales:** en las noches despejadas de **invierno**, cortinas de luz verde, turquesa y violeta ondean por el norte.
También con los modos Navidad y Año Nuevo, que traen su invierno. Se quitan en *Opciones → Gráficos*.

**La luna y sus fases:** da la vuelta en ocho noches: llena, menguante, nueva, creciente y otra vez llena. Con la hora fija no cambia.

**Eclipses** (solo con el ciclo de día y noche; un aviso dice cuándo empiezan, si estás a cielo abierto):

- **De sol**, a media mañana de un día con luna nueva: la luna lo va tapando, oscurece, salen las estrellas y se ve la corona.
- **De luna**, a media noche con luna llena: se pone roja.

Hay uno de cada clase cada 16 días de juego: en un mundo nuevo, el de sol, el quinto día, y el de luna, la novena noche. En *Opciones →
Día y noche → Eclipses* se pueden poner **todos los días** (para verlos ya) o nunca.

**Estrellas fugaces:** en las noches despejadas pasa una cada poco. Una noche de cada seis, más o menos, hay **lluvia de estrellas**.
Se quitan en *Opciones → Gráficos*.

**Charcos:** mientras llueve salen poco a poco charcos en el suelo al aire libre (siempre en los mismos
sitios); cuando para, se secan despacio.

Con lluvia el cielo se nubla y oscurece y se oye la lluvia (más flojo bajo techo). En la tundra y en
las cumbres **nieva**; en el desierto no cae nada. La lluvia y la nieve no atraviesan techos,
tampoco los de cristal (invernaderos, cúpulas, lucernarios).

### Sonido

Todo el sonido se genera en el propio juego: pasos y golpes según el material (piedra, madera,
hierba, arena, grava, nieve, lana, cristal, metal), puertas, chapuzones (con el golpe, el "gluc", el agua que cae, las gotas y las burbujas, y más fuertes cuanto más rápido caes), fuego, lava, explosiones,
lluvia y una **música tranquila** que suena de vez en cuando. Con la tecla **M** o el botón *Sonido*:
efectos y música, solo efectos o silencio. Los volúmenes están en `config.js` (`audio`).

- **Volumen de los pasos** en *Opciones → Sonido*; los pasos suenan suaves y apagados.
- **Volumen del ambiente** (fuego, lluvia, agua de fuentes) en *Opciones → Sonido*. El fuego suena como un rumor
  suave con algún chasquido de la leña.
- **Sonidos de la naturaleza:** pájaros de día; grillos, ranas y búhos de noche, según el bioma (ver *Novedades
  de la versión 10*). Se quitan en *Opciones → Sonido* y usan el volumen del ambiente.
### Gráficos

- **Iluminación suave:** las esquinas y los rincones se oscurecen un poco y la luz pasa de un bloque
  a otro sin saltos, como en el Minecraft moderno. Se puede quitar (`smoothLighting: false`).
- **Texturas animadas:** agua, lava, fuego y TNT encendida.
- **Partículas:** trocitos al romper bloques, llamas de antorchas y velas, humo, chispas de la lava
  y explosiones.
- **Brillo de las luces:** normal (como el clásico), **intensa** (por defecto) o muy intensa: cuanto más, más lejos
  llega la luz de antorchas, lámparas y velas (*Opciones → Gráficos*).
- **Halo de las luces:** un brillo suave del color de la luz alrededor de llamas, velas, faroles y lámparas; se
  nota sobre todo de noche. Su intensidad se ajusta en *Opciones → Gráficos* (0 % = sin halo; por defecto 30 %).
- La luz de antorchas y lámparas no atraviesa los bloques enteros ni las piezas macizas (escaleras, losas, tejados,
  rampas): de noche no se escapa por los tejados ni las paredes de las casas. Esas piezas sí se iluminan con la luz
  que tienen al lado (un escalón junto a un farol se ve iluminado).
- **Nubes:** en 3D (con volumen, por defecto), planas como el clásico o ninguna (*Opciones → Gráficos*).
- **Niebla al amanecer:** una bruma suave al salir el sol que se va en un par de minutos (solo con el
  ciclo de día y noche; se puede quitar en *Opciones*).
- **Horizonte lejano:** más allá de la distancia de visión se ve el mundo simplificado hasta 4 veces más lejos,
  como columnas de bloques gruesos (de 2 × 2; en mundos de más de 512 × 512, de 4 × 4): con techo plano y paredes
  rectas, así que una torre sigue siendo una torre, una muralla una muralla y un acantilado una pared. El techo, del
  color de lo que hay arriba; las paredes, del material que hay a cada altura (una torre de piedra con tejado rojo se
  ve de piedra); los árboles, con su copa flotando y el suelo debajo. Lo que no tiene: arcos, ventanas ni huecos (de
  lejos un puente se ve macizo). Se va haciendo poco a poco, sin tirones, y al construir solo se rehace la zona tocada.
  La niebla empieza más lejos, para que lo lejano se vea con su color. Lo que sobresale (murallas, torres, peñas)
  va columna a columna, con su grosor de verdad: no engorda al pasar de los bloques a lo lejano. Y con el **zoom** (Z),
  lo que miras se dibuja con los bloques de verdad hasta 4 veces la distancia de visión (se va haciendo de cerca a
  lejos; al soltar el zoom, vuelve a ser como era). Se quita en *Opciones → Vista*.
- **Distancia Total:** todo el mundo con los bloques de verdad, hasta el mar (F o *Opciones*). Tarda en hacerse entero
  y pesa: en mundos grandes, mucho.
- **Luciérnagas:** de noche, en pantanos, bosques, llanuras, jungla y cerezales (ver *Novedades de la versión 10*).
  Se quitan en *Opciones → Gráficos*; la calidad *Baja* las apaga.
- **Hojas y pétalos que caen** de los árboles (pétalos rosas en el cerezal), más con viento y tormenta, y
  **arcoíris** al acabar de llover (ver *Novedades de la versión 10*). Cada uno se quita en *Opciones → Gráficos*.

### Opciones (menú de pausa)

El botón **Opciones...** permite cambiar sin tocar `config.js`. Las secciones están en una columna a la
izquierda; al elegir una, a la derecha salen sus ajustes:

- **Vista:** distancia de visión, campo de visión, minimapa y mini brújula.
- **Controles:** sensibilidad e inversión del ratón. (Las teclas, en el menú de pausa → *Controles...*)
- **Movimiento:** velocidades de andar, correr, volar y volar rápido; altura del salto, subir andando
  (escalón), gravedad, velocidad nadando, efecto de vista al correr y permitir volar.
- **Construir:** alcance, rotura instantánea, rapidez al romper, pausa entre golpes y si al pintar toda la superficie se
  queda en el mismo material.
- **Día y noche:** duración del día y luz por la noche.
- **Reglas del mundo:** fuego que se propaga y quema, TNT (y su fuerza), arena que cae, hierba, brotes
  (con **crecimiento instantáneo** o la **rapidez de crecimiento de los árboles**, de ×1 a ×10; mientras el
  instantáneo está marcado, la rapidez está desactivada), cactus y caña que crecen, cobre que se oxida.
- **Sonido, Gráficos y Mundo:** volúmenes, iluminación suave, texturas animadas, partículas, reflejos,
  animales y autoguardado.

Los cambios se ven al momento. **Hecho** los deja, **Cancelar** deshace lo cambiado desde que abriste la
ventana y *Valores de config.js* vuelve a los de `config.js`. Con el juego abierto desde
`Juancraft.vbs`, `jugar.bat` o el `.exe`, las opciones se guardan en **`saves\opciones.json`**, así
que viajan con la carpeta de partidas (a otro PC o a otro navegador). Abriendo `index.html` directamente
se guardan en el navegador.

### Vida: animales y aldeanos

En los prados aparecen grupos de **vacas, cerdos, ovejas y gallinas**; en el agua honda, bancos de
**peces** (grises y tropicales naranjas) que nadan sin salir del agua; y en cada pueblo, **aldeanos**
que pasean sin alejarse mucho del centro. Pasean, se paran a mirar,
saltan escalones de un bloque, no se tiran por los barrancos ni se meten solos en el agua (si caen,
flotan), y de vez en cuando hacen su ruido. Si les das con el clic izquierdo se ponen rojos un
momento y salen corriendo. No sufren daño: es un juego de construir.

Cada uno tiene su aspecto, que se guarda con la partida: vacas pardas, negras, rojizas o crema, cada una con sus manchas; ovejas blancas, crema,
pardas o negras; gallos y gallinas de varios colores; y **aldeanos** con su piel, pelo, barba, ropa (según la época) y, algunos, sombrero. Los animales pastan y picotean cuando están parados, mueven la cola y las gallinas aletean al caer.

- Se guardan con la partida (dónde están). Las partidas de antes reciben sus animales, peces y
  aldeanos al cargarlas.
- Solo se mueven los que están a menos de 80 bloques; los lejanos esperan quietos.
- **Peces:** además de los del principio, si hay agua de al menos 2 bloques de hondo cerca de ti y
  pocos peces, van apareciendo bancos cerca (como mucho 300 en todo el mundo).
- **Huevos (pestaña *Vida*):** uno por especie. Con el huevo en la mano, clic derecho suelta el
  animal donde apuntas (los peces, en el agua). **Mayús + clic izquierdo** sobre un animal lo quita.

**Pueblos propios: la Campana del pueblo** (pestaña *Vida*). Ponla en la plaza de tu pueblo,
escribe su nombre y ya es un pueblo como los generados: sale en el mapa (**T**) con una casita y su
nombre, recibe 3 aldeanos, y los aldeanos que tengan ese pueblo como casa pasean por allí sin alejarse.
Con huevos de aldeano puedes poner más: se quedan donde los sueltes.

**Clic derecho en la campana** abre la ventana del pueblo:

- **Hasta dónde llega:** aldea (40 bloques a la redonda), pueblo (80), ciudad (150) o lo que quieras, de 15 a 300. Al cambiarlo se ve la
  **frontera** sobre el terreno, y se queda unos segundos al cerrar la ventana. En el mapa (**T**) se ve siempre, con el nombre y cuántos aldeanos hay.
- **Más grande o con otra forma:** pon otra campana con **el mismo nombre**: amplía el pueblo en vez de crear otro. El nombre y la época valen para
  todas; el tamaño es el de cada una. Con cada campana llegan 3 aldeanos. Donde se pisan dos pueblos, cada sitio es del que tenga la campana más cerca.
- **Cuántos hay:** aldeanos que viven dentro, casas y para cuántos más hay sitio. Cuentan también los que sueltes con huevo dentro de la frontera.
- **Cómo visten:** *medieval*, *pueblo antiguo*, *años 1900* o *actual*. Cambia la ropa; la cara es la misma. Para los que no viven en un pueblo con
  época elegida: *Opciones → Vida → Cómo visten*.
- **Quitar aldeanos…** borra los de ese pueblo para empezar de nuevo (pregunta antes, y no se pueden recuperar). Los de todo el mundo:
  *Opciones → Vida → Empezar de cero con los aldeanos*. En cambio, desactivar la vida solo los esconde.

Si quitas una campana, el pueblo pierde ese trozo; si era la única, desaparece del mapa (los aldeanos se quedan). Una campana en un pueblo
generado le pone nombre a ese pueblo. En una partida compartida, los pueblos los lleva el anfitrión.

- **Elegir qué vida hay** (*Opciones → Vida*; viene toda activada): **toda**, **solo aldeanos**, **solo animales** o **uno a uno**, con una
  casilla para aldeanos, vacas, cerdos, ovejas, gallinas, peces y peces tropicales. Lo que quites se esconde, pero no se borra: al volver a ponerlo,
  sigue donde estaba. También se puede quitar todo de golpe. Cantidad en mundos nuevos: `mobs.density` en `config.js`.

**La vida de los pueblos.** Los aldeanos tienen casa y horario:

- **De día** pasean por el pueblo, mejor por las calles que por la hierba, y se paran un rato en cada sitio.
- **Al anochecer** vuelve cada uno a su casa (unos antes que otros), y por la mañana salen. Abren las puertas y las cierran al pasar.
- **Si llueve** corren a casa y esperan a que escampe. Con la nieve no, salvo que haya tormenta.
- **Miran al cielo** cuando hay fuegos artificiales, un eclipse o algo que lo cruza (el trineo, la bruja, la sardina...).
- **Se asustan** de los rayos y las explosiones cercanas, y corren a esconderse.
- Con el modo **Año Nuevo** no se acuestan hasta después de las campanadas.

- **Se sientan** un rato en los bancos, sillas, taburetes y sofás que haya al aire libre, uno en cada sitio.
- **Charlan** cuando se cruzan o coinciden en la plaza: se paran, se miran y gesticulan. También se acercan a otro que esté parado.
- **Te saludan** con la mano la primera vez que pasas cerca, y luego de tarde en tarde.

**Dónde duermen:** primero se llenan las **camas** de la casa (la normal y la de paja; dos de paja juntas hacen una larga), tumbados y con su manta. Los que
no tienen cama duermen sentados en el suelo. Las camas cuentan como sitio: una casa con seis camas aloja al menos a seis. La ventana de la campana y la
del aldeano dicen cuántas hay.

**Qué es una casa:** cualquier sitio con techo y paredes y una **puerta que dé a la calle**, de las que se abren a mano (las de hierro y los
portones grandes no cuentan). No hay que marcar nada: las busca el juego hasta a 40 bloques del centro del pueblo (la campana, o donde
soltaste al aldeano), y tarda menos de un minuto en ver las nuevas. Un edificio cuenta una sola vez, tenga las puertas y los cuartos que tenga. En una casa
caben hasta cuatro, y en los edificios grandes más: uno por cada 20 bloques de suelo, hasta 30. Suben y
bajan escaleras y escalones de un bloque. El que no encuentra casa libre busca un sitio cubierto.

**Quién vive dónde.** Cada uno elige la libre más cercana de **su pueblo**, mejor si le queda una cama, y tiende a repartirse antes que a amontonarse. Para decidirlo tú, **clic
derecho en un aldeano**: ves dónde vive y puedes darle otra casa (*Asignarle otra casa*, y luego clic derecho en la puerta de la nueva), ver dónde
está la suya con una columna de luz, o dejar que vuelva a elegir él. Con una casa asignada pasa a vivir en esa zona, aunque sea de otro pueblo; si estaba
llena, se muda uno de los que la eligieron por su cuenta.

**Oficios: el Cartel de oficio** (pestaña *Vida*, grupo *Oficios*, con los mostradores y los cultivos que sirven). Ponlo donde vayan a trabajar (el patio del castillo, el huerto, la tienda) y elige el oficio, cuántos
y hasta qué distancia del cartel. Se apuntan los vecinos del pueblo que no tengan oficio, los más cercanos primero; si faltan, llegan nuevos. La
ventana dice qué hay por allí para trabajar. Clic derecho en el cartel para cambiarlo; si lo quitas, se quedan sin oficio.

- **Soldados** (hasta 20): guardia y rondas, sobre todo en lo alto de las murallas, detrás de las almenas y junto a las puertas. Si son dos o más, la
  mitad vela de noche y duerme de día. Duermen en el edificio más cercano al cartel. No se mueven por la lluvia, los rayos ni las explosiones.
- **Granjeros** (hasta 12): de día van con la azada de un cultivo a otro: trigo, lavanda, girasoles, calabazas, sandías, bayas, caña y frutales. No los gastan.
- **Tenderos** (hasta 4): atienden de día detrás de un **Mostrador** (de madera o de mármol; también en *Muebles*), una encimera o una mesa que esté cerca del
  cartel. Los vecinos se pasan a comprar.

- **Herreros** (hasta 4): de día golpean en el **yunque**, con chispas, y van a la **fragua**, al horno de leña o a la muela de afilar.
- **Taberneros** (hasta 4): abren por la tarde y cierran de noche. Atienden tras un mostrador, una encimera o un **tonel con grifo** (si no hay, tras una mesa).
  Al caer la tarde vienen vecinos que viven cerca, se sientan en los asientos que haya alrededor del cartel, beben y charlan, y luego se van a dormir. No
  son siempre los mismos. Sin asientos no viene nadie.

Cada oficio tiene su ropa en cada época: el soldado medieval lleva cota de malla, lanza y escudo; el de 1900, quepis y fusil. También puedes darle o
quitarle el oficio a uno solo: clic derecho en el aldeano, *Oficio*. Solo trabajan donde se llega andando desde el cartel. De momento es solo
vida de pueblo: ni se combate ni se compra.

Cada aldeano recuerda su casa, y se guarda con la partida. Los que están a más de 80 bloques esperan quietos; al acercarte, están donde
les toca a esa hora. Para que paseen sin más, como antes: *Opciones → Vida → Los aldeanos hacen vida de pueblo*.

### Mapa (tecla T)

**T** (o el botón *Mapa*) muestra el mundo entero visto desde arriba: el terreno con su relieve, el
agua más oscura cuanto más profunda, los **pueblos** (casita), el **punto de aparición** (punto rojo)
y **tú** (flecha que apunta hacia donde miras).

- **Rueda:** acercar y alejar. **Arrastrar:** mover el mapa. *Centrar en mí* vuelve a tu posición.
- Al pasar el ratón por encima indica las coordenadas, la altura, el bloque y el bioma.
- **T** o **Esc** lo cierran.
- **Marcadores:** **doble clic** en el mapa pone un marcador con nombre (escríbelo en la casilla de abajo);
  *Marcar aquí* pone uno donde estás. **Clic** en un marcador o en un pueblo lo elige: **Ir aquí** te lleva
  al momento (encima del suelo) y **Borrar** quita el marcador. La lista *Ir a…* tiene todos los
  marcadores y pueblos. Los marcadores se guardan con la partida.
- **Minimapa:** *Opciones → Minimapa en la esquina* muestra arriba a la derecha los 128 × 128 bloques
  que te rodean, con el norte arriba.

### Paquete de construcción (versión 7)

En el menú de bloques (**B** o **E**) hay un **buscador** arriba: escribe parte del nombre (*ladrillo*,
*lámpara*, *silla*…) y salen los bloques de todas las pestañas; **Intro** coge el primero. Hay tres
pestañas nuevas, **Ciudad**, **Muebles** y **Energía**, y muchas cosas nuevas en las de siempre:

- **Materiales:** piedra lisa, ladrillos cincelados y agrietados, roca y baldosas de pizarra profunda,
  arena y arenisca roja, arenisca cortada y cincelada, cuarzo liso, ladrillos y pilar de cuarzo,
  prismarina, piedra del End, purpur, Netherrack, ladrillo rojo del Nether, magma (da algo de luz),
  arena de almas, amatista, hielo compacto y azul, mármol blanco y negro, carbón, netherita, acero,
  bronce, cobre cortado (también se oxida), bambú, maderas carmesí y distorsionada, troncos
  descortezados de todas las maderas, cristal esmerilado y ahumado, pavés y ventanas con marco.
- **Ciudad:** asfalto (liso, con línea amarilla o blanca y paso de peatones), acera, bordillo,
  hormigón, enlucido de 6 colores, tejas de 4 colores y paja con sus tejados (escaleras) y aleros
  (losas), chapa ondulada, acero y oxidada, azulejos, baldosas, parqué, farolas, bolardos,
  papeleras, setos, jardineras con flores, bancos, barandillas y puerta de cristal.
- **Con forma:** escaleras y losas de casi todos los materiales nuevos y del hormigón de 16 colores,
  muros, vallas de las maderas nuevas, **puertas de valla** de todas las maderas (clic derecho para
  abrir), **trampillas** de todas las maderas y de hierro, puertas nuevas (bambú, carmesí,
  distorsionada, **hierro** y **cristal**; también hacen puerta doble), paneles de ventana y cadenas.
- **Colores:** terracota vidriada y **neón** de 16 colores (dan luz).
- **Muebles:** sillas, mesas, taburetes, bancos y estantes de varias maderas, sofás, armarios,
  cajonera, encimera, fregadero, cocina, horno de leña, nevera, lavadora, televisor, inodoro, lavabo,
  bañera, barril, caja, yunque, caldero, cortinas de 16 colores y luces: plafón, foco, lámpara
  colgante, de pie y de mesa, aplique de pared y farolillo de almas. Los muebles miran hacia ti al
  ponerlos; la herramienta **O** (girar copia) también los gira.

### Medieval y gótico (pestañas *Arquitectura*, *Adornos* y *Construcción*)

Pensado para castillos, catedrales y aldeas:

- **Muros y piedra:** sillería (y musgosa), mampostería, adoquines, piedra de catedral clara, lisa y
  oscura, con sus escaleras, losas y muros; **entramado de madera** (6 dibujos de vigas) y adobe.
- **Castillo:** **rastrillo** de hierro o de madera (ver abajo), almenas, troneras, postes y vigas de
  madera, banderas y estandartes de 16 colores, **banderas ondeantes** con mástil (la tela se mueve
  con el viento si están activadas las texturas animadas; ponlas sobre un poste o una valla para
  hacerlas más altas), **banderas grandes** de dos bloques de alto (se cuelgan en la pared y la parte de
  abajo se pone sola, así que necesitan el hueco libre debajo), **banderines** triangulares,
  **guirnaldas de banderines** (puestas en fila se empalman), **gallardetes** (banderas triangulares de dos bloques de
  largo con mástil, que ondean como las otras), **pendones triangulares** de dos bloques de alto que
  cuelgan de la pared y acaban en punta, escudos de armas, armero con espadas, armadura de
  caballero, trono, atril, braseros, antorchas de poste, lámparas de araña (hierro y dorada),
  candelabros (en el suelo quedan de pie; en un lateral de un muro o una columna, de pared con brazo)
  y faroles grandes (de pie y colgantes). Las columnas y los postes sirven de apoyo para antorchas de
  pared, escaleras de mano, botones, palancas y cuadros.
- **Gótico:** **arcos ojivales** (dos piezas, izquierda y derecha, que se juntan en punta: ponlas
  encima del hueco de la puerta o ventana), columnas en tres piezas (**basa**, **fuste** que se apila y
  **capitel**; en piedra de catedral clara u oscura, sillería, piedra lisa, arenisca, arenisca roja,
  mármol negro, ladrillo, roble oscuro y las tres tobas), pináculos, agujas de torre (de piedra y de pizarra), cruz de remate, gárgolas,
  contrafuertes, nervios de bóveda, tracería abierta o con vidriera, vidrieras de colores y
  **rosetón** de 2 x 2 bloques (4 piezas: arriba izquierda, arriba derecha, abajo izquierda y abajo
  derecha; se colocan mirando al muro y quedan en el centro de su grosor).
- **Toba:** en **toba**, **toba pulida** y **ladrillo de toba** hay columnas, arcos ojivales, pináculo,
  aguja de torre, contrafuerte, nervio de bóveda, gárgola, tracería (abierta y con vidriera), rosetón,
  almena y tronera. La toba y la toba pulida tienen también escaleras, losa y losa vertical.
- **Aldea y mercado:** fardos de paja, sacos de grano, pila de leña, rueda de carro, brocal de pozo,
  carreta, toldos de mercado de 4 colores, cuerda (se puede trepar), calavera y telarañas.

**Rastrillo:** pon bloques de rastrillo llenando el hueco de la puerta (todos los que se tocan forman
una sola reja). Con **clic derecho** en cualquiera de ellos, o con energía (una palanca en el muro de
al lado, un botón, una placa de presión...), **sube la reja entera** y se puede pasar; otra vez y baja.
Subida, la reja queda recogida arriba: solo se ven las puntas en el bloque más alto de cada columna.

### Losas de pared (verticales)

Todos los materiales que tienen losa de suelo tienen también **losa vertical** (*Formas → Losas*, o
busca «losa vertical»). Haz clic en la cara de un bloque y la losa se pega a ese lado; si haces clic
en el suelo, se pone en el lado hacia el que miras. Dos losas verticales iguales enfrentadas en el
mismo hueco se convierten en el bloque entero.

### Cuadros

Además de los cuadros de siempre hay **12 dibujos nuevos** (*Cuadro de la galería*: castillo al
atardecer, montañas de noche, barco en la tormenta, bosque con río, bodegón, retrato, mapa, girasoles,
aldea, cascada, vidriera y dragón) y **cuadros grandes de 2 x 2 bloques** (castillo, dragón, torneo,
noche estrellada, montañas y barco). El cuadro grande se cuelga haciendo clic en una pared y ocupa ese
bloque, el de la derecha y los dos de encima (hace falta pared detrás de los cuatro). **Clic derecho**
en cualquier cuadro cambia el dibujo.

### Naturaleza nueva

Lavanda, amapola, peonía, lirio de los valles, margarita amarilla, campanilla, rosa blanca, clavel,
girasol, arbusto de bayas, juncos (junto al agua), trigo, helecho grande, hojarasca, **camino de
tierra**, tierra gruesa, piedras sueltas, roca grande, tronco caído, tocón, arbusto, **hiedra** (en las
paredes; se puede trepar), musgo colgante, setas gigantes (sombrero rojo, marrón y pie) para hacer
setas enormes, colmena y bloque de miel.

### Energía: cables, placas, sensores y lámparas

Los botones y palancas ya encendían las lámparas de al lado. Ahora además:

- **Cable de energía:** se pone en el suelo y lleva la energía hasta 15 bloques; sube y baja
  escalones de uno en uno. Se ve rojo oscuro apagado y rojo vivo con energía.
- **Fuentes de energía:** palanca, botones, **placas de presión** (se activan al pisarlas tú o un
  animal), **bloque de energía** (siempre encendido) y **sensores de luz**: el *de noche* da energía
  al oscurecer (farolas que se encienden solas) y el *de día*, con luz.
- **Lo que funciona con energía:** las lámparas (la de siempre y las nuevas blanca, roja, verde,
  azul y amarilla), las puertas, trampillas y puertas de valla que tengan un cable, una fuente o un
  bloque con palanca al lado. Las de **hierro** solo se abren así.

Ejemplo: palanca en una pared → cable por el suelo → lámpara o puerta de hierro al final. Otro:
sensor de noche → cable → lámparas en lo alto de unos postes de farola.

### Ascensores

Pon un **bloque de ascensor** en cada planta, todos en la misma columna (uno encima de otro, a
cualquier distancia, hasta 64 bloques), con al menos dos bloques libres encima de cada uno.
De pie sobre uno: **salta** para subir al siguiente y **agáchate** (Mayús) para bajar. Suena un
«ding». Hay cuatro acabados: acero, dorado, negro y blanco.

### Alcantarillado (versión 10)

En la pestaña **Ciudad** hay un grupo nuevo, **Alcantarillado**, con los hierros de la calle y las
piezas del túnel de debajo:

- **Tapa de alcantarilla:** redonda, de hierro fundido. **Clic derecho** la abre y la cierra; abierta
  solo queda el aro, así que se puede **bajar por el agujero**. Es la única pieza plana que se puede
  poner sobre el aire, para tapar un pozo.
- **Tapa de registro:** cuadrada, de chapa, para arquetas y registros.
- **Rejillas de suelo**, de acero y oxidada: barras con hueco de verdad, se ve a través y se pisa.
  **Se ponen como las losas**: si pinchas en la mitad de abajo de un bloque quedan apoyadas encima;
  si pinchas en la mitad de arriba (o en la cara de abajo de un bloque) quedan **enrasadas con el
  suelo de al lado**, sin escalón. No necesitan nada debajo, así que con ellas se hace un **suelo o
  una pasarela de rejilla** sobre el vacío, sobre el agua o sobre el túnel: la luz y la lluvia pasan
  por los huecos y se ve lo que hay debajo.
- **Escaleras y rampa de rejilla** (de acero y oxidada): para subir entre plataformas. Usan las
  formas del juego, así que hacen esquinas y se colocan igual que las demás escaleras y rampas
  (la rampa es de 45°, de una pieza).
- **Sumidero de acera:** la ranura del bordillo. Se pone en una **cara vertical** (como los cuadros).
- **Respiradero de metal**, **desagüe de pared** y **bajante de metal**: también de pared.
- **Boca de riego:** el hidrante rojo de la acera.
- **Ladrillo de alcantarilla**, con y sin musgo, con sus escaleras y losas: la obra del túnel.
- **Canaleta de alcantarilla:** la artesa del centro del túnel. Se orienta según cómo mires al ponerla
  (a lo largo de x o de z) y la tecla de girar (**O** con la herramienta de copiar) la cambia.
- **Tubo de alcantarilla:** anillo hueco de hormigón, **se pasa por dentro**. Se coloca según la cara
  en la que pinches: en el suelo o el techo queda vertical, en una pared sigue la pared.

La canaleta, el tubo y las rejillas **se mojan** como las losas y las escaleras: el agua corre por
dentro del tubo y por la canaleta sin desbordarse al resto del túnel.

### Hierros de calle (versión 10)

Otro grupo nuevo en la pestaña **Ciudad**, con mobiliario urbano que no es de alcantarilla:

- **Semáforo:** se pone mirando hacia ti y **da luz**. **Clic derecho** cambia de rojo a verde (y la
  luz cambia de color con él).
- **Alcorque de hierro:** la reja del árbol, plana en el suelo, con el hueco redondo del tronco.
- **Reja de ventana** y **argolla de amarre:** de pared, como los cuadros.
- **Buzón de correos** y **parquímetro:** miran hacia ti al ponerlos; el parquímetro da un poco de luz.
- **Aparcabicis** y **valla de obra:** se orientan en uno de los dos ejes según cómo mires.
- **Fuente de beber:** el pilón de fundición.
- **Baliza de obra:** da luz ámbar. La baliza y la valla de obra son de chapa fina y plástico: se
  rompen con cualquier golpe, a diferencia del resto, que es hierro y aguanta.

Todo esto necesita **suelo debajo** (menos lo de pared): si se lo quitas, se cae.

### La pestaña Medieval, repartida (versión 11)

La pestaña *Medieval* ya no existe: lo que tenía está ahora donde va por lo que es, no por la época. Solo cambia el
menú; las partidas no se tocan.

- **Arquitectura** (pestaña nueva, en su sitio): *Arcos y bóvedas* (arcos ojivales, nervios de bóveda y tracerías),
  *Columnas* (basas, fustes, capiteles y contrafuertes) y *Murallas* (almenas, troneras y gárgolas).
- **Construcción → Piedra y roca:** sillería, sillería musgosa y con hiedra, y adobe blanco. **Más materiales:** suelo
  de juncos.
- **Adornos:** *Banderas*, *Estandartes y banderines* (estandartes, pendones, gallardetes, banderines y la guirnalda),
  *Escudos* y *Granja y oficios* (fardo, leña, rueda, pozo, carreta, fragua, tocón con hacha, rueca, colmena y cepo).
- **Armas → Armería y entrenamiento:** armero, armadura, muela, diana y maniquí.
- **Muebles → Más del interior:** el atril. **Ciudad:** los toldos y la cuerda.

### Setos, topiaria y plantas de jardín (versión 11, pestaña *Naturaleza*)

En **Setos y topiaria**:
- **Setos** de boj, tejo, laurel y aligustre variegado: el bloque (hoja recortada y densa), sus **escaleras**, el
  **seto bajo** (una losa) y el **seto fino**, que se une solo a los de al lado como un muro: el que se pone detrás de
  una valla. Con bloques, escaleras y setos bajos se monta cualquier forma.
- **Topiaria** de boj y de tejo: **bola**; **cono** en tres tramos (base, medio y punta, que se apilan; sobre un seto o
  solo); **arco** (el bloque de encima de un paso de un bloque de ancho, con el hueco en medio punto; se orienta según
  hacia dónde mires) y **remate redondeado**, para lo alto de un seto. La bola y lo demás bajan solos hasta tocar un
  seto bajo que tengan debajo.
- **Arcos más anchos, por piezas** (boj y tejo), para combinar: **medio arco** (un bloque de ancho, del pilar al
  centro: dos forman un arco sobre un paso de **2**); **medio arco grande** en tres piezas, *abajo*, *arriba* y *arriba,
  hacia el centro* (un cuarto de arco de dos de alto: dos forman un arco alto sobre un paso de **4**); y **clave de
  arco**, el trozo recto de arriba, para poner en medio y ensanchar el paso tanto como quieras (medio arco + clave +
  medio arco = paso de 3). **Se orientan solas**: cada pieza pone su pilar hacia el seto (o bloque macizo) que tenga a
  un lado, o hacia la pieza de arco más de fuera; al ponerla solo cuenta hacia dónde miras (el arco va de lado a lado
  de tu vista). Para un paso de 4: hueco de 4 de ancho y 2 de alto; encima, en la fila de abajo, *abajo* en cada
  extremo (los dos del centro, vacíos); en la de arriba, *arriba* en los extremos y *arriba, hacia el centro* en los dos
  del centro.
- **Tronco de topiaria:** un tronco fino para poner encima una bola o un cono de seto (la topiaria «de pie»); se apilan
  para hacerlo más alto. Los setos en sí no tienen tronco: son bloques de hoja recortada y densa (como un seto de verdad
  visto por fuera), que se montan como bloques.
- Los setos no se pintan.

En **Plantas de jardín**, plantas más grandes que las de siempre, que se plantan en tierra o hierba: **mata de lavanda**,
**hortensia en mata** y **agapanto** (anchas, de un bloque de alto), y **rododendro**, **adelfa**, **hierba de la pampa**,
**palmito** y **helecho arborescente** (de unos dos bloques y medio). **Apiladas crecen**: con la misma planta en la mano, clic
encima de ella y la planta se hace más grande (más alta y algo más ancha, sin deformarse); hasta cinco. Más grande
se dibuja con **más detalle** (hasta el triple de resolución: hojas, flores y ramas más finas), no con los píxeles
más gordos; la forma de la planta es la misma a cualquier tamaño. Las de encima
se sostienen en la de abajo: si quitas la de abajo, caen.

En **Árboles pequeños**: arce japonés, cerezo en flor, magnolio, granado, mimosa, árbol de Júpiter, abedul joven y
sauce llorón (unos tres bloques de alto y casi dos de ancho). En **Flores grandes**: girasol gigante, malva real y
dedalera (de unos dos bloques y medio), y dalia, lirio azul grande y peonía en mata (anchas, de un bloque). Todos
crecen al apilarlos, como las plantas de jardín.

### Lámparas nuevas y lámparas de araña por piezas (versión 11, pestaña *Luces*)

En *Lámparas y faroles*, al final:

- **Colgantes** (de un bloque o de una cadena): lámpara de araña de cristal, corona de luz de hierro, farolillos de
  papel rojo, blanco y amarillo (con luz de su color), globo de cristal colgante y lámpara de mezquita.
- **De pared** (clic en la pared): aplique de dos velas en dorado, plata, bronce, latón, cobre, hierro forjado, blanco
  (lacado) y blanco y oro, farol de pared negro y hachero de pared (con fuego).
- **De pie**: candelabro de pie dorado, hachero de pie (con fuego), lámpara de aceite, farol de mano y lámpara de pie
  de latón.

En **Lámparas de araña por piezas**, en dorada (con cristales) y de hierro, para armarlas a tu gusto. Cada pieza cuelga
de la de encima (o de un bloque):

- **Florón de techo** (el remate pegado al techo), **tallo** (se apila para bajarla), **corona** (el centro, con su aro
  de velas: da luz), **cascada de cristales** (solo dorada) y **remate** (la gota de abajo).
- **Brazo**: con clic en un **costado de la corona**, sale de ella hacia fuera con su vela (y, en la dorada, su
  cristal). De 1 a 4 por corona; con varias coronas al lado, una lámpara más grande.
- Por ejemplo: florón, tallo, cascada, corona con sus cuatro brazos y remate.

### El fuego y el agua se oyen de cerca

El chisporroteo de hogueras, braseros y fuego se oye hasta unos 8 bloques (la pira, unos 11) y baja deprisa con la
distancia; y cada bloque macizo entre tú y el fuego lo deja en un tercio: desde fuera de una casa no se oye el fuego de
dentro.

Igual el agua de fuentes y surtidores (hasta unos 6 bloques; las cascadas, unos 8): las gotas suenan más flojas cuanto
más lejos, y las paredes las apagan.

### Cortinas largas (versión 11, *Muebles → Cortinas largas*)

Dos estilos, en carmesí, burdeos, azul real, verde esmeralda, dorada, morada, crema y blanca: **cortina de palacio**
(sobrecortina con ondas, borlas y fleco dorado) y **cortina con bandó** (sobrecortina recta, con vivos y fleco).

- Se cuelgan de la pared (clic en la pared). Varias **apiladas** forman una cortina **de la altura que quieras**: la de
  arriba lleva la sobrecortina y la de abajo, el fleco. Para alargarla, con la misma cortina en la mano, **clic en la
  parte de abajo** de la de abajo. Las de abajo se sostienen colgando de la de arriba.
- Varias **en fila** forman una cortina **ancha**, con la sobrecortina corrida.
- **Clic derecho** abre o cierra **la cortina entera**: abierta, la tela se recoge a los lados (en una ancha, en los
  dos extremos), sujeta con un alzapaño dorado en el tercio de abajo; la sobrecortina se queda arriba.
- Los pliegues tienen relieve. Las cortinas de siempre (de lana, lisas) siguen en *Muebles → Cortinas*.

### Plantas de maceta y enredaderas (versión 11, pestaña *Naturaleza*)

En el grupo **Plantas de maceta** están las macetas y 40 plantas nuevas. Pon la maceta, coge una planta y haz
**clic derecho** en la maceta para plantarla; con la mano vacía (o con otra cosa), clic derecho la quita.

- **Macetas:** la de siempre, **maceta grande de barro**, **maceta de piedra**, **macetero blanco**, **jardinera
  de madera** (ocupa casi todo el bloque) y **maceta colgante** (un cesto de mimbre que cuelga de un bloque o de
  una cadena). Las de suelo bajan solas hasta tocar una losa o lo que tengan debajo, con la planta.
- **Plantas bajas** (caben en un bloque): geranio rojo y rosa, begonia, petunia, pensamiento, violeta africana,
  crisantemo amarillo, hortensia azul y rosa, albahaca, hierbabuena, romero, suculenta, aloe vera, agave, cactus
  de bola y bonsái.
- **Colgantes:** hiedra colgante, potos, cinta y helecho de Boston. En la maceta colgante caen por fuera del cesto.
  La maceta colgante solo admite plantas bajas y colgantes.
- **Altas** (unos dos bloques): monstera, sansevieria, aspidistra, ave del paraíso, rosal, bambú de la suerte,
  papiro y laurel en bola.
- **Muy altas** (unos tres bloques): ficus, palmera kentia, olivo, limonero, naranjo, ciprés, boj en espiral,
  yuca, drácena, cactus columnar y bambú.
- Las plantas de antes (flores, helechos, brotes, cactus...) también van en todas las macetas nuevas.
- **Más macetas:** maceta de terracota alta, maceta de cerámica azul, maceta de zinc, macetero de mimbre, macetero de
  hierro con patas y maceta colgante de cerámica (con las bajas y las colgantes). Y tres **grandes**: **macetón de
  jardín** (una urna de piedra), **jardinera de piedra** y **caja de Versalles** (paneles verdes con marco blanco y
  pilares con bola), que admiten además las **plantas de jardín**, los **árboles pequeños** y las **flores grandes**: un
  naranjo, un cerezo en flor o un magnolio en su caja.
- En la maceta cada planta se ve a su tamaño. Plantada **en el suelo** (tierra o hierba) es un plantón de un
  bloque: las altas solo crecen en maceta.

En el grupo **Enredaderas**, junto a la hiedra de siempre: **hiedra roja**, **hiedra variegada**, **enredadera**,
**glicinia**, **buganvilla**, **jazmín**, **rosal trepador**, **parra** (con uvas) y **madreselva**. Se pegan a la
pared como la escalera de mano (también a muros, vallas y columnas) y **se puede trepar** por ellas. Una enredadera
se sostiene también colgando de otra igual que tenga encima, así que puede bajar por delante de una ventana.

### Tejados de pizarra azul y de metal, y remates (versión 11, pestaña *Tejados*)

Siete materiales nuevos, cada uno con todas las piezas de los tejados de antes (bloque, tejado y alero, tejado liso,
tejado suave bajo y alto, cumbrera, aguja empinada baja y alta y aguja estrecha) y en el **tejado automático**:

- **Pizarra azul imperial:** pizarra azul oscura, como la de los tejados de Versalles.
- **Escamas de pizarra azul:** la misma pizarra en escamas redondeadas, para cúpulas y agujas.
- **Bronce**, **oro**, **cobre**, **cobre con verdín** y **zinc:** chapa con junta alzada.

En el grupo **Remates**, en bronce, oro, cobre, cobre con verdín y hierro forjado: **bola de remate**, **punta de
remate** (como un pararrayos), **florón**, **piña de remate**, **cruz de remate** y **crestería** (la verja de adorno
que corre por la cumbrera; se orienta según hacia dónde mires). En oro no hay bola ni cruz nuevas porque ya estaban
la bola de remate dorada y la cruz de remate. Los remates se apoyan en lo que tienen debajo y **bajan solos hasta
tocarlo**: puestos encima de una cumbrera, quedan sobre su pico. Para un tejado como los de Versalles: pizarra azul
imperial con crestería y remates de oro.

En el grupo **Chimeneas**, dos materiales más: **ladrillo de toba** y **piedra de catedral**, cada uno con su
conducto, su remate abierto y su remate con tapa. Funcionan como las de ladrillo y piedra: apilados sobre una
hoguera, llevan el humo hasta arriba.

### Invernaderos de hierro y cristal (versión 11, pestaña *Invernaderos*)

Para hacer invernaderos como el Palacio de Cristal del Retiro: un esqueleto fino de hierro con el cristal en cuadros,
blanquecino. Cada pieza está en cuatro acabados, seguidos en el menú: **hierro blanco**, **hierro verde**, **hierro
negro** y **latón**. La pestaña está detrás de *Tejados* y tiene cuatro grupos:

- **Paredes y puertas:**
  - **Cristalera:** el bloque de cristal en cuadros. El marco grueso solo va por fuera: una pared de muchas se ve como
    una sola rejilla. Las cristaleras juntas, de cualquier acabado, no dibujan las caras de entre ellas.
  - **Cristalera con zócalo:** abajo, una chapa de hierro con moldura; arriba, cristal. Para la primera fila.
  - **Panel de cristalera:** fino, en el centro del bloque; se une a sus vecinos como los paneles de cristal, y también
    a las cristaleras, los paneles al borde, los chaflanes y los abanicos.
  - **Panel de cristalera al borde:** fino, pegado al borde del bloque que tienes delante (donde queda la cara de fuera de
    una cristalera). Para paredes finas que casan con los tejados, las bóvedas y los chaflanes. Dos paredes de paneles al
    borde que se encuentran en esquina se cierran solas.
  - **Cristalera en chaflán:** en diagonal, de una esquina del bloque a la contraria (sale la diagonal que queda de
    frente a ti). Con ella se hacen las paredes de una planta octogonal. Se adapta a lo que tiene al lado: junto a
    cristaleras (en cubo) se hace **maciza**, media celda en diagonal con la cara de fuera seguida de la de los cubos;
    junto a paneles de cristalera (los del centro), sus puntas giran hasta el centro del panel (con paneles a los dos
    lados, corta la esquina); si no, fina, de esquina a esquina, como los paneles al borde.
  - **Cristalera maciza en chaflán:** la maciza, suelta: la esquina llena es la de allá, la que queda de frente.
  - **Abanico (izquierda y derecha):** medio punto de cristal con radios y el arco de hierro, en dos piezas: la izquierda
    y la derecha tal como las ves al ponerlas. Juntas, sobre una puerta doble, hacen el semicírculo. Junto a una
    cristalera se hacen macizos; junto a un panel al borde, van en su mismo plano. **Cierran curvas:** con un tejado, un
    alero, una cumbrera o una pieza de bóveda o de cúpula de cristalera delante o detrás, toman la forma de lo que
    queda debajo de su curva, pegados a ella. Así se cierran **los lados de las bóvedas** (un abanico en cada bloque
    del arco, delante de la bóveda) y **los hastiales** de los tejados a dos aguas.
  - **Puerta de cristalera:** abajo con chapa; se abre, se apila y se pone en fila como las demás puertas.
- **Tejados:** tejado de cristalera (45°) y tejado suave (bajo y alto). Se ponen como los tejados lisos (el lado alto,
  hacia donde miras) y las **esquinas salen solas**. Además, **cumbrera con crestería**, **techo plano** (abajo del
  bloque, o arriba si apuntas a la mitad de arriba de una pared o a un techo) y **canalón** (arriba del bloque, contra
  la pared a la que miras: ponlo delante de la última fila de pared, bajo el alero).
- **Bóvedas y cúpulas:**
  - **Alero curvo:** un cuarto de círculo de un bloque, de la pared al techo.
  - **Bóveda de cristalera de 4, 6 y 8 de ancho:** un arco de medio punto entero **de un clic**. Apunta encima de una
    de las dos paredes de la nave: su pie izquierdo va ahí y el arco se extiende hacia tu derecha (las paredes tienen
    que estar a ese ancho, contando las dos). Pon un arco detrás de otro para alargar la nave.
  - **Cúpula de cristalera de 5, 7 y 9 de ancho:** octogonal y **de un clic**. Apunta encima de la pared que tienes de
    frente: el borde de delante va ahí y la cúpula se extiende hacia donde miras. Alto: 3, 4 y 5. Sus lados rectos
    miden 3 bloques y sus chaflanes pasan por las esquinas de los bloques, así que debajo encaja una pared de
    cristaleras (lados rectos) y cristaleras en chaflán (lados en diagonal).
  - **Tambor de cúpula de cristalera de 5, 7 y 9:** el octógono de la cúpula, de un bloque de alto, en cristaleras y
    cristaleras macizas en chaflán, **de un clic** (se apunta como la cúpula). Para levantar la cúpula un piso: ponla
    encima.
  - **Base de cúpula de cristalera de 5, 7 y 9:** cristal plano en lo alto de la fila de **debajo** de la cúpula, donde el
    octógono no llega al cuadrado (las esquinas), **de un clic**. Para apoyar la cúpula en un tejado o un techo con un
    hueco cuadrado sin que queden agujeros.
  - **Linterna de cúpula:** el remate de arriba, con su tejadillo y su aguja. Va en el bloque de encima del centro.
- **Estructura:** **columna de fundición** (con basa abajo y capitel arriba; apiladas, solo en los extremos),
  **ménsula calada** (el arco entre una columna y la viga: haz clic en la cara de la columna, en el bloque justo
  debajo de la viga) y **cercha de celosía** (la viga calada, se orienta hacia donde miras).

Si algo no cabe al poner una bóveda o una cúpula, avisa y no pone nada; si cabe, se pone entera y **Ctrl+Z la quita de
una vez**. Sus piezas son bloques normales: se rompen una a una, y con el botón central del ratón se coge una suelta.

**Ejemplo, un pabellón como el del Retiro.** Una nave de 6 de ancho, con dos paredes de cristalera con zócalo a 6 de
distancia y la bóveda de 6 encima, y una puerta doble en el frente con el abanico encima; el resto del frente, con paneles al
borde abajo y abanicos en los bloques del arco. En el centro de la nave, un
pabellón octogonal de 7: lados rectos de 3 cristaleras y dos cristaleras en chaflán en cada esquina, con la cúpula de
7 encima y la linterna arriba. Dentro, columnas de fundición, cerchas y palmeras en maceta.

**Rendimiento:** el cristal no tapa lo de detrás, así que un invernadero muy grande dibuja muchas caras. En un equipo con
gráfica integrada, varios pabellones grandes juntos pueden bajar algo los fotogramas.

### Cúpulas de piedra, pizarra y metal (versión 11, *Arquitectura → Cúpulas*)

Las mismas cúpulas octogonales que las de los invernaderos, en los materiales de los tejados: **pizarra**, **pizarra
azul imperial**, **escamas de pizarra azul**, **tejas rojas**, **bronce**, **oro**, **cobre**, **cobre con verdín** y
**zinc**, y en **sillería** (la cúpula de piedra de los palacios y las iglesias). De cada material:

- **Cúpula de 5, 7 y 9 de ancho** (3, 4 y 5 de alto), de un clic: apunta encima de la pared que tienes de frente; el borde
  de delante va ahí y la cúpula se extiende hacia donde miras. Debajo encaja un tambor octogonal: lados rectos de 3 bloques
  y, en cada esquina, bloques en escalera siguiendo la diagonal.
- **Media cúpula de 5, 7 y 9:** la mitad de la cúpula, abierta por el corte, para **ábsides**, **hornacinas** y exedras.
  Apunta encima del centro del corte (el centro del arco de entrada): la media cúpula se extiende hacia donde miras y el
  lado abierto queda hacia ti.
- **Linterna de cúpula:** cuatro pilares de sillería con arcos abiertos, cornisa y un tejadillo del material con bola y
  aguja. Va en el bloque de encima del centro; encima se pueden poner los remates de metal de *Tejados*.

Como las de cristal, si no caben avisan y no ponen nada, **Ctrl+Z las quita de una vez** y sus piezas son bloques
normales. **Piezas sueltas:** con el botón central del ratón sobre una pieza puesta la coges en la mano (agachado si está
pintada; si no, coges la pintura) y se pone donde quieras, como cualquier bloque. Cada pieza tiene la forma del sitio
de la cúpula de donde la cogiste (no gira): para otra orientación, coge la del lado que necesites. Para una cúpula a
medias (un cuarto, un gajo...), pon la entera y quita lo que sobre.

**Se pintan** con todo lo de *Pinturas* (pinturas, revestimientos, motivos, capas de desgaste...): un clic pinta la pieza
entera **por fuera o por dentro**, según si la cara apuntada es de fuera (mira hacia arriba o hacia fuera) o de dentro
(hacia abajo o hacia el centro); **agachado, la cúpula entera** de ese lado. Así se puede dorar el exterior y dejar el
interior de piedra, o pintar el interior de azul cielo. La rasqueta y el cepillo quitan igual, de la pieza o de toda la
cúpula. Se pueden mezclar: una cúpula de pizarra azul imperial con la linterna de oro queda muy de palacio francés.

### Cúpulas para pintar, de todas las formas y medidas (versión 11, *Arquitectura*)

Cúpulas de **enlucido blanco** pensadas para pintarlas (por fuera, por dentro o las dos) con cualquier cosa de
*Pinturas*, incluidos los **revestimientos de tejado** (*Pinturas → Tejados*: pizarra, pizarra azul imperial, escamas de
pizarra azul, tejas rojas, marrones y verdes, bronce, oro, cobre, cobre con verdín y zinc; también valen para pintar
tejados, paredes o las cúpulas de piedra). Un grupo por perfil:

- **Semiesférica** (media esfera), **peraltada** (más alta), **rebajada** (más plana, de palacio o de baño árabe),
  **apuntada** (gótica, con la punta afilada) y **en cebolla** (con el cuello y la punta afilada; sin el vientre saliente
  de las rusas, que no se puede hacer con piezas de un bloque).
- **Medidas de 3 a 11 de ancho, pares e impares, y además de 13 y 15.** En las pares el centro cae entre cuatro bloques.
- De cada una, la **cúpula** entera, la **media cúpula** (ábsides) y el **cuarto de cúpula** (esquinas, cabeceras
  redondeadas), de un clic:
  - **Cúpula:** apunta encima de la pared de delante; se extiende hacia donde miras. En las pares, el bloque al que apuntas
    es el de la izquierda de los dos del centro.
  - **Media cúpula:** apunta al centro del corte; queda abierta hacia ti. En las pares, al bloque de la izquierda de los
    dos del centro, justo detrás del corte.
  - **Cuarto de cúpula:** apunta a la esquina del centro (el bloque de la esquina de dentro); se abre hacia ti y hacia tu
    izquierda.
- **Linternas** (grupo *Linternas de cúpula*): la de un bloque, para las impares, y la **grande de 2 × 2** (8 piezas, de
  un clic: apunta al bloque de delante a la izquierda de los cuatro del centro), para las pares. Las dos bajan solas
  hasta tocar la cúpula, aunque esta acabe a media altura de un bloque.

Se pintan y se usan por piezas igual que las de piedra (ver arriba).

**Cómo están hechas (por qué casi no gastan bloques).** Cada trozo de una cúpula o de una bóveda tiene una forma propia.
En vez de un bloque distinto por trozo, cada material o acabado tiene una sola **pieza de cúpula** (y las de cristal,
una de bóveda), y la forma de cada pieza puesta se guarda aparte, como la pintura: con la partida, en las
construcciones guardadas, al copiar, girar y pegar, al deshacer y en el multijugador. Al coger una pieza con el botón
central se coge con su forma. Así todas las cúpulas y bóvedas juntas gastan unos 300 números de bloque (casi todo, las
cúpulas enteras, medias y cuartos del menú) en vez de unos 11.000.

### Chaflanes y tambores (versión 11, *Arquitectura → Chaflanes y tambores*)

Para las paredes en diagonal de una planta octogonal, en 16 materiales (sillería, piedra lisa, piedra, ladrillos de
piedra, ladrillos, ladrillo viejo, mármol blanco, ladrillos de mármol, piedra de catedral y lisa, ladrillos de toba,
enlucido blanco y crema, arenisca cortada, cuarzo liso y adobe blanco):

- **Bloque en chaflán:** el bloque cortado de esquina a esquina (medio bloque, en triángulo). La cara en diagonal queda
  de cara a ti al ponerlo.
- **Losa en chaflán:** lo mismo, de medio alto, abajo o arriba (como las losas: según la mitad de la cara a la que
  apuntes).
- **Muro en chaflán:** fino, por la diagonal (para tambores huecos que se vean bien por dentro).

Se pintan como las escaleras: un clic en la cara en diagonal pinta toda la diagonal de esa pieza; agachado, toda la
diagonal seguida.

**Tambor octogonal de 3 a 11 de ancho:** pon a su **derecha en la barra** el material (uno de los 16) y haz clic
encima de donde va el borde de delante: pone **un anillo** de un bloque de alto, con bloques enteros en los lados rectos
y bloques en chaflán en las diagonales, justo del tamaño de las cúpulas del mismo ancho. Otro clic encima del anillo pone
el siguiente. Luego, la cúpula del mismo ancho, apuntando encima de la misma pared: encaja sola.

### Cúpula grande (versión 11, *Más herramientas*, Tab en el modo construcción)

Para cúpulas de **cualquier medida** (también más de 11, y **ovaladas**), con cualquier bloque entero. Marca con Z y X
el suelo de la cúpula (lo alto del tambor) y, en *Más herramientas → Cúpula grande*, elige:

- **Perfil:** semiesférico, peraltado, rebajado, apuntado o en cebolla.
- **Planta:** redonda (u ovalada, si la selección es rectangular) u octogonal.
- **Suave:** además de bloques enteros, usa las **escaleras y losas** del material de la mano (si las tiene; si no, solo
  bloques), para que se note menos la escalera.

Si la selección tiene altura, la cúpula llega hasta arriba de ella; si es plana, la altura sale del perfil. La piel
tiene un bloque de grueso, solo se pone donde no hay nada y **Ctrl+Z la quita de una vez**. Queda a escalones de medio
bloque, como todo lo hecho con bloques: luce en cúpulas grandes; hasta 11 de ancho, las de *Arquitectura* son más finas.

### Estilo andalusí (versión 11)

Para construir como en la Alhambra, la Mezquita de Córdoba o el Generalife. Cada cosa está con las de su clase:
arcos, columnas y cúpulas en *Arquitectura*; alicatados, yeserías, techos, suelos y motivos grandes en *Pinturas*;
celosías y vidriera en *Puertas y ventanas → Ventanas y contraventanas*; la teja árabe en *Tejados*; acequia, arrayán y
alcorque en *Naturaleza*; fuentes de taza en *Ciudad → Mobiliario de parque*; lámpara de mezquita y faroles en
*Luces*; almohadones, mesa de taracea y tinaja en *Muebles*. (Buscando «andalusí» no salen: busca por su nombre, como
«alicatado», «arco» o «acequia».)

- **Arcos y columnas.** Los arcos se ponen **enteros de un clic**, en **yeso** o en **piedra**: apunta al sitio del pie
  izquierdo y se extienden hacia tu derecha, de cara a ti. Deja libre el hueco (el arco trae su trozo de muro alrededor).
  Como las cúpulas, se deshacen de una vez y sus piezas son bloques normales.
  - **Arco de herradura califal** de 3 y de 5 de ancho, con las **dovelas rojas y blancas** de la mezquita (el de 5, con
    alfiz).
  - **Arco polilobulado** (5 de ancho), con las enjutas de sebka y su alfiz.
  - **Arco nazarí de mocárabes** de 3 y de 5: el intradós cuelga en puntas, con ataurique y faja epigráfica alrededor.
  - **Ajimez:** ventana doble con su columnita.
  - **Tramo de arcada califal:** herradura abajo y medio punto encima, con media columna a cada lado. **Puestos en fila,
    uno al lado de otro, forman la arcada de la mezquita** (las medias columnas se juntan en columnas enteras).
  - **Columnas:** nazarí (fuste fino con collarines y capitel cúbico), nazaríes pareadas, y califales de mármol rosa,
    gris y azulado. Apiladas, la basa va solo abajo y el capitel solo arriba.
- **Cúpulas:** de **mocárabes** (entera y media, de 5, 7 y 9: por dentro, hileras de celdillas que cuelgan en puntas,
  en yeso con filetes dorados y una fila de azul) y **de baño con lucernarios** en forma de estrella (5, 7 y 9). Se ponen
  como las demás cúpulas (ver *Cúpulas para pintar*); la de baño se pinta por fuera o por dentro.
- **Alicatados y yeserías** (pinturas de pared): alicatados de lazo (estrella de ocho) en verde, azul y melado, y negro y
  verde; de ruedas de lazo; de cintas; **zócalos** de lazo y de cintas, con su cenefa de dientes arriba (para la fila de
  abajo de la pared); ataurique, sebka, lacería en yeso, yesería policromada, **faja epigráfica** (trazos cúficos de
  adorno, sin texto) y techo de lazo de estrella.
- **Motivos grandes** (3 × 3): rueda de lazo de dieciséis, estrella de ocho con lacería, medallón de yesería y techo de
  lazo de Comares.
- **Suelos:** empedrado granadino (cantos blancos y negros), solería con olambrillas, mármol de Macael y kilim.
- **Celosías y vidrieras:** celosía de madera, celosía de yeso calada y vidriera nazarí, en bloque y en panel.
- **Teja árabe:** el bloque, tejados liso y suave, cumbrera, agujas, escaleras y alero. También está en el **tejado
  automático** (*Más herramientas → Tejado*).
- **Agua y jardín:**
  - **Acequia** de piedra y de ladrillo: un canal que se une solo con las acequias de al lado (recta, curva, en T o en
    cruz). Se pone a ras de suelo. Con agua en la mano,
    apunta a una acequia: el agua cae dentro del canal (no encima) y corre por él, como el agua de siempre, unos 7 tramos
    desde donde la echaste; para una acequia larga, echa agua cada pocos tramos. **Se pinta** como un bloque: por los lados (por
    ejemplo, con un alicatado) y por arriba (el borde y el fondo del canal; por ejemplo, con empedrado granadino).
  - **Fuentes de taza gallonada**, baja y alta, con su chorrito.
  - **Seto de arrayán** (mirto), con escaleras, seto bajo y seto fino, como los otros setos.
  - **Alcorque de piedra:** un cerco a ras de suelo con tierra; clic derecho con una planta para plantarla, como en las
    macetas grandes: un **naranjo**, un limonero, un granado...
- **Muebles y luces:** lámpara de mezquita (cuelga del techo), faroles moriscos de colores, azul y rojo (colgantes y de
  pie), almohadones rojo, azul, verde y ocre, mesa baja de taracea y tinaja.

### Pinturas, papel pintado y suelos (versión 11, pestaña *Pinturas*)

No son bloques: son una capa que cambia el aspecto de **una cara** de un bloque entero. El bloque sigue siendo el
mismo y **no ocupa sitio**: en una pared pintada se cuelgan cuadros, antorchas, estantes... y delante se puede
poner cualquier cosa, igual que si no estuviera. Vale para paredes, techos y suelos.

- **Pintar:** con una pintura en la mano, **clic derecho** en la cara. **Agachado (Mayús) + clic derecho** pinta toda
  la superficie seguida que tenga el mismo acabado que esa cara (como el bote de pintura de un programa de dibujo):
  una pared entera, un techo, un suelo. Para en las esquinas, en los huecos y donde cambia el acabado, y como mucho
  pinta 4.096 caras de una vez.
  En *Opciones → Construir → Pintar toda la superficie* se elige si se queda en el **mismo material** que el bloque
  apuntado: *Solo con los chapados* (de entrada), *Siempre* (también suelos, techos y pinturas) o *Nunca*. La rasqueta, la
  palanqueta y el cepillo quitan siempre toda la superficie seguida, sea del material que sea. Las losas, muros, rampas y
  demás piezas con la misma textura cuentan como el mismo material que su bloque (una losa de piedra y la piedra). De un
  suelo no se pasa a las escaleras, ni al revés: esas se pintan aparte. La opción vale también para **L** (pintar la
  selección): el material es el del bloque apuntado, si está dentro de ella.
- **Ver antes lo que se va a pintar:** con **Mayús** o **Ctrl** pulsado y una pintura (o una herramienta de quitar) en la
  mano, se resalta todo lo que cambiaría el clic y sale cuántas caras son. Si se llega al máximo de una vez, lo dice. Se
  quita en *Opciones → Construir*.
- **Quitar:** la **rasqueta** quita pinturas, papeles, revestimientos y techos; la **palanqueta para suelos** quita
  tarimas, mármoles, baldosas y moquetas. Cada una quita solo lo suyo (no te llevarás el zócalo al quitar el suelo).
  Agachado, quitan toda la superficie seguida.
- **Clic central** en una cara pintada coge esa pintura; agachado, el bloque de debajo.
- Al **romper** el bloque se va su pintura. Todo se deshace con **Ctrl+Z**, se guarda con la partida, se copia, gira
  y pega con las herramientas de construcción, va en las construcciones guardadas y se ve en multijugador.
- Se pintan los **bloques enteros y opacos**, las **escaleras**, las **losas** (también las de arriba y las verticales),
  los **tejados**, **rampas** y **cumbreras**, las **columnas**, **postes** y **vigas**, y los **muros**, **vallas**,
  **balaustradas** y **barandillas**; no el cristal ni los paneles. En una pieza con forma, cada lado de la celda lleva su
  acabado en todas las caras de la pieza que miran hacia ese lado. En una escalera, la cara de arriba son las **huellas**, la de delante
  las **tabicas** y las de los lados la zanca: cada una con su acabado. Agachado sobre una huella se pintan todas las
  huellas del tramo (y sobre una tabica, todas las tabicas), aunque cada peldaño esté un bloque más arriba.
- Cualquier acabado se puede poner en cualquier cara: un papel en el techo o un mármol en la pared.
- **Girar:** clic derecho otra vez con la misma pintura **gira el dibujo 90°** (tarimas, espigas, rayas, vigas...).
  Agachado, gira toda la superficie seguida que tenga ese dibujo con ese giro.
- **Capa de desgaste:** musgo, manchas de humedad, desconchón, hollín, grietas, óxido, suciedad, cartel pegado, hiedra
  pintada y pintada. Se pone **encima** de lo que haya (la pintura o el bloque, que se siguen viendo por los huecos) y
  la quita el **cepillo**, sin tocar la pintura de debajo; la rasqueta y la palanqueta, al revés, quitan la pintura y
  dejan la capa.
- **Motivos grandes:** dibujos de 2 x 2 o 3 x 3 bloques. Para techos: rosetón de escayola, fresco de nubes, medallón
  dorado, bóveda de crucería pintada, lucernario pintado y cúpula de casetones. Para paredes: escudo heráldico, rosetón
  gótico, mural de paisaje, pavo real, panel de azulejos con florero y mapamundi (y el entramado pintado de las
  fachadas). Para suelos: rosa de los vientos, alfombras persa y de medallón azul, y los mosaicos romano, de olas,
  bizantino, zellige, laberinto romano y opus sectile, y el tablero de ajedrez (2 x 2). **Un clic pone el motivo entero**: en los de 3 x 3, la cara a la que apuntas es el **centro**; en los
  de 2 x 2, el trozo de **arriba a la izquierda**. Si alguna de las caras de alrededor no se puede pintar (un hueco, un
  bloque delante), se pone el resto y te dice cuántos trozos han cabido. Otro clic en otro sitio lo vuelve a poner
  centrado ahí. **Agachado** (o con la **L**), rellena toda la superficie con el motivo repetido y **centrado** en ella:
  en una sala de 3 x 3 sale uno entero; en una de 9 x 9, tres por lado. No se giran.
- **Con las herramientas de construcción (G):** marca la zona con **Z** y **X** y pulsa **L** con una pintura, una capa
  o una herramienta de quitar en la mano: lo hace en **todas las caras de la zona que miran hacia ti** (hacia donde
  miras, al revés) y se ven, de una vez, aunque haya huecos o cambie el acabado. Mirando una fachada pinta la fachada;
  mirando al suelo, el suelo. Se deshace con U o Ctrl+Z.

Grupos de la pestaña:

- **Pinturas:** 18 colores lisos (blanca, crema, ocre, terracota, rojo inglés, verdes, azules, grises, negra...).
- **Papel pintado:** rayas, adamascados, flores, rombos, lunares, toile, art decó, cuadros escoceses, flor de lis
  azul y oro o rojo y oro, brocado dorado y seda adamascada verde y oro.
- **Revestimientos** (ordenados por tipo: maderas, azulejos, piedra y ladrillo, enlucidos y telas): frisos de madera
  (también de nogal y wengué), machihembrados (también de nogal y wengué), boiserie de nogal y de nogal y oro, panelado
  de caoba, alicatados, azulejo de Talavera, estuco veneciano, enlucido de cal, boiserie
  blanca y oro o azul y oro, espejo de galería, chapado de sillería, piedra encalada, tapiz de verdura, paño heráldico,
  ladrillo visto y pintado de blanco, piedra de río, machihembrado de madera y blanco, mosaico de vidrio azul,
  capitoné de terciopelo rojo y verde, hormigón visto y corcho.
- **Techos:** artesonado de madera, artesonado blanco y blanco y oro, casetones de escayola o dorados, techo pintado de
  cielo, techo de vigas, cielo estrellado, lacería de madera o blanca, vigas pintadas, techo de lamas de madera, de
  cañizo, de chapa estampada, bovedilla de ladrillo, casetones octogonales, techo de escayola con florón, casetones de
  madera oscura, casetones rojos y oro, techo de lamas blancas, artesonado mudéjar policromado, techo de cristal
  emplomado, techo de tela drapeada y techo de escayola con cenefa.
- **Suelos:** tarimas (roble, nogal, haya, blanqueada, gris), parqués de damas, en espiga y de Versalles (cada uno en
  roble, claro, cerezo, nogal, wengué, blanqueado y gris; en el menú, de claro a oscuro), suelos de
  mármol (blanco, negro, rosa, verde, gris, gris con rombos —el dibujo de la terracota vidriada gris claro—,
  ajedrezado), azulejo ajedrezado, baldosas hidráulicas y de flor de lis,
  terrazo, barro cocido, losas de castillo, mosaico de estrellas, mosaicos de teselas, hexagonal y ajedrezado menudo, moquetas, alfombra real y esteras de junco.
- **Fachadas:** revocos (blanco, ocre, rosa, amarillo albero, azul añil, verde agua, terracota), esgrafiado, azulejo
  portugués, ladrillo amarillo, revestimiento de mampostería, sillería de fachada y entramado pintado (de 2 x 2).
- **Motivos grandes** y **Desgaste**: los de arriba.
- **Para quitar:** la rasqueta, la palanqueta y el cepillo.

**Pinturas y suelos propios:** en el **editor de bloques**, el desplegable **Tipo** tiene *Bloque*, *Pintura de pared o
techo* y *Suelo*. Con pintura o suelo se dibuja una sola cara (sin escaleras, losa, muro ni luz) y lo que se guarda
no es un bloque: se pone sobre las caras como las de la pestaña Pinturas, con agachado, rasqueta o palanqueta,
Ctrl+Z, partidas y multijugador. Sale en la pestaña *Mis bloques*, en su categoría. Si empiezas desde una pintura o un
suelo (*Empezar desde otro bloque*), el tipo se pone solo. Lo transparente del dibujo se ve del color que tenga: una
pintura no deja ver lo de debajo.

Hay acabados para cada estilo: para un salón de palacio, boiserie abajo, papel de flor de lis arriba, casetones
dorados y parqué de Versalles; para un castillo, chapado de sillería, tapiz de verdura, lacería de madera y losas de
castillo.

### Herramientas de construcción (tecla G)

Al pulsar **G** aparece un panel a la derecha con las teclas y el tamaño de la selección.
Son como un WorldEdit sencillo:

| Tecla | Acción |
|---|---|
| **Z** | Marca la **esquina 1** en el bloque al que apuntas (o donde estás, si no apuntas a nada) |
| **X** | Marca la **esquina 2**. La selección se dibuja con un recuadro amarillo |
| **L** | **Rellena** la selección con el bloque que tienes en la mano. Con **losas**: si marcaste alguna esquina apuntando a la **mitad alta** del lateral de un bloque, se ponen arriba (el aviso dice *mitad alta*); si no, abajo. Igual con las formas del Tab |
| **K** | **Vacía** la selección (la llena de aire) |
| **H** | **Drena:** quita el agua y la lava de la selección |
| **C** | **Copia** la selección |
| **P** | **Pega** la copia donde apuntas (como si colocaras un bloque). Antes se ve medio transparente, tal como quedará, dentro de un recuadro cian. El aire de la copia no borra lo que hay |
| **O** | **Gira** la copia 90° (las escaleras, antorchas, puertas… giran con ella) |
| **M** | **Voltea** la copia en espejo: izquierda por derecha, según miras |
| **F** | **Fija** la copia donde está, para moverla bloque a bloque antes de pegarla. Otra vez F la suelta |
| **R** | **Repite** la copia en fila: cuántas, hacia dónde y con cuántos bloques libres entre una y otra |
| **J** | **Ajusta** la selección con las flechas y la rueda, sin volver a marcarla. Otra vez J acaba |
| **U** o **Ctrl+Z** | **Deshace** la última operación: de las herramientas o un bloque puesto o quitado a mano (hasta 30 seguidas). Vuelven también la pintura, el texto de los carteles y el agua de las losas y escaleras. Ctrl+Z funciona también fuera del modo construcción |
| **Y** o **Ctrl+Y** | **Rehace** lo último deshecho (también Ctrl+Mayús+Z). Al hacer algo nuevo, lo deshecho ya no se puede rehacer |
| **I** | **Construcciones guardadas:** guardar la copia con un nombre, cargar, exportar, importar y borrar |
| **Tab** | **Más herramientas** (ventana): reemplazar, muros, caja hueca, cilindro, anillo, esfera, cúpula, simetría, tejado, casa completa, pincel de terreno, plataforma y terrazas, regla, rejilla y modo guía |
| **Retroceso** | Deja el modo plantilla, el pincel de terreno, la guía o la regla; suelta la copia fijada o acaba de ajustar la selección. Si no hay nada de eso, quita la vista previa de la copia (que sigue copiada: vuelve al girarla, voltearla, fijarla o copiar otra cosa) |

**Copia fijada (F) y ajustar la selección (J):**
- Las **flechas** mueven un bloque hacia delante, atrás o a los lados, según hacia dónde mires; **Re Pág** y **Av Pág**,
  arriba y abajo. Mantenidas, siguen moviendo.
- Con la copia fijada, la **rueda** la aleja o la acerca, y **P** o el **clic derecho** la pegan. Sigue fijada, para poder
  moverla y pegarla otra vez. Puedes andar alrededor y mirarla por todos los lados; **O** y **M** la giran y voltean en su sitio.
- Ajustando la selección, la **rueda** saca o mete el lado hacia el que miras (mirando muy arriba o muy abajo, el techo o
  el suelo).

**Repetir en fila (R):** la fila se ve entera antes de pegarla y se deshace de una vez. Se mantiene al girar o voltear la
copia, y se quita al copiar otra cosa o con *Quitar* en la misma ventana. *Hacia arriba* sirve para las plantas de una torre.

**Voltear (M):** puertas, escaleras, muebles, carteles (el texto sigue derecho), pintura y piezas de cúpula quedan en
espejo. Las pocas piezas que no tienen un reflejo exacto se quedan con lo más parecido, y el aviso dice cuáles son. Las
esculturas no se voltean: se ponen mirando al lado contrario.

**Más herramientas (Tab):** todas usan la selección y el bloque de la mano.
La ventana tiene a la izquierda la lista de herramientas, por grupos (*Construir*, *Pintar*, *Terreno*, *Medir y
guiar*), y a la derecha la elegida; recuerda la última que usaste. Arriba de la lista, **Buscar**: escribe una palabra
(«losa», «escalera», «muro»...) y quedan solo las herramientas que hablan de ello.
- **Reemplazar:** apunta al tipo de bloque que quieres cambiar *antes* de pulsar Tab; cambia todos los de
  la selección por el de la mano.
- **Muros** (las 4 paredes), **Caja hueca** (paredes, suelo y techo).
- **Cilindro** (macizo) y **Anillo** (hueco, para torres y pozos), del alto de la selección.
- **Esfera** (hueca) y **Cúpula** (media esfera hueca apoyada en el suelo de la selección).
- **Simetría** en X, en Z o en las dos: lo que pongas o rompas a mano se repite reflejado respecto al
  centro de la selección (las escaleras y puertas se orientan en espejo). *Quitar* la desactiva; solo
  funciona con el modo construcción abierto.

- Las operaciones grandes pueden tardar unos segundos en verse del todo: la zona se redibuja por partes.
- Hay un límite de bloques por operación (`toolMaxBlocks`, 2 millones) para no bloquear el juego.
- Las herramientas no activan las físicas: si rellenas con arena, no cae; si vacías junto al mar,
  el agua no entra hasta que toques algo cerca.

#### Plantillas: colocar una construcción con un clic

En la ventana de construcciones (**I**), el botón **Plantilla** de cada una la deja lista para ponerla con
el **clic derecho**, centrada en el bloque al que apuntas, tantas veces como quieras (farolas, bancos,
casas...), sin entrar en el modo construcción. Se ve medio transparente donde quedará. **O** la gira, **M** la voltea y
**Retroceso** sale del modo plantilla. Cada una se deshace con **Ctrl+Z**.

#### Guardar y compartir construcciones (tecla I)

1. Marca la construcción con **Z** y **X** y cópiala con **C**.
2. Pulsa **I**, escribe un nombre (por ejemplo *Mi casa*) y dale a *Guardar*.
3. En cualquier otro mundo: **I** → *Cargar* en la que quieras. Queda lista en la copia:
   apunta, gírala con **O** o voltéala con **M** si hace falta y pégala con **P**.

- Se guardan como archivos `.mcrb` en `saves\construcciones\` (se copian con el resto del backup).
- *Exportar* descarga el archivo para pasarlo a otra persona u otro ordenador; *Importar archivo…*
  lo añade a la lista. Las borradas van a `saves\papelera\`.
- Los textos de los carteles y el agua de las losas y escaleras se copian, giran, pegan y guardan con
  la construcción.

---

## Modo survival

Cada mundo es **creativo** (como siempre: sin peligros y volando) o **survival**. Se elige en *Nuevo mundo*. Para jugar en survival a un mundo que ya
tienes: *Cargar mundo* → **Copia en survival**. Crea otra partida igual; la tuya no se toca y sigue en creativo.

- **Vida:** 10 corazones. La quitan las caídas de más de 3 bloques (menos si caes en paja, lana o una cama; nada si caes en agua), quedarte sin aire
  bajo el agua (15 segundos), el fuego, las hogueras encendidas, la lava, los cactus, las explosiones y los rayos. El agua y la lluvia te apagan. Un muro
  protege bastante de una explosión.
- **Hambre:** baja sola, más al andar y mucho más al correr. Con 7 muslos o más te curas poco a poco. Con 3 o menos no puedes correr. A cero, pierdes vida.
- **Comer:** con comida en la mano, **mantén el clic derecho**. También puedes comerte la que ya esté puesta, apuntando a ella con otra cosa en la mano
  (los platos quedan vacíos). Agachado y clic derecho, la comida se coloca como un bloque. Lo que más llena: el cochinillo, el estofado, el pastel de
  carne, el jamón y los platos con carne. También valen las bayas, y la miel en la mano. Lo que está sin cocinar (carne cruda,
  sacos, ristras de ajos o cebollas, cestas de pescado...) no se come, y te lo dice.
- **Morir:** reapareces en la última cama en la que hayas hecho clic o, si ya no está, en el punto de aparición del mundo. No pierdes nada, salvo
  en *Difícil*.
- **No se puede** volar, viajar por el mapa, volver al punto de aparición con R ni fijarlo con Intro.
- **Dificultad** (*Opciones → Survival*, cuando quieras): *Tranquila* (sin hambre y la mitad de daño), *Normal* y *Difícil* (más daño y más hambre, y el
  hambre puede matarte; en normal te deja con un corazón).
- **Partidas compartidas:** el modo y la dificultad son los del anfitrión, y cada jugador tiene su vida, su hambre y sus cosas.

### Recoger, fabricar y guardar

En survival **empiezas con las manos vacías**. En la copia de un mundo tuyo, con un cofre de materiales básicos al lado.

- **Recoger:** lo que rompes va al inventario: 36 huecos (los 9 de la barra y 27 más) de hasta 99. Casi todo se suelta a sí mismo, así que lo que
  construyes lo recuperas. La hierba da tierra; la mena de carbón, carbón, y la de diamante, un diamante. De las hojas a veces cae un brote de su árbol y, de las de roble y roble oscuro, manzanas (no se fabrican). Con el inventario lleno, no se rompe.
- **Inventario** (B o E): clic en un montón y clic en otro hueco para moverlo; con clic derecho en el hueco, la mitad; Mayús + clic lo pasa a la barra o lo
  saca de ella. El botón central coge lo que miras, si lo llevas.
- **Fabricar:** no hay recetas que aprender. Cada taller enseña lo que sabe hacer, con su precio en materiales. Lo que no puedes pagar sale oscuro.
  Clic: fabricar. Mayús + clic: todo lo que se pueda, hasta 99. Para usar un taller, colócalo y haz clic derecho en él:

| Taller | Hace | Se fabrica con |
|---|---|---|
| **A mano** (en el inventario) | Tablones, palos, antorchas y la mesa de trabajo | — |
| **Mesa de trabajo** | Madera, plantas, los demás talleres y herramientas de madera y piedra | 4 tablones |
| **Banco de cantero** | Piedra, ladrillo, tierra y arena | 4 tablones y 4 piedras |
| **Horno de leña** (o una fragua) | Cristal, ladrillos, lingotes y comida | 8 piedras |
| **Yunque** | Hierro, cobre y oro: faroles, rejas, armas, vías, máquinas y herramientas de hierro y diamante. También las repara | 8 lingotes de hierro y 2 piedras |
| **Telar** | Lana, telas, banderas y pinturas | 6 tablones y 4 palos |
| **Caldero** | Pociones | 4 lingotes de hierro, en el yunque |

- **Herramientas:** el **pico** rompe antes la piedra y el metal; el **hacha**, la madera; la **pala**, la tierra, la arena y la nieve. Llévala en la mano. Sin
  la suya, las cosas cuestan más (la piedra, unas dos veces y media), pero salen igual. Las menas no: piden su pico. La opción *Rotura instantánea* solo cuenta en creativo.

| De | Rapidez | Aguanta | El pico saca | Se hace en |
|---|---|---|---|---|
| **Madera** | × 1 | 60 bloques | Carbón | Mesa de trabajo |
| **Piedra** | × 1,4 | 130 | También cobre y hierro | Mesa de trabajo |
| **Hierro** | × 2 | 350 | También oro y diamante | Yunque |
| **Diamante** | × 3 | 1.500 | Lo mismo | Yunque |

  Cada una cuesta 3 de su material (la pala, 1) y 2 palos. La rayita de debajo dice lo que le queda. Se **reparan** abriendo un yunque: 1 o 2 de su material.
- **Cobre y diamante:** el cobre está a cualquier profundidad; el diamante, en lo más hondo. Salen en los mundos nuevos y, la primera vez que lo abres, en
  los de survival que ya tenías: dentro de la roca, sin tocar lo construido. Lo de cobre, bronce y zinc cuesta cobre.
- **Si no sabes qué hacer:** el inventario tiene una guía, *Qué hago ahora*, con el siguiente paso; se quita en *Opciones → Survival*. Al coger algo sale para
  qué sirve, y F6 lo cuenta entero: si se come, qué se hace con ello y de dónde sale. En un taller, clic derecho en una pieza.
- **Carne:** cruda no se come. Cocínala en un horno, en la pestaña *Comida*: con 1 sale un conejo colgado, con 2 un filete y con 3 un cochinillo.
- **Materiales:** vale cualquier madera, piedra, lana o planta de su clase. *Para empezar:* tala un árbol, haz tablones y la mesa; después piedra, el
  horno y el banco de cantero. El carbón sale de su mena o de quemar troncos en el horno. Los lingotes, de las menas con carbón.
- **Animales:** clic derecho en una oveja da lana (cada 4 minutos). A golpes, los animales dan carne, y las vacas, los cerdos y las ovejas, cuero; con un arma, antes. **Se acaban:** haz más
  con huevos (8 de trigo). A los aldeanos no les pasa nada.
- **Cofres:** clic derecho en un *Cofre* o un *Cofre con herrajes* guarda 27 montones. Lleno no se puede romper, pero una explosión se lleva lo de dentro.
- **Modo construcción:** rellenar, pegar y deshacer **gastan** lo que ponen y devuelven lo que quitan (para vaciar menas, lleva su pico); si no te alcanza, dice qué falta y no hace nada. El
  pincel de terreno, las terrazas y la mezcla de bloques no funcionan en survival.
- **Agua:** el bloque de agua se fabrica (3 de hierro) y no se gasta, como un cubo. La munición de las armas tampoco.
- **Morir** en dificultad *Difícil* quita lo que no llevas en la barra ni puesto. En las demás, nada.
- **Partidas compartidas:** los cofres son de todos y cada uno lleva lo suyo. El anfitrión guarda lo de cada invitado por su **nombre**: para
  encontrarlo, entra siempre con el mismo.

### Monstruos

Salen **de noche** y en las **cuevas**, en suelo natural y lejos de ti. **Nunca donde llegue la luz** de una antorcha o una farola (hasta unos 13 bloques): ilumina
lo tuyo y no saldrán ahí, aunque pueden venir andando. Al amanecer, los de fuera se van. No rompen nada ni abren puertas.

| Monstruo | Cómo es | Corazones | Suelta |
|---|---|---|---|
| **Zombi** | Lento, pega de cerca | 10 | Tela |
| **Esqueleto** | Dispara flechas y guarda las distancias | 8 | Huesos |
| **Araña** | Rápida, salta y trepa muros de hasta 4 bloques. Más en bosques y cuevas | 7 | Hilo (vale como lana) |
| **Bandido** | En grupos de 2 o 3, sobre todo cerca de los pueblos | 10 | Monedas |

- **Defenderte:** clic izquierdo. Con una espada, un arco o un mosquete caen antes; un hacha también ayuda; a puñetazos cuestan 10 golpes. En survival las armas
  tardan siempre lo suyo entre golpe y golpe, aunque en Opciones estén sin recarga.
- **Agachado** te ven desde la mitad de lejos.
- **Ver de noche con las manos ocupadas:**
  - **Antorcha en la mano izquierda.** Deja antorchas (o un farol) en la barra: a oscuras, una sale sola en la izquierda y alumbra mientras picas, peleas o disparas. No se gasta. Con un **pico, un hacha o una
    pala**, clic derecho coloca una; esa sí se gasta. Se quita en *Opciones → A oscuras, antorcha de la barra en la mano izquierda*.
  - **Casco de minero** (yunque: 3 de hierro, 1 de cuero y 1 de cristal). Clic derecho para ponértelo; tiene su hueco en el inventario, junto al de la armadura. Alumbra hacia donde miras, el doble de lejos que
    la antorcha. **L** lo enciende y lo apaga. No se gasta ni se pierde al morir. En creativo está en la pestaña *Vida*, y otro clic derecho te lo quita.
  - Estas luces no evitan que salgan monstruos: para eso hay que dejar antorchas **puestas**. Los demás jugadores ven tu antorcha y tu casco, pero no el suelo que alumbran.
- **Armaduras:** de cuero (25 % menos de daño), de hierro (45 %) y de diamante (60 %). Póntela con clic derecho, o con Mayús + clic en el inventario. No sirve contra
  las caídas, el fuego ni el hambre. Se gasta, y se repara en un yunque.
- **Los pueblos:** los **soldados** luchan; los demás corren a casa. Si tocas la **campana** con monstruos cerca, se refugian todos. Nadie muere: al malherido lo
  verás de vuelta al día siguiente.
- **Dificultad:** en *Tranquila* no hay; en *Difícil* salen más y aguantan más. Se quitan en *Opciones → Survival*. No puedes dormir con uno cerca.

### Huertos

1. **Semillas:** salen a veces al romper **hierba alta** o helechos (casi siempre de trigo; de vez en cuando, una zanahoria, una patata o semillas de sandía o calabaza).
   También las vende el granjero.
2. **Azada:** 2 de madera, piedra, hierro o diamante y 2 palos. **Clic derecho en tierra o hierba** y queda labrada.
3. **Sembrar:** clic derecho en la tierra labrada con las semillas, una zanahoria o una patata.
4. **Agua a 4 bloques** o menos (al mismo nivel o uno más arriba): la tierra se moja y crece el doble de rápido. En seco también crece, así que no se pierde nada.
5. **Madura en unos 15 minutos** con agua (30 en seco), en cuatro fases que se ven. Necesita cielo o luz de antorcha, y crece aunque estés lejos.
6. **Cosechar:** clic derecho en lo maduro, y queda sembrado otra vez. Con el izquierdo se arranca.

| Cultivo | Se siembra con | Da |
|---|---|---|
| Trigo | Semillas de trigo | 1–2 de trigo y 1–2 semillas |
| Zanahorias | Una zanahoria | 2–4 |
| Patatas | Una patata | 2–4. Asadas en el horno, se comen |
| Calabaza y sandía (la sandía se come tal cual; la calabaza, asada o en tarta) | Sus semillas (4 por cada fruto, en la mesa de trabajo) | El fruto, al lado de la mata, que sigue dando. Deja un hueco libre |

- Nada los estropea: ni pisarlos, ni los animales, ni los monstruos.
- **Granjeros:** con un **cofre a 8 bloques o menos de su cartel**, cosechan los huertos maduros de su zona, guardan lo que sale en ese cofre y vuelven a sembrar.
  Sin cofre, solo los cuidan.
- El trigo, las zanahorias, las calabazas y las sandías ya no se fabrican con plantas. El trigo de adorno es el de siempre.
- La rapidez se cambia en *Opciones → Reglas del mundo → Rapidez de crecimiento de los cultivos*.

### Criar animales

- **Te siguen** si llevas en la mano lo que comen: **trigo** las vacas y las ovejas, **zanahorias o patatas** los cerdos, **semillas** las gallinas. Así se llevan a un corral:
  una valla los guarda.
- **Clic derecho con esa comida en dos** de la misma especie: se buscan y nace una **cría**. Pueden repetir a los 5 minutos.
- La cría tarda unos **10 minutos** en crecer, un minuto menos por cada comida que le des. Mientras tanto no da carne, lana ni leche.
- Con 12 de una especie cerca, no crían más.
- **Leche:** clic derecho en una vaca con un *Cubo vacío* (3 lingotes de hierro, en el yunque), cada 4 minutos. Sirve para el **queso**, y el cubo se recupera.
- **Huevos:** las gallinas a las que has dado de comer los ponen en el suelo cada 5 o 10 minutos. Sirven para la **tarta** y los platos con huevos.
- Los huevos de los que nacen animales ya no se fabrican: los vende el granjero.

En **creativo** también se puede labrar, sembrar y criar, sin gastar nada.

### Pesca

1. **Caña:** 3 palos y 2 de lana o hilo, en la mesa de trabajo.
2. **Clic derecho hacia el agua:** cae el corcho. Hace falta al menos un charco de 3 × 3.
3. A los 5–20 segundos **se hunde**: clic otra vez en un segundo y medio, o se escapa. Pican antes al amanecer, al anochecer y con lluvia.

Casi siempre sale **pescado**: asado en el horno se come, y sirve para platos y cestas. El **pescado tropical** (sobre todo en desierto, sabana y jungla) se vende más caro
al tabernero. A veces salen trastos, y a veces un tesoro: monedas, lingotes o un mapa.

### Sitios por descubrir

**Solo en los mundos nuevos**, a más de 60 bloques del centro y del pueblo donde apareces. En los de antes no los hay. En *Nuevo mundo* se quitan con *Ruinas y campamentos*.

| Sitio | Dónde | Lo guardan |
|---|---|---|
| **Torre en ruinas** | Campo y bosque; el cofre está arriba | Esqueletos |
| **Casa abandonada** | Bosque, pantano y jungla | Arañas |
| **Campamento de bandidos** | Campo y bosque claro | De 3 a 5 bandidos |
| **Cripta** | Bajo tierra; la entrada es un mausoleo | Zombis y esqueletos |
| **Templo del desierto** | Desierto | Esqueletos |

- **Guardianes:** salen al acercarte, también de día. Los que vences no vuelven, y al caer todos el sitio queda **limpio para siempre**. En *Tranquila* no hay.
- **Cofres:** uno o dos por sitio, compartidos entre los jugadores. Una vez vaciados, no se rellenan. Los de las casas de los pueblos también tienen algo.
- **Tres piezas únicas**, una de cada por mundo y que no se fabrican: la **Espada del alba** (pega casi el doble que la espada larga), el **Pico del minero** (el doble de cada mena) y
  la **Cota ligera** (quita el 50 % de los golpes y la mitad de las caídas).
- **Mapa del tesoro:** clic derecho y marca en tu mapa el sitio por descubrir más cercano, con un haz de luz durante medio minuto.
- **Bolsa de monedas:** clic derecho, de 10 a 20 monedas.
- **En el mapa**, los descubiertos salen con su nombre, y los marcados, con una cruz roja.
- **Encargos:** algunos días el tablón pide limpiar un sitio, y lo marca en el mapa.
- En **creativo** están los edificios, pero sin guardianes ni botín.

### Experiencia y mejoras (tecla P)

Dan experiencia las menas (las que pones tú, no), los monstruos, la pesca, las cosechas, las crías, los encargos, los sitios, los retos y los logros. La barra verde de encima de los
bloques dice cuánto falta. Cada nivel da **un punto** para una de estas tres mejoras, de cinco pasos cada una:

| Mejora | Cada paso |
|---|---|
| **Manos rápidas** | Rompes los bloques un 10 % antes |
| **Buen cuidado** | Tus herramientas se gastan un 10 % menos |
| **Golpe fuerte** | Pegas un 12 % más fuerte a los monstruos |

Son **tuyas**, no de una herramienta: sirven con todas y no se pierden al morir.

### Pociones

Se hacen en un **caldero**, con 4 plantas, 1 de cristal y algo más. Clic derecho: beberla.

| Poción | Lleva además | Hace |
|---|---|---|
| **De curación** | 1 montón de manzanas | Cura 5 corazones |
| **De rapidez** | 3 de trigo | Corres un 35 % más, 2 minutos |
| **De visión nocturna** | 3 zanahorias | Ves en la oscuridad, 3 minutos |
| **De agua** | 1 pescado | Respiras bajo el agua, 3 minutos |

### Comerciar y encargos

- **Monedas:** se ven en el inventario y no ocupan hueco. Al morir en *Difícil* pierdes la mitad.
- **Comerciar:** clic derecho en un aldeano **que esté trabajando** (con un *Cartel de oficio*). Si no, sale su ficha de siempre.

| Oficio | Te compra | Te vende |
|---|---|---|
| **Granjero** | Trigo, zanahorias, patatas, calabazas, plantas, manzanas | Semillas, comida, brotes y huevos de animales |
| **Tendero** | Madera, piedra, lana, cuero, arcilla, cristal | Materiales y algún mueble |
| **Herrero** | Carbón, metales y diamantes | Herramientas, armas y armaduras. También **repara** |
| **Tabernero** (por la tarde) | Carne, leche, huevos, pan, trigo, manzanas | Platos preparados |
| **Soldado** | Huesos, hilo y tela, a buen precio | — |

- Venden al doble de lo que compran. Cada puesto tiene sus monedas y tres tandas de cada cosa; **cada mañana** se repone y cambia el género.
- **Encargos:** haz un *Tablón de encargos* (6 tablones, en la mesa de trabajo), ponlo en el pueblo y haz clic derecho en él. Cada día pide una cosa, o acabar
  con unos monstruos, y paga mejor que vender. Uno por pueblo y día para cada jugador.

## Caballos, tirolinas y globos

Sirven en creativo y en survival, también con varios jugadores. Los bloques están en la pestaña *Vida*, grupo *Moverse*.

### Caballos

Viven en llanuras y sabanas, en manadas de varios colores. Los mundos de antes reciben los suyos la primera vez que los abres.

- **Domar:** en survival, dale manzanas o zanahorias hasta que confíe en ti (como mucho, 4 veces). En creativo, basta con montar.
- **Montar:** clic derecho. **W** avanza hacia donde miras, **Q** o dos toques de W galopa, **Espacio** salta dos bloques y **Mayús** te baja. Los escalones de un bloque los sube solo. Montado no
  gastas más hambre.
- **Silla** (4 de cuero y 1 de hierro, en el telar): sin ella, en survival, no galopa. **Alforjas** (4 de cuero y 2 de lana): 27 montones que van contigo. Se ponen con clic derecho en el caballo.
- **Sus cosas:** agachado y clic derecho: cambiarle el nombre, abrir las alforjas, quitarle la silla, atarlo o dejarlo libre.
- **Silbar** (tecla H): viene el último que montaste. Si está lejos, aparece cerca.
- **Atarlo:** montado, clic derecho en una valla o un poste. Suelto, se queda por donde lo dejaste.
- **No mueren:** si hieren mucho al tuyo, se va y vuelve a los 10 minutos.
- **Potros:** dos caballos domados y con comida tienen un potro, ya domado. En el mapa salen los tuyos.

### Tirolinas

Pon dos **postes de tirolina** a distinta altura y haz clic derecho en uno y luego en el otro: se unen con un cable (hasta 80 bloques). Después, clic derecho en el más alto y te deslizas.
Mayús o Espacio te sueltan. Agachado, un poste se une con más. Al quitar un poste se va su cable.

### Ala delta

Con ella en la mano, salta desde un sitio alto y haz clic derecho en el aire. Mirando abajo coge velocidad; mirando arriba, la gasta para subir un poco. Aterrizas sin daño. Mayús la pliega.

### Globo aerostático

Colócalo a cielo abierto, con unos 3 bloques libres alrededor, y haz clic derecho en la cesta. **Espacio**, el quemador: subir. **Mayús**, bajar; ya en el suelo, mantenla para salir. El viento te lleva
y **cambia de dirección con la altura**; W, A, S y D empujan un poco. Otro jugador puede subirse contigo con clic derecho a su lado. Donde aterrices, queda puesto.

## Retos, logros y museo

- **Logros** (tecla P): 23 medallas, como *Buen jinete* o *Explorador*. En creativo también cuentan los que se pueden.
- **Retos de construcción:** en un *Tablón de encargos*, hablando con un aldeano sin oficio o en la ventana de la tecla P. Cada día hay tres: un puente, una casa con chimenea, una torre, un jardín, una
  muralla, un establo, un muelle o una plaza. Construye donde quieras y a tu gusto: el juego mira que cumpla lo que pide, y **solo cuentan los bloques que pongas desde que aceptas**. En survival pagan de 70
  a 130 monedas y 40 de experiencia.
- **Museo de tus obras** (tecla O): mira hacia una construcción, abre la ventana, ponle nombre y elige lo grande que es. *Ver* o *Recorrerlas todas* te lleva con una cámara que da la vuelta a cada una.
  Espacio, la siguiente; Mayús, salir. Vuelves a donde estabas.

## Carreras y juegos de equipos

Los bloques están en la pestaña *Vida*, grupo *Pociones y juegos*.

- **Carreras:** pon varias **balizas** por donde quieras que pase, en orden. Clic derecho en una: vueltas y *Empezar*. Corren todos los que estén a menos de 40 bloques de la primera; una columna de luz
  marca la siguiente. A pie, a caballo, en globo... Se guardan las mejores marcas, hasta que cambies el recorrido.
- **Captura la bandera** (2 jugadores o más): pon el **estandarte rojo** y el **azul**, cada uno en su base. Toca el del rival y vuelve al tuyo; si un rival te toca, lo pierdes. Gana quien llegue a 3.
- **Batalla de castillos** (2 o más): con los mismos estandartes, gana quien derribe el del otro, con catapultas, cañones o como sea. Al acabar vuelven a su sitio.

## Multijugador en casa

Varias personas pueden jugar a la vez en el mismo mundo desde distintos PC **conectados a la misma
WiFi o red de casa**.

**El anfitrión** (el PC que tiene el mundo):

1. Abre el juego como siempre (`Juancraft.exe`, `Juancraft.vbs` o `jugar.bat`) y carga el mundo.
2. Menú de pausa → **Multijugador**. Escribe tu nombre y elige qué pueden hacer los invitados:
   - **Construir y romper bloques** (si lo quitas, solo pueden mirar y pasear).
   - **Usar las herramientas de construcción** (G: rellenar, vaciar, pegar...).
   - **Usar TNT, fuego y lava**.
3. Pulsa **Abrir la partida a la red**. Aparece una dirección como `http://192.168.1.140:8090`:
   díselas a los demás. La primera vez, Windows puede preguntar si deja usar la red: acepta en
   *redes privadas*.

**Los invitados** abren esa dirección en Chrome o Edge (no hace falta instalar nada), escriben su
nombre y aparecen en el mundo. Si el anfitrión aún no ha abierto la partida, la pantalla espera.

**Cómo funciona:**

- Todos ven a los demás jugadores (con su nombre encima) y lo que construyen, al momento.
- El PC del anfitrión es el que manda: simula el agua, la lava, el fuego, los animales, la hora y el
  clima, y es el **único que guarda** la partida (con *Guardar mundo* o el autoguardado). Lo que
  construyen los invitados queda en el mundo del anfitrión y se guarda con él.
- **Los invitados no pueden ver, guardar, cargar ni borrar las partidas del anfitrión**: desde la red
  solo se puede jugar. Como mucho, un invitado puede guardarse una copia en su navegador.
- Los permisos los comprueba el programa del anfitrión: aunque alguien manipule su navegador, lo que
  no esté permitido no llega al mundo.
- Antes de abrir la partida se guarda una **copia del mundo** en `saves\antes-de-red\`. Si alguien
  lo estropea, copia ese archivo a `saves\` (cambiándole el nombre) y cárgalo.
- En la ventana **Multijugador** el anfitrión ve quién está jugando y puede **expulsar** a alguien
  (ya no puede volver a entrar en esa partida) o **cerrar la partida**. Cargar otro mundo o cerrar
  el juego también la cierra.
- Los carteles, las puertas, la energía, los ascensores y las herramientas de construcción también se
  comparten. Las opciones de cada jugador (distancia de visión, sonido...) son suyas.

## 3. Partidas guardadas y copias de seguridad

Desde el menú de pausa (Esc):

- **Guardar mundo**: pide un nombre. Si escribes el de otra partida que ya existe, pregunta antes de sobrescribirla.
- **Cargar mundo**: lista de partidas con fecha, semilla y tamaño. Botones *Cargar*, *Exportar* (descarga un `.mcrf`), *Borrar* e *Importar archivo…*.
- **Nuevo mundo**: pide nombre y semilla (opcional). La misma semilla con las mismas opciones genera
  siempre el mismo mundo. Además se puede elegir, sin tocar `config.js`:
  - **Bioma:** variado o uno solo.
  - **Tamaño:** pequeño (256 × 256, alto 64), normal (256 × 256, alto 128), grande (512 × 512, alto 128),
    enorme (512 × 512, alto 256), como en `config.js`, o personalizado: ancho, fondo, alto y nivel del mar.
  - **Tipo de terreno:** normal, llano (casi sin desniveles, ideal para construir), montañoso o islas
    (mucho mar con islas).
  - **Árboles** (ninguno, pocos, normal, muchos), **cuevas** y **pueblos** (sí o no).

  Estas opciones valen solo para ese mundo; `config.js` da los valores que aparecen propuestos.

Además:

- Al abrir el juego se carga la última partida guardada.
- El autoguardado escribe cada 3 minutos en la partida actual (se cambia en la configuración).

### Archivos en `saves\`

| Archivo | Qué es |
|---|---|
| `nombre.mcrf` | La partida, en un solo archivo comprimido (unos 150-300 KB con el tamaño por defecto). |
| `nombre.bak` | La versión anterior de esa partida, de antes del último guardado. |
| `opciones.json` | Las opciones de la ventana *Opciones* (si juegas con el servidor o el `.exe`). |
| `antiguas\` | Copias intactas de partidas del formato antiguo, hechas la primera vez que se guardaron con el formato nuevo. |
| `construcciones\` | Las construcciones guardadas con la tecla **I** (`.mcrb`, con su `.bak` al sustituirlas). |
| `papelera\` | Las partidas y construcciones borradas desde el juego, con la fecha en el nombre. |

**Formato de las partidas:** desde la versión con más de 256 tipos de bloque, cada bloque ocupa
2 bytes en el archivo. Las partidas antiguas (1 byte por bloque) se abren y se convierten solas al
cargarlas; al guardarlas por primera vez se deja una copia del original en `antiguas\`. Una partida
guardada con el formato nuevo no se puede abrir con versiones antiguas del juego.


**Hacer backup:** copia la carpeta `saves\` entera a otro sitio.

**Restaurar:**
- Copia el `.mcrf` a `saves\` y aparecerá en *Cargar mundo*.
- Para recuperar la versión anterior de una partida, renombra su `.bak` a `.mcrf`.
- Para recuperar una borrada, sácala de `papelera\` y quita la fecha del nombre.

Haz estos cambios de archivos con el juego cerrado.

### Guardar las partidas en otra carpeta (por ejemplo, OneDrive)

Abre `jugar.bat` con el Bloc de notas o Notepad++, quita el `rem` del principio de esta línea y pon tu ruta:

```bat
set SAVES_DIR=C:\Users\%USERNAME%\OneDrive\JuanCraft\saves
```

Si arrancas con `Juancraft.vbs`, haz lo mismo en ese archivo: quita la comilla `'` del principio de la
línea `SAVES_DIR` y cambia la ruta.

La carpeta se crea sola. Así las partidas quedan sincronizadas en la nube automáticamente.

---

## 4. Cómo cambiar la configuración

> Muchas opciones (visión, ratón, volúmenes, gráficos, animales, autoguardado, minimapa) se cambian
> también desde **Opciones** en el juego. Lo que elijas ahí tiene preferencia sobre `config.js`;
> el botón *Valores de config.js* lo deshace.

Todos los parámetros están en **`js\config.js`**:

1. Cierra el juego o déjalo abierto, da igual.
2. Abre `js\config.js` con un editor de texto (Notepad++, VS Code o el Bloc de notas).
3. Cambia el número que quieras. Deja las comas, los dos puntos y las llaves como están.
4. Guarda el archivo y recarga el juego en el navegador (**F5**).

Ejemplo, para que el personaje corra el doble:

```js
walkSpeed: 8.6,        // Velocidad andando (bloques por segundo).
```

> **Importante:** los parámetros de `world` (tamaño) y `terrain` (forma del terreno) solo se aplican
> a los **mundos nuevos**. Las partidas guardadas conservan su tamaño. Después de cambiarlos usa
> *Nuevo mundo*. El resto de parámetros se aplica también a las partidas existentes.

Si pones un valor fuera de rango (por ejemplo, una altura de 5000), el juego lo corrige al límite
permitido y lo avisa en la consola del navegador (F12 → Consola).

Si después de editar el juego se queda en negro, seguramente falta una coma o sobra un carácter.
Ve a la [sección 8](#8-solución-de-problemas).

---

## 5. Todos los parámetros

### 5.1 Mundo — `world` (solo mundos nuevos)

| Parámetro | Por defecto | Rango | Qué hace |
|---|---|---|---|
| `width` | 256 | 16 – 1024 | Ancho del mundo en bloques (eje X, este-oeste). |
| `depth` | 256 | 16 – 1024 | Fondo del mundo en bloques (eje Z, norte-sur). |
| `height` | 64 | 16 – 256 | **Altura máxima de construcción.** Se puede construir desde la capa 0 hasta la `height - 1`. Las nubes se colocan 8 bloques por encima. |
| `waterLevel` | 32 | 1 – `height - 4` | **Nivel del mar.** Fuera del mapa hay océano a esta altura. Es también la **profundidad máxima** aproximada: desde el nivel del mar hasta el lecho de roca (capa 0) hay `waterLevel` bloques. |

Cómo se reparten las capas con los valores por defecto:

```
capa 63  ┐  techo de construcción (height - 1)
  ...    │  cielo: 32 bloques para construir por encima del mar
capa 32  ┤  nivel del mar (waterLevel); el suelo suele estar entre 20 y 55
  ...    │  subsuelo: piedra, cuevas, minerales
capa 8   ┤  por debajo, las cuevas tienen lava (lavaLevel)
capa 0   ┘  lecho de roca (indestructible salvo que lo permitas)
```

Para **construir más alto**, sube `height`. Para tener **más profundidad bajo tierra**, sube
`waterLevel` y también `height`, para no quitarle espacio al cielo.

### 5.2 Terreno — `terrain` (solo mundos nuevos)

| Parámetro | Por defecto | Qué hace |
|---|---|---|
| `baseOffset` | 0 | Sube (positivo) o baja (negativo) todo el terreno respecto al mar. Con +10 hay más tierra y menos agua; con -10, más lagos y mares. |
| `hills` | 26 | Altura de las colinas grandes. 0 = sin colinas. |
| `detail` | 6 | Rugosidad pequeña del suelo. 0 = suelo suave. |
| `mountains` | 85 | Altura de las montañas. 0 = sin montañas. Nunca pasan de `height - 10`. |
| `sites` | true | Ruinas, campamentos, criptas y templos en los mundos nuevos. |
| `caves` | true | `true` genera cuevas; `false`, no. |
| `caveSize` | 1.0 | Grosor de las cuevas: 0.5 estrechas, 2 enormes (0 a 4). |
| `lavaLevel` | 8 | Las cuevas por debajo de esta capa se llenan de lava. 0 = sin lava. |
| `trees` | 1.0 | Multiplicador de árboles. 0 = ninguno, 2 = el doble. |
| `flowers` | 1.0 | Multiplicador de flores y plantas (hierba alta, helechos, cactus...). |
| `villages` | true | Generar pueblos. |
| `ores` | 1.0 | Multiplicador de minerales (carbón, hierro, oro). |

### 5.3 Personaje — `player`

| Parámetro | Por defecto | Rango | Qué hace |
|---|---|---|---|
| `walkSpeed` | 4.3 | 0.1 – 100 | **Velocidad andando**, en bloques por segundo. |
| `sprintSpeed` | 7.5 | 0.1 – 100 | Velocidad corriendo (doble W o Q), en bloques por segundo. |
| `flySpeed` | 10 | 0.1 – 200 | Velocidad volando, en bloques por segundo. |
| `flySprintSpeed` | 20 | 0.1 – 400 | Velocidad volando rápido (correr mientras vuelas), en bloques por segundo. |
| `swimSpeedFactor` | 0.5 | 0.05 – 2 | Multiplicador de velocidad en el agua (en lava se aplica un 30 % menos). |
| `sneakSpeedFactor` | 0.3 | 0.05 – 1 | Multiplicador de velocidad agachado (Mayús). |
| `sprintFovBoost` | 8 | Grados que se abre la vista al correr. 0 = sin efecto. |
| `jumpHeight` | 1.15 | 0 – 20 | Altura del salto en bloques. Por debajo de 1 no se puede subir a un bloque. |
| `stepHeight` | 0.6 | 0 – 1.5 | Altura que se sube andando sin saltar (escaleras). 0 = hay que saltar cada escalón. Con más de 1 se suben bloques enteros andando. |
| `gravity` | 32 | 1 – 200 | Gravedad. Con menos valor, saltos y caídas más lentos (8 ≈ la Luna). |
| `maxFallSpeed` | 78 | 1 – 500 | Velocidad máxima de caída, en bloques por segundo. |
| `height` | 1.8 | 0.5 – 3 | Altura del personaje en bloques. Con más de 2 no cabe por huecos de 2 bloques. |
| `eyeHeight` | 1.62 | — | Altura de la cámara. Debe ser menor que `height`. |
| `width` | 0.6 | 0.2 – 0.95 | Anchura del personaje. Debe ser menor que 1 para pasar por pasillos de un bloque. |
| `allowFlying` | true | — | `false` desactiva el vuelo. |
| `fov` | 70 | 30 – 120 | Campo de visión en grados. Más = vista más amplia. |
| `mouseSensitivity` | 1.0 | 0.05 – 10 | Sensibilidad del ratón (2 = el doble de rápida). |
| `invertMouseY` | false | — | `true` invierte el eje vertical del ratón. |

### 5.4 Construir y destruir — `building`

| Parámetro | Por defecto | Rango | Qué hace |
|---|---|---|---|
| `reach` | 5 | 1 – 64 | **Alcance**: distancia máxima, en bloques desde los ojos, para romper y colocar. |
| `firstRepeatDelay` | 0.3 | 0.02 – 5 | Segundos con el botón pulsado antes de empezar a repetir. |
| `repeatDelay` | 0.22 | 0.02 – 5 | Segundos entre repeticiones con el botón pulsado. 0.05 = romper o colocar muy rápido. También en *Opciones → Pausa entre golpes*. |
| `bedrockBreakable` | false | — | `true` permite romper el lecho de roca. Debajo de la capa 0 hay un suelo invisible, así que no te puedes caer del mundo. |
| `toolMaxBlocks` | 2000000 | 1 – 50 millones | Máximo de bloques por operación de las herramientas (rellenar, vaciar, pegar…). |
| `paintSameMaterial` | `'chapados'` | `'chapados'`, `'siempre'` o `'nunca'` | Al pintar toda la superficie (agachado o Ctrl), si se queda en el mismo material. También en *Opciones → Construir*. |
| `paintPreview` | true | — | Con Mayús o Ctrl y una pintura en la mano, resalta lo que se va a pintar. También en *Opciones → Construir*. |
| `undoSteps` | 30 | 0 – 100 | Operaciones de herramientas que se pueden deshacer con U. 0 = sin deshacer (ahorra memoria). |

### 5.5 Comportamiento de los bloques — `physics`

| Parámetro | Por defecto | Qué hace |
|---|---|---|
| `liquidMode` | `'moderno'` | Modo de agua y lava de los **mundos nuevos**: `'moderno'` (alcance limitado), `'clasico'` (sin límite) o `'quieto'` (no se mueven). En cada partida se cambia con J o desde el menú. |
| `waterSpread` | 7 | Bloques que avanza el agua desde su origen en modo moderno (1 – 7). |
| `lavaSpread` | 3 | Bloques que avanza la lava desde su origen en modo moderno (1 – 3). |
| `waterDelay` | 0.2 | Segundos que tarda el agua en avanzar un bloque. |
| `lavaDelay` | 0.9 | Segundos que tarda la lava en avanzar un bloque. |
| `sandFalls` | true | La arena y la grava caen si no tienen nada debajo. |
| `grassGrows` | true | La tierra al sol se convierte en hierba y la hierba tapada vuelve a ser tierra. |
| `saplingsGrow` | true | Los brotes plantados al sol se convierten en árboles (ver *Brotes de cada árbol*). |
| `pondsFreeze` | true | En invierno, los estanques se hielan y se puede andar por encima (ver *Estaciones del año*). |
| `treeInstant` | false | Crecimiento instantáneo: el brote se hace árbol nada más plantarlo (si cabe y le da el cielo). Manda sobre `treeGrowth`: en *Opciones*, mientras está marcado, el deslizador de rapidez está desactivado. |
| `cropGrowth` | 1 | Rapidez de crecimiento de los cultivos, de 1 (normal, unos 15 min con agua) a 10. También en *Opciones → Reglas del mundo*. |
| `treeGrowth` | 1 | Rapidez de crecimiento de los brotes, de 1 (normal, unos 27 min de media) a 10 (diez veces más rápido). También en *Opciones → Reglas del mundo*. |
| `plantsGrow` | true | El cactus y la caña de azúcar crecen hasta 3 bloques. |
| `copperOxidizes` | true | El cobre se va oxidando con el tiempo. |
| `fireSpreads` | true | El fuego se propaga y se apaga solo. Con `false` es decorativo: ni se extiende ni se apaga. |
| `fireBurnsBlocks` | true | El fuego destruye lo que quema. Con `false` se propaga sin romper nada. |
| `tntExplodes` | true | La TNT se puede encender y explota. |
| `tntPower` | 4 | Radio de la explosión en bloques (1 a 50). |
| `collapseMode` | `'no'` | **Derrumbes realistas:** lo que se queda colgando en el aire al destruir algo se cae. `'no'`, `'asedio'` (solo armas, explosiones y fuego) o `'todo'` (también a mano). En el juego se cambia con K o desde Opciones. |

### 5.6 Día y noche — `time`

| Parámetro | Por defecto | Qué hace |
|---|---|---|
| `mode` | `'ciclo'` | Modo de los **mundos nuevos**: `'ciclo'`, `'dia'` o `'noche'`. En cada partida se cambia con N o desde el menú. |
| `dayLengthMinutes` | 20 | Minutos reales que dura un día completo en modo ciclo (0,5 – 1440). |
| `nightBrightness` | 0.16 | Luz del cielo por la noche: 0 = oscuridad total (solo se ve lo iluminado), 1 = como de día. |

### 5.6b Clima — `weather`

| Parámetro | Por defecto | Qué hace |
|---|---|---|
| `mode` | `'variable'` | Modo de los **mundos nuevos**: `'variable'`, `'despejado'` o `'lluvia'`. En cada partida se cambia con Y o desde el menú. |
| `avgClearMinutes` | 10 | En modo variable, minutos de media sin lluvia. |
| `avgRainMinutes` | 3 | En modo variable, minutos de media de lluvia. |
| `lightningHits` | false | Los rayos prenden árboles, y las puntas de remate hacen de pararrayos. |

### 5.6c Sonido — `audio`

| Parámetro | Por defecto | Qué hace |
|---|---|---|
| `soundVolume` | 0.8 | Volumen de los efectos (0 a 1). |
| `musicVolume` | 0.35 | Volumen de la música (0 a 1). |
| `echo` | true | Eco de los efectos en cuevas y salas grandes. |
| `natureSounds` | true | Pájaros de día y grillos, ranas y búhos de noche, según el bioma. Suenan con el volumen del ambiente (`ambientVolume`). |

### 5.6d Gráficos — `graphics`

| Parámetro | Por defecto | Qué hace |
|---|---|---|
| `smoothLighting` | true | Iluminación suave (esquinas sombreadas). `false` = aspecto clásico y algo más rápido. |
| `animatedTextures` | true | Agua, lava y fuego animados. |
| `particles` | true | Partículas (humo, llamas, trocitos...). Desactívalo si el equipo va justo. |
| `maxParticles` | 6000 | Máximo de partículas a la vez (los fuegos artificiales usan muchas). |
| `mirrorReflections` | true | El cristal espejo refleja el entorno. Con `false` solo brilla (más rápido). |
| `mirrorResolution` | 128 | Nitidez del reflejo: 64, 128 o 256 (más nítido = más lento). |
| `fireflies` | true | Luciérnagas de noche en pantanos, bosques, llanuras, jungla y cerezales. |
| `fallingLeaves` | true | Hojas que caen de los árboles (pétalos en el cerezal), más con viento y tormenta. Necesita `particles`. |
| `winterDetails` | true | Huellas en la nieve y vaho al respirar con frío. |
| `autoResolution` | `'no'` | Resolución automática: `'no'`, `'nitida'` (baja poco) o `'fluida'` (baja lo que haga falta). |
| `rainbow` | true | Arcoíris al acabar de llover, si el sol está fuera. |
| `shootingStars` | true | Estrellas fugaces en las noches despejadas. |
| `aurora` | true | Auroras boreales en las noches despejadas de invierno. |

### 5.6f Modo survival — `survival`

| Parámetro | Por defecto | Qué hace |
|---|---|---|
| `difficulty` | `'normal'` | `'tranquila'`, `'normal'` o `'dificil'` (*Opciones → Survival*). Solo cuenta en los mundos en survival. |
| `guide` | `true` | La guía *Qué hago ahora* del inventario. |
| `monsters` | `true` | Monstruos de noche y en las cuevas. En una partida compartida, lo que diga el anfitrión. |

### 5.6e Vida: animales y aldeanos — `mobs`

| Parámetro | Valor | Qué hace |
|---|---|---|
| `enabled` | true | Mostrar y mover los animales. |
| `density` | 1.0 | Cantidad de animales en los mundos nuevos (0 = ninguno, 2 = el doble). |

### 5.6f Vista — `view`

| Parámetro | Por defecto | Qué hace |
|---|---|---|
| `thirdDistance` | 4 | Distancia de la cámara al personaje en tercera persona (C o F5), en bloques. También con Alt + rueda. |
| `zoomFactor` | 4 | Cuánto acerca el zoom (mantener Z). |
| `aimMaxDist` | 0 | Hasta dónde mide la mira la distancia a lo que apuntas (el rótulo del zoom y el F3), en bloques. Con `0`, hasta donde se ve: el final de la niebla: con el horizonte lejano, 1024 bloques en distancia Lejana, 512 en Normal y 320 en Corta o Mínima; sin él, la distancia de visión (256, 128, 64 o 32). Un número la fija a mano (hasta 2048). |
| `zoomRange` | true | Con el zoom, sacar debajo de la mira la distancia y el nombre de lo apuntado. Con `false` el zoom no pone nada (el F3 lo sigue diciendo). |

### 5.7 Partida — `game`

| Parámetro | Por defecto | Qué hace |
|---|---|---|
| `autosaveMinutes` | 3 | Minutos entre autoguardados. 0 = desactivado (tendrás que guardar a mano). |
| `renderDistance` | `'Normal'` | Distancia de visión inicial: `'Total'` (todo el mundo con los bloques de verdad: pesa, y en mundos grandes, mucho), `'Lejana'` (256), `'Normal'` (128), `'Corta'` (64) o `'Mínima'` (32). Durante el juego se cambia con F. |
| `loadLastSave` | true | Al abrir, cargar la última partida. Con `false` se crea un mundo nuevo cada vez. |
| `compass` | true | Mini brújula en la esquina superior derecha (F9). |
| `minimap` | false | Minimapa en la esquina superior derecha. |

### 5.8 Servidor (en `jugar.bat`)

| Variable | Por defecto | Qué hace |
|---|---|---|
| `SAVES_DIR` | `saves\` del juego | Carpeta donde se guardan las partidas. |
| `PORT` | 8080 | Puerto del servidor. Cámbialo si otro programa usa el 8080. |

---

## 6. Recetas: cambios habituales

**Construir mucho más alto (128 de altura):**
```js
height: 128,
```
Después, *Nuevo mundo*.

**Más profundidad bajo tierra** (80 capas de subsuelo y 48 de cielo):
```js
height: 128,
waterLevel: 80,
```

**Mundo el doble de grande** (más lento de generar, ver la sección 7):
```js
width: 512,
depth: 512,
```

**Mundo plano para construir** (sin colinas, árboles ni cuevas):
```js
hills: 0, detail: 0, mountains: 0, baseOffset: 2,
caves: false, trees: 0, flowers: 0,
```

**Personaje rápido con mucho alcance:**
```js
walkSpeed: 9,
sprintSpeed: 14,
flySpeed: 25,
flySprintSpeed: 50,
reach: 12,
repeatDelay: 0.08,
```

**Gravedad lunar:**
```js
jumpHeight: 4,
gravity: 8,
```

**Modo supervivencia "a la antigua"** (sin volar y con poco alcance):
```js
allowFlying: false,
reach: 4,
```

**Que el agua no inunde lo que construyes:**
```js
liquidMode: 'quieto',
```

**Mundo alto y profundo al estilo de Minecraft 1.18** (mucho subsuelo, montañas altas):
```js
height: 256,
waterLevel: 64,
```

**Fuego solo decorativo y sin explosiones:**
```js
fireSpreads: false,
tntExplodes: false,
```

**Equipo modesto (más rápido):**
```js
smoothLighting: false,
particles: false,
```

---

## 7. Rendimiento y límites

El tiempo de creación de un mundo, la memoria y el tamaño de la partida crecen con el número de
bloques (`width × depth × height`). Al cargar, solo se construye lo que tienes a la vista; el resto
del mundo **no se construye hasta que te acercas**: solo se prepara lo que entra en la distancia de
visión, así que el juego no va más lento después de cargar (F3 muestra los "chunks pendientes", que
son los que aún están lejos). Valores aproximados en un PC normal:

| Tamaño | Bloques | Crear el mundo | Partida guardada |
|---|---|---|---|
| 256 × 256 × 64 (por defecto) | 4,2 millones | 3-5 s | ~0,2 MB |
| 256 × 256 × 128 | 8,4 millones | 6-10 s | ~0,4 MB |
| 512 × 512 × 64 | 16,8 millones | 15-25 s | ~0,8 MB |
| 512 × 512 × 128 | 33,5 millones | 30-60 s | ~1,5 MB |
| 1024 × 1024 × 128 | 134 millones | varios minutos | ~6 MB |

- Más allá de 512 × 512 × 128 el juego puede ir lento o quedarse sin memoria en algunos equipos.
- Si va a tirones, baja la distancia de visión con la tecla **F**.

### Registro de tirones (`saves\tirones.txt`)

El juego apunta **solo** cada fotograma que tarda más de 33 ms (menos de 30 por segundo) (lo que se nota como un tirón), sin que tengas que hacer
nada: juega normal y luego mira `saves\tirones.txt` (o pásaselo a quien te ayude). Trae:

- **Con qué se midió:** tarjeta gráfica, pantalla, procesadores, distancia de visión y opciones de gráficos.
- **Resumen:** cuántos tirones, de qué tipo y el peor.
- **Cada tirón en una línea:** hora, cuánto tardó, la **causa** (lo que más tardó: *trozos*, construir el mundo;
  *dibujo*, la tarjeta gráfica; *lógica*, la simulación; *red*; *espera*, el navegador u otro programa; o *limpieza de
  memoria*), si estabas en un menú o ventana (cuál), los tiempos de cada parte, los trozos pendientes, triángulos, memoria
  y dónde estabas. Si en el segundo de antes se marcaron trozos del mundo para rehacer, cuántos y por qué (agua o lava
  que corre, otros bloques, luz, herramientas de construcción).
- **Cada minuto:** fotogramas por segundo de media, el peor segundo, cuántos tirones y cuánto rato se jugó sin menús.
  Al final del fichero se explica cada causa.

Se escribe como mucho cada 30 segundos y al cerrar el juego; el de la vez anterior queda en `tirones-anterior.txt`.
No cuentan los momentos con la ventana en segundo plano ni los primeros segundos tras cargar. Casi no gasta: una
comparación por fotograma. Con **F3**, abajo, se ve cuántos van y el último. Sin servidor (abriendo `index.html`), se
guarda en el navegador en vez de en la carpeta.

Los trozos del mundo que hay que rehacer se rehacen en el acto solo cerca de ti (24 bloques); los más lejanos se
mandan a los hilos de mallas, para que no se coman el fotograma del juego.

---

## 8. Solución de problemas

| Problema | Solución |
|---|---|
| Cambié la configuración y no noto nada | Recarga con F5 (o Ctrl+F5). Si es un parámetro de `world` o `terrain`, crea un *Nuevo mundo*. |
| La pantalla se queda en negro o en "Cargando…" tras editar `config.js` | Hay un error de escritura en `config.js`. Pulsa F12 → Consola: verás la línea del error. Suele faltar una coma al final de una línea o sobrar un carácter. |
| Un valor no hace lo que esperaba | Puede estar fuera de rango y haberse corregido solo: mira la consola (F12) y busca un aviso `config:`. |
| `jugar.bat` dice que no encuentra `node` | Instala Node.js desde https://nodejs.org y vuelve a intentarlo. |
| `jugar.bat` dice que el puerto está en uso | Ya hay otro servidor abierto (¿otra ventana negra?) o el puerto lo usa otro programa. Ciérralo o cambia `PORT` en `jugar.bat`. |
| Abriendo `index.html` no veo mis partidas de `saves\` | Es normal: sin servidor, el juego guarda en el navegador. Usa `jugar.bat`. |
| El ratón no responde | Haz clic en *Jugar*. Tras pulsar Esc, el navegador tarda un segundo en dejar volver a capturar el ratón. |

---

## 9. Para ir más allá: dónde está cada cosa en el código

Para cambios que no están en `config.js`:

| Quiero cambiar… | Archivo |
|---|---|
| Bloques disponibles, nombres, si son sólidos o transparentes | `js\blocks.js` |
| Escaleras: materiales disponibles y su forma | `js\blocks.js`, `STAIR_GROUPS` y `stairShapeBoxes()` |
| Losas: materiales disponibles | `js\blocks.js`, `SLAB_MATERIALS` |
| Forma de vallas, muros y paneles | `js\blocks.js`, `connectedShape()` |
| Luz que da cada bloque | `js\blocks.js`, propiedad `light` (0 – 15) |
| Pestañas y orden del menú de bloques (B) | `js\blocks.js`, lista `INVENTORY_TABS` |
| Colores del cielo (día, noche, atardecer) | `js\game.js`, `C_DAY`, `C_NIGHT`, `C_SUNSET` |
| Comportamiento del agua y la lava | `js\game.js`, `liquidTickModern()` y `liquidTickClassic()` |
| Herramientas de construcción y sus teclas | `js\game.js`, `buildKey()` |
| Bloques iniciales de la barra | `js\game.js`, `DEFAULT_HOTBAR` |
| Dibujo de las texturas | `js\textures.js` |
| Forma del terreno, árboles, cuevas y minerales | `js\world.js`, función `generate()` |
| Distancias de visión disponibles | `js\game.js`, `RENDER_DISTANCES` |
| Teclas | La lista, con su nombre y la de siempre: `js\keys.js`, `KEY_ACTIONS`; lo que hace cada una: `js\game.js`, `bindEvents()` y `buildKey()` |
| Resolución automática | `js\autores.js`, constantes `AUTO_RES` |
| Física del personaje | `js\player.js` |
| Bloques nuevos (maderas, piedras, plantas, adornos, chimeneas…) y sus texturas | `js\blocks-modern.js` (añadir siempre **al final**) |
| Biomas, árboles, cuevas y pueblos | `js\worldgen.js` |
| Lluvia y nieve | `js\weather.js` |
| Hielo de los estanques, huellas y vaho | `js\winter.js`, constantes `WINTER` |
| Sonidos y música | `js\audio.js` |
| Partículas | `js\particles.js` |
| Fuego, TNT, lámparas, camas y carteles | `js\game.js` (`fireTick`, `explode`, `powered`, `sleep`, `editSign`) |
| Derrumbes realistas (qué se considera apoyado, velocidad de caída, escombro) | `js\collapse.js`, constantes `COLLAPSE` |
| Luciérnagas, sonidos de la naturaleza, hojas que caen y arcoíris (cuántos hay en cada bioma) | `js\nature.js`, tabla `NATURE_BIOMES`; los cantos, `Sound.nature` en `js\audio.js` |
| Servidor y carpeta de partidas | `server.js` |

> **Importante si añades bloques:** los números de bloque se reparten por orden en
> `blocks-modern.js`. Añade los nuevos siempre al final del archivo; si cambias el orden de los
> existentes, las partidas guardadas mostrarán bloques equivocados.

Antes de tocar el código, haz una copia de la carpeta del juego. No se toca nada de `saves\`.

## Novedades de la versión 9

### Editor de elementos (menú de pausa)
Un taller 3D de 32 x 32 x 32 para montar piezas que luego reutilizas (una ventana, una torre, una fuente...).

- **Clic**: usa la herramienta (Poner, Quitar, Cuentagotas, Pintar). **Botón derecho**: girar la vista. **Rueda**: acercar. **Botón central**: mover la vista.
- **R** gira la pieza a la que apuntas. **Ctrl+Z / Ctrl+Y** deshacen y rehacen.
- **Traer lo copiado** carga lo último que copiaste en el mundo con las herramientas de construcción.
- Pon nombre y categoría y pulsa **Guardar elemento**: queda con su foto en *Mis elementos*. El **campo de categoría**
  despliega las que ya tienes (con cuántos elementos tiene cada una; el botón **▾** las enseña todas): clic en una para
  elegirla, o escribe una nueva. Debajo avisa si es una que ya existe o una nueva, que se crea al guardar. Si escribes
  una que existe con otras mayúsculas o tildes (*ventanas* y *Ventanas*), se guarda en la que existe.
- **Usar** te devuelve al mundo con la pieza como plantilla: clic derecho para colocarla, O para girarla, Retroceso para salir. También aparecen en la lista de construcciones (I).

### Editor de bloques (menú de pausa)
Pinta un bloque nuevo de 16 x 16 píxeles: todas las caras iguales, arriba/lados/abajo o cada cara distinta. Puedes partir de un bloque que ya exista, elegir sonido, luz, y crear a la vez sus escaleras, losa y muro. Los píxeles borrados o con opacidad baja hacen el bloque transparente. La **categoría** se elige igual que en el editor de elementos: con las que ya hay a la vista y el aviso de si es nueva. Con **Tipo** puedes hacer también pinturas, suelos y capas de desgaste (ver *Pinturas, papel pintado y suelos*); en una capa, lo borrado del dibujo se ve transparente.

Se guardan en `saves/bloques.json`. Tras guardar hay que **recargar el juego** (te lo ofrece) y salen en la pestaña **Mis bloques**. Los invitados en red los reciben del anfitrión. Si borras un bloque que está puesto en un mundo, se ve como un cubo a cuadros y la partida no se estropea.

### Personaje y tercera persona
- **Personaje** (menú de pausa): sigue el modelo de Minecraft, con una skin pintada de 64x64. Eliges complexión (esbelta o ancha), piel, pelo, barba, ropa, sombrero y capa. Es el muñeco que ves en tercera persona y el que ven los demás en red.
- **C** o **F5**: primera persona, tercera por detrás, tercera de frente. En modo construcción la C sigue copiando; ahí usa F5.
- **Alt + rueda** o *Opciones > Vista*: distancia de la cámara. La cámara no atraviesa paredes.
- Cómo se mueve el muñeco (versión 12): ver *Personaje en tercera persona: movimientos y lo que llevas en la mano*.
- **Chapados** (*Pinturas → Chapados*): la piedra y el ladrillo de cada material (sillería, sillería gótica, piedra de
  catedral, toba, mármol, ladrillo romano...) como pintura, con la misma textura que el bloque. Sirven para vestir
  cualquier cara, o la piedra de un mirador o una cúpula, y que quede igual que el material de al lado. Se quitan con la
  rasqueta. Agachado (o con Ctrl), se chapa toda la superficie seguida, pero solo del mismo material: no pasa al de al lado
  (se cambia en *Opciones → Construir → Pintar toda la superficie*).
- **Motivos grandes de otro tamaño:** con el mismo motivo en la mano, clic en uno ya puesto: cambia de tamaño (de 1 x 1
  a 6 x 6, y vuelta a empezar), en el mismo sitio. El tamaño elegido se queda para los siguientes de ese motivo (también
  agachado, rellenando una pared).
- **Cuadros del museo** (*Adornos → Cuadros*): 16 dibujos de 1 bloque y 8 de 2 x 2 (faro, molinos, puerto, trigal, lago
  con luna, pueblo nevado, bosque en otoño, pirámides, cerezo, abstractos, bodegón, dama con sombrero, canal, puente,
  volcán...). Clic derecho cambia el dibujo.
- **Cómo se usa cada pieza:** en el menú, clic derecho en una pieza: sale una tarjeta con dónde está y cómo se
  usa (se va al pasar a otra pieza, o con otro clic derecho). Con una pieza en la mano, **F6** abre esa misma ayuda (F6 o Esc la cierran; si cambias de pieza, cambia con ella).
  Y al cambiar de pieza sale una línea corta encima de la barra (se quita en *Opciones*: «Al cambiar de pieza, cómo se usa»).
- **Esculturas** (*Adornos › Esculturas*). De interior: busto clásico, jarrón alto de porcelana, figura sedente,
  cabeza de caballo de bronce y escultura abstracta en espiral. De calle: estatua sobre pedestal (3 de alto), estatua
  ecuestre (2 x 2, 3 de alto), obelisco, columna con figura (4 de alto) y león tumbado (2 de largo). De jardín: cupido,
  ninfa con cántaro, enanito, garza de bronce, bola armilar y figura de seto recortada. Al ponerla mira hacia ti; con otra igual en la mano, clic en ella la gira
  un cuarto de vuelta. Al romper una pieza se quita entera. Se pintan **por partes**, como los miradores: cada material
  (la figura, el pedestal; en el enanito, la ropa, el gorro, la barba y la cara) aparte, la parte donde haces clic;
  agachado (o Ctrl), en toda la escultura.
- **Explosivos** (*Armas → Explosivos*, con la TNT). Clic derecho: se enciende la mecha (chispas y humo) y estalla al
  acabarla; el fuego, otra explosión, un cañonazo o el detonador también los encienden. Respetan *La TNT explota* y los
  permisos del anfitrión.
  - *Barril de pólvora*: deprisa (2 s), radio 3,5, y deja fuego alrededor.
  - *Cartuchos de dinamita*: la más fuerte de mecha (radio 5), con 4 s para alejarse.
  - *Bomba de mecha*: la clásica, redonda y negra (radio 4).
  - *Bomba incendiaria*: rompe poco y prende fuego en 5 bloques alrededor.
  - *Mina*: a ras de suelo; estalla al pisarla (volando, no).
  - *Carga perforadora*: abre un pozo hacia abajo, hasta 14 de hondo.
  - *Carga de demolición regulable*: con otra en la mano, clic en ella cambia el radio (2, 3, 4, 5, 6, 8, 10, 12 o
    16 bloques) y se ve un momento hasta dónde llega. Mecha de 5 s.
  - *Súper TNT*: enorme y calibrable. Con otra en la mano, clic en ella cambia el radio (8, 12, 16, 24, 32, 48 o 64
    bloques) y se ve un momento hasta dónde llega. Mecha de 8 s con cuenta atrás; la explosión hace temblar la vista
    (todas las explosiones lo hacen un poco). Las de 48 y 64 pueden tardar un momento en romperlo todo.
  - *Petardo de fiesta*: fogonazo de colores y ruido, sin romper nada.
  - *Carga de corte* (demolición controlada): se pega a un lado de un pilar o un muro y corta solo una rebanada de dos de
    alto; lo de encima, sin apoyo, se viene abajo (con *Derrumbes* activados). Con otra en la mano, clic en ella: el
    grueso que corta (radio 1, 2, 3 o 4). Con varias y el detonador, una demolición entera.
  - *Fuegos artificiales*: cohete (forma al azar), de palmera dorada, de anillo, crepitante, y la batería, que lanza tiros
    seguidos: con otra en la mano, clic en ella elige cuántos (12, 24, 48 o 96: de unos 6 segundos a unos 46). Clic
    derecho (o el detonador): sube con su estela y estalla en el cielo; se gasta. **Varios a la vez:** ponlos pegados (en
    fila o en montón) y enciende uno, y salen todos; o el detonador, todos los de 24 bloques. Los ven también los demás
    jugadores. De noche lucen más.
  - *Detonador*: clic derecho enciende todas las cargas y la TNT en 24 bloques, de la más cercana a la más lejana.
- **Ctrl + clic:** lo mismo que agachado y clic (pintar toda la superficie seguida, copiar el bloque sin su pintura,
  pintar toda la cúpula o el balcón...), también **volando**, donde Mayús sirve para bajar.
- **Z** (mantener): zoom. Debajo del punto de mira sale **a qué distancia está lo que apuntas** y
  qué es (un bloque o un animal), como un telémetro. Mide bastante más lejos que el alcance de la
  mano: hasta donde alcanza la vista (con el horizonte lejano y distancia Lejana, unos 1000 bloques), o hasta
  `view.aimMaxDist` bloques si le pones un número. Más allá del borde del mundo no hay nada que
  medir y sale *sin blanco*. Manejando una máquina de asedio no sale,
  porque allí la Z lleva la vista al punto de caída.
  Si molesta, se quita en *Opciones > Vista > Con el zoom, la distancia a lo que apuntas*
  (o `view.zoomRange: false`); el F3 lo sigue diciendo igual.

### Funciones al estilo OptiFine
OptiFine es un mod de Minecraft Java y no se puede instalar en JuanCraft; estas funciones están hechas dentro del juego:

- **Calidad de gráficos** (*Opciones > Gráficos*): Baja, Media, Alta, Ultra y Automática, o Personalizada. Con **F7** se cambia mientras juegas.
- **Resolución automática** (*Opciones > Gráficos > Bajar la resolución sola si no va fluido*; al principio, *No*): si la tarjeta gráfica no llega,
  baja un poco la resolución hasta que el juego va fino, y la vuelve a subir cuando sobra. Se elige si puede bajar
  solo hasta el 75 % (más nítido) o hasta el 45 % (más fluido). Nunca pasa de la que tengas puesta en *Resolución*. Si lo que va lento es el procesador, no la toca
  (no serviría de nada). El nivel **Automática** es Ultra con esto puesto, hasta el 45 %.
- **Resolución** ajustable, del 50 % al 150 %.
- **Cristal unido**: el cristal y los paneles se conectan sin líneas entre bloques iguales.
- **Zoom**: mantén **Z** (fuera del modo construcción).
- **Luz dinámica**: llevar una antorcha o algo que dé luz ilumina alrededor. Es una aproximación: atraviesa las paredes finas.
- **Más rendimiento**: el mundo se construye en hilos aparte y no se dibuja lo que es imposible de ver.

No hay sombras ni reflejos de agua tipo *shaders*, ni packs de texturas externos.

### Pincel mezclado (G, luego Tab > Configurar mezcla)
Elige varios bloques con su proporción. Con pincel, el clic derecho cambia los bloques de alrededor por la mezcla; sin pincel, cada bloque que pongas sale al azar. También se aplica a rellenar (L) y a las formas de Tab. Ctrl+Z deshace.

### Bloques nuevos
- **Portones en arco:** colócalos en un hueco del muro del mismo tamaño (4 de ancho y 4 de alto, o 2 y 3 el mediano). Las esquinas sobre el arco se rellenan solas con la textura del muro de encima o de al lado, y se quedan en su sitio al abrir.
- **Portones** de varios bloques (rectos, en arco, de hierro, de granero) y **puentes levadizos**: se colocan de una vez, se abren con clic derecho o con energía, y al romper una parte cae toda la hoja. Necesitan sitio libre para abrirse.
- **Más puertas**, **sillas, mesas y estantes** en todas las maderas, y la pestaña **Comida**: platos, alimentos, bebidas y cosas colgadas del techo o de una barra en la pared.
  Los platos, la comida y las bebidas **necesitan algo sólido debajo** (una mesa, una encimera, el
  suelo): no se pueden poner en el aire y, si les quitas la mesa, se caen con ella. Lo colgado sigue
  pidiendo techo o pared, como antes.

### Clima y hora
- **Clima** (tecla Y o menú de pausa): Variable, Despejado, Nublado, Niebla ligera, Niebla, Niebla densa, Lluvia y Tormenta. La niebla llega y se va poco a poco.
- **Hora** (tecla N o menú de pausa): Ciclo automático, Siempre de día, Siempre atardecer, Siempre de noche y Siempre amanecer.
- **Estación** (menú de pausa): Automática, Primavera, Verano, Otoño o Invierno. Ver *Estaciones del año*.

### Sauna e incienso (Muebles > Sauna e incienso)
- **Estufa de sauna:** pequeña, con poco alcance y menos vapor: llena una estancia de hasta unos 8 x 8 bloques. **Generador de vapor:** potente y de mucho alcance (unos 20 bloques); para espacios grandes.
- Los dos se encienden y apagan con clic derecho. Sueltan vapor que sube hasta el techo y llena la estancia de una bruma que solo está donde hay vapor: el paisaje de fuera se sigue viendo limpio. El vapor se difunde por el aire como un gas: no cruza paredes, paneles ni puertas cerradas, y por cualquier abertura pasa según su tamaño: un agujero de un bloque deja escapar un poco, una puerta más y un muro sin su hilada de arriba bastante. Lo mismo con las piezas huecas: cada una deja pasar según lo que tenga de hueco por ese lado. Una valla o unos barrotes dejan pasar bastante, unos setos algo, y una losa deja pasar por encima de ella, pero no a través. Tarda unos segundos en llenar la estancia y en irse al apagar, y en un salón grande o al aire libre queda muy diluido. Para llenar un espacio mayor, pon más estufas.
- También hay **Banco de sauna** y **Cubo de sauna**.
- **Incensario de mesa** e **Incensario colgante**: se encienden con clic derecho. Sueltan un hilo de humo que se reparte por la estancia como el vapor, pero más tenue y gris azulado. Si coincide con vapor, se mezclan.
- **Botafumeiro**: va colgado del techo. Con clic derecho se pone en marcha: desciende su cuerda hasta casi el suelo y oscila cada vez más, dejando un rastro de humo que acaba llenando de incienso el espacio de alrededor, incluso una nave grande. Oscila a lo largo de hacia donde mirabas al colocarlo. Deja espacio libre debajo y a los lados.

### Armas del jugador (pestaña Armas)
Se llevan en la mano y se usan con el **clic izquierdo** (mantenerlo pulsado repite). No se pueden colocar.

- **Cuerpo a cuerpo:** daga, espada de hierro, espada larga, hacha de guerra, maza y lanza (la de más alcance). El hacha rompe mejor la madera y la maza, la piedra y el metal.
- **Arcos y ballestas:** arco, arco largo y ballesta. Más potencia, más tiempo entre tiros.
- **Armas de fuego:** pistola de chispa, arcabuz, mosquete y trabuco (dispara una rociada).
- **Arrojadizas:** cuchillo, jabalina, granada y bomba incendiaria. Las dos últimas rompen bloques o prenden fuego; en red requieren el permiso de TNT y fuego.
- **De caída libre** (en *Arrojadizas*): la **bomba de caída libre** y las **bombas de racimo**. Se usan **volando**:
  con el clic izquierdo se sueltan bajo los pies y caen con la velocidad que llevas (si vas deprisa, caen por delante,
  como desde un avión), silbando cada vez más grave hasta que llegan al suelo. La bomba abre un buen cráter; las de
  racimo son seis más pequeñas que se abren en corro. Con los pies en el suelo, se deja caer un paso por delante
  (¡apártate!). En red requieren el permiso de TNT.
  **Volando, con cualquier bomba de estas en la mano, se ve por dónde caerá** si la sueltas en ese momento, según la
  velocidad que llevas: la trayectoria con puntos, como la de las armas de asedio, el bloque donde da y un círculo hasta
  donde llega la explosión (en el agua, sin círculo: se hunde sin estallar).
- **Sonido de las explosiones:** según su tamaño. Una granada da un estampido seco y corto; la TNT, el de siempre; una
  bomba grande suena más fuerte, grave y larga, con un retumbo detrás, y se oye desde mucho más lejos (llega más tarde y
  más apagada).
- **Bombas potentes** (también de caída libre): estallan como la TNT y los explosivos, con cascotes, humo y temblor.

  | Bomba | Radio de la explosión |
  |---|---|
  | Bomba incendiaria de caída | 4 bloques, y prende fuego alrededor |
  | Bomba de dinamita | 6 bloques |
  | Bomba pesada | 10 bloques |
  | **Bomba regulable** | La que elijas: con ella en la mano, **clic derecho** sube la potencia (3, 5, 8, 12, 16, 24, 32, 48 o 64 bloques de radio) y **Mayús + clic derecho** la baja. Sale un aviso con la elegida |

  La regulable puede estallar **al tocar el suelo** o **en el aire**: con ella en la mano, **clic central** (la rueda) o
  **Ctrl + clic derecho** cambia de uno a otro. En el aire estalla al bajar a la mitad del radio sobre el suelo (al
  menos 2 bloques): el cráter es mucho menos hondo y la onda barre lo que hay encima (casas, árboles, murallas).

  Si en *Opciones* la TNT no explota, las potentes no rompen nada. Una de 32, 48 o 64 abre un cráter enorme: suéltala
  desde bien alto y aléjate.

  Las explosiones grandes (radio 10 o más: bombas potentes, súper TNT, TNT con mucha fuerza) se ven como de verdad: un
  **fogonazo** que blanquea la pantalla (más cuanto más cerca), una **bola de fuego** que crece hasta el radio de la
  explosión pasando de blanco a amarillo, naranja y rojo, y luego una nube de **humo** espeso (en las más fuertes, con
  forma de hongo). El humo tapa la zona mientras el mundo se rehace y solo se disipa entonces, poco a poco, dejando ver
  el cráter. Sin partículas (*Opciones → Gráficos*), no sale.

Los proyectiles caen con la distancia. **Todas las armas rompen bloques**: cada golpe suma daño, con grietas, hasta romperlo. Cuesta más cuanto más duro es el material y más floja el arma; filos y flechas rinden poco contra la piedra, y el mosquete rompe casi todo de un tiro. El cristal se rompe sin frenar el proyectil. La obsidiana y el lecho de roca aguantan, y las máquinas de asedio se desgastan poco a poco. Se apaga en *Opciones > Reglas del mundo*, en «Las armas rompen bloques».

Los animales aguantan varios golpes con arma; los puñetazos solo los espantan.

Los jugadores no tienen vida en este juego, así que las armas no les hacen daño.

### Armas de asedio y de fuego (pestaña Armas)
Ocupan varios bloques y necesitan sitio libre. Se colocan mirando hacia donde quieres disparar.

| Arma | Lo mejor de ella |
|---|---|
| Catapulta, Onagro, Trebuchet | Tiro alto. El trebuchet es el que más lejos llega y más rompe |
| Mangonel | Lluvia de piedras, recarga rápida |
| Escorpión, Balista | Virotes rectos que atraviesan bloques blandos |
| Bombarda, Cañón de bronce, Culebrina, Cañón naval | Tiro recto con cráter. La culebrina es la de más alcance |
| Gran cañón de asedio | El tiro recto más destructivo |
| Falconete | Pequeño y rápido, ideal para defender una muralla |
| Mortero, Mortero de mano | Bombas por encima de las murallas |
| Órgano de cañones | Andanada de siete disparos |
| Lanzacohetes | Cohetes explosivos e incendiarios |

**Cómo se usan:** clic derecho sobre la máquina y ya la manejas. Mira hacia donde quieras: los puntos amarillos marcan el arco y el cuadro rojo dónde caerá.

- **Rueda**: fuerza del tiro. **Teclas 1, 2, 3...**: tipo de proyectil (piedra, bola de fuego, tonel de brea, barril explosivo, metralla, según la máquina).
- **Z** (mantener): zoom al punto de caída, para afinar el tiro. El ratón va más despacio y sigue moviendo el punto. También funciona en modo construcción.
- **Clic izquierdo**: disparar. **Clic derecho**: soltarla. Alejarse también la suelta.
- La máquina gira sola hacia donde apuntas, de cuatro en cuatro lados, y tiene que recargar entre tiros.

**Daños:** cada impacto suma daño a los bloques de alrededor, más cuanto más cerca del centro, y se ven las grietas. Un bloque se rompe al agotar su aguante, según el material:

| Aguante | Materiales |
|---|---|
| Ninguno: cae con cualquier impacto cercano | Hojas, setos, plantas, cristal, ventanas, velas, telas colgadas, comida, decoración pequeña |
| 0,8 | Tierra, arena, grava, nieve, lana, paja, neón, TNT |
| 1,6 | Muebles, puertas de madera, vallas, cofres, librerías |
| 2 | Carbón, amatista, netherrack |
| 2,75 | Tablones y madera; portones y puentes (por tres) |
| 3,5 | Troncos, vigas, ladrillo, tejas, arenisca, toba, hormigón |
| 4 | Piedra, roca, adoquín |
| 5 | Mármol, granito, sillería, oro, cobre, chapa |
| 6 | Hierro y acero |
| 8 | Diamante, esmeralda, netherita |

**Cada golpe rinde distinto según el material.** Porcentaje del daño que llega:

| Tipo de golpe | Blando | Madera | Ladrillo | Piedra | Duro | Metal | Gema |
|---|---|---|---|---|---|---|---|
| Espadas, dagas, lanzas, cuchillos | 80 | 60 | 15 | 10 | 5 | 0 | 0 |
| Hachas | 60 | 150 | 25 | 15 | 10 | 5 | 0 |
| Mazas | 60 | 80 | 70 | 50 | 40 | 25 | 15 |
| Flechas y jabalinas | 70 | 50 | 10 | 5 | 0 | 0 | 0 |
| Virotes | 100 | 100 | 40 | 30 | 20 | 10 | 0 |
| Balas de plomo | 80 | 70 | 30 | 20 | 15 | 10 | 0 |
| Metralla | 100 | 70 | 40 | 30 | 20 | 10 | 0 |
| Piedras lanzadas | 100 | 110 | 100 | 90 | 70 | 50 | 30 |
| Balas de cañón | 100 | 110 | 110 | 100 | 85 | 60 | 40 |
| Explosivos | 120 | 100 | 100 | 100 | 80 | 60 | 50 |
| Fuego | 50 | 150 | 20 | 10 | 5 | 2 | 0 |

Lo frágil cae con cualquier golpe, y la lana y la paja arden como la madera. Con un 0 ese golpe no le hace nada. *Duro* es mármol, granito y sillería; *blando*, tierra, arena y lana.

Las máquinas de asedio son de madera, y los cañones y morteros de metal: una bola de fuego destroza una catapulta, pero apenas afecta a un cañón.

**Marcador de resistencia:** bajo la mira se ve el bloque al que apuntas, una barra con lo que le queda y cuántos impactos harían falta con tu arma y tu proyectil. Manejando una máquina muestra el bloque donde caerá el tiro; con un arma en la mano, el bloque al que miras. La barra cambia según lo dañado que esté.

Las piezas pequeñas, como losas y muros, aguantan algo menos que el bloque entero. Un impacto da unos 1,8 en el centro con la catapulta y 2,7 con el trebuchet, y menos hacia el borde. Los portones aguantan el triple que su material. La obsidiana y el lecho de roca no se rompen. Si el proyectil cae al agua no daña nada. El daño acumulado se pierde al recargar la partida.

Si desactivas **«Daño acumulado de las armas»** en *Opciones > Reglas del mundo*, todas las armas, del jugador y de asedio, rompen de un golpe lo que alcanzan, incluidas las máquinas y los portones. La obsidiana y el lecho de roca siguen aguantando. Esta opción no depende de «Rotura instantánea», que solo afecta a picar a mano. Se puede apagar en *Opciones > Reglas del mundo*, en «Las armas rompen bloques».

**Asedios y defensas:** las máquinas también se pueden destruir entre ellas. Cada una tiene una resistencia (se ve al manejarla): aguanta unos impactos y luego se hace pedazos. Las de madera además arden. Romper cualquier parte a mano la derriba entera. El daño acumulado se pierde al recargar la partida.

En red, los invitados solo pueden usarlas si el anfitrión les permite TNT y fuego.

### Inventario
Las pestañas se han reorganizado y tienen subcategorías. Solo cambia dónde se ven los bloques: tus partidas no se tocan.

### Seguridad
- **Copia diaria**: `saves/copias` guarda las 7 últimas por partida.
- **Registro de errores**: `saves/errores.txt`.

## Novedades de la versión 10

Por temas:

- **Construcción y decoración:** Menú de bloques ordenado, Púas, verjas y balaustradas, Colgar cosas de columnas, muros y vigas, Cosas sobre losas, Botafumeiro.
- **Mundo y naturaleza:** Derrumbes realistas, Brotes de cada árbol, Luciérnagas y sonidos de la naturaleza, Hojas que caen y arcoíris.
- **Multijugador:** Multijugador más suave en los invitados.
- **Interfaz y rendimiento:** Menús nuevos, Medición del fotograma (F3).

### Construcción y decoración

#### Menú de bloques ordenado

Al repasar las categorías salieron bloques mal colocados (cada bloque va al primer grupo cuyo nombre encaja, y
algunos nombres se parecían demasiado):

- Los **barrotes de hierro** estaban en *Naturaleza → Tierra y arena* (por "**Barro**tes"). Ahora, en *Formas →
  Vallas y barrotes*.
- Las **escaleras de asfalto y de parqué** no salían en ninguna categoría. Ahora, en *Formas → Escaleras*.
- En *Construcción* el grupo de metal se llevaba todo lo que empezaba por "Bloque de" (nieve, cuarzo, bambú,
  magma...). Ahora se llama *Metales y gemas* y cada uno está en su sitio.
- La **telaraña** estaba en *Luces* (por "araña"); ahora, en *Naturaleza*.
- Las **chimeneas** y sus remates están en *Tejados → Chimeneas*, y el **fuego** en *Luces → Antorchas, velas y
  fuego*: no son adornos.
- *Adornos* tiene los **cuadros** (también los dos de *Medieval*) y los adornos sueltos: maceta, calavera, jaula
  colgante, globo terráqueo, mapa antiguo, libros, jarrones y maceteros.
- En *Medieval* hay grupos nuevos: *Armas y entrenamiento* y *Granja y taller*, y los banderines van con las banderas.
- La **puerta de hierro** estaba en *Energía* (se abre con energía); ahora está con las demás puertas, en *Puertas y
  ventanas → Puertas*. Lo mismo la **trampilla de hierro** (*Trampillas*), los **rastrillos** (*Portones y puentes*) y
  las **farolas de calle** (*Luces → Farolas*). En *Energía* quedan palancas, botones, placas, sensores, cables,
  ascensores y lámparas.
- Grupos nuevos para lo de la herrería: en *Formas*, **Vallas y barandillas**, **Verjas y púas** (púas, verjas y postes
  de verja) y **Balaustradas** (también los pilares y la de escalera); en *Puertas y ventanas*, **Puertas de verja**
  (altas y bajas); en *Luces*, **Farolas** (faroles de hierro, brazos, curvas, barras y las farolas de calle).

#### Púas, verjas y balaustradas

En *Formas → Verjas y púas* y *Formas → Balaustradas* (las puertas de verja, altas y bajas, en *Puertas y ventanas →
Puertas de verja*; las piezas de farola, en *Luces → Farolas*):

- **Púas** (hierro, hierro oxidado y fundición): para coronar muros y tapias. La **hilera de púas** se coloca a lo
  ancho de donde miras; el **erizo de púas** (púas en cuadrícula) es para esquinas y pilares. Encajan sobre un muro
  sin hueco. Son de adorno: no hacen daño.
- **Verja de lanzas** (hierro, oxidada y fundición): barrotes con punta de flecha y dos travesaños. Se **une sola**,
  como los barrotes de hierro, con otras verjas, barrotes, muros, vallas, paredes y columnas: sirve de barandilla de
  balcón. Al chocar es maciza, como los barrotes. **Se apila**: para una verja alta, pon una encima de otra; los
  barrotes siguen rectos y solo la de arriba del todo remata en lanza.
- **Puerta de verja** (hierro, oxidada y fundición): una puerta de verdad, como las de madera, de dos bloques de alto,
  con una sola hoja y la bisagra a un lado. La hoja está hecha **como la verja**: los mismos barrotes con punta de
  lanza, los mismos travesaños a la misma altura y un larguero en cada borde. Cerrada, va **por el centro del bloque**,
  en la línea de la verja, y la verja se une a ella por los lados sin hueco; abierta, se pega al lado de la bisagra.
  Clic derecho o energía para abrirla. **Puerta doble:** pon otra igual justo a su derecha, mirando al mismo lado, y
  lleva la bisagra al otro lado. **Más alta:** con una en la mano, clic derecho encima de otra; se abren juntas y las
  puntas solo salen arriba del todo (para la entrada de una verja alta).
- **Puerta baja de verja** (hierro, oxidada y fundición): la misma hoja, de **un bloque** de alto, a la altura de la
  verja. Se abre con clic derecho o energía, como las puertas de valla. La bisagra se pone sola: si pones **dos
  juntas**, cada una lleva la bisagra en su extremo y forman una puerta doble que se abre por el centro. **Se apilan**
  para una verja alta: la de encima copia la orientación de la de abajo y toda la pila se abre a la vez.
- **Verja alta:** las puntas solo salen en la pieza de arriba del todo, aunque mezcles en la misma columna verjas,
  puertas bajas y puertas altas (por ejemplo, una verja encima de una puerta baja).
- **Balaustrada** (piedra, mármol, arenisca, piedra de catedral, ladrillo de piedra y ladrillo de toba): zócalo,
  pasamanos y columnillas torneadas. Se une como la verja. En los tramos rectos lleva una columnilla en el centro;
  en las esquinas, los extremos y sola, un pilar macizo. No se puede saltar.
- **Pilar de balaustrada** (los mismos materiales): pilar suelto, para rematar escaleras y entradas. Las
  balaustradas, verjas y muros se unen a él.
- **Jarrón** y **macetero con boj** (los mismos materiales, en *Adornos*): para poner encima de los pilares.
- **Balaustrada de escalera** (los mismos materiales): la balaustrada inclinada, para ponerla **encima de una
  escalera**: sube sola hacia donde sube la escalera, y su pasamanos empalma a la misma altura con la balaustrada
  plana del rellano de abajo y con la del de arriba, que se unen solas a ella (la de abajo, al primer peldaño). Va
  centrada en su bloque, como la plana: para dejar el paso
  libre, ponla sobre la columna de escalones del borde (en una escalera de dos o más de ancho).
- **Poste de verja** (hierro, oxidado y fundición): pilar de hierro con basa y remate de bola, para los extremos y
  las esquinas de la verja. La verja, las puertas, los muros y las balaustradas se unen a él. Se apila: con otro
  poste encima sigue recto, sin remate.
- **Farol** (hierro, oxidado y fundición, en *Luces*): con luz cálida. De pie (clic encima de un bloque) o
  **colgado** de una argolla (clic en la cara de abajo de un bloque); colgado, bajo una viga, un brazo o una losa sube
  solo hasta tocarlos.
- **Brazo** y **curva de farola** (hierro, oxidado y fundición, en *Luces*), para farolas con tramos horizontales y
  curvos. El **brazo** es un tramo horizontal arriba del bloque, a la altura del collarín del poste: se pone a lo
  largo de donde miras, se une al poste (hasta tocarlo), a otros brazos, a la curva y a las paredes, y el extremo
  libre lleva un remate. Varios brazos se unen entre sí **como las vallas**: en línea, en esquina, en T y en cruz; si lo pones de lado junto a un poste o una curva, se gira solo hacia fuera. La **curva** va
  encima del último poste: sube por el centro y se dobla **hacia ti**. **Varias curvas en la punta:** con otra curva
  en la mano, haz clic en un **lado** de la que ya está puesta y le sale un tramo hacia ese lado, hacia ti (hasta
  cuatro, una por lado). Si ese lado ya tiene tramo, pone otra curva al lado; en la cara de arriba, otra curva encima
  (la de abajo sube recta hasta engancharse con ella). También se dobla sola hacia cada lado donde tenga un brazo.
  **Cuarto de bajada:** una curva puesta justo donde acaba otra (al lado, sin nada debajo), o al final de un brazo,
  sigue la curva **hacia abajo** hasta el centro y acaba en una argolla, para colgar el farol debajo.
  **Brazo de pared:** con la curva en la mano, haz clic en la cara de un **muro** (un bloque macizo): sale del muro con
  una placa de anclaje y un tirante, y baja en cuello de cisne hasta una argolla. Con el farol en la mano, clic en la
  cara de abajo del brazo y queda colgado (también con barras verticales en medio, para bajarlo más). Vale para todas
  las curvas: de hierro, oxidada, de fundición, blanca, verde, negra y roja.
- **Barra vertical de farola** (hierro, oxidado y fundición, en *Luces*): tramo vertical fino, del grueso de las curvas
  y los brazos, para alargar las farolas. **Hacia abajo:** debajo de un cuarto de bajada o de un brazo (bajo el brazo
  sube hasta tocarlo), para colgar el farol más bajo; se apilan, y la de abajo del todo lleva la argolla. **Hacia
  arriba:** encima de un poste o de una curva (alineada con el mástil), para ganar altura; encima se puede poner otra
  curva, que se apoya en ella como en el poste. La de arriba del todo, sin nada encima, lleva un remate de bola.
- **Verjas blancas y doradas:** la verja de lanzas, la puerta de verja alta y la baja también están en **blanco**
  (hierro pintado) y en **dorado**, y hay **poste de verja dorado** (el blanco está con las farolas). Funcionan igual
  que las de hierro.
- **Farolas blancas:** el poste, el farol (de pie y colgado), el brazo, la curva y la barra también están en
  **blanco** (hierro pintado), con el mismo funcionamiento.
- **Cómo hacer farolas:**
  - **De pie:** dos o tres postes de verja y un farol encima.
  - **De báculo:** postes, una curva encima y, donde acaba la curva, otra curva (con un clic en el lado de la
    primera que ya tiene tramo): baja sola cerrando el báculo. Debajo, el farol colgado. Para un báculo más largo,
    pon uno o más brazos entre las dos curvas.
  - **De varios brazos curvos** (de 2 a 4, uno por lado): postes y una curva encima; con otra curva en la mano, clic
    en cada lado de la curva donde quieras un tramo. Después, un brazo en cada lado y un farol colgado bajo cada uno.
  - **De brazo recto, de 1 a 4 brazos:** postes y, junto al de arriba, un brazo en cada lado que quieras, con su
    farol colgado debajo. También sirve un brazo saliendo de una pared.
- **Reja de ventana** (hierro, oxidada y fundición, en *Puertas y ventanas → Ventanas*): marco, tres barrotes y un
  travesaño, a juego con la verja. Se cuelga en la pared o en un muro.

#### Colgar cosas de columnas, muros y vigas

- **Antorchas y cosas de pared** (carteles, placas, apliques, rejas, botones, palancas, escaleras de mano,
  estantes, cuadros, tapices, cortinas, contraventanas, banderas de pared, gárgolas...): además de en paredes
  enteras, se pueden poner en **muros, vallas, barrotes, verjas, balaustradas, columnas y postes**, y se acercan
  hasta **tocar** su superficie (antes se quedaban pegadas al borde del bloque, flotando). El texto de los carteles
  se mueve con ellos.
- Lo **ancho** (cuadros, rejas, estantes, carteles, tapices, cortinas, escaleras de mano...) no se cuelga de
  columnas, postes ni vallas: las tocaría solo por el centro y sobresaldría por los lados. Lo estrecho (apliques,
  botones, palancas, gárgolas, placas de estancia...) sí.
- **Lo que cuelga** (faroles, lámparas colgantes y de araña, plafones, la jaula colgante, jamones, ristras,
  manojos...) sube hasta tocar lo que tiene encima: bajo una **viga** o una **losa de arriba** ya no se queda
  flotando. El botafumeiro no, porque su incensario se mueve aparte.

#### Cosas sobre losas

Una valla, un mueble, un farol, una antorcha... encima de una **losa de abajo** se quedaba flotando medio bloque. Ahora
**baja hasta tocarla**, y lo mismo sobre otras cosas bajas (una alfombra, un cofre...). Baja hasta el primer punto donde
toca algo de lo que tiene debajo, así que no se mete en nada: una mesa encima de una silla no baja hasta el asiento,
porque el respaldo se lo impide (y un farol colgado bajo un taburete no se mete entre las patas). Si apilas varias (dos vallas, una
verja alta...), bajan todas. Pasa con las vallas, los muros, las verjas, las balaustradas, las puertas de valla, los
muebles, los faroles y antorchas de suelo, los carteles de pie (con su texto) y demás objetos. No bajan las piezas de
construcción, que tienen que cuadrar con los bloques enteros de alrededor: losas, escaleras, rampas, tejados, columnas,
postes, puertas de casa y chimeneas.

#### Botafumeiro

Se cuelga del techo o de una **cadena** (normal o dorada), igual que el incensario colgante, los faroles colgados,
las lámparas y lo que se cuelga en la cocina (jamones, ristras...). Al activarlo, el botafumeiro deja **3 bloques libres por debajo** al oscilar, para no darle a nadie al pasar (antes
bajaba hasta el suelo). Si el techo está muy bajo, la cuerda se queda corta.

### Mundo y naturaleza

#### Derrumbes realistas
Hasta ahora, si volabas la base de una torre con un trebuchet, la parte de arriba se quedaba
flotando en el aire. Con los derrumbes realistas, lo que se queda colgando **se cae**.

**Dónde se enciende:** en el menú de pausa (Esc), botón **Derrumbes**; con la tecla **K**
(fuera del modo construcción); o en *Opciones > Reglas del mundo > Derrumbes realistas*.
Hay tres opciones y se recuerdan como las demás (en `saves/opciones.json` o en el navegador):

| Opción | Qué hace |
|---|---|
| **No** | Como siempre: nada se derrumba. Es lo que viene puesto. |
| **Con armas y explosiones** | Se derrumba lo que rompen las máquinas de asedio, las armas, la TNT y el fuego. Picar y construir a mano no derrumba nada. |
| **Siempre** | También al romper bloques a mano. |

**Cómo decide qué se cae:** desde el hueco que se acaba de abrir se recorre la construcción de
bloque en bloque (por las caras, no en diagonal). Si ese trozo llega hasta el suelo, está apoyado
y se queda. Si no llega, está suelto: cae, rueda por los lados y se amontona como escombro, con su
polvo y su ruido. Los derrumbes en cadena también valen: al venirse abajo una pared, lo que estaba
agarrado a ella se vuelve a comprobar.

**Detalles:**
- Puertas, camas, portones, carteles y cuadros no caen de una pieza: se rompen con el derrumbe.
- Las máquinas de asedio **no sujetan nada**: una máquina en lo alto de una torre no impide que la torre caiga si
  le vuelas la base. La máquina sigue en pie mientras tenga algo firme debajo; si lo que tiene debajo se derrumba,
  **se hace pedazos** (como cuando la destruye un arma). Si la estabas manejando, te bajas de ella.
- Un trozo enorme (más de 4.000 bloques) se deja como está, para no derrumbar medio mundo de golpe.
- Lo que cae sobre ti se queda encima, no te atraviesa.
- En red lo calcula el anfitrión y los demás lo ven; la opción es suya.
- **Ctrl+Z no deshace un derrumbe** (sí el bloque que rompiste tú). Con la opción en *Siempre*,
  romper un bloque de una plataforma que flota en el aire la tira entera: para construir en el aire,
  déjala en *No* o en *Con armas y explosiones*.

#### Brotes de cada árbol

Además del **brote** de siempre (que da un roble), hay un brote para cada árbol, en *Naturaleza → Troncos y
hojas*: **abedul, abeto, roble oscuro, jungla, acacia, cerezo y mangle**. Cada uno da el mismo árbol que sale en
su bioma al crear un mundo:

| Brote | Árbol que da |
|---|---|
| Brote (el de siempre) | Roble: tronco de 4 a 6, copa redonda |
| Brote de abedul | Abedul: tronco blanco de 5 a 7 |
| Brote de abeto | Abeto: alto (6 a 9), en cono |
| Brote de roble oscuro | Roble oscuro: tronco grueso de 2 × 2 (crece hacia el este y el sur del brote) y copa muy ancha |
| Brote de jungla | Jungla: muy alto (8 a 13) con copa grande |
| Brote de acacia | Acacia: el tronco se tuerce hacia un lado y la copa es plana |
| Brote de cerezo | Cerezo: copa rosa, redonda y ancha |
| Brote de mangle | Mangle: tronco de 5 a 7, copa redonda |

**Cómo se plantan y crecen:** sobre hierba o tierra, con el cielo encima (bajo techo no crecen). No crecen
mientras el juego está en pausa ni si estás lejos: solo los que están a menos de unos 48 bloques de ti.

**No rompen nada:** antes de crecer se comprueba que el tronco cabe entero; si chocaría con algo construido
(un techo, una pared, el borde del mundo), el brote espera y lo vuelve a intentar más tarde. Las hojas que no
caben simplemente no se ponen. Las flores y la hierba de alrededor sí se sustituyen.

**Cuánto tardan:** todos los brotes tardan lo mismo, y es al azar: unos crecen enseguida y otros se hacen
esperar. En un mundo de altura 256 (lo normal):

| Rapidez (*Opciones → Reglas del mundo*) | La mitad ya ha crecido a los | De media | 9 de cada 10 han crecido a los |
|---|---|---|---|
| ×1 (normal) | 19 min | 27 min | 63 min |
| ×2 | 9 min | 14 min | 31 min |
| ×3 | 6 min | 9 min | 21 min |
| ×5 | 4 min | 5 min y medio | 13 min |
| ×10 | 2 min | 3 min | 6 min |

En mundos más bajos crecen antes, porque el juego reparte sus comprobaciones por toda la altura del mundo: a ×1,
de media, 7 min con altura 64, 14 min con 128 y 20 min con 192. (La cuenta es: media = 6,4 × altura del mundo ÷
rapidez, en segundos.)

**Crecimiento instantáneo** (*Opciones → Reglas del mundo*): el brote se hace árbol en el momento de plantarlo,
si cabe y le da el cielo; si no, se queda como brote y crece en cuanto haya sitio. Los brotes que ya estaban
plantados crecen enseguida. Mientras está marcado, el deslizador de rapidez está desactivado (el instantáneo
manda); al desmarcarlo, vuelve a valer lo que diga el deslizador.

**Igual en cualquier ordenador:** el crecimiento (también el de la hierba, el cactus, la caña y el óxido del
cobre) va ahora a un ritmo fijo de 60 comprobaciones por segundo. Antes iba una por fotograma, así que en un
ordenador que mueve el juego a 144 fps todo crecía más del doble de rápido que a 60, y a 30 fps la mitad.

#### Luciérnagas y sonidos de la naturaleza

El campo tiene vida propia según **dónde estás, la hora y el tiempo**:

| | Cuándo | Dónde se nota más |
|---|---|---|
| **Pájaros** (trinos, silbidos y gorjeos) | de día; al amanecer cantan más | bosques, abedules, cerezales; en la jungla, pájaros tropicales |
| **Grillos** | de noche | llanura, sabana, jungla; nada en la tundra |
| **Ranas** | al anochecer y de noche, también con lluvia | pantano y, menos, jungla |
| **Búhos** | de noche, de vez en cuando | bosque oscuro y taiga |
| **Luciérnagas** | de noche y sin lluvia | pantano (muchas), jungla, bosques, cerezales y llanura |

- Entre dos biomas se mezclan poco a poco, y los sonidos llegan de un lado u otro y a distinta distancia.
- Con lluvia callan pájaros y grillos y no salen luciérnagas (las ranas siguen).
- Bajo techo se oyen apagados; bajo tierra o con la cabeza en el agua, nada.
- Las luciérnagas vuelan despacio a poca altura sobre el suelo (no sobre las copas de los árboles) y
  parpadean cada una a su ritmo. Al amanecer se van apagando.
- Es solo adorno: no se guarda en la partida y en red cada uno ve y oye lo suyo.

**Opciones:** *Opciones → Gráficos → Luciérnagas de noche* y *Opciones → Sonido → Sonidos de la naturaleza*
(`graphics.fireflies` y `audio.natureSounds`). El volumen es el del ambiente. Cuántos hay en cada bioma
se cambia en la tabla `NATURE_BIOMES` de `js/nature.js`.

#### Hojas que caen y arcoíris

**Hojas y pétalos.** De las copas de los árboles cercanos se suelta de vez en cuando una hoja que cae
despacio, meciéndose de lado a lado, y se queda un momento en el suelo antes de desaparecer. Llevan el
color de su árbol: en el **cerezal** caen pétalos rosas (y muchos más que en otros sitios); en los bosques,
hojas verdes; en la taiga y la tundra, muy pocas. Hay un **viento** suave que cambia de dirección poco a
poco y las arrastra: con lluvia sopla más y con tormenta caen muchas más hojas y vuelan lejos. Contra una
pared resbalan hacia abajo; no atraviesan bloques (antes, muy de vez en cuando, una se metía en un tronco por un
redondeo de los números; ya no).

**Arcoíris.** Cuando termina un chaparrón y el sol está fuera, sale **siempre** un arcoíris. Con el sol alto,
uno de verdad quedaría bajo el horizonte; aquí asoma siempre bien por encima del suelo (la cima, a 22° como
poco), para que se vea a cualquier hora del día:

- Está **de espaldas al sol**: si no lo ves, date la vuelta.
- Tiene el arco principal (rojo por fuera, violeta por dentro) y uno **secundario** más tenue por encima,
  con los colores al revés.
- Aparece en unos segundos, dura unos cuatro minutos y se desvanece despacio. Si vuelve a llover
  o se pone el sol, se va antes. Justo a mediodía se apaga un momento (es cuando cambia de lado del cielo).
  Las montañas y los edificios lo tapan.
- En la tundra y el desierto no sale (allí nieva o no llueve).

Para verlo sin esperar: de día, pon *Clima: lluvia* en el menú de pausa, espera a que llueva fuerte y vuelve
a *Clima: despejado*.

**Opciones:** *Opciones → Gráficos → Hojas y pétalos que caen* y *Arcoíris al acabar de llover*
(`graphics.fallingLeaves` y `graphics.rainbow`). Las hojas necesitan las partículas encendidas; la calidad
*Baja* las apaga.

### Multijugador

#### Multijugador más suave en los invitados

En los invitados, los animales y los demás jugadores iban a tirones:

- Cada vez que aparecía o desaparecía un animal (por ejemplo, un banco de peces cerca del anfitrión), el invitado
  **borraba y volvía a crear todos los animales**. Con cientos de peces, era un parón cada vez. Ahora cada animal tiene
  un número fijo y solo se crean los nuevos.
- El anfitrión mandaba **todos los animales del mundo**, aunque estuvieran lejísimos. Ahora solo manda los que están a
  menos de 96 bloques de algún invitado, y más a menudo (unas 7 veces por segundo en vez de 4).
- Entre un mensaje y el siguiente, los demás jugadores y los animales se acercaban cada fotograma una parte del camino:
  deprisa al principio y frenando, a tirones. Ahora van **a velocidad constante**, y se adaptan al ritmo al que llegan
  los mensajes por la WiFi.
- En los invitados, el **horizonte lejano** (*Opciones → Gráficos*) viene **apagado** de entrada, porque pesa y su
  ordenador no tiene por qué ser como el del anfitrión. Si el invitado lo enciende, se le guarda en su navegador y la
  próxima vez sigue encendido. (Las opciones de cada invitado son suyas: nunca se mezclan con las del anfitrión.)
- En tercera persona, la cabeza del muñeco miraba arriba al mirar abajo, y al revés. Ya mira hacia donde miras.
- **Tirones al girar corriendo o volando** (en cualquier PC, pero sobre todo en los menos potentes, como muchas veces
  el del invitado): la tarjeta gráfica solo recibía cada trozo de mundo la primera vez que aparecía en pantalla, así
  que al girar deprisa entraban muchos a la vez y se subían todos en el mismo fotograma. Ahora cada trozo se sube al
  construirlo o al acercarte a él, poco a poco, y al girar ya está listo.

### Interfaz y rendimiento

#### Menús nuevos

Los menús tienen un aspecto de Minecraft clásico más cuidado: ventanas con el fondo de tierra oscurecido,
botones de piedra todos iguales, y casillas, deslizadores, desplegables y barras de desplazamiento con el
mismo estilo (antes eran los del navegador).

- **Menú de pausa:** *Jugar* arriba; debajo, en dos columnas, *Guardar mundo*, *Cargar mundo*, *Nuevo
  mundo*, *Multijugador*, *Mapa*, *Personaje*, *Opciones...* y *Editores...* (que abre el editor de
  elementos o el de bloques). Aparte, los **ajustes rápidos**: hora, clima, derrumbes, líquidos y sonido
  (con su tecla en la ayuda del botón), y *Controles...*, con la lista de teclas que antes ocupaba la parte de abajo.
- **Opciones:** por secciones, a la izquierda (ver *Opciones (menú de pausa)*).
- **Menú de bloques:** categorías a la izquierda con icono y fila de **Recientes** (ver *Menú de bloques*).

#### Medición del fotograma (F3)

En la pantalla de **F3** hay dos líneas más, para saber qué hace ir lento el juego en un PC concreto:

- **ms (media/pico):** lo que tarda cada parte del fotograma en el último segundo, en milisegundos: la media y el peor
  fotograma. **Total** es el fotograma entero (a 60 imágenes por segundo, unos 16,7). **Lógica**: el personaje, la
  mira, los animales, el clima...; **red**: el multijugador; **trozos**: construir y mostrar trozos de mundo;
  **dibujo**: mandar el mundo a la tarjeta gráfica; **espera**: lo que el fotograma dura de más (la tarjeta gráfica,
  el navegador; con la pantalla a 60 Hz, unos 12-14 es normal, porque se espera a la pantalla).
- **Dibujado:** cuántas llamadas de dibujo y cuántos triángulos ha costado el mundo, y cuántos trozos se han subido a
  la tarjeta gráfica en el último segundo.

Si el juego va a tirones, mira qué número se dispara: si es **espera** (con dibujo bajo), es la tarjeta gráfica; si es
**trozos** o **dibujo**, el procesador; si es **red**, el multijugador.

## Novedades de la versión 12

La versión 12 parte de la 11: las partidas, las construcciones guardadas y los bloques del editor de la 11 se abren igual.

### Construir con copias (modo construcción, G)

- **Rehacer** con Y o Ctrl+Y; y deshacer devuelve también el texto de los carteles y el agua de las losas y escaleras.
- **Vista previa:** la copia y las plantillas se ven enteras, medio transparentes, donde quedarán.
- **Voltear** en espejo (M), **fijar** la copia y moverla bloque a bloque (F), **repetirla en fila** (R) y **ajustar la
  selección** sin volver a marcarla (J).

Todo, en *Modo construcción* (la tabla de teclas). Mientras está abierto, M, F, R, J e Y hacen esto y no lo de siempre
(sonido, distancia de visión, volver al punto de aparición, agua y lava, clima). Se pueden cambiar en el menú de pausa → *Controles...*

### Automatismos de energía (pestaña *Energía* → *Automatismos*)

Fuentes de energía que se encienden solas, como los sensores de día y de noche: dan energía a lo que tienen al lado y a
los cables (lámparas, puertas, trampillas, puertas de valla, pistones, vías impulsoras...). **Clic derecho** cambia su
ajuste, que se guarda con la partida.

| Bloque | Qué hace | Ajuste (clic derecho) |
|---|---|---|
| **Temporizador** | Da un pulso de medio segundo cada tantos segundos | 1, 2, 3, 5 (al ponerlo), 10, 20, 30 o 60 s |
| **Sensor de presencia** | Encendido mientras haya alguien (tú, otro jugador o un animal) cerca | A menos de 2, 3, 5 (al ponerlo), 8 o 12 bloques |
| **Programador horario** | Encendido desde una hora del juego, durante unas horas | Clic **arriba**: la hora (de 00:00 a 23:00; al ponerlo, 08:00). Clic en un **lado**: cuántas horas (1, 2, 4, 8 o 12) |

Las **campanas** ahora tocan al llegarles la energía: con un programador al lado, suenan a esa hora; con un temporizador,
cada tantos segundos. Ejemplos: un programador a las 08:00 con una puerta abre la muralla por la mañana; un sensor de
presencia junto a una puerta de hierro hace una puerta automática; un temporizador con una lámpara, un faro que parpadea.

### Árboles que caen al talarlos

Al romper un tronco de un árbol, todo lo que tiene encima (el resto del tronco, las ramas y la copa) se inclina hacia
donde miras y cae entero, cada vez más deprisa. Al llegar al suelo, el tronco se queda tumbado (bloques de tronco que se
pueden recoger) y las hojas se deshacen en pedazos. Lo de debajo del corte (el tocón) se queda; si cae contra una
cuesta, se apoya en ella.

Suena según su tamaño: cruje al empezar a vencerse (los grandes, más rato y más grave, y otra vez a media caída), la copa
barre el aire y el golpe es más fuerte cuanto más tronco y más deprisa llega. Se oye por el lado donde está.

No cae nada si el tronco es parte de una construcción (toca tablones, piedra, cristal...) ni si sigue sujeto por otro
lado (árboles de tronco doble). Se deshace con Deshacer (Ctrl+Z, dos veces: la caída y el tronco tumbado). Se quita en
*Opciones → Reglas del mundo → Los árboles caen al talarlos*.

En **survival**, al caer te da 1 o 2 brotes de ese árbol y, si es un roble, a veces manzanas. Para plantarlos: clic derecho en hierba o tierra, a cielo abierto
(ver *Brotes de cada árbol*). No se fabrican: salen de los árboles, y el granjero vende algunos.

### Mods: modos de decoración (menú de pausa → *Mods...*, o tecla F10)

Visten el mundo entero. En la ventana *Mods* hay una tarjeta por modo, para activarlo o quitarlo (uno a la
vez); F10 pasa de uno a otro sin abrirla. **No cambian ni un bloque:** al quitar el modo, todo queda como estaba. El modo se
guarda con el mundo y, en red, todos ven el del anfitrión (solo lo cambia él). Hay seis:

**Navidad**

- **Tejados y muros:** bombillas de colores que parpadean, en los bordes con una caída de dos bloques o más.
- **Abetos** (y pinos y demás de hoja perenne) junto a las casas: luces, bolas, espumillón, estrella y regalos al pie. En los
  bosques se adornan solo unos cuantos. Los árboles de hoja caduca que hay junto a las casas, con lucecitas blancas.
- **Puertas** de la calle: una corona (con la puerta cerrada).
- **Muñecos de nieve** de cuando en cuando, en lo llano y cerca de las casas. Se atraviesan.
- **Tranvía y trenes:** bombillas bajo el techo de los coches y una corona delante.
- **Dentro de los edificios**, en todos los pisos: guirnaldas con luces junto al techo, estrellas y bolas colgadas, coronas y
  calcetines en las paredes, regalos y un arbolito en algunos rincones.
- **Aldeanos y jugadores:** gorro de Papá Noel.
- **De noche**, cada pocos minutos, un trineo con renos cruza el cielo. Se oyen los cascabeles.
- **Es siempre invierno** mientras dura (nieve, estanques helados); la estación que tuvieras vuelve al quitarlo.
  Los árboles de hoja caduca, eso sí, conservan casi todas las hojas, verdes, para que luzcan los adornos.

**El trineo de Papá Noel** (tecla X, o el botón *Trineo* de la ventana *Mods*)

Con el modo Navidad puesto, de día o de noche, te subes al trineo donde estés (a cielo abierto) y vuelas con sus renos:

| Control | Qué hace |
|---|---|
| W / S | Avanzar / frenar y, parado, atrás. Al soltar, planea y se queda flotando |
| Q (mantener) | Más deprisa |
| A / D | Girar (el ratón solo mira, así que puedes apuntar a un lado mientras avanzas) |
| Espacio / Mayús | Subir / bajar. Mayús, ya en el suelo: bajarte |
| Clic izquierdo | Lanzar un regalo hacia donde miras (mantener: uno tras otro) |
| X | Bajarte (en el aire, sigues volando) |

- Si hay algo delante, los renos suben solos para pasar por encima.
- Se ve en tercera persona; con C se cambia. Al bajarte vuelve la vista que tuvieras.
- **Los regalos** no son bloques: si caen desde alto abren un paracaídas, se quedan en el suelo cinco minutos (120 a la vez,
  como mucho) y se abren, con confeti, cuando se acerca un jugador a pie o un aldeano. No se guardan con el mundo.
- **En red**, cualquiera puede ir en su trineo, también los invitados, y todos ven los trineos y los regalos de los demás.

**Año Nuevo**

- **Fuegos artificiales** toda la noche, cada pocos segundos, casi siempre hacia donde miras. Alumbran un momento con su color.
  Cada jugador ve los suyos y no gastan ni rompen nada.
- **A medianoche**, doce campanadas (con su uva), el año escrito en el cielo y medio minuto de traca y confeti. Con la hora fija en
  *Noche*, se repite cada cuatro minutos. Y si estás jugando en el cambio de año **de verdad**, también suena, sea la hora que sea en el juego.
- **Tejados y árboles:** luces doradas y plateadas; los abetos, con bolas y estrella.
- **Puertas** de la calle y morro de los trenes: un reloj casi en las doce.
- **Césped** cerca de las casas: ramos de globos, mesas con uvas y champán y cajas de cohetes. Se atraviesan.
- **Dentro de los edificios:** guirnaldas de papel, relojes, globos en el techo, bolas de espejos, mesas y confeti por el suelo.
- **Aldeanos y jugadores:** gorro de cucurucho.
- **Es siempre invierno** mientras dura, con auroras en el cielo.

**Carnaval**

- **Tejados:** banderines y bombillas de colores. **Árboles** junto a las casas: serpentinas.
- **Puertas** de la calle y morro de los trenes: una máscara veneciana con plumas.
- **Césped** cerca de las casas: cabezudos, tambores, globos y palos de cintas. Se atraviesan.
- **Dentro de los edificios:** banderines, máscaras, serpentinas, globos, tambores, algún cabezudo y confeti por el suelo.
- **Cada par de minutos**, de día y de noche, una **sardina gigante** cruza el cielo a ritmo de tambores.
- **Aldeanos y jugadores:** gorro de arlequín con cascabeles. **Confeti** que cae a tu alrededor.
- **Es siempre primavera** mientras dura.

**Halloween**

- **Puertas** de la calle: calabazas encendidas a cada lado, una sobre otra (donde quepan), y un murciélago en la hoja.
- **Tejados y muros:** bombillas naranjas y moradas, calabazas y telarañas con arañas que cuelgan de un hilo.
- **Árboles** junto a las casas: fantasmas de sábana colgados de las ramas.
- **Césped** cerca de las casas: muchas calabazas, arañas grandes, lápidas (de alguna sale una mano) y monstruos
  quietos: espantapájaros, esqueletos, momias y un bicho peludo de un solo ojo. Son adornos: no atacan y se atraviesan.
- **Murciélagos** que revolotean a tu alrededor a cielo abierto, de día y de noche.
- **Tranvía y trenes:** bombillas y una calabaza en el morro. **Aldeanos y jugadores:** sombrero de bruja.
- **Dentro de los edificios**, en todos los pisos: luces junto al techo, telarañas en los rincones, arañas, murciélagos y
  fantasmas colgados, ojos en las paredes, calabazas por el suelo y, en algún rincón, un monstruo.
- **De noche**, el cielo se vuelve morado, con neblina, y cada pocos minutos pasa una bruja en su escoba con sus murciélagos.
- **Es siempre otoño** mientras dura.

**Del Revés**

Tu mismo mundo visto por detrás, como un tapiz del revés:

- **Penumbra ocre** a cualquier hora (de noche, más oscura), sin sol ni estrellas; se ve hasta unos 65 bloques.
- **Tormenta:** cada 7 a 21 segundos el cielo se descose con un rayo rojo, quebrado y con ramas, que baja desde lo más alto
  hasta el suelo, con su trueno, casi siempre hacia donde miras. La luz
  parpadea y se apaga poco a poco; mientras, la niebla se abre casi del todo y se ve lo lejano, siempre con algo de bruma. No quema nada.
- **Ceniza** flotando por todas partes, también bajo techo (con las partículas activadas).
- **Dentro de los edificios**, en todos los pisos: cordones trenzados que trepan por las paredes y cruzan los techos, hebras que
  cuelgan, nudos que brillan y enredaderas por el suelo. No estorban al andar.
- **Enredaderas** que brillan serpenteando por el suelo sin cortarse (suben por los desniveles de hasta tres bloques), e hilachas que suben despacio a tu alrededor.
- **Tejados y árboles** se deshilachan hacia arriba. Las **puertas** de la calle y el morro de los trenes están cosidos con aspas
  (es solo el dibujo: las puertas se abren igual).
- **Aldeanos y jugadores** llevan un dedal por sombrero.
- **Es siempre otoño** mientras dura: hierba seca y hojas rojizas.

**Bajo el mar**

Tu mundo, hundido (se anda y se construye igual: el agua es solo el dibujo):

- **Agua azul** a cualquier hora, casi negra de noche; se ve hasta unos 80 bloques. De día, **rayos de sol** a cielo abierto.
- **Bancos de peces** de cinco clases, **mantas** y **medusas** que brillan nadan a tu alrededor. Burbujas y plancton por todas partes.
- **Una ballena con su cría** pasa por encima cada minuto y pico, de día y de noche. Se la oye cantar.
- **Suelo:** praderas y bosques de algas que se mecen, corales, anémonas, estrellas, almejas con perla y, muy de cuando en
  cuando, un ancla o un cofre. Son adornos: se atraviesan y no se recogen.
- **Tejados:** algas que cuelgan de los bordes, corales y anémonas. **Puertas** de la calle: un timón de barco.
- **Dentro de los edificios**, en todos los pisos: luces, algas por las paredes, ojos de buey con un pez, estrellas, medusas que
  cuelgan del techo y algún cofre en los rincones.
- **Tranvía y trenes:** luces y un timón en el morro. **Aldeanos y jugadores:** escafandra de buzo.
- **No llueve ni hay tormentas** mientras dura, no se oyen pájaros y es siempre verano.

**El submarino** (tecla X, o el botón *Submarino* de la ventana *Mods*)

Se conduce como el trineo (W, S, A, D, Espacio, Mayús y Q para ir más deprisa), con estas diferencias:

- Sale en cualquier sitio donde quepa, también bajo techo, y se mete en el agua de verdad.
- Va más despacio, frena antes y no salta los obstáculos: se para contra ellos.
- Los **faros** alumbran lo que tienes delante.
- **Clic izquierdo:** un torpedo de burbujas hacia donde miras. Estalla al chocar, espanta a los peces y no rompe nada.
- **En red**, todos ven los submarinos y los torpedos de los demás.

**Cyberpunk**

Tu mundo, convertido en una ciudad del futuro donde nunca deja de llover:

- **Aire:** humo anaranjado de día y casi negro de noche, sin sol ni estrellas. Se ve hasta unos 105 bloques de noche y 140 de día.
- **Lluvia** siempre, también en el desierto. Es solo el dibujo: no apaga fuegos ni hace que los aldeanos se metan en casa. Si además llueve de verdad, los rayos son de color rosa.
- **Neones** en los bordes de los tejados y **letreros** que salen de las fachadas, en español y japonés, más grandes cuanto más alto es el edificio. Necesitan una pared de cuatro bloques o más.
- **Calles:** charcos que reflejan las luces, rejillas con vapor, farolas de aro y máquinas expendedoras. **Azoteas:** antenas y aparatos de aire.
- **Dentro de los edificios:** tiras de luz, pantallas, cables y lámparas de papel. **Puertas** de la calle: marco de neón.
- **Cielo:** tráfico de coches voladores, dos peces holograma y, cada minuto, un dirigible con anuncios.
- **Aldeanos y jugadores:** visor encendido y, a cielo abierto, paraguas con el mango de luz.
- **Música** de sintetizador, si tienes la música puesta.

**El coche volador** (tecla X, o el botón *Coche volador* de la ventana *Mods*)

Se conduce como el trineo (W, S, A, D, Espacio, Mayús y Q para el turbo), pero corre más y tiene faros. **Clic izquierdo:** una bengala de neón hacia donde miras; estalla en chispas y no rompe nada.
En red, todos ven los coches y las bengalas de los demás.

Si construyes o derribas algo, los adornos cambian con ello. Se adorna hasta 96 bloques alrededor (o hasta donde se vea). Las
bombillas brillan, pero no alumbran lo de alrededor. Para añadir otro modo: `DECOR_MODES`, en `js/decor.js`.

### Estaciones del año (tecla F8 o menú de pausa → *Estación*)

| Estación | Cómo se ve |
|---|---|
| **Primavera** | La hierba y las hojas, de un verde más vivo; florecillas de colores salpicadas por la hierba y alguna flor blanca o rosa en los árboles |
| **Verano** | Como siempre |
| **Otoño** | Las hojas de los árboles de hoja caduca, amarillas, naranjas o rojas (cada bloque la suya); la hierba, más parda |
| **Invierno** | Los árboles de hoja caduca, casi pelados (los abetos, los pinos y todos los setos siguen verdes); nieve encima de todo lo que da al cielo: suelo, tejados, copas, murallas... Bajo techo no hay (tampoco bajo uno de cristal: invernaderos, cúpulas), y junto a antorchas, faroles, hogueras y lava se derrite. Nieva en vez de llover. De lejos, el paisaje también se ve nevado |

Con **Automática**, pasan solas: cada estación dura los días de juego que diga *Opciones → Día y noche → Días que dura
cada estación* (3 al principio), y se funde poco a poco con la siguiente. Los mundos de antes empiezan en primavera.
El mundo no cambia: es solo cómo se ve (la nieve no son bloques), así que se puede cambiar de estación cuando se quiera.
La estación y el día en que va el mundo se guardan con la partida, y en red todos ven la del anfitrión.

En **invierno**, además:

- **Estanques helados:** el agua quieta a cielo abierto se hiela si el estanque es de hasta 800 bloques de superficie
  (fuentes, estanques, fosos pequeños). El mar, los lagos, los ríos y el agua que corre, no; ni bajo techo, ni junto a una
  antorcha u otra luz que dé calor. Se puede **andar por encima** (resbala un poco). Se **rompe** si caes fuerte sobre él
  (desde unos 3 bloques), con una explosión cerca o con una barca, y en menos de un minuto se vuelve a helar. Por debajo no
  hace de techo: se puede salir nadando.
- **Huellas** en la nieve: las tuyas y las de los animales cercanos. Se borran en algo más de minuto y medio (nevando, antes).
- **Vaho** al respirar, tú y los animales, si hace frío y estás a cielo abierto y lejos de una fuente de calor.

Todo es de ver y pisar: no cambia bloques ni se guarda. Se quita en *Opciones → Reglas del mundo → En invierno, los estanques
se hielan* y en *Opciones → Gráficos → Huellas en la nieve y vaho con el frío* (la calidad *Baja* quita lo segundo).

### Eco en cuevas y salas grandes

En un sitio cerrado, las explosiones, los golpes, los pasos y demás efectos resuenan. Cuanto más grande, más largo es el eco
(una habitación, apenas; una catedral o una cueva, bastante), y depende de las paredes: la piedra y el metal resuenan; la
madera, menos; la lana, la nieve y las hojas, casi nada. Al aire libre no hay. La música y los rumores seguidos (lluvia,
fuego, agua) no llevan eco. Se quita en *Opciones → Sonido → Eco en cuevas y salas grandes*.

### Vías y vagonetas (pestaña *Vías*)

- **Vía:** va sobre un bloque macizo y se une sola con las de al lado: recta, esquina (cerrada, de medio bloque) o
  cuesta de 45° (la siguiente, un bloque más arriba). En un cruce sigue recta en el sentido en que se puso.
- **Curvas de un clic:** un cuarto de vuelta de radio 1,5, 2,5, 3,5, 5,5 o 7,5 bloques, a la derecha o a la izquierda.
  Empiezan en la celda donde apuntas, hacia donde miras. Las **peraltadas** (radio 2,5 en adelante) se inclinan hacia
  dentro, hasta 12° en el centro de la curva, como en un tren de verdad: el raíl de fuera va más alto.
- **Cuestas suaves:** suben un bloque en 2 o en 4 (pon un escalón debajo del final).
- **Cuestas empinadas:** al revés que las suaves, suben 2 o 4 bloques en uno (la de 4, casi una pared). Ocupan una
  columna de celdas, una encima de otra: pon delante un muro de esa altura con la vía encima. Para subirlas, la vagoneta
  necesita ir lanzada; bajándolas, coge mucha velocidad.
- Las curvas y cuestas de un clic se quitan enteras al romper cualquiera de sus piezas, y se unen con la vía suelta.
- **Las vías se pisan:** andando por encima vas a la altura de los raíles, y las cuestas de 45° y las suaves se suben
  andando, como una rampa. Las empinadas (2 y 4 en 1) se **trepan**, como una escalera de mano: pegado a ellas, avanza
  o salta para subir, agáchate para quedarte quieto y, si no haces nada, bajas despacio. Los animales también las pisan.
- **Vagoneta:** con ella en la mano, clic derecho en una vía. Clic derecho en ella: te subes. **W** empuja hacia
  donde miras, **S** frena, **Mayús** te baja al lado de la vía. Clic izquierdo: un empujón; agachado, la quitas.
  Cae sola por las cuestas y cuesta arriba pierde velocidad; al final de la vía se para. En las peraltadas la vista
  se inclina con la vía. Si tomas una curva demasiado deprisa para lo que está peraltada, chirría, echa chispas y
  frena (la peraltada aguanta más velocidad). Se guardan con la partida.
- **Empujarla andando:** las vagonetas son macizas. Andando contra una por delante o por detrás, la empujas a tu paso
  (cargada, algo más despacio; un tren entero, más despacio aún) y sigue rodando al soltar. Por los lados chocas y no
  la atraviesas; encima te puedes poner de pie. Si es ella la que viene hacia ti, te aparta.
- **Velocímetro:** yendo en la vagoneta, encima de la barra se ve la velocidad en km/h (un bloque, un metro), con una
  barra (llena a unos 160 km/h). Se pone naranja mientras chirría en una curva.
- **Velocidad:** no tiene un límite fijo; la frena el aire, más cuanto más deprisa va. Con W se llega a unos 135 km/h;
  con vías impulsoras o cuestas largas, más (hasta un tope de seguridad de 216 km/h).
- **La vista gira con la vagoneta:** en las curvas giras con ella (y sigues pudiendo mirar alrededor con el ratón).
- **Vía impulsora:** se une como la vía normal. Con energía (al lado o en el bloque de debajo) acelera la vagoneta en
  el sentido en que va; si está parada encima, la lanza hacia donde iba (o hacia donde sigue la vía, si un extremo está
  cerrado). Sin energía la frena hasta pararla: con una palanca o un botón al lado se hace una **estación**. Varias
  seguidas dan más velocidad. Las impulsoras seguidas en la misma línea (también en cuesta) se pasan la energía: la que
  tiene energía enciende las de al lado, hasta 8 de distancia. Con una palanca a mitad de una tira de 17, se encienden
  todas; para una estación aparte, deja una vía normal entre ella y la tira.
- **Choques:** las vagonetas chocan entre ellas; la que va deprisa le pasa casi toda su velocidad a la otra. También en
  curvas y esquinas: rebotan cada una por su vía y no se quedan metidas una en otra.
- **Desvío (cambio de agujas):** se pone mirando hacia donde sigue la vía recta; la entrada queda detrás. Pon una vía a
  un lado para el ramal. Clic derecho lo cambia (traviesa naranja): la vagoneta que llega por la entrada se va por el
  ramal; otra vez, recto (traviesa blanca). Con un cable, una palanca o un botón al lado obedece a la energía: con
  energía, al ramal; sin ella, recto. Si hay vía a los dos lados, el ramal es el de la derecha.
- **Vía detectora:** da energía mientras tiene una vagoneta encima (se pone roja), como una placa de presión: a un cable,
  una lámpara, un pistón, una vía impulsora o un desvío de al lado. Se apaga un momento después de que se vaya. Sirve
  para abrir una puerta al llegar, encender una impulsora justo a tiempo o cambiar un desvío al paso de un tren.
- **Vía de descarga** (traviesa amarilla y negra): la vagoneta cargada que pasa por encima deja su carga al lado de la
  vía (a los dos lados, apilada hasta 3 de alto). Con energía no descarga y la deja pasar.
- **Vagoneta de carga** (con borde de madera): lleva hasta 9 bloques, que se ven dentro. Ctrl + clic derecho con un
  bloque en la mano lo carga; con otra cosa en la mano (o llena), descarga el último al lado de la vía. Una vía de
  descarga la vacía entera. Cada bloque la hace algo más pesada. Los explosivos y los fuegos artificiales van en la
  vagoneta normal. No te puedes subir si lleva carga.
- **En multijugador:** las vagonetas son las mismas para todos. Las mueve el anfitrión y los demás las ven moverse; los
  invitados pueden ponerlas, empujarlas (también andando), montarse y conducirlas, cargarlas, engancharlas, quitarlas y
  detonarlas. En una vagoneta solo va uno: si va otro montado, no te puedes subir ni quitarla. Poner, quitar y cargar
  vagonetas, como construir, solo si el anfitrión deja construir.
- **Enganchar vagonetas (trenes):** Mayús + clic derecho en una vagoneta (se pone dorada) y luego en otra, a menos
  de 3 bloques: quedan enganchadas con una barra. Lo mismo en dos que ya lo están las desengancha; en la misma otra vez,
  se cancela. Cada una se engancha como mucho a dos (la de delante y la de detrás). Las enganchadas van como un tren:
  guardan su distancia, la que empujas tira de las demás (la velocidad se reparte entre todas) y las cuestas, las
  impulsoras y los frenos afectan a todo el tren. Los enganches se guardan con la partida.
- **Cargar vagonetas:** con un bloque en la mano, **Ctrl + clic derecho** en una vagoneta vacía: lo lleva dentro (se
  ve asomando). Otra vez **Ctrl + clic derecho**: lo descarga, como bloque, al lado de la vía (a un lado, al otro o,
  si no hay sitio, encima de la vía). Cargada pesa el doble (arranca y frena más despacio y empuja más al chocar) y no
  te puedes subir. La carga se guarda con la partida.
- **Vagoneta con TNT** (en el menú, o una vagoneta cargada con TNT): estalla si choca fuerte (a más de unos 14 km/h,
  contra otra vagoneta o contra el final de la vía). Al pasar por una vía impulsora encendida se le enciende la mecha
  (1,5 segundos, parpadeando): así se lanza contra algo. Una explosión cerca la hace estallar también, en cadena. Para
  quitarla sin que estalle: Mayús + clic izquierdo, o descargarla.
- **Los demás explosivos en vagoneta:** barril de pólvora, cartuchos de dinamita, bomba de mecha, bomba incendiaria,
  mina, carga perforadora, carga de demolición, petardo, súper TNT y carga de corte se cargan igual (Ctrl + clic
  derecho) y funcionan como la de TNT: estallan al chocar fuerte, con la mecha de una vía impulsora encendida (la suya,
  entre 1 y 4 segundos) o en cadena; la **mina**, con cualquier golpe. El **detonador** también enciende las
  vagonetas cargadas que tenga a menos de 24 bloques. Cada uno estalla como lo haría puesto ahí: la incendiaria prende
  fuego alrededor, la perforadora abre un pozo bajo la vía y la súper TNT hace su gran cráter. Con su tamaño de
  siempre: la de demolición y la súper TNT, con el radio de serie (16 la súper); la carga de corte, sin pared a la que
  mirar, estalla como una bomba pequeña.
- **Fuegos artificiales en vagoneta:** el cohete y la batería se cargan igual. Se lanzan con el detonador, con la mecha
  de una vía impulsora encendida o con una explosión cerca (al chocar, no). La batería dispara sus tiros uno tras otro
  desde donde esté la vagoneta en cada momento: si va en marcha, deja una estela de cohetes a lo largo de la vía. Al
  acabar, la vagoneta queda vacía (no se rompe).
- **Sin apoyo (explosiones, derrumbes):** una vía suelta que se queda sin bloque debajo cae hasta el primer suelo
  macizo y sigue siendo vía; una curva o cuesta de un clic a la que le falta el apoyo (o una pieza) se rompe entera.
  Una vagoneta que se queda sin vía cae con el impulso que llevaba: si cae sobre una vía se engancha a ella; si no, se
  queda en el suelo (macizo; clic izquierdo para moverla un poco) hasta que le pongas una vía.
- **Pistón y vagoneta:** un pistón al final de la vía, mirando hacia ella, empuja la vagoneta que toca al sacar la cabeza.
- **Locomotora:** se pone como la vagoneta, con el morro hacia donde miras, y tira de las vagonetas que lleve
  enganchadas. Sin subirte, **clic derecho** la arranca (hacia donde miras, a tres cuartos de motor) y otra vez la para.
  Subido, **W** sube el regulador (hasta unos 72 km/h) y **S** lo baja; con el regulador a cero, W hacia el otro lado la
  pone en marcha atrás. Echa humo por la chimenea según el regulador. Pesa como tres vagonetas, así que arranca y frena
  despacio. En una **estación** (vía impulsora apagada) para en seco con todo el tren y espera: al darle energía (una
  palanca, un botón, una vía detectora...) sigue sola. El regulador, la marcha y el sentido se guardan con la partida.
- **Vagoneta cañón:** una vagoneta con un cañón de hierro encima. Subido en ella, el tubo apunta hacia donde miras
  (inclinado entre 10° hacia abajo y 40° hacia arriba); **clic izquierdo** dispara y la vagoneta retrocede por la vía.
  Tarda 2,5 segundos en recargar (se ve en el velocímetro). Teclas **1-3**: bala de hierro, barril explosivo o
  metralla. Los proyectiles son los de las armas de asedio: rompen lo que tocan (si las armas pueden romper bloques).
- En multijugador, la locomotora y el cañón también funcionan para los invitados (el disparo lo ven todos).
- Parámetros (gravedad, rozamiento, empuje, freno, velocidad máxima, agarre en curva, impulso, rebote): `CART`, al principio de
  `js/carts.js`. Las piezas: `js/blocks-v12.js`.

### Trenes y tranvía de tamaño realista (*Vías → Trenes y tranvía*)

Van por las mismas vías que las vagonetas, pero a escala: un bloque es un metro. Miden unos 2,2 de ancho y 3,2 de alto, como
un tren de vía estrecha, y se apoyan en dos bogies, así que en las curvas van cruzados sobre la vía, como los de verdad.

| Vehículo | Largo | Qué tiene |
|---|---|---|
| **Tranvía clásico** | 8,4 | Amarillo y blanco, con trole y letrero 28E. Dos cabinas. Sube cuestas de 45°. Hasta 50 km/h |
| **Locomotora de vapor** | 7 | Humo, bielas que se mueven y silbato. Hasta 79 km/h |
| **Ténder de carbón** | 4,4 | Para ir detrás de la de vapor |
| **Locomotora diésel** | 8 | La que más fuerza tiene. Hasta 108 km/h |
| **Automotor** | 10 | Coche con motor y dos cabinas. Hasta 100 km/h |
| **Coche de viajeros** | 10 | Te sientas dentro (clic derecho) |
| **Vagón abierto** y **plataforma** | 8 | Llevan 24 bloques, que se ven |
| **Vagón cerrado** y **cisterna** | 8 | De adorno |

- **Poner:** clic derecho en una vía, con el morro hacia donde miras. Necesita vía seguida para todo su largo. **Si apuntas
  cerca del extremo de un tren, se engancha solo a él.**
- **Conducir:** clic derecho te sube. **W** sube el regulador (hacia donde miras); **S** lo baja y, a cero, frena; **clic
  izquierdo**, bocina, silbato o campana; **Mayús** te baja, al andén si lo hay. Marcha atrás, en el tranvía y el automotor
  pasas a la otra cabina. Dos locomotoras en el mismo tren tiran juntas.
- **Sin subirte:** **Ctrl + clic derecho** la arranca (hacia donde miras) o la para. Sin nadie a los mandos frena sola antes del
  final de la vía, pero no ve a otros trenes: si los alcanza, choca.
- **Enganchar y desenganchar:** **Mayús + clic derecho** en uno y luego en otro (a menos de 4 bloques, por la misma vía). No
  se enganchan con las vagonetas. **Quitar:** Mayús + clic izquierdo.
- **Pintar:** **Ctrl + clic derecho** con una **lana** en la mano. El vagón abierto y la plataforma cargan la lana mientras les
  quepa: solo se pintan llenos.
- **Cargar:** **Ctrl + clic derecho** con un bloque en el vagón abierto o la plataforma. La vía de descarga los vacía.
- **Estaciones:** una vía impulsora apagada. El tren frena poco a poco hasta dejar encima el centro del primer vehículo y
  espera; con un pulso de energía (un botón) sale. Conduciendo, S hasta cero y luego W sale sin esperar.
- **Sitio:** el tren no choca con los bloques: los atraviesa. Deja libre un bloque a cada lado de la vía y 4 de alto. Un
  andén de un bloque de alto pegado a la vía queda a ras del suelo de los coches (menos en el tranvía, que va más bajo).
- **Curvas y cuestas:** para los trenes, de radio 7,5 o más (hay nuevas de **9,5** y **12,5**, también peraltadas); para el
  tranvía, desde 2,5. El desvío pequeño es una esquina cerrada: para los trenes largos, los **desvíos amplios**. Con vagones, mejor
  cuestas suaves (1 en 4).
- **Desvíos:** con un tren encima no se cambian; si los mueve la energía, cambian cuando ha pasado.
- **Desvíos amplios** (*Vías → Desvíos amplios*), de un clic, a derecha o izquierda: **a vía paralela** (12 de largo; el ramal
  sale a 3 bloques) y **en curva** (8 × 8, radio 7,5). El **desvío de tranvía** (4 × 4, radio 3,5) está en *Vía de tranvía*.
  - **Clic derecho** en cualquier parte lo cambia. La marca de la entrada: blanca, recto; naranja, por el ramal. El raíl por
    el que no se va, oscuro.
  - Con una palanca, un botón o un cable al lado de la entrada (la celda de la marca) obedece a la energía: con energía, al ramal.
  - Un tren que llega desde el otro lado, por el ramal que no toca, lo cambia él solo y pasa.
  - Dos **a vía paralela**, uno a la derecha y otro enfrente a la izquierda, hacen un apartadero para que se crucen dos trenes.
- **Catenaria** (*Vías → Vía de tranvía → Poste de catenaria*): pon los postes al lado de la vía, a 3 bloques como mucho; el
  brazo y el cable salen solos. El cable sigue la vía (curvas, cuestas y ramales) hasta el poste siguiente, si está a menos de
  28 bloques. Un poste entre dos vías echa un brazo a cada una. Es de adorno: el tranvía anda igual sin cable.
- **Vía de tranvía** (*Vías → Vía de tranvía*): los raíles embutidos en adoquín, con curvas de 1,5 a 5,5, cuestas y **Adoquín a
  ras de vía** para el resto de la calle. Se une con la vía normal y vale para todos.
- **En multijugador** los mueve el anfitrión y los invitados pueden conducirlos. En cada vehículo cabe una persona.
- Fuerza, velocidad, medidas y peso de cada uno: `TRAIN`, al principio de `js/trains.js`.

### Explosiones en cadena con las armas

Las explosiones de las armas (granada, bomba incendiaria arrojadiza, barriles y bombas de catapulta, balas de cañón,
cohetes...) ya no rompen la TNT ni los explosivos que pillan (súper TNT, dinamita, cargas...): los encienden, con poca
mecha, y estallan en cadena. También hacen estallar las vagonetas cargadas con explosivo. Aunque esté desactivado que
las armas rompan bloques.

### Puertas lógicas (pestaña *Energía → Puertas lógicas*)

Una losa con una flecha (hacia donde da la energía) y una letra. Al ponerla, la flecha mira hacia donde miras. Las
entradas son los lados: izquierda y derecha (mirando hacia la flecha) y detrás. Cuenta como entrada un cable encendido,
una fuente de energía (palanca, botón, placa, sensor, bloque de energía, vía detectora) o la salida de otra puerta que
apunte hacia ella. La salida es solo la celda de delante (enciende un cable, una lámpara, un pistón, una puerta de
hierro...). Encendida, la flecha se pone roja. Tarda una décima de segundo en cambiar, así que se pueden encadenar.

- **Y:** encendida si tiene energía a la izquierda **y** a la derecha.
- **O:** encendida si tiene energía en cualquiera de sus tres entradas.
- **NO:** encendida mientras **no** tenga energía detrás. Una NO con su salida llevada de vuelta a su entrada parpadea
  sola (un reloj).
- **O exclusiva:** encendida si tiene energía a un lado o al otro, pero no a los dos.

### Ascensor de plataforma (pestaña *Energía → Ascensores de plataforma*)

- **Ascensor de plataforma** (3 × 3) y **pequeño** (2 × 2): con él en la mano, clic derecho encima de un bloque. Queda
  una plataforma de tablas apoyada en él (la grande, centrada; la pequeña, hacia donde miras). Sube y baja por el hueco
  que tenga encima, a 3 bloques por segundo, y te lleva si vas de pie en ella.
- **Botón de llamada:** se pone en una pared de cada piso, a menos de 3 bloques de la plataforma. Clic derecho: llama a
  la plataforma a ese piso (el suelo que tiene delante el botón).
- **Clic derecho en la plataforma:** va al piso siguiente hacia arriba; desde el más alto, vuelve al más bajo. Los pisos
  son los de los botones de llamada y los dos finales del hueco (abajo, el suelo; arriba, dejando 2 bloques libres bajo
  el techo). Si el hueco no tiene techo, el piso más alto es el del botón de llamada más alto.
- Si se topa con un bloque (o con tu cabeza, al subir), para ahí. **Agachado + clic izquierdo**, se quita.
- Se guarda con la partida. En multijugador la mueve el anfitrión: todos la ven y pueden llamarla y usarla; ponerla y
  quitarla, solo si el anfitrión deja construir.
- No es lo mismo que los ascensores de bloque de la versión 7 (los de acero, dorado...: saltar encima te sube al siguiente
  de la columna).

### Derrumbes y explosiones más espectaculares

- Las explosiones (TNT, explosivos, armas) lanzan **cascotes**: trozos de lo que rompen, que salen volando, giran,
  rebotan contra el suelo y las paredes y se deshacen al cabo de unos segundos (o se hacen pedazos al chocar muy fuerte).
- Al empezar a caer un trozo de edificio (derrumbes realistas) se desprenden pedazos de sus bordes, y el escombro levanta
  **nubes de polvo** al llegar al suelo. Un derrumbe grande cerca hace **temblar la vista**, y la TNT también.
- **Suenan según lo que son:** la piedra da un golpe sordo y suelta piedrecitas, la madera suena hueca, el cristal estalla y
  tintinea, el hierro resuena, la tierra y la arena caen blandas, y en el agua chapotean. Los trozos grandes suenan graves y
  fuertes; los pedazos, agudos y flojos; de lejos, apagados y más tarde, y cada uno por el lado por el que cae. Antes de
  caer, el trozo cruje, y mientras cae un derrumbe grande hay un rumor de fondo. Parámetros: `HITS`, en `js/audio.js`.
- Los cascotes solo se ven: no cambian el mundo ni hacen daño. Con las partículas desactivadas (Opciones > Gráficos) no
  salen. Parámetros: `DEBRIS`, al principio de `js/debris.js`.

### Si la tarjeta gráfica falla

En equipos con poca memoria de vídeo, Windows puede reiniciar la tarjeta gráfica, o esta quedarse sin sitio para el
mundo. Antes, a veces se quedaba solo el cielo, sin bloques ni texturas. Ahora:

- Si la tarjeta se reinicia, el juego espera sin dibujar y, al volver, rehace el mundo entero. Si no vuelve en
  8 segundos, guarda la partida y ofrece recargar el juego (vuelves donde estabas).
- Si la tarjeta se queda sin memoria, o se reinicia más de una vez, el juego baja un paso la distancia de visión, lo
  avisa y rehace el mundo. Se puede volver a subir en Opciones.
- Cada vez se apunta en `saves/errores.txt` (qué tarjeta, la distancia, la resolución, los triángulos y la memoria),
  para saber qué pasó.

### Tejado automático sobre la planta de la casa, y a un agua y mansarda (*Más herramientas → Tejado*)

El tejado automático ya no cubre siempre el rectángulo de la selección: mira **la planta de verdad** de la casa (lo que
queda dentro de los muros, a la altura de lo alto de la selección). En una casa en **L**, en **U** o en **T** cada ala
lleva su tejado:

- **A dos aguas:** cada ala con la cumbrera a lo largo de su lado largo.
- **A cuatro aguas:** faldones por todos los lados, con limatesas en las esquinas y **limahoyas** en los rincones.
- **A un agua** (nueva): una sola pendiente que sube **hacia donde miras** al darle a *Hacer tejado*.
- **Mansarda** (nueva): dos hileras muy empinadas abajo y, encima, un tejado suave; a la francesa.

Con un bloque normal en la mano se cierran los hastiales y lo que queda entre lo alto del muro y el tejado. Si los
muros tienen huecos arriba del todo (la planta «se escapa»), o si marcas una plataforma sin muros, cubre la selección
entera, como antes.

### Pincel de terreno (*Más herramientas → Pincel de terreno*)

Para dar forma al suelo sin ir bloque a bloque. Elige el radio (de 2 a 12) y el modo; el juego vuelve y cada **clic
derecho** (mantenlo pulsado y ve moviendo la vista) trabaja donde apuntas, más fuerte en el centro que en el borde. Un
círculo verde marca su alcance.

| Modo (tecla) | Qué hace |
|---|---|
| **Subir** (1) | Levanta el suelo: montículos y colinas redondeadas |
| **Bajar** (2) | Lo hunde: hoyos, valles, estanques |
| **Allanar** (3) | Lo lleva a la altura de donde empezaste el trazo: corta lo alto y rellena lo bajo |
| **Suavizar** (4) | Iguala cada columna con las de al lado: quita escalones sueltos y picos |

- **[** y **]** cambian el radio; **1-4** el modo; **Retroceso** deja el pincel. Encima de la barra se ve el modo.
- Solo mueve **terreno** (hierba, tierra, piedra, arena, grava, arcilla, nieve...). Lo que tiene encima una casa, un
  árbol, una vía o cualquier otra cosa no se toca. Las flores y la hierba alta suben y bajan con el suelo.
- Lo que sube es del material de debajo (tierra bajo la hierba, arena bajo la arena) y arriba queda el de encima.
- **Ctrl+Z** deshace el trazo entero (todo lo que hiciste desde que pulsaste hasta que soltaste).

### Plataforma y terrazas con muros de contención (*Más herramientas → Plataforma y terrazas*)

Los muros son del bloque que tienes en la mano si es un bloque normal (adoquín, ladrillo, piedra...); si no, de
ladrillo de piedra.

- **Hacer plataforma:** marca con **Z** y **X** la zona, con la esquina de abajo **a la altura del suelo que quieres**.
  Queda llana a esa altura (corta lo que sobra, rellena lo que falta), y donde el terreno de al lado queda más alto o
  más bajo se levanta un **muro de contención**. Para asentar una casa en una ladera.
- **Hacer terrazas:** marca la ladera. Queda en **escalones** de 1 a 5 bloques de alto que siguen las curvas de nivel
  (como bancales), con su muro entre uno y otro.
- **Pretil:** un bloque más de muro por encima del suelo, en el borde de arriba de cada muro.
- Como el pincel, solo mueven terreno, y cada una se deshace con **Ctrl+Z**.

### Modo guía: levantar a mano una construcción guardada

En **Construcciones guardadas** (tecla **I**), el botón **Guía** de cada una la pone como un **holograma** para
construirla tú, bloque a bloque, en vez de pegarla:

1. Un recuadro cian enseña dónde quedará; **O** la gira. **Clic derecho** la deja fija.
2. Se ven en transparente, con su forma y su textura, **los bloques que faltan**; los que sobran o no son los que van,
   con un **recuadro rojo**. Cuando pones el bloque bueno, su hueco desaparece.
3. Encima de la barra: el **porcentaje hecho**, la capa más baja que falta y, si apuntas a un hueco, **el bloque que va
   ahí**. La **rueda** (clic central) en ese hueco lo coge a la mano.
4. En *Más herramientas → Modo guía* se puede ver **solo la capa más baja que falta**, para ir piso a piso.
5. **Retroceso** quita la guía.

### Regla y rejilla (*Más herramientas → Regla y rejilla*)

- **Regla:** clic derecho en un bloque y luego en otro. Una línea azul los une y encima de la barra salen los bloques
  de uno a otro en cada eje (contando los dos, como al construir: *5 × 4 × 4*), la distancia, la distancia en
  horizontal y la pendiente. Mientras no pones el segundo, mide hasta donde apuntas. Otro clic derecho empieza otra
  medida; **Retroceso** la quita.
- **Rejilla:** líneas en el suelo al que apuntas (48 × 48 bloques), una por bloque y una más marcada, en amarillo,
  cada 2, 4, 5, 8, 10 o 16. Van alineadas con el mundo, así que sirven para repartir columnas, ventanas o casas a la
  misma distancia. *Quitar rejilla* la quita.

### Casa completa (*Más herramientas → Casa completa*)

Una casa entera de una vez, sobre la planta que marques:

1. En el modo construcción (**G**), marca con **Z** y **X**, **en el suelo**, las dos esquinas de la casa (de 5 × 5 a
   48 × 48). Mejor en suelo llano; en una ladera, haz antes una **plataforma**.
2. Para una casa en **L**, en **U** o en **T**: dibuja antes en el suelo el contorno con una fila de bloques
   cualquiera (lana, tierra...) y marca con Z y X todo lo que ocupa. La casa sigue ese contorno; los bloques del
   dibujo se quedan en los muros.
3. **Tab** → *Casa completa*: elige las opciones y *Hacer casa*.

| Opción | Qué elige |
|---|---|
| **Estilo** | Un punto de partida que rellena las demás: de piedra, entramado (piedra abajo y madera arriba), enlucida con sillería, de ladrillo, de montaña y del sur (encalada). El material de los muros se elige aparte, y luego se puede cambiar cada opción |
| **Muros** | El material: ladrillo de piedra (también musgoso), toba, piedra de catedral (lisa, oscura), sillería, ladrillo, ladrillo romano, arenisca, mármol, granito, cuarzo, enlucidos, adobe, tablones, troncos... o **el bloque de la mano** |
| **Planta baja** | Otro material para la planta de abajo (y los cimientos), o como los muros |
| **Esquinas** | Otro material para las esquinas (sillería, troncos...), o como los muros |
| **Suelos** | Tablones de roble, abeto, abedul, roble oscuro o cerezo, parqué oscuro, piedra o mármol |
| **Tejado, forma e inclinación** | Cualquier material de tejado, a dos aguas, a cuatro aguas, mansarda o a un agua, y liso, suave o de aguja |
| **Ventanas** | De madera con contraventanas, de madera, blancas con contraventanas, paneles de cristal o sin ventanas |
| **Plantas** | De 1 a 4 |
| **Techo planta baja** y **de las de arriba** | La altura libre del suelo al techo: 2,5, 3, 3,5, 4 o 4,5 bloques. Con media altura el techo es una **media losa** (en la mitad de arriba del bloque), como se hacen a mano; con altura entera, un bloque entero del material del suelo. Con 4 o más, las ventanas son de dos de alto |
| **Chimenea** | Con chimenea y hogar, o sin ella |

La casa lleva cimientos hasta el suelo firme; muros; las ventanas repartidas por igual en cada tramo de muro, centradas
entre sus esquinas, con sus contraventanas por fuera; la **puerta** en el muro más cerca de donde estás, con una
antorcha al lado; **escalera de madera** pegada a un muro, de tantos escalones como sube cada planta, con el primer
escalón a un bloque del muro de enfrente; con más de dos plantas, los tramos van de ida y vuelta: al llegar arriba hay
un rellano y el tramo siguiente sube al lado, en sentido contrario, de modo que nunca queda encima del de abajo y no se
choca con la cabeza (si no cabe, de mano); un **farol** colgado del techo en cada planta; la **chimenea** (una hoguera junto a un muro y la chimenea
de piedra que atraviesa el tejado por donde es más alto, con su remate con tapa y una aguja) y el **tejado** con alero y
hastiales del material de los muros. Despeja la hierba, las flores y la tierra que estorben, pero no toca otras
construcciones. **Ctrl+Z** quita la casa entera, tejado y chimenea incluidos.

### Personaje en tercera persona: movimientos y lo que llevas en la mano

El muñeco (el tuyo en tercera persona, **C** o **F5**, y el de los demás jugadores en red) se mueve ahora como el de
las versiones nuevas de Minecraft:

- **Lleva en la mano derecha lo que tienes en la barra:** los bloques, pequeños y girados; las plantas, las antorchas
  y las cosas planas, de canto; el arco, de pie. Con algo en la mano, ese brazo va un poco adelantado.
- **Las armas, empuñadas:** espadas, dagas, hachas y mazas, cogidas por el mango, con la hoja de canto y algo levantada
  hacia delante; la lanza y la jabalina, por un tercio del asta. Las de fuego y la ballesta se **apuntan**: el brazo
  (los dos, en el arcabuz, el mosquete, el trabuco y la ballesta) levantado hacia donde mira la cabeza, con el arma
  cogida por la culata y el cañón por delante.
- **Golpe con el brazo** al romper, poner o atacar: sube por delante y baja cruzando, y el cuerpo acompaña el giro. Con
  un arma de fuego, al disparar, un golpe de retroceso hacia arriba.
- **La cabeza mira donde miras y el cuerpo va por su cuenta:** al andar se gira hacia donde vas (andando hacia atrás
  sigue de frente), y parado solo sigue a la cabeza cuando esta se gira mucho.
- **El paso** crece y se apaga poco a poco, y es más largo al correr. Parado, los brazos se mecen un poco.
- **Agachado** se inclina hacia delante; **volando**, piernas y brazos quietos; **sentado**, como antes.
- En red los demás ven lo mismo: lo que llevas en la mano, tus golpes y si vuelas.

### Las herramientas grandes ya no dan tirones

Rellenar, vaciar, pegar, el tejado, las terrazas... recalculaban la luz de antorchas y lámparas de **todo el mundo**
(unos 67 millones de celdas en un mundo de 512 × 256 × 512): un parón de casi medio segundo cada vez. Ahora solo la
recalculan en la zona tocada y hasta 15 bloques alrededor (lo más lejos que llega una luz): unos 8 milésimas de
segundo. La luz sale igual. Lo único que puede cambiar es el color de alguna celda que queda justo a la misma
distancia de una luz blanca y de una de color, que ya pasaba igual al poner bloques a mano.

### Pistones (pestaña *Energía → Pistones*)

- **Pistón:** con energía (palanca, botón, placa, sensor, cable o bloque de energía al lado) saca la cabeza y empuja
  hasta 12 bloques seguidos; sin ella, vuelve. Al ponerlo la cabeza mira hacia ti; mirando muy arriba o muy abajo, en
  vertical.
- **Pistón pegajoso:** igual, y al volver se trae el bloque que tiene pegado.
- Lo que no es macizo (plantas, antorchas, vías...) se rompe al empujarlo. No se mueven la roca madre, la obsidiana,
  las piezas de varios bloques (puertas, camas, portones, carteles, esculturas, curvas de vía...) ni otro pistón
  abierto. Los bloques movidos conservan su forma, su pintura y su agua.

### Más sitio para texturas

El atlas de texturas (la imagen donde están todas las casillas de 16 × 16 píxeles) pasa de 64 × 64 casillas (4.096) a
128 × 128 (16.384). Usa unos 12 MB más de memoria de la tarjeta gráfica y no se nota en los fotogramas. Se ve todo igual.

### Curvas: torres, muros curvos, arcos, bóvedas y escaleras de caracol (*Más herramientas → Curvas*)

En el modo construcción (G), con **Tab** (*Más herramientas*), apartado **Curvas**. Se hacen sobre la selección (Z y X)
con el **material de la mano**: sillería, piedra lisa, piedra, roca, ladrillos de piedra, ladrillos, ladrillo viejo,
mármol blanco y negro, ladrillos de mármol, piedra de catedral (normal, lisa y oscura), ladrillos de toba, toba pulida,
enlucido blanco, crema y ocre, arenisca (normal, cortada y roja cortada), cuarzo liso, adobe blanco, ladrillos de
piedra negra, granito, andesita y diorita pulidos, madera de roble, abeto y roble oscuro, hormigón blanco y hierro.

- **Torre o muro curvo:** un círculo del ancho de la selección (de 2 a 48) y de su alto, con el **grueso** elegido (1, 2
  o 3 bloques). Con **medio** se hace solo la mitad de allá (hacia donde miras: un ábside, un muro curvo) y con **cuarto**,
  la de allá a la derecha (una esquina redondeada). La curva es lisa, a 1/16 de bloque, no a escalones de bloque.
- **Arco:** marca el hueco entero, de su ancho (la luz, de 2 a 24) y su alto (hasta 32), entre dos muros: se rellena lo
  de encima de la curva y el hueco queda libre. **De medio punto**, **apuntado** o **rebajado**. Si el hueco es más bajo
  que el arco, se achata para caber. El grueso es el de la selección (de 1 o más bloques).
- **Bóveda:** marca el suelo de la bóveda (lo alto de los muros o los pilares), de 2 a 24 por cada lado. **De arista**
  (dos cañones que se cruzan, románica), **de crucería** (apuntada, gótica, con nervios por las diagonales y los bordes)
  o **de cañón** (a lo largo del lado largo).
- **Escalera de caracol:** marca un cuadrado de 3, 5, 7 o 9 de lado y el alto que quieras: un poste en medio y dieciséis
  peldaños por vuelta (cuatro bloques de alto por vuelta). Los peldaños son de un cuarto de bloque: se suben andando.

Todo se pone solo donde no hay nada y **Ctrl+Z lo quita de una vez**. Las piezas son bloques normales (se rompen una a
una, se copian, se giran, se pegan y se guardan con su forma) y **se pintan por fuera o por dentro**, como las cúpulas.

### Estilos: japonés, modernista, romano, mediterráneo y nórdico

Cada cosa está en la pestaña de lo suyo (pinturas en *Pinturas*, tejados en *Tejados*, puertas en *Puertas y ventanas*,
etc.). Los conjuntos «de un clic» (torii, puente, acueducto, galería) se ponen de cara a ti, con el borde izquierdo donde
apuntas: deja el sitio libre.

- **Japonés:**
  - Tejado de **teja japonesa** (kawara) con todas las piezas y un **alero curvo** que se levanta hacia el borde.
  - **Torii** y **puente arqueado** (7 de largo y 3 de ancho) de un clic, en *Puertas y ventanas → Portones y puentes*,
    y **barandilla japonesa roja** (*Formas*).
  - **Shoji:** bloque, panel y puerta (papel que deja pasar la luz).
  - **Linternas de piedra:** la alta y la baja (yukimi).
  - **Pinturas:** tatami y arena rastrillada (suelos), papel washi, seigaiha y asanoha (papel pintado), tablas de
    hinoki, y el biombo de grullas y nubes (motivo grande).
  - **Muebles y jardín:** mesa baja, zabuton (cojines), biombo dorado, bonsái y piedra de jardín zen.
- **Modernista:**
  - **Trencadís** en cuatro paletas (pinturas: con las curvas, salen las fachadas onduladas).
  - **Suelos:** baldosa de panot y baldosas hidráulicas; **rosetón de trencadís** (motivo grande).
  - **Tejado de escamas vidriadas** y **cruz de cuatro brazos** (*Tejados → Remates*).
  - **Chimeneas retorcidas** (se apilan) y **remate de yelmo** (el humo sale por los lados).
  - **Columna inclinada:** se inclina hacia donde miras y, apilada, sigue inclinándose hasta cuatro tramos.
  - **Barandilla de forja modernista**, **vitral** (bloque y panel), **puerta modernista** y **banco ondulado de
    trencadís** (*Ciudad*).
- **Romano:**
  - **Columnas dórica, jónica y corintia** (apiladas, basa abajo y capitel arriba).
  - **Tramo de acueducto** de un clic: puestos en fila, el acueducto de dos pisos de arcos.
  - **Travertino**, **ladrillo romano** y **opus reticulatum**, con escaleras, losas y muros; **teja romana**.
  - **Pinturas:** pintura pompeyana; opus sectile y mosaico de nudos (suelos); mosaicos de delfines y de Medusa
    (motivos grandes).
  - **Termas:** hipocausto y labrum. **Objetos:** ánfora, triclinio, trípode de bronce con fuego y busto.
- **Mediterráneo:**
  - **Cal blanca** y **piedra seca**, con escaleras, losas y muros (el pretil de los tejados planos).
  - **Pinturas:** encalado, zócalo azul y zócalo ocre encalados, azulejo de mar; suelos de baldosa de barro y
    chokláki (guijarros en ondas).
  - **Puertas de lamas** azul y verde; **maceta de pared con geranios**; **cañizo** (sombrajos y pérgolas: abajo o
    arriba del bloque); **pozo encalado**. Para las cúpulas azules de las islas, una cúpula para pintar con pintura azul.
- **Nórdico:**
  - **Madera alquitranada**, con escaleras, losas y muros.
  - Tejados de **tejas de madera** y de **turba** (con su hierba), con todas las piezas.
  - **Cabeza de dragón tallada** (*Tejados → Remates*), **puerta tallada**, **talla de lacería nórdica** y **nudo
    nórdico** (motivo grande).
  - **Tramo de galería de madera** de un clic (arquitos sobre postes; en fila, la galería).
  - **Alfombra de piel**, **banco tallado**, **escudo pintado** y **piedra rúnica**.

### Retoques

- **Barrotes de hierro** y **barandilla de forja modernista** en 3D: barrotes de verdad con pasamanos arriba y abajo (en
  la modernista, con las curvas de forja hechas de piezas). Se unen igual que antes con los de al lado y con los bloques.
- **Columnas más gruesas:** las romanas, de medio bloque de fuste, con la basa y el capitel a juego; las nazaríes y las
  califales, también más anchas.
- **Cúpulas:** en *Arquitectura* quedan las cúpulas para pintar (de todos los perfiles y medidas), las de mocárabes y
  las de baño. Las de cada material ya no salen en el menú: con una cúpula para pintar y un revestimiento de tejado
  (*Pinturas → Tejados*: pizarra, pizarra azul imperial, escamas, tejas, bronce, oro, cobre, verdín, zinc) se hace lo
  mismo, por fuera y por dentro a la vez si se quiere. (Las que ya estén puestas en una partida siguen igual.)
- **Linterna de cúpula en dos piezas:** **cuerpo** (pilares, arcos y cornisa) y **tejadillo**, que se apilan y bajan
  solas hasta tocar la cúpula. Cada una se pinta entera de un clic, así que el cuerpo y el tejadillo pueden ir de
  colores distintos (por ejemplo, cuerpo de piedra y tejadillo de oro). La grande de 2 × 2 se pinta también por pisos:
  abajo el cuerpo, arriba el tejadillo.

- **Columnas pintables:** la nazarí, las pareadas, las califales, las romanas, la inclinada y las de fundición. Como
  las cúpulas, un clic pinta la columna entera (todos sus lados, sin rayas) y, agachado, toda la columna apilada (solo
  la columna: no se pasa a una cúpula o una pared de al lado). Las de basa, fuste y capitel por piezas ya se pintaban.
- **Valla y barandilla de cada estilo:** la modernista, la japonesa, la de metal y la negra de antes van por el centro
  del bloque y se unen con las de al lado: son vallas, y ahora se llaman **verja de forja modernista**, **valla japonesa
  roja**, **valla de metal** y **valla negra**. De cada estilo hay además una **barandilla recta** y una **barandilla de
  escalera** que funcionan como las de hierro: la recta va al borde del bloque hacia el que miras, hace esquinas (con
  curva o, con clic derecho, con pilar), en U y cerradas; la de escalera sigue la escalera, va al lado que da al vacío
  (clic derecho: al otro) y empalma con la recta del rellano a la misma altura. Modernista con barrotes y eses de forja,
  japonesa con pasamanos grueso, travesaños y pilares con remate, y las de metal y negra lisa, de barrotes. En el menú,
  detrás de su valla.
- **Barandillas pintables:** todas (rectas, de escalera, modernista, japonesa, de metal, negra) y los barrotes de
  hierro. Un clic pinta la pieza entera; agachado, toda la barandilla seguida.

### Chimeneas que se curvan

- **Conducto de chimenea** (*Tejados → Chimeneas*), de ladrillo, piedra, ladrillo de toba, piedra de catedral,
  trencadís y blanco. Se une solo con los conductos de al lado, también tumbado, así que el tiro no tiene que ir recto
  del fuego a la salida: sube, gira, va de lado por debajo del tejado y vuelve a subir donde quieras.
  - Donde solo gira (de subir a ir de lado, o al revés) hace un **codo curvo**; dos codos seguidos, un **desvío en S**.
  - Se abre por abajo hacia el fuego o la chimenea de debajo, y por arriba hacia otra chimenea o un remate. Sin
    conductos al lado es un tiro recto, como la chimenea de siempre.
  - **El humo sigue el conducto:** sube donde puede y, si no, va de lado hacia donde el conducto lleva a una salida
    (si hay ramas, por la que sale, no por la que acaba cerrada). Sale por el remate.
  - Dos conductos pegados se unen: para dos tiros separados uno al lado del otro, usa la chimenea de siempre.
  - Se pinta entero de un clic (agachado: todo el conducto seguido).
- **Remates nuevos**, en ladrillo, piedra, ladrillo de toba y piedra de catedral: **de tejadillo** (a dos aguas de
  pizarra), **de capuchón** (pirámide escalonada, como en La Mancha), **alpujarreño** (laja de pizarra sobre piedras),
  **de cornisa** y **con cañón de barro**. Y de chapa: **en H** y **de caperuza**. Los de tejadillo, capuchón,
  alpujarreño, H y caperuza echan el humo por los lados; los de cornisa y cañón, hacia arriba.

### Lo que se mueve

La parte fija es el bloque; la que se mueve (agujas, campana, aspas, rueda) se dibuja aparte y se anima hasta a unos
70 bloques. No choca con nada: las aspas y las ruedas se atraviesan. Cada jugador la ve moverse por su cuenta.

- **Relojes:** el **reloj de pared** y el **reloj de pie** (este, con su péndulo) tienen ahora las agujas a la hora del
  juego. El de pie es de un bloque (cabe en una repisa o una mesa); **con otro reloj de pie en la mano, clic
  encima** y pasa a ser **alto**, de dos bloques: caja con zócalo y péndulo largo, y el capitel con la esfera arriba. Y el
  de pared, **con otro reloj de pared en la mano, clic en él**: pasa a ser **grande**, con una esfera mayor y, debajo,
  colgando, la caja con el péndulo (hace falta un bloque libre debajo). Nuevo: el **reloj de torre** (*Adornos*), de **1 × 1, 2 × 2, 3 × 3, 4 × 4 o 5 × 5**: una esfera de un clic
  contra una pared. **Clic derecho** en cualquier pieza la **ilumina** (da luz y se ve clara de noche); otro, la apaga. En los impares, la pieza del medio va donde apuntas y las agujas, en su centro; en los pares, donde apuntas
  va la de arriba a la izquierda de las cuatro del medio, y las agujas giran en la esquina donde se juntan.
- **Campanas** (*Adornos*): **campana** y **campana grande**, con su yugo; cuélgalas de un dintel o una viga. Clic
  derecho: se balancean y suenan cada vez que llegan a lo alto, cada vez menos hasta pararse. La grande, más grave, se
  oye más lejos y cuelga hasta el bloque de abajo.
- **Molinos** (*Energía*): **aspas de molino** (cuatro aspas de lona de cinco bloques, como las de La Mancha) y
  **molino multipala** (de chapa). Se ponen en la pared (o en el frente de una torre), con el eje hacia fuera; giran
  siempre, y más deprisa con temporal.
- **Norias** (*Energía*): **rueda hidráulica de madera** (con palas, 5 bloques de alto) y **noria de cangilones**
  (con cántaros de barro, 7 de alto). En una pared, con la rueda delante; giran si hay agua debajo, donde llegan las
  palas o los cántaros, y se paran poco a poco si se la quitas.
- **Tamaño:** las aspas, el multipala, las norias y las campanas salen grandes; **con la misma pieza en la mano, clic
  encima** pasa a mediano, a pequeño y otra vez a grande (las campanas pequeñas suenan más agudas). Las ruedas y las
  aspas se acercan a la pared al encoger, para seguir tocando el eje; una noria pequeña llega menos abajo, así que el
  agua tiene que estar más cerca del eje. Se guarda en la partida y se copia con ellas.

### Más cosas que se mueven

- **Campanas:** cuando tocas una, la oyen también los demás jugadores. Y las que tengan un **reloj de torre** a menos de
  32 bloques **dan la hora**: tantas campanadas como la hora (de 1 a 12) y una a las medias.
- **Aspas y ruedas:** ya no se atraviesan: si te metes en su disco, te empujan hacia fuera. Las grandes (aspas,
  multipala, norias, tiovivo, noria de feria) se ven moverse desde unos 160 bloques.
- **Noria que saca agua:** la de cangilones, girando, vierte en una **acequia** que esté junto a lo alto de la rueda (a un
  bloque o dos de ella, a la altura de arriba o uno más abajo), y caen unas gotas al verter.
- **Piedra de molino** (*Energía*): la muela de arriba gira mientras haya a menos de 8 bloques unas aspas, un multipala,
  una rueda hidráulica o una noria girando, y suelta un poco de harina.
- **Relojes de torre:** con uno en la mano, clic en otro ya puesto: pasa a la medida siguiente (de 1 × 1 a 5 × 5, y vuelta),
  con las agujas en el mismo sitio y encendido si lo estaba (si cabe).
- **Veleta giratoria** (*Tejados → Remates*): la flecha con el gallo se vuelve hacia donde sopla el viento.
- **Rastrillo** y **puerta de garaje** (*Puertas y ventanas → Portones y puentes*): pon las piezas en el hueco (una reja
  o una persiana de chapa, de las medidas que quieras) y, a menos de 3 bloques, su mando: **torno de rastrillo** o
  **pulsador de puerta de garaje**. Clic derecho en el mando: suben todas las piezas que se tocan (y se puede pasar); otro
  clic, bajan y vuelven a cerrar.
- **Fuente danzante** (*Ciudad*): una pila con un chorro recto en medio y ocho en arco alrededor, con el agua de los
  surtidores regulables. Baila un programa que cambia cada 6 segundos: pulso (todos a la vez), ola (la altura da la
  vuelta), cruce (hacia dentro, por encima del centro), estallido (de nada a lejos) y alternos (lados y esquinas por
  turnos). Los arcos salen fuera de la pila y caen hasta unos 2,5 bloques: déjale sitio alrededor. Varias en una plaza
  bailan a la vez.
  **Clic derecho** en ella: el siguiente modo: *automático* (el programa), cada uno de los cinco bailes suelto, *fija*
  (baja, media o alta: los chorros quietos) y *parada*. Se guarda con la partida y se ve igual en multijugador.
- **Tiovivo** y **noria de feria** (*Ciudad*): el tiovivo, con su toldo de gajos rojos y blancos, gira con sus caballitos subiendo y bajando; la noria de feria
  gira con sus doce cabinas siempre derechas. Con la misma pieza en la mano, clic encima: más pequeños.
- **Banderas:** las *ondeantes* y las *grandes* ya ondeaban (con las texturas animadas activadas, en *Opciones*).

### Agua

- **Corriente:** el agua que corre arrastra al nadar río abajo (y, donde cae, tira hacia abajo).
- **Cascadas:** al pie, además de las gotas, sube una neblina blanca.
- **Barca de remos** (*Ciudad*): ponla en el agua y clic derecho para subirte. **W** y **S**, avante y atrás; **A** y
  **D**, girar. Solo navega por el agua. **Mayús** para bajarte: vuelve a ser un bloque donde estés. Si guardas navegando,
  se guarda donde esté. (En red, los demás ven la barca cuando te bajas.)

### Luces que se encienden solas

- **Farolas** (la farola, los faroles de colores y los faroles grandes): se encienden solas en cuanto empieza a
  ponerse el sol (también en *Siempre atardecer* y con lluvia o niebla) y se apagan cuando ya ha amanecido. (En red, las
  cambia el anfitrión.)
- **Velas** al aire libre: con tormenta, el viento las va apagando. Clic derecho en una apagada la enciende.

### Gótico, barroco y colonial

- **Gótico:** sillería gótica (con escaleras, losa y muro), pilar gótico de haz, **rosetón con vidrieras** (de 2 × 2, 3 × 3, 4 × 4 o 5 × 5, de un
  clic; el muro alrededor va incluido) y **ventana ojival con vidriera** (1 × 2), **arbotante** (2 × 2), **gárgola**,
  **pináculo gótico**, **bóveda estrellada** (*Pinturas → Techos*) y **sillares fingidos**.
- **Barroco:** piedra dorada barroca, **columnas salomónicas** de mármol y doradas, **retablo dorado** (motivo grande),
  **yesería barroca**, **pan de oro**, **hornacina** y **ménsula de volutas**.
- **Colonial:** **cantera rosa**, **encalado añil** y **encalado ocre**, **azulejo y suelo de Talavera**, **balcón
  cerrado de madera**, **reja voladiza**, **portón colonial tachonado** y **pie derecho con zapata**.
- **Balcones** (*Puertas y ventanas → Ventanas y contraventanas*): **balcón cerrado de madera** (con celosía, como los de
  Lima y Canarias), **miradores acristalados** (como las galerías de A Coruña) en blanco, verde de forja y madera, y
  **balcón canario abierto** (de balaustres torneados).
  - Clic en una pared: se pone de dos alturas (abajo el cuerpo, con sus ménsulas; arriba la cristalera o la celosía con
    el tejadillo). Hace falta un bloque libre encima.
  - Puestos en fila se unen en un **balcón corrido** (los laterales, solo en los extremos). Con el balcón en la mano,
    **clic en un lateral** pone otro al lado, y **clic encima**, **un piso más** (de cristalera o celosía): galerías de
    tres o más alturas. También se puede poner otro balcón en la pared justo encima (cada piso con su zócalo). El
    tejadillo y la cornisa quedan solo arriba del todo, y las ménsulas, abajo.
  - **Se puede entrar:** abre la pared de detrás (una puerta de dos bloques) y no se cae, porque le basta la pared de
    debajo o de encima del hueco, o estar en fila con otro. Dentro, el suelo y el frente te sostienen (en el canario, la
    barandilla a la cintura).
  - Se pintan enteros de un clic (agachado: todo el balcón).
- **Miradores poligonales** (junto a los balcones): **mirador octogonal** (medio octógono, lados a 45°) y **mirador
  hexagonal** (medio hexágono, a 60°), de tres bloques de ancho y dos de alto, de un clic contra una pared (el del medio
  donde apuntas). Entre lo medieval y lo modernista: base de piedra en saledizo sobre ménsulas escalonadas, cristaleras
  con carpintería de hierro verde y una franja alta (transparente; con el vitral modernista en la mano, de vidriera de
  colores), cornisa de piedra y tejado de cobre con verdín (sube medio bloque por encima, como las ménsulas bajan medio por debajo;
  sin remate, para que le pongas el que quieras). Con el mirador (o
  una de sus piezas) en la mano, **clic encima**: un piso más a todo lo ancho (el tejado, solo arriba del todo). Se
  puede entrar, como en los balcones, y se pinta entero. La ventana llega hasta arriba del bloque y contra la pared lleva
  jambas de piedra a los lados: dos miradores juntos, o uno junto a una pared o al borde del hueco, no dejan ranuras.
- **Piezas sueltas de los miradores poligonales:** cada uno trae en el menú, detrás, sus tres piezas (**lado
  izquierdo**, **centro** y **lado derecho**, vistos desde la calle), de dos de alto. Para uno **más ancho**: un lado,
  tantos centros como quieras y el otro lado (los centros seguidos se juntan en un frente recto). Con la **rueda** (clic
  central) en una pieza ya puesta, se copia esa pieza.
- **Balcones y miradores, por partes:** con una pintura se pinta solo la parte donde haces clic: la carpintería (o la
  madera), las molduras y remates (y las jambas de los poligonales), la piedra o el tejado (agachado, esa parte en todo el balcón o mirador seguido).
  **Por dentro y por fuera, aparte:** si haces clic en una cara de dentro (el suelo, la cara de dentro del antepecho, el
  techo...), se pinta solo por dentro; en una de fuera, solo por fuera.
  **El cristal** sale transparente; él y **la vidriera**, con un **cristal de color** en la mano (clic derecho, agachado
  o no), se tiñen de ese color en todo el balcón, y se pueden volver a teñir cuantas veces quieras; con el **cristal**
  sin color quedan transparentes, y con el **vitral modernista**, la vidriera de colores. La rasqueta quita la
  pintura de la parte apuntada.
- **Acueducto:** el tramo lleva ahora encima su **acequia** (de la misma piedra), que se une con las de los tramos de al
  lado y con cualquier otra acequia: el agua corre por lo alto. Y se pinta: un clic, la pieza; agachado, todo el acueducto.
- Las columnas y el pie derecho se apilan (la basa abajo, el capitel o la zapata arriba del todo) y se pintan enteros.

### Buscador del menú

- Encuentra también sin plurales («relojes» → «reloj») y por el nombre del grupo («chimeneas» saca todo el grupo).
  Primero salen los que empiezan por lo que escribes. Al pasar el ratón por un bloque, dice en qué pestaña y grupo está.

### Jardines

- **Parterre bordado** (motivo grande de suelo: volutas de boj sobre grava) y **grava de jardín** (*Pinturas → Suelos*).
- **Laberinto de setos** (*Más herramientas → Jardín*): marca el suelo con Z y X (y el alto, si quieres muros de más de
  dos) y lleva en la mano el seto. Cada vez sale uno distinto, siempre con salida; entrada y salida en lados opuestos. Al
  lado del botón se elige el **ancho del camino**: 1 o 2 bloques (los muros, siempre de 1; se recuerda).
- **Estanque:** **nenúfares con flor** rosa y blanca (*Naturaleza → Agua y líquidos*). El borde redondo, con *Curvas*:
  una torre de un bloque de alto alrededor del agua.
- **Pérgolas** de madera y blanca (*Formas → Vigas y postes*): el emparrado de arriba, sobre postes o columnas.

### Interior

- **Chimeneas de salón** de mármol y de piedra (*Luces*): la boca hacia ti; clic derecho la enciende o la apaga, como
  la hoguera. Encendida alumbra, crepita y echa humo por un conducto puesto encima.
- **Hammam:** banco de mármol, pila de abluciones (en la pared) y suelo de mármol del hammam; de techo, la cúpula de
  baño con lucernarios.
- **Relojes** de pared y de pie, **espejos** de marco dorado y veneciano (*Adornos*), y **lámparas de pie** de bronce y
  blanca (*Luces*).

## Novedades de la versión 11

### Sitio para muchos más bloques

Cada partida guarda el mundo como una lista de números, uno por bloque. Los bloques del juego iban del 1 al 8.191 y los
del editor de bloques empezaban en el 8.192, así que el juego se había quedado casi sin números (51 libres). Desde la
versión 11 los bloques del editor empiezan en el **32.768**: el juego tiene unos **24.600 números libres** y el editor,
sitio para **512 bloques** propios.

**Las partidas de antes siguen valiendo.** Al abrirlas, si tienen bloques del editor, se pasan solos a su sitio nuevo
(también los de la barra de objetos, las construcciones guardadas, las plantillas del editor de elementos y la fila de
recientes); los bloques del juego no cambian. La primera vez que se guarda una partida de antes, queda una copia intacta
en `saves\antiguas\`. Una partida guardada con la versión 11 que tenga bloques del editor **no se verá bien en la
versión 10** (le saldrían como bloques desconocidos): para la 10, usa sus propias partidas o la copia de `antiguas\`.

No cambia nada al jugar: ni el rendimiento ni el tamaño de las partidas. Convertir una partida grande cuesta unas
decenas de milisegundos, una sola vez.

### Verjas y farolas en rojo, verde y negro

Además de hierro, oxidado, fundición, blanco y dorado, todas las piezas de verja y de farola están en **rojo cobrizo**,
**verde inglés** y **negro mate**: verja de lanzas, puerta de verja alta y baja, poste de verja, verja de escalera,
barandillas, farol (de pie y colgado), brazo, curva y barra de farola; y el mobiliario de parque. En el menú, cada pieza
sale con todos sus colores seguidos, siempre en el mismo orden: hierro, oxidado, fundición, blanco, dorado, rojo, verde y
negro.

### Verja de escalera

La verja de lanzas inclinada, para ponerla **encima de una escalera** (en *Formas → Verjas y púas*, en los ocho
colores). Sube sola hacia donde sube la escalera. Sobre el peldaño alto va **igual de alta que la verja del rellano**
(mismas puntas y travesaños), y sobre el bajo baja en rampa hasta la del rellano de abajo: empalma con las dos y con la
siguiente verja de escalera. Las lanzas van a la misma separación que en la verja recta, cada una apoyada en su peldaño.
Como la balaustrada de escalera, va centrada en su bloque: para dejar el paso libre, ponla sobre la columna de escalones
del borde, o usa la barandilla.

### Barandillas de escalera y rectas

En *Formas → Vallas y barandillas*, en los ocho colores de las verjas: pasamanos moldurado, friso con bolitas, barrotes
con collarín (en la recta, sobre un zócalo; en la de escalera, dos por peldaño) y un **pilar con bola** donde arranca y
donde acaba.

- **Barandilla de escalera:** encima de una escalera, pero **pegada a uno de sus bordes**, así que deja el paso libre.
  Sube sola hacia donde sube la escalera y se pone en el borde que da al vacío (si a un lado hay pared o más escalera y
  al otro no). **Clic derecho** la pasa al otro borde. Nunca va más alta que la recta: su pasamanos empalma a la misma
  altura con el de las rectas de los dos rellanos.
- **Barandilla recta:** para los rellanos y los tramos llanos; va en el borde del bloque hacia el que miras al ponerla.
  Hace **esquinas curvas**: en la esquina pon una en cualquiera de los dos bordes, y si en el bloque de al lado, hacia
  dentro, la barandilla va por el otro borde, las une con una curva. Así se rodea un rellano o un balcón. También en un
  solo bloque: con una barandilla recta en la mano, haz clic en una que ya esté puesta **mirando hacia otro borde
  perpendicular al suyo**, y pasa a ocupar los dos, con la curva, girada para seguir a las barandillas que ya tenga al
  lado. Otro clic mirando a un tercer borde la convierte en una **U** (dos curvas), y otro más la **cierra** (cuatro).
  Mirando al **borde de enfrente** pone la segunda en el mismo bloque: para un paso de un bloque de ancho, que con un clic
  hacia el final se remata en U. **Clic derecho** en una esquina, U o cerrada cambia las curvas por un **pilar en cada
  esquina**, y al revés. En las
  esquinas **hacia dentro** (un rellano en forma de L) también: las dos barandillas, en bloques en diagonal, se unen
  con un cuarto de vuelta, sin pilares.
  Y cada extremo se une solo con lo que tenga al lado: si la de al lado va por el borde que comparten los dos bloques,
  hacen un **codo** con curva (para una **S**); y en diagonal, la curva hacia dentro, también junto a una esquina hecha
  con clic. Así la barandilla puede bordear un **bordillo en dientes de sierra**: en cada bloque una esquina con clic, y
  entre uno y otro se curva sola. El **clic derecho** cambia el diseño de cualquier barandilla recta (también de una
  sola) entre curvas y pilares: sus esquinas y sus uniones con las de al lado. Una unión entre dos (codo o curva hacia
  dentro) lleva pilar si cualquiera de las dos está con pilares. (Para poner un bloque pegado a una barandilla recta,
  agáchate con Mayús, como con las puertas.)
- **Sobre losas:** la barandilla recta baja hasta apoyarse en la losa, como los demás objetos. Solo se une con las que van
  a su misma altura: si una fila pasa de losas a bloques enteros, cada tramo acaba en su pilar en el escalón. La de
  escalera no baja: va sobre la escalera.

Seguidas (de escalera una tras otra, o rectas en el mismo borde) hacen un pasamanos continuo, sin pilares entre medias.
Donde una de escalera se une a una recta del rellano de arriba o de abajo queda **un pilar entre las dos**.

### Bordillos bajos

En *Formas → Bordillos bajos*, en 16 materiales (piedra, roca, ladrillo, mármol, arenisca, granito, sillería...): una
barandilla muy baja y maciza, de la mitad de alto que una losa, para bordear estanques, parterres y caminos.

- Va por el **lado** del bloque hacia el que miras al ponerla. **Clic derecho** la pasa al **centro**, otro clic al lado
  de enfrente, y otro, otra vez al centro.
- Los que pongas junto a uno que va por el centro van también por el centro, y se unen solos en esquinas, en T y en cruz.
- Por el lado, las **esquinas se cierran solas**, hacia fuera y hacia dentro. Para poner dos o más lados en un mismo
  bloque: con un bordillo igual en la mano, clic en el que ya está, mirando hacia el lado que falta.
- Sobre una losa baja hasta apoyarse en ella. Para poner un bloque pegado a un bordillo, agáchate con Mayús.
- **Se pinta:** un clic pinta la pieza entera; agachado (o Ctrl), todo el bordillo seguido.

### Escaleras con giro

**Escaleras con giro** (en L o en U): pon la barandilla de escalera en el lado de fuera de cada tramo y, en el rellano,
barandilla recta en esquina (con clic, mirando al otro borde; en una U, una esquina en cada bloque del rellano). Rodea
el rellano y enlaza los dos tramos, con un pilar en cada unión.

### Mobiliario de parque

En *Ciudad → Mobiliario de parque*, a juego con las farolas, en fundición, blanco, dorado, rojo, verde y negro:

- **Banco de parque:** patas y brazos de hierro, asiento y respaldo de tablas. El respaldo queda al otro lado de donde
  estás al ponerlo. Varios seguidos, mirando al mismo lado y a la misma altura, **se unen en un banco largo**: las tablas
  siguen de uno a otro, los brazos quedan solo en los extremos y en cada unión hay una pata. Y **en esquina**: pon un
  banco justo delante de otro, girado 90 grados, y el de detrás hace de esquina, con el respaldo por los dos lados (así
  se rodea una fuente o una plaza).
- **Banco individual de parque:** el mismo banco, pero no se une aunque lo pongas junto a otro.
- **Papelera**, **fuente de parque** (columna, pila con agua y caño, con un **chorro** que sube y cae en
  cuatro chorritos a la pila: el agua corre por él y salpica un poco donde cae; con *Texturas animadas* desactivado en
  las opciones, el chorro se queda quieto) y
- **Fuente adosada:** la que va pegada a una pared: placa con remate en arco, mascarón con caño dorado y un chorro (con el
  agua corriendo) que cae a una pila con borde, sobre un pie. Haz clic en una pared y se adosa a ella: en la **mitad de
  abajo** de la pared sale **baja** (la pila a la altura de la rodilla); en la **mitad de arriba**, **alta**. Si debajo
  queda aire (por ejemplo, al hacer clic en la pared a la altura de los ojos), se queda **colgada**: sin pie, y un
  cuarto de bloque más abajo. Puesta en el suelo, baja, con la placa hacia donde miras. Clic
  derecho la apaga y la enciende. En piedra, mármol, fundición, roja, verde y negra.
  **jardinera** (con tierra y un arbusto).

Como los demás objetos, sobre una losa bajan hasta tocarla.

### Multijugador: los demás en el mapa, y chat

- En el **mapa** (tecla T) y en el **minimapa** salen los demás jugadores: una flecha del color de su camiseta, hacia
  donde miran, con su nombre. Con el mapa abierto se van moviendo.
- **Chat:** pulsa la tecla **º** (la de debajo de Esc), escribe y pulsa **Intro**; **Esc** lo cierra sin mandar nada.
  Los mensajes salen abajo a la izquierda unos segundos, con el nombre de quien los escribe (los tuyos, en azul). Como
  mucho 160 letras. (Intro, fuera del chat, sigue fijando el punto de aparición.)

### Armas sin espera de recarga

En *Opciones → Reglas del mundo*, **Las armas tardan en recargar** (activado de entrada). Si lo desactivas, las armas
de mano disparan seguido mientras mantienes el clic (como mucho una vez cada 0,12 segundos) y las máquinas de asedio y
los cañones quedan listos casi al momento, en vez de esperar sus segundos de recarga.

### Fuentes que se encienden y se apagan

Clic derecho en un **surtidor de fuente** (normal o alto) o en una **fuente de parque** la apaga: sin chorro, ni gotas,
ni ruido de agua. Otro clic derecho la vuelve a encender. (Para poner un bloque encima de una fuente, agáchate con Mayús.)

### Puertas de palacio

En *Puertas y ventanas → Puertas*, blancas con herrajes dorados (a juego con la piedra de catedral, el mármol y las
balaustradas blancas y doradas):

- **Puerta blanca con vidriera:** cuarterones abajo y una vidriera emplomada arriba, azul y dorada con el centro rubí.
- **Puerta blanca acristalada:** cristales con junquillos blancos y un zócalo abajo; se ve a través.
- **Puerta blanca de cuarterones:** maciza, con molduras doradas.

**Puertas de ventana** (versión 11, detrás de la puerta de cristal): de **madera**, **blanca**, **negra** y de
**aluminio**, a juego con la ventana y el panel de ventana de su color: el mismo marco y la misma cuadrícula de
cristal, con un zócalo abajo y tirador de latón. Apiladas, el tramo de en medio es todo cristal (como una puerta
balconera alta); en fila, hacen una sola hoja ancha.

Como todas, hacen **puerta doble** (dos juntas) y **se apilan**: dos de alto, medianas; tres o cuatro, grandes.

**Puertas de tres de alto:** pon una puerta encima de otra de dos de alto; si no cabe otra entera (el techo está a tres
de alto), se pone solo un tramo más, y queda una puerta de tres de alto que se abre y se cierra entera.

**Empuñaduras:** cada puerta lleva la empuñadura en el lado contrario a la bisagra **por las dos caras** (antes, mirada
por un lado salía junto a la bisagra). En una puerta doble, las dos quedan junto al centro, se mire desde fuera o desde
dentro. En todas las puertas, también en las que ya tengas puestas.

**Puertas más anchas:** pon varias puertas iguales seguidas en fila, mirando al mismo lado, y se reparten en **dos
hojas** que se abren por el centro: dos puertas son una puerta doble; cuatro, dos hojas de dos; tres, una hoja de dos y
otra de una (*hoja y media*). Cada hoja se ve como una sola: una empuñadura y sin marcos de más entre sus tramos. Con
clic derecho (o con energía) se abre la hoja entera; abierta, cada tramo gira en su sitio, como una puerta plegable.
Al añadir una puerta a la fila, la fila se cierra. Se combinan con las apiladas: una fila de puertas de tres o cuatro de
alto es un portal grande.

### Portones blancos en arco

En *Puertas y ventanas → Portones y puentes*, como los portones de madera: dos hojas blancas con cuarterones de moldura
dorada, tiradores dorados en el centro y, en el arco, una **vidriera en abanico** (rayos azules y un sol dorado).

- **Portón blanco en arco** y **Portón blanco en arco apuntado:** grandes, de 4 de ancho y 4 de alto.
- **Portón blanco mediano en arco** y **Portón blanco mediano en arco apuntado:** de 2 de ancho y 3 de alto.

Se ponen centrados donde apuntas, de frente; con clic derecho se abren las dos hojas (necesitan sitio delante para
girar). El muro de encima del arco se queda en su sitio.

### Vidrieras nuevas

En *Puertas y ventanas → Ventanas y contraventanas*, cada una como **bloque entero** y como **panel** (se une como
los paneles de cristal):

- **Vidriera de palacio:** rombo dorado sobre azul, con el centro rubí. También **verde** y **morada**.
- **Vidriera de cuadrilóbulo:** cuatro lóbulos dorados sobre azul.
- **Vidriera de rosetón:** ocho pétalos rojos, azules y dorados.
- **Vidriera ámbar:** una rosa en tonos miel.
- **Cristal emplomado:** cristal claro con rombos de plomo; varios juntos forman una sola celosía.

**Paneles de cristal sin líneas:** los paneles juntos (de cristal, de ventana o de vidriera, también uno encima de otro)
ya no dejan ver líneas finas en las juntas ni en el centro de cada bloque.

### Columnas de piedra de catedral

En *Arquitectura → Columnas*, justo detrás de las blancas (que son de piedra de catedral lisa): **Basa**, **Fuste**
y **Capitel de columna de piedra de catedral**, con la misma forma y el color y las juntas de los muros de piedra de
catedral, en tambores (como una columna de piedra de verdad). Se apilan igual: basa abajo, uno o varios fustes y el
capitel arriba; las verjas, barandillas y faroles se unen a ellas como a las demás columnas.

**Columnas con luz:** el fuste de cualquier columna ya no se ve a oscuras bajo su propio capitel cuando le da el sol. Lo
mismo con las puertas y paneles metidos en un hueco del muro y con el muro de encima de los portones en arco: ahora
tienen la luz del muro que los rodea.

### Sentarse

**Clic derecho** en un banco, una silla, un taburete, un sofá o un trono y te sientas: a la altura del asiento y de
espaldas al respaldo (en un taburete, mirando hacia donde mirabas). Para levantarte, muévete, salta o agáchate: te
levantas delante del asiento (o encima, si delante no hay sitio). En tercera persona, y los demás en una partida en red,
ven tu muñeco sentado. Para poner un bloque encima de un asiento, agáchate con Mayús.

### Braseros y piras

En *Luces → Antorchas, velas y fuego*, junto a la hoguera: fuegos grandes que dan **la luz más fuerte** del juego.
**Clic derecho** los apaga y los enciende, como la hoguera.

- **Brasero:** base moldurada, columna y, arriba, una cesta de barrotes de hierro con brasas y llamas. Luz cálida, algo
  de humo y chispas. En los ocho colores de la herrería. Para tenerlo más alto, ponlo sobre una columna o un pilar.
- **Pira de leña:** troncos cruzados en cuatro capas, con brasas en medio y llamas grandes, como las de las almenaras y
  los faros. Luz anaranjada, una columna de humo alta que se ve de lejos y chispas.

El fuego (de la hoguera, los braseros y la pira) suena sobre todo con el chisporroteo de la leña: el rumor de fondo, que
se oía demasiado y parecía viento, está al mínimo. Y el **humo** (de todos los fuegos y chimeneas) ya no es denso:
es translúcido, más claro, y se va desvaneciendo al subir.

### Surtidores para estanques y fuentes hechas a mano

En *Naturaleza → Agua y líquidos*, junto a los otros surtidores: boquillas de bronce que se pueden poner dentro del agua
(no la quitan), con el chorro dibujado y el agua corriendo. **Clic derecho** cambia la potencia: apagado → bajo → medio →
alto → apagado.

- **Surtidor regulable:** un chorro en arco **hacia donde estás al ponerlo**, que cae a bloque y medio, dos y medio o
  tres y medio.
- **Surtidor regulable cerrado:** el mismo arco, igual de alto, pero cae a la mitad de distancia (más empinado).
- **Surtidor vertical:** un chorro recto de uno, dos o tres bloques, que arriba se abre en una corona de cuatro
  chorritos que caen alrededor.
- **Tubo de surtidor:** un tubo vertical que se apila, para **subir la boquilla desde el fondo** del estanque (también
  dentro del agua).

El chorro sigue su parábola hasta el agua (su superficie), el suelo o un bloque, aunque estén muy por debajo de la
boquilla (hasta 16 bloques): cuanto más alto la subes, más lejos cae, como el de verdad. Y salpica donde cae. La corona
del vertical sale subiendo por encima del chorro antes de caer, como un paraguas. Si cambias el agua o el suelo donde cae
(llenas o vacías el estanque), el chorro se adapta en el momento. El agua de fuentes y surtidores suena con gotas y
chapoteos, sobre un murmullo bajito (antes era un ruido de fondo que, con varias fuentes, parecía viento).

### Sin parpadeos

Algunas piezas parpadeaban en ciertas partes: la **verja de escalera** (también donde se une al escalón: su travesaño de
abajo pasaba por dentro del peldaño, casi pegado a su superficie; ahora lo que queda dentro de la escalera no se dibuja),
la **verja recta** y la **balaustrada** junto a una
columna o un poste, los **bancos de parque** (entre el metal y la madera) y los **faroles**. Pasaba porque dos de sus
piezas tenían una cara exactamente en el mismo plano, pintada distinto, y la tarjeta gráfica no sabía cuál poner
delante. Ya no, y hay una prueba que lo vigila en todos los bloques.
