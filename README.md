# mcrf

> **Manual completo:** [MANUAL.md](MANUAL.md) (controles, partidas, backups y todos los parámetros configurables en `js/config.js`).

Réplica de **Minecraft Classic** en el navegador (JavaScript + Three.js r149, sin compilación).

## Cómo jugar

**En Mac:** en Windows, doble clic en `crear-app-mac.bat`; lleva `dist/Juancraft-Mac.zip` al Mac y abre
`Juancraft.app` (no hace falta instalar nada; las instrucciones, en el `LEEME.txt` del zip y en MANUAL.md).

**En Linux:** en Windows, doble clic en `crear-linux.bat`; lleva `dist/Juancraft-Linux.tar.gz` al Linux,
descomprímelo y ejecuta `./Juancraft` (instrucciones en el `LEEME.txt` de la carpeta y en MANUAL.md).

**Recomendado:** doble clic en `Juancraft.vbs`. Arranca escondido un pequeño servidor local (necesita Node.js)
y abre el juego en su propia ventana (Chrome o Edge en modo aplicación). Las partidas se guardan como archivos
en `saves/`. Al cerrar la ventana del juego se para el servidor. `jugar.bat` hace lo mismo pero mostrando
la ventana del servidor con sus mensajes.

También puedes abrir `index.html` directamente. En ese caso las partidas se guardan dentro del
navegador (no en la carpeta); con *Exportar* e *Importar* puedes pasarlas a archivos y viceversa.

Three.js va incluido en `lib/`, así que funciona sin conexión (solo la fuente del texto viene de Google Fonts).

## Partidas guardadas

- **Guardar mundo:** pide un nombre. Si coincide con una partida que no es la actual, pide confirmación antes de sobrescribirla.
- **Cargar mundo:** lista las partidas con su fecha, semilla y tamaño. Desde ahí puedes cargar, exportar a un archivo `.mcrf`, borrar o importar.
- **Nuevo mundo:** pide nombre y una semilla opcional (número o texto).
- Al abrir el juego se carga la última partida guardada. El autoguardado (cada 3 minutos) escribe en la partida actual.

En la carpeta `saves/`:

| Archivo | Qué es |
|---|---|
| `nombre.mcrf` | la partida (comprimida, unos 150-300 KB) |
| `nombre.bak` | la versión anterior, de antes del último guardado |
| `opciones.json` | las opciones de la ventana Opciones |
| `capturas/` | las capturas de pantalla (F2) |
| `construcciones/` | construcciones guardadas con la tecla I (`.mcrb`) |
| `papelera/` | las partidas borradas desde el juego, con fecha |

Para hacer backup basta con copiar la carpeta `saves/`. Para restaurar una partida, copia su `.mcrf`
a `saves/` (o renombra un `.bak` a `.mcrf`).

| Tecla | Acción |
|---|---|
| WASD / flechas | moverse (doble W o Q: correr) |
| Espacio | saltar / nadar |
| Doble espacio o V | volar (Mayús para bajar) |
| Clic izquierdo | romper bloque |
| Clic derecho | colocar bloque |
| Clic central | copiar el bloque apuntado |
| Rueda / 1-9 | elegir bloque de la barra |
| Z (mantener) | zoom; debajo de la mira, la distancia a lo que apuntas (se puede quitar en Opciones) |
| B o E | menú de bloques |
| F | distancia de visión |
| R | reaparecer · Intro: fijar punto de aparición |
| T | mapa del mundo |
| K | derrumbes realistas (no / con armas y explosiones / siempre) |
| G | herramientas de construcción (I: construcciones guardadas) |
| F1 | modo foto (sin interfaz) · F2: captura de pantalla |
| F3 | información de depuración (incluye distancia a lo apuntado, velocidad y rumbo) |
| Esc | pausa (guardar, cargar, mundo nuevo, opciones, mapa) |

## Qué incluye

- Mundos con biomas (llanura, bosques, taiga, tundra, desierto, sabana, jungla, pantano, cerezal), árboles propios de cada uno, montañas, cavernas grandes, pizarra profunda y pueblos.
- Unos 680 bloques con texturas generadas por código: los del clásico, 8 maderas con sus escaleras, losas, vallas y puertas, piedras modernas, cobre que se oxida, cristal y terracota de colores, plantas y adornos (antorchas, faroles, velas, cuadros, carteles, camas, cofres, macetas, lámparas con botones y palancas…).
- Fuego que se propaga, hogueras con columna de humo, conductos y remates de chimenea, y TNT que explota.
- Iluminación suave, texturas animadas, partículas, sonido y música generados por código, y lluvia y nieve.
- Bloques con forma como en el Minecraft moderno: escaleras con esquinas automáticas, losas, vallas, muros, paneles de cristal, barrotes, puertas y trampillas.
- Luz de antorchas que se propaga y ciclo de día y noche con sol, luna y estrellas (o siempre de día / de noche).
- Agua y lava con alcance limitado (modernas), sin límite (clásicas) o quietas; arena y grava que caen, esponja, hierba que crece y brotes que se convierten en árboles.
- Agacharse sin caerse por los bordes y herramientas de construcción: rellenar, vaciar, drenar, copiar, pegar (con vista previa), girar, voltear, repetir en fila, deshacer y rehacer.
- Vacas, cerdos, ovejas y gallinas que pasean; mapa del mundo (T) y minimapa; ventana de Opciones.
- Construcciones guardadas para pegarlas en otros mundos o compartirlas como archivo.
- Multijugador en la red de casa: el anfitrión abre su mundo y los demás entran desde el navegador; permisos por partida, copia de seguridad y expulsar.
- Medieval y gótico: rastrillos, arcos ojivales, columnas, rosetones, banderas, braseros, lámparas de araña, entramado de madera; losas verticales; cuadros nuevos y grandes de 2 x 2; mucha más naturaleza.
- Paquete de construcción v7: unos 1.400 bloques nuevos (materiales, ciudad, muebles, luces), buscador de bloques, energía con cables, placas y sensores, y ascensores.
- Océano sin fin y nubes alrededor del mapa, el bloque en la mano y el contorno del bloque apuntado.
- Versión 8: agua que corre a través de losas y escaleras, macetas arregladas, rotura de bloques según su dureza
  (con grietas; se puede volver a la instantánea), burbujas y mano azulada bajo el agua, muchas más opciones
  (velocidades, salto, gravedad, alcance, reglas del mundo) con botón Cancelar y guardadas en `saves/opciones.json`,
  y carteles nuevos con texto que se agranda solo: placas de calle, placas de estancia y letreros luminosos
  (que se unen en carteles largos). Tormentas con rayos, truenos y charcos; peces y aldeanos (huevos para soltarlos y campana para crear pueblos propios); luz de color;
  herramientas nuevas (Tab: reemplazar, muros, cilindro, esfera, cúpula, simetría); carteles con su texto
  en las construcciones guardadas; modo foto (F1) y capturas (F2) en `saves/capturas`.
  Surtidores y cascadas; plantillas (colocar construcciones con un clic); deshacer también a mano (Ctrl+Z);
  nubes en 3D y bruma al amanecer; marcadores en el mapa para viajar; horizonte lejano para ver mucho más lejos.
  Pestaña Interiores (17 librerías, escritorios, cofres, alacenas, tapices, cestos...) y más medieval (fragua, diana,
  cepo, jaula, ventana emplomada, ladrillo viejo, losas de piedra...). Tejados en pendiente lisa con esquinas automáticas
  y tejado automático a dos o cuatro aguas (Tab en modo construcción); agujas de torre; rampas lisas de 16
  materiales con 4 inclinaciones y rampa automática.
- Versión 10: **derrumbes realistas**. Al destruir algo, lo que se queda colgando en el aire se cae y se
  amontona como escombro, en vez de quedarse flotando (por ejemplo, la parte de arriba de una torre a la
  que le vuelas la base con un trebuchet). Se enciende con la tecla **K**, con el botón *Derrumbes* del
  menú de pausa o en *Opciones > Reglas del mundo*, y se elige entre no derrumbar nada, derrumbar solo
  con armas, explosiones y fuego, o derrumbar siempre (también al picar a mano).
- Partidas con nombre guardadas en la carpeta `saves/` (o en el navegador), con autoguardado cada 3 minutos.

## Estructura

```
MANUAL.md         manual de uso y configuración
index.html        página y HUD
Juancraft.vbs     abre el juego en su ventana (servidor oculto)
jugar.bat         igual, mostrando la ventana del servidor
crear-exe.bat     crea dist/Juancraft/Juancraft.exe para jugar en otro PC sin instalar nada
crear-app-mac.bat crea dist/Juancraft-Mac.zip con Juancraft.app para jugar en un Mac sin instalar nada
build-mac.js      script que monta la aplicación de Mac (Node.js oficial para Mac dentro)
crear-linux.bat   crea dist/Juancraft-Linux.tar.gz para jugar en Linux sin instalar nada
build-linux.js    script que monta la versión de Linux (Node.js oficial para Linux dentro)
build-comun.js    piezas que comparten build-mac.js y build-linux.js (descarga de Node.js, icono, zip y tar)
build-exe.js      script que empaqueta el juego en el .exe (Node SEA)
server.js         servidor local (Node, sin dependencias) que guarda en saves/
saves/            partidas guardadas
js/config.js      parámetros configurables (ver MANUAL.md)
css/style.css     estilos de la interfaz
lib/three.min.js  Three.js 0.149.0
js/noise.js       PRNG con semilla y ruido Perlin
js/blocks.js      definición de bloques
js/textures.js    atlas de texturas e iconos
js/world.js       datos del mundo y generación del terreno
js/mesher.js      construcción de mallas por chunk (16³)
js/renderer.js    gestión de chunks, océano y nubes
js/player.js      físicas y colisiones del jugador
js/blocks-modern.js  bloques y texturas modernos (añadir siempre al final)
js/blocks-v7.js   paquete de construcción v7: materiales, muebles, luces, energía y ascensores (añadir al final)
js/worldgen.js    biomas, árboles, cuevas y pueblos
js/audio.js       sonido y música generados
js/particles.js   partículas
js/weather.js     lluvia, nieve y tormentas
js/lightning.js   rayos con consecuencias: árboles que se prenden y pararrayos
js/aurora.js      auroras boreales de las noches de invierno
js/firmament.js   fases de la luna, eclipses y estrellas fugaces
js/winter.js      invierno: hielo de los estanques, huellas en la nieve y vaho
js/keys.js        teclas configurables (ventana Controles)
js/autores.js     resolución automática
js/settings.js    ventana de Opciones (guardadas en el navegador)
js/mobs.js        animales
js/mobmodels.js   figuras de los animales y los aldeanos, y cómo se mueven
js/pathfind.js    caminos: por dónde se puede ir andando (puertas, escaleras, calles)
js/towns.js       pueblos: hasta dónde llega cada uno, su gente y de qué época viste
js/villagers.js   vida de los pueblos: casas, horarios y qué hace cada aldeano
js/jobs.js        oficios: el cartel, soldados, granjeros, tenderos, herreros y taberneros
js/leisure.js     camas, bancos, charlas y saludos de los aldeanos
js/survival.js    modo survival: vida, hambre, aire, daños, comer, morir y reaparecer
js/inventory.js   survival: inventario, lo que suelta cada bloque, lo que gasta colocar y los cofres
js/farm.js        huertos (labrar, sembrar, crecer, cosechar) y cría de animales
js/fishing.js     pesca
js/horses.js      caballos
js/airways.js     tirolinas, ala delta y globos
js/lights.js      antorcha en la mano izquierda y casco de minero
js/progress.js    experiencia, mejoras, pociones y logros
js/works.js       retos de construcción
js/museum.js      museo de tus obras
js/minigames.js   carreras, captura la bandera y batalla de castillos
js/places.js      sitios por descubrir en los mundos nuevos: ruinas, campamentos, criptas y templos
js/monsters.js    survival: monstruos (dónde salen, cómo atacan, su figura) y la defensa de los pueblos
js/trade.js       survival: comprar y vender a los aldeanos, y los encargos del tablón
js/survival-guide.js  survival: para qué sirve cada cosa, avisos de hambre y la guía del inventario
js/crafting.js    survival: talleres, materiales y el precio de cada bloque
js/craft-kits.js  survival: precio de las piezas grandes (lo escribe tools/probar-survival.js precios --tabla)
js/map.js         mapa del mundo y minimapa
js/trains.js      trenes y tranvía de tamaño realista, por las mismas vías que las vagonetas
js/decor.js       modos de decoración (Navidad)
js/decor-nochevieja.js modo Año Nuevo: fuegos artificiales y campanadas
js/decor-carnaval.js   modo Carnaval: máscaras, cabezudos y la sardina
js/decor-halloween.js  modo Halloween
js/decor-enves.js      modo Del Revés: el mundo visto por detrás
js/sleigh.js      trineo de Papá Noel: volar y lanzar regalos (y la base del submarino)
js/decor-cyber.js  modo Cyberpunk, con su coche volador
js/decor-mar.js   modo Bajo el mar y su submarino
js/catenary.js    postes y cable de los tranvías
js/net.js         multijugador: conexión, muñecos de los jugadores y sincronización
js/saves.js       formato .mcrf y almacenamiento (carpeta o navegador)
js/blocks-v9.js   paquete v9: asedio, portones, muebles, comida y categorías del inventario (añadir al final)
js/blocks-v10.js  paquete v10: alcantarillado y hierros de calle (añadir al final)
js/blocks-v11.js  paquete v11: plantas de maceta, macetas, enredaderas, tejados de pizarra azul y metal, remates;
                  al final, las pasadas que repasan todos los bloques (cosas de pared, lo que cuelga, lo que se apoya)
js/nature.js      luciérnagas, sonidos de la naturaleza, hojas que caen, viento y arcoíris
js/collapse.js    derrumbes realistas (lo que se queda en el aire se cae)
js/game.js        bucle principal, entrada, ticks y ventanas de partidas
tools/            comprobaciones fuera del navegador (no son parte del juego; ver tools/LEEME.md)
```

## Versión 12

Parte de la 11 (sus partidas se abren igual). Atlas de texturas cuatro veces más grande. Curvas en Más herramientas del
modo construcción, con el material de la mano y de cualquier medida: torres redondas y muros curvos, arcos de medio
punto, apuntados y rebajados, bóvedas de arista, de crucería y de cañón, y escaleras de caracol.

Estilos japonés (teja kawara, torii, puente, shoji, linternas, tatami, jardín zen), modernista (trencadís, panot,
hidráulicas, escamas vidriadas, chimeneas retorcidas, columnas inclinadas, forja, vitrales), romano (columnas dórica,
jónica y corintia, acueducto, travertino, teja romana, pintura pompeyana y mosaicos, termas), mediterráneo (cal, piedra
seca, zócalos, puertas de lamas, cañizo, pozo) y nórdico (madera alquitranada, tejas de madera y turba, dragones,
galería de madera). Jardines (parterre bordado, laberinto de setos, nenúfares con flor, pérgolas) e interior
(chimeneas de salón con fuego, hammam, relojes, espejos, lámparas de pie). Cada cosa, en la pestaña de lo suyo.

Lo que se mueve: relojes de torre de 1 × 1 a 5 × 5 (que se iluminan con clic derecho) y relojes de pared y de pie
con las agujas a la hora del juego (y péndulo), campanas que se balancean y suenan al tocarlas, aspas de molino y
molino multipala que giran con el viento, y rueda hidráulica y noria de cangilones que giran si les llega el agua.
Con la misma pieza en la mano, clic encima: grande, mediana o pequeña. Chimeneas que se curvan (conductos que se unen, con
codos curvos, y el humo los sigue) y remates nuevos. Barandilla recta y de escalera de cada estilo (modernista,
japonesa, de metal, negra), columnas y barandillas que se pintan enteras de un clic, barrotes en 3D, columnas más
gruesas, linterna de cúpula en dos piezas para pintar, y la rueda del ratón alterna pintura y bloque en lo pintado.
Reloj de pie alto y reloj de pared grande con péndulo (con otro igual en la mano, clic en él).

Campanas que dan la hora junto a un reloj de torre (y se oyen en red), aspas y ruedas que empujan y se ven de lejos,
noria que vierte en las acequias y piedra de molino, veleta, rastrillo y puerta de garaje con su mando, fuente
danzante, tiovivo y noria de feria. Barca de remos, corriente en el agua que corre y neblina en las cascadas. Farolas
que se encienden solas al anochecer y velas que apaga la tormenta. Estilos gótico (rosetón y ventana ojival con
vidrieras, arbotante, gárgola, pináculo), barroco (columnas salomónicas, retablo dorado, yesería, pan de oro) y
colonial (cantera rosa, encalados, Talavera, balcón de madera, reja voladiza, portón tachonado). Y un buscador del
menú que entiende plurales y grupos.

## Versión 11

Plantas de maceta: 40 plantas nuevas, bajas, colgantes, altas (unos dos bloques) y muy altas (unos tres: ficus,
palmera, olivo, limonero, ciprés...), y macetas nuevas (grande de barro, de piedra, blanca, jardinera y colgante), en
*Naturaleza > Plantas de maceta*. Enredaderas de pared por las que se trepa (hiedra roja, glicinia, buganvilla,
jazmín, rosal trepador, parra...). Tejados de pizarra azul imperial (como los de Versalles), en escamas, de bronce,
oro, cobre, cobre con verdín y zinc, y remates de metal (bola, punta, florón, piña, cruz y crestería) que bajan solos
hasta la cumbrera. Chimeneas de ladrillo de toba y de piedra de catedral.

Pinturas, papel pintado, revestimientos, techos y suelos (pestaña *Pinturas*): una capa sobre la cara de un bloque
entero que no ocupa sitio, así que en la pared se sigue colgando lo que sea. Clic derecho pinta una cara; agachado,
toda la superficie seguida. La rasqueta quita lo de paredes y techos; la palanqueta, los suelos. Con acabados de
palacio y de castillo, fachadas, motivos grandes, capas de desgaste (musgo, humedad, hollín...) y giro del dibujo;
se pintan también escaleras, losas, tejados, columnas, muros y vallas, y con la L del modo construcción.

Setos de boj, tejo, laurel y aligustre (bloque, escaleras, seto bajo y seto fino), topiaria para montar formas (bola,
cono, arco, remate) y plantas grandes de jardín (Naturaleza). Más motivos grandes, mosaicos y techos en Pinturas.

Cortinas largas de palacio y con bandó (Muebles): se alargan apilándolas y se ensanchan en fila, con su sobrecortina
arriba; clic derecho abre o cierra la cortina entera, que se recoge a los lados con su alzapaño.

Invernaderos de hierro y cristal, como el Palacio de Cristal del Retiro (pestaña *Invernaderos*), en hierro blanco,
verde, negro y latón: cristalera, con zócalo, panel, en chaflán, abanico y puerta; tejados de cristal con esquinas
automáticas, cumbrera con crestería, techo plano y canalón; alero curvo, bóvedas de 4, 6 y 8 de ancho y cúpulas
octogonales de 5, 7 y 9 que se ponen enteras de un clic; linterna, columna de fundición, ménsula y cercha de celosía.

Cúpulas y medias cúpulas (para ábsides) de 5, 7 y 9 de ancho, de un clic, en pizarra, pizarra azul imperial, escamas,
tejas rojas, bronce, oro, cobre, cobre con verdín, zinc y sillería, con su linterna (*Arquitectura → Cúpulas*).

Cúpulas para pintar (Arquitectura): semiesféricas, peraltadas, rebajadas, apuntadas y en cebolla, de 3 a 15 de ancho
(también pares), enteras, medias y cuartos, con linternas de 1 y de 2 × 2; revestimientos de tejado en Pinturas.
Bloques, losas y muros en chaflán en 16 materiales y tambor octogonal de un clic. Cúpula grande de cualquier medida
(también ovalada) en Más herramientas del modo construcción.

Puertas de ventana de madera, blanca, negra y de aluminio, a juego con los paneles de ventana.

Estilo andalusí, repartido por las pestañas de siempre: arcos de herradura con dovelas rojas y blancas, polilobulados y nazaríes de
mocárabes, ajimez y arcada de la mezquita, de un clic; columnas nazaríes y califales; cúpulas de mocárabes y de baño
con lucernarios; alicatados de lazo, zócalos, yeserías y faja epigráfica; empedrado granadino y olambrillas;
celosías y vidrieras; teja árabe; acequia, fuentes de taza, arrayán y alcorque; lámparas de mezquita y faroles.

La pestaña Medieval se reparte por lo que es cada cosa: la nueva Arquitectura (arcos, columnas, murallas), Adornos
(banderas, escudos, granja y oficios), Construcción, Armas, Muebles y Ciudad. Detalles en MANUAL.md.

## Versión 10

Alcantarillado y hierros de calle: tapas de alcantarilla que se abren, rejillas de suelo que se ponen
como losas (para hacer pasarelas de rejilla), sumideros, respiraderos, bajantes, bocas de riego,
ladrillo, canaleta y tubo para el túnel, y mobiliario urbano (semáforo que cambia con clic derecho,
alcorque, reja de ventana, buzón, parquímetro, aparcabicis, fuente de beber, baliza y valla de obra).
Todo en la pestaña *Ciudad*. Detalles en MANUAL.md.

Luciérnagas de noche y sonidos de la naturaleza (pájaros de día; grillos, ranas y búhos de noche) según el
bioma, la hora y la lluvia; hojas y pétalos que caen de los árboles, con viento; y arcoíris al acabar de llover.
Se quitan en Opciones. Detalles en MANUAL.md.

Derrumbes realistas: al destruir algo, lo que se queda colgando en el aire se cae y se amontona como escombro, en vez de quedarse flotando. Se enciende con la tecla K, con el botón *Derrumbes* del menú de pausa o en Opciones > Reglas del mundo. Detalles en MANUAL.md.

## Versión 9

Editor de elementos, editor de bloques, personaje personalizable, tercera persona, calidad de gráficos, cristal conectado, zoom, luz dinámica, pincel mezclado, armas de asedio y de fuego, portones y puentes levadizos, muebles y comida, inventario con subcategorías, mallado en hilos y copias diarias. Detalles en MANUAL.md.
