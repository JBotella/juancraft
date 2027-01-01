# Comprobaciones (no son parte del juego)

Estos scripts cargan los archivos de `js\` **fuera del navegador**, con un `document`, un
`localStorage` y un `THREE` de mentira. Sirven para pillar en segundos fallos que, si no, solo se
ven jugando (o no se ven: un bloque que se queda flotando puede pasar desapercibido mucho tiempo).

El juego no carga nada de esta carpeta. Hace falta **Node.js 20 o más nuevo**, el mismo que para
`crear-exe.bat`.

## `node tools\probar-decoracion.js`

Los modos de decoración (`js\decor.js`): que adornan, que no cambian ni un bloque, que se quitan del todo, y en red; y el
trineo (`js\sleigh.js`): vuelo, choques, regalos, teclas y lo que ven los demás; y el submarino (`submarino` y `redSubmarino`) y el coche volador (`coche` y `redCoche`). Con
`fotos --fotos=carpeta`, saca además capturas de día y de noche (`fotosTrineo`, las del trineo; `fotosSubmarino`, las del submarino; `fotosHalloween`, `fotosEnves`, `fotosMar` y `fotosCyber`, las de esos modos; `fotosCiudad`, una calle Cyberpunk con edificios altos).

## `node tools\probar-trenes.js`

Los trenes y el tranvía (`js\trains.js`) en el juego de verdad: marcha, uso y red, a la vez. Con `fotos --fotos=carpeta`, saca
además capturas de cada vehículo.

## `node tools\comprobar.js`

Revisa los bloques y las texturas. Comprueba:

- que los 12 archivos de `js\` cargan sin reventar;
- **cuántos identificadores quedan libres** antes de 32.768 (8.192 hasta la versión 10), donde empiezan los bloques del editor
  (avisa si bajan de 64: pasado ese punto, un paquete nuevo pisaría los bloques propios);
- cuántas casillas quedan en el atlas de texturas;
- que **todos los pintores de textura** se ejecutan sin errores y pintan al menos un píxel (un
  pintor que falla deja el bloque transparente, y en el navegador no se ve ningún error claro);
- que cada bloque tiene sus seis caras, que sus cajas no tienen ejes del revés ni valores
  disparatados, y que `item`, `place`, `rotate`, `canStay` y `switchTo` apuntan a bloques que existen
  y no lanzan excepciones;
- que los interruptores (tapas de alcantarilla, semáforo…) **vuelven a su estado**;
- que el menú de bloques no lista huecos vacíos y que ningún bloque colocable se queda sin pestaña;
- que ninguna caja lee fuera de su casilla del atlas (una caja que sale del bloque sin correr su textura sale
  de otro color: así salían moradas las verjas junto a las columnas).

Devuelve 0 si todo está bien y 1 si encuentra algo, así que se puede poner en un gancho de git.

Además imprime un **AVISO** con las piezas no sólidas que no dicen dónde se apoyan. No es un fallo:
un arco ojival, un nervio de bóveda o una puerta de valla abierta van en el aire a propósito. Pero
si en esa lista aparece un adorno que debería caerse al quitarle el apoyo, ahí está el fallo (así
se encontraron los gallardetes y las banderas con mástil, que se quedaban flotando).

Ojo con dos cosas que en este motor son legales y no hay que "arreglar":

- una caja **plana** (grosor cero en un eje) es como se hacen las telas de las banderas;
- una caja puede **salirse del bloque**: el gallardete mide dos bloques de largo, y las máquinas de
  asedio ocupan varias celdas.

## `node tools\probar-mira.js`

Comprueba el **telémetro de la mira**: el rótulo de distancia que sale con el zoom (Z) y las tres
líneas que añadió al F3 (distancia y nombre de lo apuntado, velocidad y rumbo).

Saca de `js\game.js` los métodos `aimAt`, `updateZoomInfo` y `updateDebug` **tal cual están** y los
ejecuta con un mundo, unos bloques, unos animales y un DOM de mentira. Así se ve sin abrir el juego
que el bloque gana al animal cuando está más cerca (y al revés), que el rótulo no sale sin zoom ni
manejando una máquina de asedio, y que los rumbos y los cabeceos salen con el signo correcto.

Si cambias esos métodos y el script dice "no encuentro los métodos", es que se movió el comentario
por el que los busca (`// A qué apunta el centro de la mira`) o el método `clockText` que los cierra.

## `node tools\probar-naturaleza.js`

Comprueba las **luciérnagas y los sonidos de la naturaleza** (`js\nature.js` y `Sound.nature`) con un
mundo, un THREE y un Web Audio de mentira: qué suena y qué se ve en cada bioma según la hora y la lluvia,
que las luciérnagas se posan en el suelo (no en las hojas ni sobre lava), no se meten en los bloques, se
van al amanecer y desaparecen con la opción apagada, y que cada canto suena sin errores.

También las **hojas que caen** (con el `Particles` de verdad): que salen de las copas con aire debajo, no se
meten en los bloques, caen despacio y se posan en el suelo, y que el viento sopla más con tormenta. Y el
**arcoíris**: que sale siempre al acabar un chaparrón con el sol fuera (también alto: asoma por encima del horizonte), de espaldas al sol, y no de
noche ni en la tundra; que se apaga si vuelve a llover y se acaba solo.

El azar del juego (viento, hojas, cantos) va con semilla, así que sale siempre igual. Con el azar de verdad, alguna
comprobación fallaba muy de vez en cuando solo por mala suerte. Para probar con otra semilla:
`set SEMILLA=7 && node tools\probar-naturaleza.js`.

Varias cosas dependen del azar (cuándo canta un búho, cuántas hojas caen): las comprobaciones dejan
margen para que no fallen por mala suerte. Si alguna falla de vez en cuando, ejecútalo varias veces antes
de buscar un fallo.

## `node tools\probar-brotes.js`

Comprueba los **brotes de cada árbol** (`js\blocks-v10.js` y `Trees.fromSapling` en `js\worldgen.js`): que
cada uno está en el menú y da su árbol completo, y que al crecer en juego nunca pisa nada: bajo un techo bajo no
crece, junto a una pared no la atraviesa (la acacia, que tuerce el tronco, espera si no cabe), en el borde del
mundo no se sale, y las flores de alrededor no le impiden crecer.

También las **macetas** (`potFor` en `js\blocks-v10.js`): que las 7 de siempre conservan su número (si cambiara,
las macetas de las partidas guardadas saldrían con otra planta), que caben las flores nuevas y los brotes, y
que la caña, el trigo, el musgo colgante, la hierba alta y los juncos siguen sin maceta.

## `node tools\probar-verjas.js`

Comprueba la **herrería y la piedra de la versión 10**: verjas de lanzas, puertas de verja altas y bajas, postes y
faroles, balaustradas (también la de escalera), y cómo se unen y se cuelgan las cosas de columnas, muros, vallas y
vigas. En concreto:

- que los **números** de los bloques nuevos no cambian (si un bloque nuevo se mete en medio, las partidas guardadas
  saldrían con otros bloques: los nuevos van siempre al final del archivo);
- que el **menú** no vuelve a perder bloques (los barrotes de hierro acabaron en *Naturaleza* por «Barro»tes);
- que la verja se une a la piedra, los muros, las vallas, los barrotes, las columnas, los postes y las puertas (y a
  las puertas de valla y de verja solo por los lados de la hoja), y que apilada solo lleva puntas arriba del todo;
- que las puertas de verja van por el centro del bloque, se abren contra el lado de la bisagra, forman puertas
  dobles y se apilan (la pila de puertas bajas se abre entera: los métodos se toman de `js\game.js`);
- que las antorchas y las cosas de pared se acercan hasta tocar columnas y muros (y lo ancho no va en columnas), y
  que lo que cuelga sube hasta tocar una viga;
- que la balaustrada de escalera sube hacia donde sube la escalera y empalma con las planas;
- que una partícula pegada a la cara de un bloque no se mete dentro por el redondeo de los números.

## `node tools\probar-red.js`

Comprueba el **multijugador en el invitado** (`js\net.js` y `js\mobs.js`), sin red ni navegador:

- que los animales que manda el anfitrión **no se rehacen todos** cada vez que aparece o desaparece uno (con cientos
  de peces en el mundo, era un tirón cada vez que salía un banco): llegan con su número fijo y solo se crean los
  nuevos y se quitan los que ya no llegan;
- que los demás jugadores y los animales se mueven a **velocidad constante** entre un mensaje y el siguiente (antes
  se acercaban cada fotograma una parte del camino: rápido y frenando, a tirones), adaptándose al ritmo real al que
  llegan los mensajes, y que un salto grande no se recorre;
- que los golpes del invitado a un animal llegan al animal correcto (por su número fijo, no por su sitio en la lista);
- que el **chat** limpia los mensajes (sin saltos de línea ni caracteres de control, como mucho 160 letras), los manda y
  los enseña con el nombre de quien los escribe, y que los demás jugadores salen en el **mapa** y el minimapa con su nombre;
- que el invitado arranca con el horizonte lejano apagado, salvo que él lo haya encendido (y que si lo enciende, se le
  guarda);
- que las mallas de los trozos se suben a la tarjeta gráfica al crearlas o al pasar a verse (`js\renderer.js`:
  warmUp), no de golpe al girar, como mucho unas pocas por fotograma (en cola: forzarlas todas a la vez al cruzar
  de trozo era otro tirón), y que al fotograma siguiente se vuelve a dibujar solo lo que está en pantalla.

## `node tools\probar-combinaciones.js`

Pone **cada bloque con forma** (todo lo que no es un bloque entero: unos 7.600) junto a cada tipo de apoyo (aire,
piedra, losas de abajo y de arriba, escaleras en sus cuatro orientaciones, una columna, un muro, una valla, una cadena,
una verja, una mesa, un poste de verja, una viga y un farol colgado), encima, debajo y a los lados, y apilado sobre sí
mismo encima de una losa: más de medio millón de combinaciones, en un par de segundos. Hay muchas reglas automáticas que
se cruzan (lo que se apoya en las losas, lo que cuelga, las cosas de pared, las verjas, las farolas...) y esto busca los
fallos que salen al mezclarlas, en todos los bloques y no solo en los de ejemplo:

- que no hay errores ni **bucles** (un bloque que, para saber su forma, pregunta a otro que le pregunta a él: pasó con un
  farol colgado y lo que tenía encima);
- que todas las cajas son números normales, con los ejes en orden y la textura dentro de su casilla del atlas (las de
  chocar pueden medir más de un bloque: las vallas, 1,5);
- que no hay **caras que chocan** (parpadeo): dos cajas del mismo bloque con una cara en el mismo plano, mirando al mismo
  lado, que se pisan y que se pintarían distinto (otra textura, o la misma corrida de otra manera). La tarjeta gráfica
  no sabe cuál poner delante y va alternando. Así salieron la verja de escalera, la verja recta junto a una columna, la
  balaustrada junto a una columna, los bancos de parque (madera y hierro) y los faroles;
- que **nada se mete** en el bloque de abajo ni en el de arriba (una mesa encima de una silla bajaba hasta el asiento y
  se metía en el respaldo), salvo lo que ya sale de su bloque a propósito;
- que **todo** lo que se apoya en el suelo toca la losa de abajo, todo lo que cuelga toca la losa de arriba, y todas las
  cosas de pared tocan la columna (o, si son anchas, no se cuelgan de ella).

Con `set DETALLE=1` antes de lanzarla, enseña los fallos agrupados por bloque.

## `node tools\probar-partidas.js`

Comprueba el **formato de las partidas de la versión 11** (`js\saves.js`, `js\blocks-user.js` y `server.js`): desde
esta versión los bloques del editor empiezan en el 32.768 (antes, en el 8.192) y las partidas apuntan dónde empezaban
al guardarse. Fabrica una partida en el formato de la versión 10 y comprueba:

- que al cargarla los bloques del juego no cambian y los del editor (y los de la barra de objetos) pasan a su sitio
  nuevo, con el mismo hueco y estado;
- que guardada otra vez apunta el sitio nuevo y no se vuelve a convertir; y que las de antes de la versión 3 (1 byte por
  bloque) siguen cargando;
- con el **servidor de verdad** (`server.js`, sobre una carpeta de partidas de prueba, sin tocar las de `saves\`), que
  la primera vez que se guarda convertida deja una copia intacta de la de antes en `antiguas\` (la versión 10 la
  seguiría viendo bien), y no más copias después;
- cuánto tarda: la conversión de un mundo de 512 × 256 × 512 cuesta unas decenas de milisegundos, una sola vez; y
  preparar las tablas de 65.536 bloques al arrancar, unos milisegundos.

## `node tools\simular-derrumbe.js`

```
node tools\simular-derrumbe.js                 una tanda, con el detalle de cada escenario
node tools\simular-derrumbe.js --repetir=300   300 tandas, solo los fallos
node tools\simular-derrumbe.js --viejo         con el código de antes de los arreglos
```

Monta un edificio en un mundo de mentira, lo demuele y usa el `Collapse` de verdad para comprobar
que **no queda nada flotando**. Cada escenario exige dos cosas: que haya caído algo (si no, no está
probando nada) y que todo bloque de estructura tenga camino por caras hasta el suelo.

Escenarios:

| Escenario | Qué vigila |
|---|---|
| Muro volado por la mitad | que una explosión grande no pierda semillas por el camino |
| Torre con planta y faroles colgando | el caso de las torres de MundoTest |
| Chimenea estrecha con farol | hueco de 1x1, donde el escombro no puede rodar de lado |
| Pasillo con antorchas encima | que la decoración del trozo que cae no frene el escombro |
| Tejado de escaleras de esquina | un chapitel escalonado se une al resto solo en diagonal |
| Despertar un trozo flotante | que romper un farol haga mirar otra vez lo de alrededor |
| Mesa con vajilla encima | que al quitar la mesa los platos no se queden en el aire |

Con `--viejo` se vuelve al código de antes de los arreglos: `free()` y `land()` como eran, los
`canStay` de la vajilla y la comida fuera, y sembrando solo por las seis caras (sin diagonales).
Entonces **fallan 5 de los 7 escenarios**. Sirve para comprobar que cada escenario prueba de
verdad lo que dice probar: uno que pasa en los dos modos no está midiendo nada.

Ese modo **cambia la tabla de bloques y `COLLAPSE_NEAR`** para el resto de la ejecución, así que
es solo para diagnosticar; no mezcles `--viejo` con una comprobación normal en el mismo proceso.

### Por qué hace falta `--repetir`

El escombro usa `Math.random()` para decidir si rueda a un lado al chocar (`slideChance`), así que
dos pasadas del mismo escenario no recorren el mismo camino. Un fallo puede salir **1 vez de 40**:
así se encontró el caso de un cascote que aterriza encima de otro que todavía está cayendo, se da
por apoyado en él y se queda flotando cuando el de abajo se marcha.

Por eso, después de tocar `collapse.js`, una sola pasada no vale: `--repetir=300` (unos segundos)
da 2100 pasadas. Con el código arreglado salen 0 fallos; con `--viejo`, 5 de los 7 escenarios
fallan en todas las tandas y el del muro en 1 de cada 20.

## Dos vecindades distintas en `collapse.js`

Es el error fácil al tocar ese archivo:

- **`COLLAPSE_NEAR`** (las 26 celdas de alrededor) decide *qué celdas hay que mirar*. Tiene que
  incluir las diagonales: un tejado de escaleras toca el resto del edificio solo por las esquinas,
  y si no se siembra ahí, nadie llega a mirarlo.
- **`COLLAPSE_ORDER`** (las 6 caras) decide *si algo está apoyado*. Aquí las diagonales no valen:
  tocar de esquina no sostiene nada.

Cambiar la segunda por la primera haría que medio castillo se considerase apoyado por una esquina.

## Para añadir un escenario

En `simular-derrumbe.js`, un objeto más en la lista `escenarios`. `montar(w)` construye y devuelve
la función que demuele; `w` trae `suelo()`, `poner()`, `volar()`, `picar()`, `buscar(nombre)` para
encontrar un bloque por su nombre, y `B` con los identificadores de siempre. El resto (correr el
reloj, buscar lo que flota) lo hace el script.

## `node tools\dibujar-escena.js <escena> [salida.png] [píxeles por bloque]`

Dibuja una escena de bloques, con sus formas de verdad, de perfil o desde arriba, en un PNG: sirve para ver a ojo cómo
encajan las piezas sin abrir el juego (a qué altura queda una barandilla junto a otra, si una curva cierra bien...).
Escenas:

- En 3D, para `capturar.js`: `escaleraL` y `escaleraU` (escaleras con giro, con la barandilla rodeando el rellano);
  `estanque` (tres surtidores regulables, bajo, medio y alto, en un estanque); `surtidores` (estanque de dos de hondo
  con un regulable subido en tubos, uno cerrado y uno vertical); `tubos` (estanque de tres de hondo con los tres
  surtidores subidos en tubos: a ras del agua y cuatro bloques más arriba).
- `fuegos` (una hoguera, dos braseros y una pira sobre un pedestal: mejor con `capturar.js fuegos --noche`).
- De perfil: `barandilla`, `verja` y `pilares` (escalera con sus rellanos); `losas` (barandilla recta sobre suelo,
  losas y bloques enteros); `bancosFrente` (tres bancos de parque que se unen y uno individual; desde arriba, `bancos`;
  en U, con dos esquinas, `bancosL`); `adosada` (fuente adosada a una pared; desde arriba, `adosadaArriba`); `colgada`
  (la colgada, con aire debajo, junto a la de siempre); `fuentes` (una de parque y una adosada, para ver el chorro con
  `capturar.js --fotogramas`).
  La madera sale marrón y el hierro de los bancos, gris oscuro.
- Desde arriba, barandilla recta: `esquina`, `esquinaMano`, `anillo` y `ele` (esquinas de un rellano, hechas
  solas o con clic, también hacia dentro); `formas` (esquina, U y cerrada, con curvas y con pilares); `paso` (paso de
  un bloque de ancho acabado en U); `sierra`, `sierraPilar`, `ese` y `esePilar` (bordillo en dientes de sierra y S con
  codos, con curvas y con pilares).
- Versión 11, en 3D, para `capturar.js`: `macetas` (plantas bajas, altas y muy altas en las cinco macetas y cuatro
  colgantes bajo una viga), `enredaderas` (las nueve en una pared; mejor con `--desde=0.2,0.25,1`, que miran a z+) y
  `tejados11` (un tejado a dos aguas de cada material nuevo, con remates en la cumbrera); `chimeneas11` (las de
  ladrillo de toba y piedra de catedral sobre hogueras, con remate abierto y con tapa); `salas` (tres salas pintadas:
  de palacio, de castillo y blanca con artesonado blanco y oro; mejor desde dentro, por ejemplo
  `--vistas=0 --objetivo=-5,2,5 --desde=0.15,0.05,-1 --distancia=6`).
  Una escena puede traer un tercer elemento con la pintura de las caras (`[[x, y, z, cara, pintura], ...]`), que
  `capturar.js` pone después de montarla. `techos11`: los artesonados y los casetones de escayola en franjas, para
  compararlos desde abajo (`--vistas=0 --objetivo=0,4,0 --desde=0,-1,-0.6 --distancia=3.6`). `suelos11`: la terracota
  vidriada gris claro junto a los dos mármoles grises (`--vistas=0 --objetivo=0,0,0 --desde=0,1,-0.7 --distancia=6`).
  `escalera11`: escalera pintada (huellas, tabicas y zanca) con rellanos de losas
  (`--vistas=0 --objetivo=1,2,0 --desde=-1,0.7,-0.8 --distancia=8`). `parques11`: los tres parqués en todos sus colores (`--vistas=0 --objetivo=0,0,0 --desde=0,1,-0.45 --distancia=10`).
  `maderas11`: los revestimientos de madera oscura junto al friso de siempre (como `revestimientos11`).
  `motivos11b`: los motivos grandes y mosaicos añadidos después, en el suelo y en una pared
  (`--vistas=0 --objetivo=0,0,-2 --desde=0,1.3,-0.6 --distancia=13` y `--objetivo=-1,2,5 --desde=0,0.1,-1 --distancia=12`).
  `techos11c`: los techos añadidos al final, desde abajo (`--vistas=0 --objetivo=0,5,-0.5 --desde=0,-1,-0.15 --distancia=4.5`).
  `macetas11b`: las macetas añadidas después, con una planta cada una (`--vistas=0 --objetivo=0,1.5,0.5 --desde=0.1,0.35,-1 --distancia=11`).
  `apliques11`: los apliques de dos velas en todos sus acabados (`--vistas=0 --objetivo=0,2,1 --desde=0,0.1,-1 --distancia=9`).
  `lamparas11`: las lámparas nuevas y dos lámparas de araña armadas por piezas (`--vistas=0 --objetivo=0,3,1 --desde=0,0.05,-1 --distancia=13`, y con `--noche`).
  `arcos11`: arcos de seto por piezas sobre pasos de 2, 3, 4 y 6 (`--vistas=0 --objetivo=-1,3,0 --desde=0,0.1,-1 --distancia=17`).
  `crecer11`: hortensia y cerezo solos y apilados, para ver el detalle de cada tamaño (`--vistas=0 --objetivo=0,3,0 --desde=0,0.15,-1 --distancia=14`).
  `jardin11b`: árboles pequeños, flores grandes y topiaria sobre tronco (`--vistas=0 --objetivo=0,2,3 --desde=0.1,0.25,-1 --distancia=11`).
  `jardin11`: setos, topiaria y plantas de jardín (`--vistas=0 --objetivo=0,1,1 --desde=0.2,0.45,-1 --distancia=13`).
  `cortinas11`: cortinas largas de palacio y con bandó, abiertas y cerradas, de varios anchos y altos, sobre una pared
  con boiserie y papel (`--vistas=0 --objetivo=0,2,3 --desde=0,0.15,-1 --distancia=10`).
  `motivos11`: motivos grandes en el suelo y en una pared, y las capas de desgaste sobre revoco
  (`--vistas=0 --objetivo=0,2,4 --desde=0,0.2,-1 --distancia=9`). `motivosTecho11`: rosetón y fresco, desde abajo
  (`--vistas=0 --objetivo=0,4,0 --desde=0,-1,-0.4 --distancia=3.6`). `formas11`: columna, muro, valla y tejado pintados y
  parqué en espiga girado (`--vistas=0 --objetivo=-1,1,1 --desde=0.4,0.6,-1 --distancia=9`). Los motivos grandes de las
  escenas se centran con `bigSubs`, como al pintarlos agachado.
  `revestimientos11` y `techos11b`: los revestimientos y techos añadidos después (`--vistas=0 --objetivo=0,2,0
  --desde=0,0.15,-1 --distancia=12` y `--vistas=0 --objetivo=0,4,0 --desde=0,-1,-0.6 --distancia=3.6`).

## `node tools\probar-pinturas.js`

Prueba las **pinturas, papeles y suelos** de la versión 11 en el juego de verdad: pintar una cara, pintar agachado toda
una pared o un suelo, que la rasqueta y la palanqueta quiten cada una lo suyo, deshacer, colgar una antorcha en la
pared pintada, romper un bloque pintado (y deshacerlo), pintar agachado las huellas y las tabicas de una escalera y un
suelo de losas, copiar, girar y pegar con la pintura bien girada, y guardar y
cargar la partida. También las pinturas hechas con el editor de bloques (una de pared y un suelo, con
`abrirJuego({ bloques })` de `navegador.js`, que pone esos bloques del editor en la carpeta temporal) y la ventana del
editor (el tipo Pintura o Suelo), el giro, las capas de desgaste con el cepillo, los motivos grandes (centrados), las piezas con forma que
se pintan, la tecla L del modo construcción, y el campo de categoría de los dos editores (lista las que hay, avisa si es nueva y
guarda en la que existe aunque cambien mayúsculas o tildes).

Están al final del archivo; añade las que necesites. Lo más cercano se
pinta encima y algo más claro.

## `node tools\capturar.js <escena> [--dir=carpeta] [--vistas=N] [--fotogramas=N --cada=ms] [--noche]`

Capturas del juego de verdad (texturas, luz, animaciones) de una escena de las de `dibujar-escena.js`, sin abrir
ninguna ventana: arranca el servidor con una carpeta de partidas temporal (no toca las tuyas), abre el juego en Chrome o
Edge sin ventana (`?captura`: no carga ninguna partida), monta la escena en un mundo vacío sobre hierba, de día y
despejado, y saca 4 vistas alrededor más una de cerca. Con `--fotogramas`, además, varias seguidas desde la de cerca
(para ver si una animación se mueve). Deja las imágenes en la carpeta temporal (`juancraft-capturas`) y escribe sus
rutas. Usa WebGL por software: va en cualquier equipo, aunque tarda unos segundos.

## `node tools\probar-vagonetas-red.js`

Prueba las **vagonetas en multijugador** (`js\carts.js` y `js\net.js`) en el juego de verdad: abre dos ventanas en el
mismo servidor, una de anfitrión y otra de invitado, y comprueba que el invitado ve las del anfitrión y puede poner
una, empujarla, cargar la de carga, montarse y conducir (la mueve el anfitrión con sus mandos), bajarse y quitarla, y
que el otro lo ve todo. También que el invitado pone y arranca una locomotora, dispara la vagoneta cañón (el anfitrión
ve el proyectil) y manda un ascensor de plataforma al piso siguiente, y que el invitado ve en la mano del anfitrión lo que lleva y
sus golpes. Tarda unos 30 segundos.

## `node tools\probar-espejo.js`

El espejo de las copias (`js/mirror.js`, tecla M del modo construcción) con todos los bloques, sin abrir el juego: reflejar
dos veces deja el bloque como estaba, y girar y reflejar casan entre sí. Tarda alrededor de un minuto. Pásalo al añadir
piezas con izquierda y derecha, o con un `rotate` especial. Al final dice cuáles no tienen un reflejo parecido.

## `node tools\probar-juego.js`

Comprobaciones en el **juego de verdad** (Chrome o Edge sin ventana, como `capturar.js`): lo que necesita el juego
entero y no se puede probar solo con los bloques. Que un surtidor o una barandilla se redibujan cuando cambia algo
lejos (en otro trozo del mundo) del que depende su forma; sentarse en bancos, taburetes y tronos (altura, hacia dónde
se mira, el muñeco sentado, levantarse, que agachado no sienta); que el sonido del agua y del fuego suena sin errores; y
las vagonetas, las puertas lógicas (sus tablas de verdad), la locomotora (estación), la vagoneta cañón, el ascensor de
plataforma, los cascotes de las explosiones y las herramientas de construcción de la versión 12 (rehacer, vista previa, espejo, copia fijada y en fila; tejado sobre una casa en
L, pincel de terreno con su deshacer, terrazas, regla, rejilla, modo guía y casa completa), que la luz recalculada solo en
la zona tocada sale igual que recalculándola entera, y el muñeco de tercera persona (lo que lleva en la mano, el golpe,
la cabeza y el cuerpo).
Tarda unos segundos.

## `node tools\comparar-capturas.js [--guardar] [escenas...]`

**Capturas de referencia.** Saca capturas del juego de verdad de unas escenas fijas (barandillas, escaleras, bancos,
fuentes, surtidores, fuegos, verjas), **quietas** (sin animaciones, partículas ni nubes que se muevan: salen idénticas
cada vez), y las compara con las guardadas en `tools\referencias`. Si alguna ha cambiado más de un 0,1 % de sus píxeles,
lo dice y deja en la carpeta temporal (`juancraft-comparar`) la captura nueva y otra con lo que ha cambiado en rojo.
Sirve para ver si un cambio ha estropeado sin querer algo que ya estaba bien. Si el cambio es bueno, `--guardar` deja
las nuevas como referencia. Tarda unos 20 segundos. Las referencias valen para este equipo.

## `tools\navegador.js`

No se ejecuta: es lo que abre el juego en el navegador sin ventana (servidor con partidas temporales, protocolo de
depuración del navegador, modo `?captura`) para `capturar.js`, `probar-juego.js`, `probar-vagonetas-red.js` y `comparar-capturas.js`.
Con `otraPestana()` abre otra ventana del juego en el mismo servidor (para probar el juego en red).
`capturar.js --quieto` saca las capturas sin nada que se mueva.

Escenas de puertas para las capturas: `puertas` (las de palacio, solas, dobles y de tres de alto, en una pared de piedra
de catedral), `puertasDobles` (dobles de las de antes: las empuñaduras, junto al centro), `puertasAnchas` (varias en
fila: dos hojas; conviene mirarla también por detrás, con `--desde=0,0.1,-1`: las empuñaduras deben quedar igual),
`puertasAbiertas` (las mismas, abiertas), `portones` (los blancos en arco, uno abierto), `vidrieras` (bloques, paneles
y paneles juntos), `columnas` (las de piedra de catedral junto a las blancas, delante de un muro: los fustes, con luz) y
`brazosPared` (curvas de farola puestas contra un muro, con faroles colgados; de lado se ve la silueta:
`--desde=1,0.05,0.25`).

`probar-verjas` comprueba en todas las puertas, abiertas y cerradas, que la empuñadura cae en el mismo sitio por las dos
caras y lejos de la bisagra; `probar-juego`, que las puertas en fila se reparten en dos hojas y cada una se abre entera,
y que el portón blanco se pone, se abre y se cierra.

`tools\navegador.js` también abre una **partida guardada** (una copia, en la carpeta temporal: la tuya no se toca), con
`abrirJuego({ partida: 'saves/mundotest.mcrf' })` y `juego.abrirPartida()`, para fotografiar construcciones de verdad
con `juego.ev('__mcrf.captureView([x, y, z], [x, y, z])')`.

## probar-expansion.js

Caballos, tirolinas, ala delta, globo, progreso, retos, museo y minijuegos, en un navegador de verdad. Partes: `caballos`, `caballosred`, `aire`, `airered`, `progreso`, `retos`, `museo`, `luz` y `luzred` (antorcha y casco), `juegos` (con
dos jugadores) y `fotos` (`--fotos=carpeta`, `--solo=caballos|aire|progreso|luz`). Sin parte, todas menos las fotos. El suelo y los atajos que comparte con probar-survival.js: ayuda-survival.js.

## probar-survival.js

El modo survival (`js/survival.js`): `vida` (cada daño), `hambre` (hambre, curarse y comer), `mundos` (elegir modo, copia, guardar, morir y reaparecer),
`juego` (con su bucle y su ratón) `precios` (talleres y precios
de todos los bloques; con `--tabla` vuelve a escribir `js/craft-kits.js`), `bolsa` (inventario, cofres y fabricar), `guia` (las ayudas), `picos` (herramientas, menas
y reparar), `brotes`, `huerto`, `cria`, `calabaza`, `pesca`, `sitios`, `tesoros`, `monstruos`, `defensa` (los pueblos), `comercio` (y encargos) y `red` (dos jugadores). Sin parte, todas. `fotos --fotos=carpeta`: la pantalla y las ventanas.

## probar-aldeanos.js

La vida de los pueblos (`js/villagers.js`) y los caminos (`js/pathfind.js`): encuentran las casas, pasean, duermen dentro con la puerta cerrada, se
refugian de la lluvia, miran los fuegos y se asustan de los rayos; y los pueblos (`js/towns.js`): frontera, campanas, épocas y quitar aldeanos; los oficios (`js/jobs.js`); y las camas, los bancos y las charlas (`js/leisure.js`). Con `partida --partida=saves/x.mcrf`, en una copia de esa partida: cuántas casas
reconoce, cuántos llegan a dormir y cuánto tarda.
`red` lo prueba con dos jugadores de verdad (servidor y dos pestañas). `rendimiento --partida=saves/x.mcrf` mide, en una copia, lo que cuestan 50, 100 y 200
aldeanos: milisegundos por fotograma y piezas que se dibujan (mejor sin nada más en marcha).
