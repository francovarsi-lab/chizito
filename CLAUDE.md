# Hombrecito de chizito — decisiones del proyecto

Dos partes en la misma mesa 3D: el CONSTRUCTOR (clavar palitos y snacks en un chizito, eligiendo punto y ángulo;
divertido, satisfactorio y fotográficamente real; sin stats ni economía) y la PELEA (botón PELEAR: la criatura armada
pelea contra el brócoli con física propia; ver "Pelea"). Rama actual: `claude/peaceful-hypatia-dgtq62` (junta constructor,
intérprete, pelea y aventura). NO pushear a `main`. Lo que sigue: `docs/ROADMAP.md`.

## Forma de trabajo del usuario (Franco) — vale para TODO el proyecto, siempre
- "Hay que apuntar al 100 para llegar al 10": nivel de juego top, con todos los detalles analizados para destacar según su
  nivel y atención. Siempre hay más detalles para agregar; lo que separa es la DECISIÓN: no todo se hace, pero cada detalle
  posible se analiza y se ejecuta cuando vale la pena por la especificidad que consigue. Mejorar siempre, ser únicos,
  combinar arte, estilo, concepto y creatividad, sin dejar de lado la funcionalidad de una web (fluidez primero).
- Bello, diferente, único, que atraiga desde el arte (no sólo funcional); no hace falta hiperrealismo al milímetro.
- Cada cambio de arte en la pelea tiene que ser coherente con la escena del constructor (mismo mundo: 3D, texturas,
  profundidad, luz). La pelea es un "show": reflectores, golpes, barras, movimientos.
- Generación de imágenes en Higgsfield: Nano Banana 2.1 en 1K (~1,5 créditos) para explorar; 2K (~2) sólo para lo final.
  Mantener el gasto bajo y avisar si algo se dispara. 3D: SAM 3 (1 crédito, con `prompt` del objeto) antes que Tripo (9) o
  Meshy (30).
- Sonidos: los va a grabar él; dejar ids de sonido listos para reemplazar por archivos.
- SIEMPRE, al terminar cada tanda, pasarle el LINK PARA JUGAR (y para pasarle a sus amigos). El link fijo de la rama es
  `https://chizito-git-<rama-con-guiones>-el-mejor-lugar.vercel.app` (esta: `chizito-git-claude-peaceful-hypatia-dgtq62-el-mejor-lugar`):
  siempre muestra el último deploy de la rama. Vercel: proyecto `chizito`, equipo `team_JOLVbkkbKQEXlwexy9OhUAzu`; la protección
  "Vercel Authentication" está APAGADA (2026-11-21, pedido del usuario) para que cualquiera abra el link sin pedir permiso.

## Stack
- Vite + TypeScript + Three.js (sin React). `postprocessing` (pmndrs) + `n8ao` para el AO.
- Sin motor de física ni CSG: el clavado es geométrico (raycast + transformaciones); la parte del palito
  que queda adentro la oculta el depth buffer porque el chizito es opaco.
- Solo escritorio (Chrome, mouse + teclado). Objetivo: 60 fps.
- Comandos: `npm run dev`, `npm run typecheck`, `npm run build`, `node scripts/screenshots.mjs [url] [dir]`
  (capturas con Playwright; la página con `?capture` renderiza bajo demanda porque el WebGL por software es lento).
  `node scripts/one.mjs "<query>" out.png` saca una sola captura. Query de depuración: `noao`, `tm=agx`, `seed=N`.

## Dirección visual (actualizada con referencias del usuario)
- Prioridad: que se vea LINDO, con COLOR DE VERDAD y premium (el usuario descartó los PASTELES: "feo y no coincide con la
  pelea"). Mantel AZUL PISCINA intenso (#2f9fd4) con confeti chico y espaciado de colores vivos; recipientes de CERÁMICA
  ESMALTADA de colores (coral, turquesa, violeta; el del ketchup blanco) y VASITOS DE CUMPLEAÑOS RAYADOS (rojo palitos, verde
  escarbadientes, violeta espaditas, azul chupetines). `look`: saturación 0,24 (G7 del plan; antes 0,32), contraste +0,16, lift casi nulo; VIÑETA
  marcada (offset 0,3, oscuridad 0,42; en la pelea 0,55).
- Luz envolvente y suave (sol 2,7 + entorno 1,15), sombra de contacto amplia, bloom leve (umbral alto), contraste
  apenas bajo y sombras levantadas con tono cálido (`look.lift`), viñeta y grano mínimos. Ojo: si el lift o el
  bloom suben mucho la imagen queda lechosa/neblinosa.
- Animación: el chizito entra cayendo con rebote y después "respira" (flota ±1,5 mm; se calma mientras se juega),
  squash elástico al recibir una pieza (`fx/Shake.ts`); la pieza sale del vaso con un "pop" (easeOutBack) y se
  encoge al devolverla; el anillo de entrada late; las ayudas son píldoras translúcidas con fundido (Nunito);
  la escena aparece desde un velo crema.
- Chizito: CÁPSULA según el modelo 3D de referencia del usuario: casi recto, sección redonda, largo/grosor ≈ 2,2,
  puntas semiesféricas con el "ombligo" del corte, arrugas suaves longitudinales. Amarillo (#f6cb43).
  Las arrugas dependen del ángulo alrededor del eje: se desvanecen en los polos (si no, forman una "estrella"), y el
  normal map también (atributo `nmFade`).
- Palito: según el modelo 3D de referencia (3 palitos interpretados como uno): cilindro de grosor parejo con curva
  leve distinta en cada uno, puntas CORTADAS planas con borde redondeado, superficie lisa con hoyitos y rayitas.
  Dorado de horneado / marrón claro (#d4a15e), claramente distinto del chizito; puntas y hoyitos más tostados;
  granos de sal gruesa MATES (malla aparte, hija del palito; con brillo titilaban y distraían). 3,5 cm × Ø 3,4 mm (el usuario pidió la mitad de 7 cm).
- Tone mapping Neutral (Khronos PBR Neutral) por defecto + `LookEffect` (saturación/brillo/contraste acotados).
  `?tm=aces` / `?tm=agx` para comparar. No usar HueSaturationEffect de postprocessing: genera negativos → negros.
- Colores por vértice: `new THREE.Color('#hex')` YA está en lineal; no volver a convertir (antes se linealizaba
  dos veces y todo salía rojizo y saturado).

## Escala (1 unidad = 1 metro)
- Chizito: 4,4–5,2 cm de largo, 1,9–2,2 cm de grosor, casi recto.
- Palito: 3,5 cm, Ø 3,4 mm. Papita: Ø ~5 cm, 1,5 mm. Nacho: triángulo de ~4,5 cm de lado, 1,8 mm.
  Aceituna: 2 × 1,5 cm (rellena de morrón). Escarbadientes: 3 cm × Ø 2 mm (variante espadita de cotillón, 3 cm).
  Palito de la selva: 4,5 cm × Ø 7,2 mm. Chupetín: palito 5,5 cm × Ø 3,4 mm + bola Ø 2,1 cm.
- Mesa en y = 0. Chizito flotando con centro en y = 10 cm (`CONFIG.chizitoCenter`): la mesa queda más lejos y despejada.
- Cámara casi fija (`render/CameraRig.ts`): dirección de mirada constante, ALTA (24°), 45 mm, a 38 cm del objetivo
  (0; 8,8 cm; −4 cm), zoom por dolly (rueda) entre 22 y 60 cm. Banda de foco AMPLIA (±1,5 dpt): todo lo que está sobre la mesa
  queda nítido (pedido del usuario: "las opciones para agregarle no pueden estar lejos ni fuera de foco"; el ángulo bajo de
  65 mm "se veía feo"). La intro (la casa con la fiestita) no cambia. Nunca orbita.
- Composición (`BOWL_LAYOUT`, CALCULADA sobre la cámara real: nada cortado por el borde, nada encimado, todo en foco, libres el
  centro y el lugar donde cae la sombra del chizito, ≈ (3,4; −6,1) cm): a la DERECHA las varas y las aceitunas (se ensartan en
  ellas), a la IZQUIERDA escudos (papitas, nachos), palito de la selva y ketchup; adelante lo bajo, atrás lo alto. Si se mueve la
  cámara hay que recalcularla (proyectar cada recipiente con la cámara y chequear cortes, encimados y dioptrías).

## Estética
- Base fotográfica (sigue valiendo, pero al servicio de lo divertido). Fuentes del realismo: IBL + luz direccional cálida de ventana con sombras suaves
  (PCF, radio 7, mapa de 4096), PBR con roughness alto + normal/roughness maps generados por código,
  AO (N8AO, radio 1 cm), profundidad de campo propia (`render/BokehDofPass.ts`), tone mapping Neutral, viñeta y grano leves.
- DoF: el `DepthOfFieldEffect` de postprocessing dejaba fantasmas en el primer plano y su desenfoque dependía de la
  resolución; se reemplazó por un gather en espiral (Gustafsson) a media resolución. El CoC se mide en dioptrías con una
  banda nítida garantizada (±1 dpt alrededor del foco) para que el chizito y la pieza en la mano siempre estén nítidos.
- Luz de ventana adelante a la izquierda (detrás del espectador), para que la sombra del chizito caiga sobre la mesa
  visible detrás de él.
- HDRI: si existe `public/assets/hdri/interior.hdr` se usa automáticamente (entorno + fondo). Si no, se genera
  un living cálido procedural (ventana de tarde adelante a la izquierda, lámpara, aparador, banderines, globos) con PMREM.
  `CONFIG.environment.hdriRotationY` alinea la ventana del HDRI con la luz direccional.
- Telón fotográfico opcional: `public/assets/backdrop.jpg` (foto real ya desenfocada). Plano perpendicular a la
  cámara fija a `CONFIG.photoBackdrop.distance`, en modo cover; el shader aplica la inversa exacta del ACES de three
  para que la foto salga tal cual (con Neutral se aproxima como identidad). Si existe: se ocultan los objetos de fondo modelados y la mesa 3D se funde con la
  foto (mezcla de color por z en pantalla, sin transparencia). `offsetY` alinea la mesa de la foto con la 3D.
- Sombra del chizito: `ContactShadow` (silueta de las piezas héroe vista desde la luz, desenfocada y proyectada sobre
  la mesa). El chizito y lo clavado están en `HERO_LAYER` y NO proyectan la sombra dura del sol.
- Habitación real y simple (`render/Room.ts`, medidas lógicas): mesa de cumpleaños 1,9 × 1,5 m (x ±0,95, z −1,2…+0,3)
  con patas y el mantel cayendo 30 cm por los cuatro lados, piso a −0,75 m, pared del fondo a z −1,23 (PEGADA a la mesa: el borde de atrás queda contra la pared), paredes
  laterales a x ±1,7, techo a 2,3 m (a 1,6 cortaba el globo por la mitad), zócalo blanco. Paredes LISAS; las guirnaldas cuelgan de chinches clavadas en la
  pared del fondo (catenaria a 2 cm de la pared, los banderines se mecen sólo hacia adelante). Globos: SUELTOS, de helio, TODOS contra el TECHO y
  FUERA de la mesa (2026-12-30: "¿por qué los globos están sobre las mesas?"); el único arriba de la mesa es el de la vela, para la historia. La
  tapa y el mantel de arriba siguen visibles con foto de fondo; el resto está en `farProps`. Palitos parados en un vasito descartable blanco a la derecha (detrás del chizito, levemente desenfocado; clic en
  el vaso = un palito). Bowl de cerámica blanca con papitas abajo a la izquierda.
  SOMBRAS DE LOS RECIPIENTES: no proyectan la sombra dura del sol (`markBowl`, capa `BOWL_LAYER`); comparten UNA sombra
  suave de grupo (`ContactShadow` estática, misma dirección de luz y misma intensidad para todos), aparte de la del chizito.
  Tira de recipientes chicos al frente (mismo lenguaje: cerámica blanca y vasito descartable): nachos, aceitunas,
  vasito de escarbadientes, vasito de espaditas y platito con sobrecitos de ketchup (genéricos, sin marca).
  Las claves de `bowls`/`BOWL_LAYOUT` son `tipo` o `tipo:variante` (el recipiente decide la variante).
  `fillBowl(assets, tipo, radioBowl, altoBowl, …)` centra cada pieza por su bbox, la acuesta (eje más fino hacia
  arriba) y la APOYA: `restOnBowl` la sube hasta que ningún vértice atraviese fondo, pared o borde (`bowlFloor`
  usa el mismo perfil interior que `makeBowl`).
  Al fondo: bowl de papitas, vasos descartables, gaseosa genérica (sin marca), gorrito. SÓLO EN LA PELEA (grupo 'solo-pelea' de
  `farProps`, oculto en el constructor; `enterFightSet` lo muestra): el bowl de chizitos y los restos de fiesta (sugus, carozos,
  servilletas): en el constructor parecían cosas para elegir. Sobrecitos de ketchup en abanico PARALELO (no se cortan). Sin plato
  dorado (el usuario no lo entendió). Recipientes más chicos que antes (menos piezas; las piezas, tamaño real).

## Assets
- Todo modelo pasa por `AssetRegistry`: si existe `public/assets/models/<tipo>.glb` se usa (normalizado a la
  medida y al marco de la definición); si no, el procedural. Los archivos opcionales se detectan por su firma
  (`glTF`, `#?`), porque Vite devuelve index.html con 200 para rutas inexistentes.
- Marcos locales: `centered` (chizito raíz: centrado, eje largo en X); `tip` (piezas que se clavan: punta/borde en
  el origen, cuerpo hacia +Y; la inserción avanza en −Y local). En 'tip' el origen es el punto REAL más bajo
  (promedio de los vértices a < 0,4 mm del mínimo), no el centro de la caja: con el centro de la caja el nacho se
  "clavaba" por un punto vacío y quedaba flotando, como si tuviera un disco transparente.
- Ojo con el winding: las caras de `buildTube` deben quedar CCW vistas desde afuera (un error ahí hace que se
  renderice el interior y el chizito se vea oscuro con patrón de sombra).
- Variantes (`PieceDefinition.variants`, p. ej. escarbadientes liso / espadita): se guardan en
  `params.variant`; GLB opcional por variante `public/assets/models/<tipo>-<variante>.glb` (si no, el del tipo).
- GLB externos pasan por `prepareGlb`: unlit → MeshStandardMaterial, metalness 0, roughness ≥ 0,8 si no hay
  mapa, normales si faltan; soporta Draco (`public/assets/draco/`) y meshopt.
- Procedurales: tubo con polos (`assets/procedural/tube.ts`) deformado con simplex/FBM/billow en 3 escalas;
  texturas finas por `HeightField` tileable (poros = cráteres, ampollas, granos).

## Controles
- Rotar el chizito (con todas sus piezas): clic izquierdo + arrastrar sobre el chizito o el vacío cuando no hay
  nada en la mano; **clic derecho + arrastrar o Espacio + arrastrar, siempre, en cualquier estado**.
  Trackball con cuaterniones, inercia y amortiguación. La cámara NUNCA rota.
- Clic en el vaso de palitos: palito en la mano (suministro infinito). Sobre el chizito: anillo sutil en el punto de
  entrada + palito fantasma perpendicular (normal suavizada con 4 rayos vecinos, el chizito es grumoso).
- CLAVAR ES UN TOQUE (2026-12-29, "no hay que mantener para apretar, hay que tocar una sola vez"): un clic la clava SOLA a su profundidad
  (`STAB` 11 mm), perpendicular. Ningún cartel dice "mantené". Mantener la hunde más y ARRASTRAR mientras entra la inclina (sin anunciarlo). Soltar = PLACED; volver a mantener = más adentro. No hay más paso de ángulo.
  **Shift + mantener clic izquierdo = sacar** (único gesto para sacar); si sale del todo vuelve a la mano.
  Atraviesa el chizito (y lo que haya en el camino); siempre queda afuera el 20 % del largo (≈ 7 mm). Prueba:
  `node scripts/clavar-test.mjs`.
- Rueda = zoom de la cámara. **Ctrl + rueda = profundidad** (alejarla clava, acercarla saca: "ir hacia atrás"), suave; sirve al
  apuntar y con piezas clavadas o seleccionadas. Si sale del todo, vuelve a la mano. Cada gesto se puede deshacer.
- En PLACED: mantener actúa siempre sobre el palito recién clavado (el cursor suele quedar lejos tras apuntar);
  clic en el bowl = otro palito (el anterior queda clavado). Esc: devuelve
  (HOLDING) o suelta (PLACED).
- Papitas (bowl abajo a la izquierda): se clavan de canto con la misma mecánica (profundidad máx. 8 mm);
  Q / E giran la pieza sobre su eje en cualquier momento (en la mano, apuntando, mientras entra o ya clavada).
  B (en la mano) parte la papita: cada mordisco es una semilla guardada en `PieceData.params.bites`, así
  deshacer/guardar reproducen la forma exacta (hasta 7; desactivado si la papita viene de un .glb). Las semillas
  arrancan al azar en cada sesión: no hay dos papitas iguales ni entre partidas. Una papita colocada puede ser
  atravesada: el palito que entra en ella queda como hijo de la papita en el árbol.
- Nacho: igual que la papita (de canto, máx. 6 mm, Q/E, B lo parte; mismo generador `buildChipGeometry` con otro
  `ChipStyle`): TRIÁNGULO de lados rectos con puntas apenas redondeadas (smin con tope 0,96). Se clava POR UNA PUNTA,
  derecho (`keepOrientation`: el procedural ya viene con la punta en −Y; contorno con giro fijo).
  Aceituna: NO se clava en el chizito; se ensarta en la punta libre de un palito o escarbadientes (`mountsOnTail`,
  mismo flujo que el chizito extra: clic en el palito → se presenta → clic en la aceituna = por dónde entra →
  ángulo → mantener). Se puede atravesar. Escarbadientes: como el palito (80 % del
  largo); escarbadientes y espadita salen de vasitos distintos (`escarbadientes` / `escarbadientes:espadita`).
  La espadita se clava AL REVÉS (pedido del usuario): entra por el pomo, el MANGO queda adentro y la HOJA afuera (corta). La
  guarda en cruz es el TOPE: sólo entra el mango (`variants[].maxDepth`, ver `maxDepthOf`; vale también para Ctrl + rueda y al
  cargar archivos; los archivos viejos con espadita se reconstruyen dados vuelta).
- Palito de la selva (`palito-selva`, platito a la izquierda del chizito), según las fotos del usuario: caramelo
  CILÍNDRICO, MITAD ROSA / MITAD BLANCO con la división RECTA a lo largo (sin hélice; acostado: rosa abajo, blanco
  arriba), puntas cortadas con borde redondeado. En el platito vienen envueltos y ordenados (`params.wrapped` sólo
  para los del platito): papel ajustado en tubito, rosado claro con una franja amarilla de borde rojo (en lugar del
  logo) y una libélula, y las PUNTAS verde selva: cuello retorcido pasado el caramelo y de ahí un abanico chato y
  triangular con el borde arrugado. Al agarrarlo (`PieceDefinition.wrapper`,
  `SelvaWrapper.setProgress`): primero se destuercen las puntas (0 → 0,4), después el papel se desenrolla desde el
  borde suelto (0,4 → 1), y se cae planeando y desvaneciéndose. Se clava SIN papel por una punta, hasta la mitad.
  DATO CURIOSO (`PieceDefinition.curiosity`, `ui/datosCuriosos.ts`, `Overlay.fact`): al terminar de desenrollarse, el
  papel se "da vuelta" hacia la pantalla: un cartel HTML (papel rosado con franja amarilla y puntas verdes) sale
  volando desde donde quedó el papel 3D, queda de frente 3,2 s + 0,05 s por letra (≈ 6–7 s) y se va; no bloquea
  el mouse. 18 datos de animales en bolsa barajada (no se repite ninguno hasta salir los 18). Prueba:
  `node scripts/datos-test.mjs <dir>`.
- Chupetín (`chupetin`, vasito a la derecha), según la foto: bola brillante TRANSLÚCIDA de color al azar (frutilla,
  naranja, limón, uva, manzana, chicle y COLA: casi negro, a contraluz marrón translúcido; `attenuationColor`) en palito
  blanco. En el vasito viene envuelto (`ChupetinWrapper`): film transparente con LÍNEAS BLANCAS CURVAS PARALELAS (no
  se cruzan) sobre la bola, ceñido al palito abajo y ARRIBA un cuello retorcido (el nudo) que se abre en un abanico
  blanco con rayas rojas, azules y verdes. Al agarrarlo se abre DESDE ARRIBA: se desata el nudo y el film se abre
  como una flor de la cima hacia abajo, y se cae; en la mano y clavado va pelado, sin líneas. Se clava por la punta del palito. El palito ATRAVIESA, la bola NO (es sólida, con masa: no se superpone con
  el chizito): el tope es cuando la bola toca la superficie (`chupetinStopDepth`: elipsoide de la bola contra el plano
  tangente, según semilla e inclinación; perpendicular ≈ 53 mm de 55; antes era el 70 % = 38,5 mm; `PieceDefinition.depthStop`
  se suma a `maxDepth`; el cargador recorta con la cota perpendicular). Sin marca.
  BOLA SÓLIDA PARA TODAS LAS PIEZAS (`interaction/solidBall.ts`): ninguna pieza puede entrar en el volumen de la bola
  de un chupetín colocado: al apuntar (mouse/flechas), hundir (mantener, Ctrl + rueda), girar (Q/E) o editar una pieza
  ya colocada, el cambio se bloquea (queda donde estaba) con un destello rojo en la bola y el aviso "el chupetín es
  sólido: por ahí no entra". Es simétrico: al clavar un chupetín, su bola tampoco puede entrar en otras piezas (salvo
  la pieza donde se clava, que la maneja `depthStop`). Excepción: el palito del propio chupetín (su bola no cuenta contra
  sí mismo). Sacar nunca se bloquea. Prueba exacta triángulo-esfera con 0,2 mm de tolerancia. Límites conocidos: el
  chizito/aceituna que se ensarta (`mount`) y el ketchup no se miden; el cargador no revisa choques de archivos viejos.
  Prueba: `node scripts/solidball-test.mjs`.
- La ayuda en la mano sale de `PieceDefinition.holdHint`.
- SECCIONES PARA PELEAR (`render/ZoneGuides.ts`): línea punteada sobre el chizito (cabeza / brazos / piernas, izquierda /
  derecha) con carteles de la tecla de cada sección (Q W brazos, A S piernas, cabeza sin botón); se ve con una pieza en la mano
  o con el cartel abierto. Va aparte de la construcción (copia el giro del pivote): no se agarra ni entra al archivo.
  CARTEL "ELEGÍ LOS INGREDIENTES" (`ui/InfoCard.ts`): sale al llegar a la mesa; explica las secciones, escudos, aceituna y que el
  KETCHUP ES PARA DIBUJARLE LA CARA, y la tabla "CUÁNTO SACA CADA GOLPE" (de `FIGHT.pieceDmg`). Se cierra con el botón o al
  agarrar la primera pieza; I lo abre y cierra. Al agarrar palito/escarbadientes, la ayuda dice que con una aceituna en la punta
  pega más fuerte pero más lento.
- Chizito extra (DESCARTADO por el usuario como pieza suelta: no hay bowl ni se va a agregar; el mecanismo `mountsOnTail` queda porque lo usa la aceituna): se ensarta en la cola libre de un palito/escarbadientes
  (`tailMount`). En la mano: clic en el palito → el chizito se presenta sobre la punta (HOLDING con `active.mount`);
  pasar el mouse muestra el anillo; clic en el chizito = punto de entrada (mouse = ángulo, invertido porque se
  mueve el chizito), mantener / Ctrl + rueda = ensartar, Esc vuelve a la presentación. Matemática: la cola del palito es
  una "punta virtual" (`tailFrame`, calculada de la malla) clavada en el chizito con el mismo `Aim`, en el marco del
  chizito; pose del chizito = cola · inversa(punta). `PieceData.mount = 'tail'` (entryPoint/direction en coordenadas de
  la propia pieza). Profundidad máx. = lo que queda del palito afuera − 3 mm. El chizito nuevo se puede atravesar: la
  torre sigue (chizito + palito + chizito + palito…). La aceituna ensartada la prueba `fixes-test.mjs` (`mount-test.mjs` ya no
  corre: buscaba el bowl de chizitos que se sacó).
- Ketchup (estado DRAWING): clic en el platito de sobrecitos (desde cualquier estado; lo que hubiera en la mano se
  suelta o se devuelve) → el sobrecito sigue al cursor con el pico hacia la pieza. Mantener apretado pinta un cordón
  rojo brillante SOLO sobre piezas (la mesa no). Cada trazo es un nodo `ketchup` hijo de la pieza pintada (frame
  'free': geometría en coordenadas del padre; puntos/normales en `params`), así deshacer/rehacer/guardar lo reproducen;
  si el cursor pasa a otra pieza, empieza otro trazo. Los trazos (`userData.stroke`) no se atraviesan ni se pinta
  encima, pero se BORRAN: clic en un trazo lo elige (no se hunde ni se mueve) y Supr lo borra; con el sobrecito,
  Shift + mantener es una goma (un solo deshacer por pasada). Esc o clic en el platito deja el sobrecito; clic en
  otro recipiente agarra esa pieza.
- Editar: clic en una pieza colocada → SELECTED_PLACED_PIECE (resaltado cálido sutil): mantener = hundir,
  Shift + mantener = sacar (si sale del todo vuelve a la mano y lo que tenía clavado se va con ella),
  Supr/Backspace = quitar, Esc = soltar.
- Ctrl+Z / Ctrl+Shift+Z (o Ctrl+Y): deshacer / rehacer. R dos veces (en 2,5 s) reinicia; también se deshace.
  H oculta ayudas. El chizito ARRANCA PARADO (eje largo X local hacia arriba) y DE FRENTE A LA CÁMARA (`CONFIG.creature.homeRotation`:
  como la cámara mira 24° hacia abajo, se echa atrás ese mismo ángulo, calculado de la cámara; sin eso se lo veía en picado).
  Lado de cara del CONSTRUCTOR (`BUILDER_FACE`, fijo): el costado +Z del chizito raíz, el que mira a la cámara parado.
  F devuelve el chizito suave (0,7 s, leve rebote, `TrackballRotator.goHome`) a esa posición inicial y marca ese lado
  (aro + punto que late 2,6 s). El constructor y su cámara NO dependen del frente de combate.
  FRENTE DE COMBATE (`Construction.front/up`): dato POR CRIATURA, ±X o ±Y del chizito raíz; por defecto frente −Y
  con "arriba" +X (`DEFAULT_COMBAT_FRONT/UP`, pedido del intérprete). Lo elige la "vista de combate" del intérprete
  (rama `claude/creature-interpreter`); el constructor no lo cambia: lo conserva (también en deshacer), lo guarda en
  `creature.front` y el cargador lo RESPETA sin reescribirlo (`readCombatFront`: ±X y ±Y se aceptan tal cual, el
  "arriba" del archivo si es un eje perpendicular, si no +X para ±Y y +Y para ±X; el +Z viejo o la falta de dato
  valen el de fábrica; otra cosa, el de fábrica con aviso).
  Prueba: `node scripts/combat-front-test.mjs`. Ctrl+S descarga la criatura (.json); Ctrl+O o arrastrar un .json la carga
  (se deshace con Ctrl+Z). Al abrir (o recargar) SIEMPRE arranca un chizito nuevo con forma al azar (`?seed=N` la fija;
  `?capture` usa la 3). La última criatura se autoguarda en el navegador y sólo vuelve con `?recuperar`.
  R R también da un chizito de otra forma.
  Topes (`src/creature/limits.ts`, archivo COMPARTIDO con el intérprete, idéntico en las dos ramas y sin imports):
  `MAX_PIECES = 40` piezas clavadas (el ketchup no cuenta; con 40 no deja agarrar más) y `MAX_STROKES = 30` trazos
  de ketchup (el 31 no arranca, con aviso; el cargador descarta los de más con aviso).

## Intro
- Al abrir, el título "CUMPLEAÑITO" (`ui/Title.ts` + CSS `#title`): letras gordas de caramelo sobre la mesa de la fiesta, con confeti. La guirnalda con
  broches contra la pared se probó y Franco la rechazó ("broches 2D malísimos… prefiero el anterior"): no volver a ponerla.
- EL GUION SE CORRIGE ANTES DE PROGRAMAR: https://claude.ai/artifact/WihCrRh5iJZZGwsnmGRXuk. Franco lo corrigió jugando (2026-12-30) y esas
  correcciones ya están en el juego HASTA LA PELEA. Lo que viene DESPUÉS de ganarles (la mamá se lleva el fuego → buscarlo en la cocina; quién llega;
  por qué el avión; con qué se corre) ya lo contestó a grandes rasgos: `docs/PENDIENTES.md`, sección 6 y preguntas: el vuelo y la carrera de hoy son los viejos, que rechazó
  ("un Dorito pegado a un palito no tiene sentido"). NO tocar ni inventar nada de eso sin su OK.
- EL ESTILO CÓMIC EN BLANCO Y NEGRO ES SÓLO PARA EL K.O. (`fight/ink.ts`). La historieta de la intro se sacó entera.
- LA PELÍCULA (`adventure/prologue.ts`, después del título; ESPACIO la saltea): pasa todo seguido, en el momento (SIN horas que avanzan): cumpleaños
  sano, llega el tío con chizitos y los padres jipis discuten en la COCINA (`adventure/kitchen.ts`, decorado aparte en z = 24); "yo, por mí, los
  tiraría a la basura"; el padre tuesta los granos del café y NADIE lo explica; los chizitos se dan cuenta solos: "¿y por qué no nos tostamos?" →
  eligen a uno. LOS GRANDES NUNCA MUESTRAN EL ROSTRO: `neckline()` pone el borde de arriba del cuadro a la altura del cuello. Los chizitos hablan
  de a uno (`crowd.speak`), sin cara. Un plano = un dato en `takes` (duración, frases, `draw`). `?sinintro` saltea todo; en `?capture` sólo
  con `&intro`. Capturas: `node scripts/prologue-shots.mjs <dir> [desde,hasta,cuántas]`.
- LOS GRANDES (`adult.ts`): el modelo 3D trae mangas cortas y huecas; se pliegan adentro del hombro (`cut`/`low`) y la manga de verdad la
  hace `arm.ts` (hombro redondo, puño doblado). Laboratorio: `lab/grandes.html`.

## Feedback (fase 3)
- Al primer contacto: micro-sacudida del chizito (resorte amortiguado, ~3 mm, `fx/Shake.ts`) + "crack" + 2 migas.
  Los resortes se integran en subpasos de 1/240 s: con el dt de un cuadro lento (< ~24 fps) divergían y el chizito
  "desaparecía" al clavar el primer palito.
- Mientras entra: temblor mínimo, crujido muy leve (granos de ruido esporádicos) y hasta 2 migas más.
- Migas (`fx/Crumbs.ts`): caen con gravedad, rebotan apenas y quedan sobre el mantel (máx. 70; R las limpia).
- Audio (`audio/AudioManager.ts`): busca public/assets/sounds/<id>.(ogg|mp3|wav) con id = pick, drop, crack,
  crunch, out; si no existe, sintetiza un placeholder con Web Audio. Arranca tras el primer gesto del usuario.

## Deshacer / rehacer
- `commands/CommandStack.ts`: cada acción (clavar/hundir, sacar, quitar, reiniciar) guarda la construcción antes y
  después; deshacer = `Construction.restore(snapshot)`, que reutiliza objetos por id (los quitados quedan en un
  "cementerio" para no regenerar mallas). Antes de deshacer se suelta o devuelve lo que haya en la mano.

## Arquitectura (`src/`)
- `render/` escena, cámara, luces, entorno, postprocesado, set de fondo.
- `assets/` AssetRegistry + generadores procedurales.
- `pieces/` PieceDefinition (datos) + PieceRegistry. Agregar un snack = agregar una definición.
- `model/` Construction: árbol de piezas; la raíz es el chizito (una pieza más).
- `interaction/` máquina de estados (IDLE → HOLDING → INSERTING → PLACED, SELECTED_PLACED_PIECE) y trackball.
- `input/` mouse/teclado normalizados. `commands/` deshacer/rehacer. `audio/` sonidos. `fx/` sacudida y migas.
  `ui/` ayudas y ángulo. `persistence/` archivo de criatura (`CreatureFile.ts`: formato, validación) y
  guardar/cargar/autoguardar (`Persistence.ts`).
- `interaction/attach.ts`: modos de conexión ('pierce', 'tail', 'paint') y `poseFromData`: la pose de cada pieza se
  deriva de punto de clavado + dirección + profundidad + giro (la misma cuenta que `Aim.pose`). `tailFrame` también vive acá.

## Deploy
- GitHub Pages desde `main` (`.github/workflows/deploy.yml`, igual al de `main`). `vite.config.ts`: `base` = `/chizito/`
  sólo en el build; en `npm run dev` queda `/`. Los archivos opcionales se piden con `import.meta.env.BASE_URL`.
- OJO al mergear: esta rama NO comparte historia con `main` (se reconstruyó desde el zip del usuario); un merge
  común falla por "unrelated histories". Hay que decidir cómo integrarla (p. ej. reemplazar `main` por esta rama, o
  `--allow-unrelated-histories` resolviendo conflictos) antes de hacerlo.

## Contrato con el intérprete de combate (rama `claude/creature-interpreter`)
- **AVISAR ANTES** de cambiar el formato `CreatureFileV1` (campos, semántica, versión) o la orientación inicial del
  chizito en el constructor (`CONFIG.creature.homeRotation`, `BUILDER_FACE`): los fixtures y los tests de carga del
  intérprete dependen de que se mantengan estables. Cambios de geometría de piezas (medidas, marco 'tip') también se
  avisan, porque mueven las poses reconstruidas.
- `PieceDefinition.structure` describe cada pieza para el intérprete (vara/bulto/placa, masa aprox. en gramos, masa
  en la punta). Hoy: palito de la selva = vara blanda 2,3 g; chupetín = vara rígida 7,6 g con maza de 7,3 g en la
  punta libre (bola).

## Archivo de criatura (Fase 4)
- `{ format: "hombrecito-de-chizito/criatura", version: 1, units: "m", creature: { name, savedAt, pieceCount,
  root: { type, seed }, front: { direction, up } }, pieces: [ { id, type, parentId, seed, attach: { mode, entryPoint,
  direction, depth, spin }, params? } ] }`, piezas en orden padre → hijo. NO guarda matrices ni posiciones sueltas.
- `creature.front` = frente de COMBATE (±X o ±Y del chizito raíz, por defecto `[0,-1,0]`, `up` `[1,0,0]`), parte
  del `Snapshot` (deshacer) junto con la semilla de la raíz. Se respeta al cargar. Versión del formato: sigue en 1
  (los archivos con el +Z anterior se leen como el de fábrica).
- Al cargar: se valida todo (formato, versión, tipos, padres, conexión posible según canPierce/canBePierced/tailMount,
  profundidad ≤ maxDepth, tope de 40); lo inválido se descarta con aviso. Versiones nuevas: migraciones en `fromCreatureFile`.

## Fases
1. Escena realista + chizito procedural + rotación con inercia. ← hecha
2. Bowl, agarrar palito, punto de entrada, ángulo, clavar/sacar, atravesar. ← hecha
   Prueba automatizada: `node scripts/play-test.mjs <dir>` (con `npm run dev` corriendo).
3. Feedback (sacudida, migas, sonido), papitas, edición, undo/redo. ← hecha
   Prueba automatizada: `node scripts/phase3-test.mjs <dir>`. Piezas nuevas: `node scripts/pieces-test.mjs <dir>`.
   Ketchup / vasitos / sacudida a 20 fps: `node scripts/ketchup-test.mjs <dir>`.
   Correcciones (borrar ketchup, nacho, bowls, recarga, aceituna en palito): `node scripts/fixes-test.mjs <dir>`.
   Golosinas (palito de la selva que se desenvuelve, chupetín): `node scripts/golosinas-test.mjs <dir>`.
4. Guardado/carga JSON versionado, frente, tope de 40. ← hecha (prueba: `node scripts/phase4-test.mjs <dir>`). Requisitos del usuario (las construcciones son CRIATURAS para jugar):
   - Cada criatura tiene un "frente" explícito: el FRENTE DE COMBATE, ±X (por defecto +X), elegido en la vista de
     combate del intérprete, guardado en el marco local del chizito raíz y respetado por el cargador.
   - El JSON guarda, por pieza, el punto de clavado, la dirección y la jerarquía (parentId): la pose se
     RECONSTRUYE desde esos datos (entryPoint, direction, depth, spin, mount, params). Nada de guardar sólo
     posiciones/matrices sueltas (`localMatrix` es un derivado, no la fuente de verdad).
   - Tope: 40 piezas por criatura.
Al terminar cada fase: capturas con Playwright, autocrítica de realismo, commit, y esperar aprobación.

## Intérprete de criaturas (herramienta de desarrollo, `?dev`)
- Lee la criatura viva y calcula extremidades, masa, apoyos, locomoción, acciones ofensivas y perfil 2D con cajas de golpe. Vive entero
  en `src/creature/` (no toca el constructor); contrato y campos: `docs/CREATURE_CONTRACT.md`; estado y pendientes: `docs/creature/ESTADO.md`.
- Activación: `?dev` en la URL (antes `?creature`; el jugador nunca ve el panel). Es UN bloque al final de `src/main.ts` que importa
  `src/creature/install.ts` bajo demanda; sin el flag no se carga. Monta el panel "ESTRUCTURA DETECTADA" (se actualiza al clavar, sacar, deshacer y rehacer;
  resalta las extremidades en 3D; selector de criaturas de prueba A–E y vegetal; selector de frente). `window.__creature` es el panel.
- Capas: archivo `CreatureFileV1` → resolver (`resolve/`, único código con three.js) → `CreatureSnapshot` (JSON puro) → `interpret()`.
- Un solo archivo de umbrales (`src/creature/config.ts`) y uno de topes (`src/creature/limits.ts`: `MAX_PIECES` 40, `MAX_STROKES` 30;
  `src/config.ts` importa `MAX_PIECES` de ahí). Orientación de combate: arriba +X, frente −Y por defecto, giro de 180° = +Y.
- Pruebas: `node scripts/creature-test.mjs` (módulos puros), `creature-resolve-test.mjs`, y con `npm run dev` corriendo:
  `creature-fixtures-test.mjs`, `creature-ui-test.mjs`, `creature-ui-keys-test.mjs`. Fixtures: `node scripts/make-fixtures.mjs`.

## Pelea (Chizito Fight) — `src/creature/fight/`
- PLAN DE MEJORA: `docs/PLAN_PREMIUM.md` (diagnóstico medido, sistema de combate v2 y tareas T1–T8, G1–G7, O1). Leerlo antes de
  tocar la pelea.
- MISMO RECORRIDO PARA LOS DOS BRAZOS (`FIGHT.sweep` / `sweepHeavy` / `windupCap`): con la guardia de 3/4 el hombro de adelante
  tiraba un jab corto y el de atrás un golpe largo, con el mismo daño; ahora el de adelante se carga más atrás hasta completar el
  mismo arco. Medir con `node scripts/fight-probe.mjs A B veg` (usa el frente real del juego; los fixtures viejos tienen el
  frente −Y y NO muestran el problema).
- CONTACTO BARRIDO: el golpe se mide sobre el camino de cada punto en el paso (`segSegD`), no sólo donde quedó; el paso que cruza
  el final del arco también cuenta. Antes un golpe rápido atravesaba al rival.
- PESO TOTAL: `heavyLoad` = todo lo clavado (menos las piernas que cargan) / cuerpo − 0,6; dos chupetines pesan el doble que uno.
  El tope de carga del chupetín sube con ese peso (`swing.loadCharge`).
- Botón PELEAR arriba a la derecha (siempre, sin flag). Misma mesa, misma criatura real (sus mallas): la cámara pasa a una
  vista lateral que sigue el medio de los dos y se aleja/acerca para encuadrarlos. La criatura del jugador es TU CHIZITO.
  RIVALES, uno por nivel (`rivalFighter` / `rivalView`; `?nivel=2|3` arranca contra ése): 1 EL BROCOLOCO; 2 EL HUEVO REDURO
  (pelado y gelatinoso: rebota más al recibir, brazos LARGOS de espárrago con yema, patas de tallo, recibe ×1,25); 3 MONSTRUO
  DE QUINOA (miles de granos en InstancedMesh, brazos pesados, recibe ×0,7 y se REARMA: tras 1,5 s sin recibir recupera 1,6
  de vida por segundo; SIN granos flotando (pedido del usuario): al reagruparse los granos se JUNTAN en los puños, que
  crecen, y al tirarlos quedan flacos hasta rearmarse). Al pasar de nivel (`restart`) se REARMA el modelo 3D del rival
  (`viewLevel`; antes seguía dibujado el brócoli) y se lo presenta con su intro. Espárragos (`asparagus`): tallo afinado con
  fibras y escamitas en espiral, yema = torno esculpido en escamas en ladrillo con borde en V (`shingle`); pata con el corte claro. Los dos nuevos están hechos POR PARTES en
  `rivals3d.ts` (cuerpo, cara con piezas limpias apoyadas con `onShell`, extremidades clavadas), según los bocetos elegidos
  (`docs/arte/bocetos/huevo-b.png`, `quinoa-a.png`); NO se pasó una foto a 3D (eso le desarmó la cara al brócoli).
  Nombre, cartel, canción y guion de cada rival: `SONG_CUES` en `present.ts`; una voz por rival (`<rival>-frase1`).
  Laboratorio: `lab/brocoli.html?rival=huevo|quinoa`.
- PERFIL Y FRENTE: el frente de la pelea es la CARA que marca la F en el constructor (`BUILDER_FACE`, +Z del chizito; arriba =
  eje largo +X). Se enfrentan con la cara hacia el rival, girados `stanceYaw` (0,5 rad ≈ 29°) hacia la cámara (2026-11-22: con 0,7 el usuario los vio "DEMASIADO mirando a cámara, no
  pueden pelear así"; los rivales bajaron de ~60° a ~35°). Al cambiar de lado se dan vuelta con un giro 3D
  real (no espejo): una cara dibujada de costado queda del otro lado. En el motor: `fwd`/`fwdAxis`/`gaitAxis` proyectan el 3D.
- REGLA DEL USUARIO: cada vara clavada en el chizito (palito, escarbadientes, palito de la selva) es un BRAZO o una PIERNA
  rígida con la articulación en su punto de clavado, SOBRE EL PERÍMETRO del chizito, esté donde esté ("un brazo fuera de lugar
  igual se mueve como brazo y golpea"). SECCIONES (`src/creature/zones.ts`, compartidas con el constructor): según DÓNDE se
  clava a lo largo del eje largo: PIERNAS = el pedazo de abajo (37 % del largo, `legBelow` −0,25), CABEZA = arriba (`headAbove`: no es
  brazo, lo que tenga pesa y protege, sin botón), BRAZOS = el medio. Izquierda/derecha como se arma (de frente): izquierda =
  +Y del chizito raíz. Todas las
  piernas apoyan: la postura de cada una sale de una IK que la estira hasta el piso común (`stance`, tope `stanceMax`), y con 2+
  piernas se acomodan contra la inclinación (`legPlant`): la criatura se para SOBRE sus piernas.
  FIJAS (sin articulación): toda vara que ATRAVIESA el chizito (girarla lo rompería) y el CHUPETÍN. El chupetín corre el centro
  de gravedad hacia su lado y pega con el CUERPO ENTERO (`FIGHT.swing`: se echa atrás visiblemente, carga con tope `maxCharge`
  para que llegue a salir —antes tardaba casi 1 s y cualquier golpe se la cortaba—, y se tira adelante con envión; pega mientras
  gira rápido; es lo que más pega; CARGA LARGA: hasta 14 + 30 cuadros); el balanceo gira a velocidad pareja (`swing.turnSpeed`)
  y si llega al final SIN TOCAR, EN EL MISMO CUADRO sigue de largo: VUELTA ENTERA de 360° HACIA EL LADO QUE GIRABA, con la
  velocidad que traía y frenando parejo (es el mismo movimiento, no otro; `f.whirl` × `f.whirlDir`, `whirlV/whirlA`; el render persigue el ángulo por el camino corto con `chase` para no desenrollarla) quedando expuesto. Una vara fija ABAJO (chupetín apuntando al piso)
  es una PIERNA FIJA (`pegs`): apoya y patea con el cuerpo entero, si tiene otra pierna para pararse (contrapeso). Lo que asoma
  < 1 cm no es extremidad: es peso.
  Papitas/nachos en el cuerpo = escudos (papita 2 golpes, nacho 6) que se astillan con cada golpe y al romperse se deshacen en
  migas (no caen enteros).
  No se usa la física del análisis (calidad de ancla, rangos, arco de 140°): el panel `?dev` sigue con su análisis, aparte.
- Capas: `fighter.ts` (snapshot → modelo: pivotes, puntos de masa por pieza, rol, tipo de golpe; brócoli), `engine.ts` (motor
  PURO y determinista a 60 Hz), `ai.ts`, `tuning.ts` (TODOS los números), `quat.ts`; con three.js: `render.ts` (criatura real y
  brócoli, destello y vibración al recibir), `brocoli.ts`, `stage.ts`, `hud.ts` (HUD HTML), `mount.ts` (bucle, cámara, luz,
  efectos, sonidos, teclado), `install.ts`.
- Física: cuerpo 2D (x, y, inclinación) + articulaciones 3D con motor PD de torque limitado por la inercia de cada extremidad
  (lo pesado arranca y vuelve más lento); frenar usa más torque que arrancar (el golpe se corta). Contrapeso: el cuerpo se inclina
  hacia donde está el peso y recibe la reacción de cada giro. Pesos: tabla de la realidad del chat de mecánicas (`FIGHT.massGrams`).
- CARGA: lo pesado se carga antes de pegar (`FIGHT.charge`: cuadros = k · (masa extremidad / masa chizito − free), con temblor);
  un golpe recibido durante la carga la corta. La aceituna pega más fuerte pero bastante más lenta.
- DAÑO POR PIEZA (`FIGHT.pieceDmg`, orden del usuario): chupetín > aceituna > palito de la selva > palito > espadita >
  escarbadientes; cada extremidad pega con su pieza más fuerte (palito + aceituna = aceituna); piernas × `legMul` (1,15).
  DAÑO POR RECORRIDO (`dmgTravel` 0,4–1): rad recorridos desde la carga / `dmgArc` (1,4); lo fijo, giro del torso desde que
  soltó / `dmgTwist` (0,6). Apoyar el brazo o pegar pegado al rival saca menos; el chupetín pega entero a ~10 cm, no encima.
  Con el mismo recorrido el orden de piezas se respeta. La masa efectiva (I/r²) queda para el empujón.
- GOLPE CON LÓGICA FÍSICA: al cargar el peso va atrás y al soltar adelante (`bodyWind`/`bodyThrow`; una patada al revés), y el
  envión (`lunge`) sale al SOLTAR, no al cargar. ACERTAR: el brazo frena contra el otro y rebota, y el que pega pierde el envión
  (`impactBack`). PIFIAR: el brazo sigue de largo más allá del objetivo (`follow`, más si pesa) y el cuerpo se va con él.
- Un golpe por vez. ERRAR cuesta: cartel "¡PIFIÓ!" en cada yerro; el freno queda flojo (sigue de largo), el giro que traía pasa
  al cuerpo (lo inclina y lo arrastra) y no puede golpear ni cubrirse por `base + k · masaExtremidad/masaChizito` cuadros; además
  no vuelve a pegar hasta ESTABILIZARSE (`stableW`). Si se inclina de más, se tambalea (sólo el sonido: las palabras
  "trastabilla" y "se está estabilizando" NO aparecen nunca en pantalla, pedido del usuario). Acertar cuesta poco (`hitLock`).
- Golpes que se leen (T2): carga mínima 9, `joint.strike` 30 y `strikeMinFrames` 6 (el golpe no avanza más de arco/6 por
  cuadro): del botón al impacto 13–16 cuadros con un palito. ALCANCE PAREJO: el hombro de atrás gira el torso `twist.armBack`
  (1,5) y el de adelante `twist.arm` (−0,2): los dos llegan a 3 mm uno del otro (`twist.min` −0,9). El chupetín gira alrededor
  de la cara de frente (no de la guardia de 3/4), sin el tope de la guardia. `strikeGap` 16. (Hubo una barra de AIRE/estamina: el usuario la
  descartó, "no se entiende y no sirve"; no volver a ponerla.) APORREAR NO GANA (`FIGHT.repeat`): pegar sin pausa (cada golpe
  arranca antes de 75 cuadros del anterior, con el botón que sea) marca un RITMO: cada golpe seguido pega menos (×0,75, 0,5, piso
  0,35; `limb.worn`) y la IA lo lee: se anticipa con la guardia, pegarle a la guardia traba al que pega (`blockedLock`) y la IA
  castiga esa ventana y contraataca (suelta la guardia para castigar). Encadenar después de acertar no suma al ritmo pero
  tampoco lo borra (antes golpe + UNO-DOS + golpe pegaba siempre entero). Medido en `docs/creature/BALANCE.md`.
- ENTRADAS v2 (T3, `FightInput.quadHeld` = cuadrante mantenido): tocar Q/W = RÁPIDO (×0,6, carga corta); mantener = CARGADO
  (×1 → ×1,6 a los 30 cuadros, tiembla; carga completa rompe la guardia; lo pesado no tiene rápido). ↓+Q/W = GANCHO (levanta,
  en el aire 3 golpes ×1/0,8/0,6, después invulnerable hasta caer). ↓+A/S = BARRIDA (derriba 40 cuadros, invulnerable; al
  levantarse 10 más). Doble toque de flecha = PASITO (3 cm en 10 cuadros; atrás, 6 invulnerables). D apretada ≤ 6 cuadros antes
  del impacto = ATAJADA (sin daño, el otro abierto 24, +25 de poder). GUARDIA ROTA: 4 bloqueos en 3 s, carga completa o chupetín
  → 40 cuadros sin guardia. Cadenas: 100/90/80/70 % (piso 50); CONTRA ×1,35. Sonidos `atajada`, `guardia-rota`, `barrida`,
  `pasito` (sin archivo suenan como bloqueo/escudo/golpe-pesado/drop).
- DESPROPORCIÓN (`heavyLoad` = extremidad más pesada / cuerpo − 0,6): si lo clavado pesa más que el chizito, camina y salta
  menos, pifiar lo traba más y la vuelta dura más; se avisa en el armado.
- PODERES (`POWERS` en tuning.ts, lógica de cada comida; barra de PODER que se llena pegando, recibiendo y sola; se guarda entre
  rounds; E para el jugador, la IA los usa cuando conviene): TU CHIZITO NUBE DE QUESO (marea si está cerca; la guardia lo evita),
  BROCOLOCO VAPORAZO (vapor de la copa: quema y empuja de cerca), HUEVO HUEVAZO RODANTE (se hace bola y rueda: se salta o se
  bloquea; `f.roll` sólo se dibuja y termina en vuelta entera), QUINOA METRALLA DE GRANOS (proyectiles `m.shots` en abanico con
  gravedad; queda con menos coraza `armorLoss` hasta rearmarse). Todo se carga visiblemente (`wind`) antes de actuar.
- PODER v2 (T4, `FIGHT.powerUse`): la barra casi no se llena sola (`passive` 0,3). REMATE = E justo después de acertar con media
  barra (cancela la vuelta, poder corto: carga ×0,35, daño ×0,6; E en el congelamiento se recuerda, `pwBuf`). ESCAPE = E
  aturdido o bloqueando con media barra (estallido que separa, `escape`). SÚPER = barra llena. El súper de TU CHIZITO sale de sus
  BRAZOS (`superOf`): nada pesado → NUBE (zona `m.zones` 2 s, 2/s y el rival pega ×0,7), chupetín → TROMPO (3 vueltas, 3
  golpes), aceituna → CAROZAZO (proyectil recto que marea), escarbadientes → ACUPUNTURA (5 pinchazos), 2+ escudos → MURALLA
  (3 s sin retroceder ni aturdirse). Sonidos `poder-nube/trompo/carozo/acupuntura/muralla`, `escape`.
- ATAQUES HECHOS A MANO (T5, `moves.ts`): un ataque es DATO (ventanas de golpe, claves de pose en [hacia el rival, arriba,
  afuera], impulsos, guardia 'block'|'break'|'low', alcance, aviso, pesos por distancia). Claves por lado (`armR`) o por posición
  (`armF` adelante / `armB` atrás). El motor (`stepMove`/`movePose`/`moveHit`) pone las poses sin PD y pega si la punta (o el
  cuerpo) toca: lo que se ve es lo que pega. Con `FighterModel.moves`, la IA usa `rivalDecide` (decide cada `think` cuadros por
  distancia y vida, castiga trabas, se cubre si el otro ya carga). EL BROCOLOCO: zanahoriazo, doble, cabezazo (rompe guardia,
  30 cuadros de aviso sacudiendo la copa), pisotón (salta, rompe guardia) + VAPORAZO (poder).
- EL HUEVO REDURO (T6): brazos de LÁTIGO (`whipify` en rivals3d: geometría horneada en el marco del brazo + shader que dobla en
  L/3 y 2L/3; `render.ts` mueve los ángulos con un resorte sobre la velocidad de giro del brazo, tope 25° por tramo, y una
  ondulación en reposo). Ataques: PINCHAZO largo (alcance 8,5 cm, 14 de aviso) y LÁTIGO bajo ('low': hay que saltarlo; derriba).
  Rebota con golpes cargados (`FIGHT.bounce`). FASE 2 (vida < 40): se ve la grieta y la yema, recibe ×1,3 y ataca 20 % más rápido.
- MONSTRUO DE QUINOA (T8, `model.absorb`, `FIGHT.grains`): sin regeneración mágica. Lo RÁPIDO (poder < 1,05) se hunde (40 %,
  sin aturdir, el brazo trabado); lo CARGADO o pesado la REVIENTA: daño entero y un MONTONCITO (`m.piles`, n = daño) que vuelve si
  la quinoa lo pisa o a los 8 s (+0,2 de vida por grano); un golpe al ras lo desparrama. Se achica con la vida (`count` de los
  granos del cuerpo, mezclados). Granos sueltos en mount (`looseGrains`, hasta 600): saltan, quedan en la tabla y vuelven
  volando. Ataques: PUÑO CAÑÓN, MAZAZO doble (rompe guardia, 34 de aviso), DERRUMBE (invulnerable 30, se rearma 6 cm más allá)
  + METRALLA. Parado como un GORILA: puños abajo y adelante, colgando (arriba parecían orejas; adelante de la cara se la tapaba
  todo el tiempo).
- CUERPOS BLANDOS: el HUEVO es gelatina (`jelly`): vibra al recibir (`Jiggle` en render.ts) y los golpes seguidos pegan cada vez
  menos (`JELLY`); la QUINOA se abolla apenas. `soak()` aplica coraza + gelatina a todo daño.
- GRAVEDAD: enderezarse necesita APOYO (en el aire no hay torque que lo endereza: antes flotaba como colgado de un cable) y el
  equilibrio está amortiguado (`balanceZeta` 0,8); la guardia "respira" sólo mientras se pelea. APOYADO PIVOTA sobre lo que toca
  la mesa (`contactPoint`): al inclinarse o girar, ese punto no se desliza (se corrige `f.x`); antes giraba alrededor de su
  centro y los pies patinaban.
- GUARDIA FÍSICA: los brazos se cruzan delante del cuerpo (uno en diagonal arriba, otro abajo) y sólo bloquea si el golpe TOCA
  un brazo; lo que pasa por fuera pega. Sin brazos no hay guardia. CON ESCUDOS, la guardia PRESENTA el escudo (`shieldPose`):
  en la cabeza se inclina adelante, en la espalda se da vuelta, abajo se pone cabeza abajo; sin escudos vuelven los brazos.
- PIERNAS Y PESO: cada pierna carga gramos según su pieza (`legCarryGrams`); si la criatura pesa más, camina lento; si las piernas
  cargan menos del 60 % de la masa, o no hay piernas, NO SALTA. Sin piernas se arrastra. Cada pieza de pierna tiene FUERZA y
  RAPIDEZ (`legKind`): palito de la selva lento pero fuerte, escarbadientes rápido pero débil, palito medio. Salto =
  `jumpSpeed · √(fuerza total / gramos / jumpRef)` (más piernas suman fuerza, el peso la reparte); antes de despegar se agacha
  (`squat`, más con piernas lentas). La marcha se multiplica por la rapidez promedio.
- COMBINACIONES (`FIGHT.chain`, sólo después de ACERTAR, dentro de 26 cuadros; la siguiente sale sin carga y sin pagar el
  castigo): UNO-DOS (Z Z con otro brazo, 2+ brazos), RÁFAGA (otra piña mientras haya brazos sin usar, 3+ brazos; empuja más),
  PIÑA Y PATADA (Z X, 2+ piernas), CONTRA (C para bloquear y Z enseguida). Lo fijo (chupetín) no encadena. Pifiar corta la
  cadena. Lo apretado durante el congelamiento del impacto queda guardado (antes se perdía). EL BROCOLOCO encadena desde el
  nivel 2. El HUD muestra el nombre en grande.
- Tipos: liviano (palito), corte (escarbadientes: sangra), pesado (aceituna, bola del chupetín: llena el mareo → aturde), escudo.
- Golpe: carga → golpe → vuelta, siguiendo el ángulo a lo largo del eje del golpe (un brazo hacia atrás pasa por arriba, mazazo).
  El eje sale de girar la dirección de reposo hacia el rival, en 3D (sirve para varas que apuntan a la cámara).
- EFECTOS DE GOLPE: congelamiento (`hitstop`), destello blanco leve y vibración del que recibe (`Hurt` en `render.ts`), estallido,
  anillo, migas (`fx/Crumbs.ts`: 12 formas redondeadas distintas con manchas tostadas, muchas chicas y pocas grandes) y astillas.
- SHOW (G3–G6): efectos en `fight/fx.ts` (humo, destello, chispas, onda, confeti en 2 `Points`, tope 300) y luz de impacto
  (la vela, 3 cuadros); cámara: acercamiento en golpes de 10+, corte de 0,6 s al súper, giro de 20° en el KO; el público (restos
  sobre la tabla, `FightSet.cheer`) salta; confeti al ganador; barra de poder partida en dos. Capturas de la pelea:
  `node scripts/fight-shot.mjs <png> [nivel] [cuadros]` (con `npm run dev`; ~4 min por captura con el WebGL por software).
- TEXTOS: sin "NIVEL N" junto al nombre del rival, sin "¡MAREADO!" ni "ATONTADO", sin etiquetas en los golpes (sólo el número de daño); las
  palabras de historieta, como mucho una cada 3 s. ¡AHÍ TENÉ! (pedido de Franco, sonido `ahi-tene`): lo dice tu chizito al embocar, una vez sí
  y una no; las demás, sólo en combinaciones o golpes de 10+.
- EFECTOS CON OFICIO (2026-12-27): reglas en `.claude/skills/effekseer-vfx/` (copia sólo de texto, auditada, de un repo de terceros, MIT).
  Aplicadas en `FightFx.impact`: mancha OSCURA + corazón blanco en el mismo cuadro, estallido que se enfría (`end`), chispas en RAYAS que
  salen HACIA DONDE VA EL GOLPE (`dir`) y frenan; bloqueado, frías y rebotan contra el que pegó.
- GOLPES QUE SE SIENTEN (2026-12-26, "mucha más dinámica visual, efectos, golpes, sonidos"): estallido de historieta pegado al golpe
  (`pow` → `hud.impact`, un color por tipo: liviano, pesado, corte, bloqueo, poder), líneas de velocidad en los fuertes, cinta de
  estela que mira a la cámara (`trackTrails`/`drawTrails`; se congela con el golpe), patadón de cámara (`punch`), polvo al caminar, caer y
  dar pasitos, barra de vida que se sacude y viñeta roja con menos de 25 %. K.O. (2026-12-30, "cambio de ángulo, zoom, exageración, super
  slow motion, un par de segundos"; `koInk`/`koCam`/`koPanel` en mount.ts, ≈ 3,3 s): el golpe final corta por DETRÁS DEL PUÑO casi detenido (`KO_SLOW`), sin HUD ni
  carteles → dos viñetas en TINTA (`ink.ts`), cada una más encima (la última, la cara de cerca y torcida) → vuelve la cámara y cae. Contra un amigo no hay
  cámara lenta (van sincronizados), sólo las viñetas. Las luces NO laten ("¿por qué hay un
  tintineo extraño de luces?"). La estrella es `.boom` (se llamaba `.pow` y chocaba con la barra de poder: la dejaba con alto 0). Capturas: `node scripts/fight-look.mjs
  <dir> [nivel] [tecla|KO] [cuadros]` (SWING=4 el golpe en el aire, SINHUD=1 sólo lo 3D, MIN=8 un golpe fuerte, NOINK=1 K.O. sin tinta).
- EFFEKSEER (2026-12-29, "instalá Effekseer y dale un uso correcto"; `fight/efk.ts`, runtime oficial 1.70 y efecto CC-0 `ToonHit` en
  `public/assets/effekseer/`): UN solo uso, el estallido de los golpes FUERTES que entran (ahí no sale la estrella `.boom`; en el K.O. tampoco,
  tapaba el dibujo). Se dibuja con un gancho transparente dentro de la escena, así pasa por el posprocesado. OJO: el gancho NO puede tener
  `colorWrite: false` (Effekseer no toca esa máscara y no se ve nada). Baja al abrir la pelea; si falla, queda la estrella.
- SONIDOS: ids listos para que el usuario grabe los suyos (`public/assets/sounds/<id>.ogg|mp3|wav`; si no hay archivo, suena
  un sintetizado de verdad: golpe con cuerpo + crujido, campana, bronces, voces con formantes, vapor; con compresor): `golpe`, `golpe-pesado`, `bloqueo`, `zumbido` (golpe pesado que arranca), `pifio`, `escudo` (se rompe),
  `ko`, `round`, `pelea`, `combo` (sale una combinación), `japish` (el grito ¡JAPISH!, en golpes fuertes y combinaciones),
  `poder-carga`, `poder-queso`, `poder-vapor`, `poder-rodada`, `poder-metralla`, `poder-rearme`,
  `risa` (presentación del brócoli), `pimba` (¡PIMBA!, patada que entra), `soplamoco` (¡SOPLAMOCO!, piña a la cara: el 38 % de
  arriba del cuerpo del que recibe), `hinchada-uh`/`hinchada-eh`, `quejido`, `grunido`, `aire` (golpe liviano que sale), `retumbe` (el cuerpo cae), `remate` (KO), más los del constructor (`pick`, `drop`, `crack`, `crunch`, `out`). Los yerros alternan
  ¡PIFIÓ! y ¡PIF!. PALABRAS DE HISTORIETA: quietas 1,4 s, dentro de la pantalla y debajo de las barras (no se van volando), como
  mucho una cada 75 cuadros. MÚSICA: `musica-pelea` en loop si está el archivo; si no, una base sintetizada (`AudioManager.musicOn`).
- CLARIDAD: cada golpe deja una ESTELA (la punta de la extremidad, dorada el chizito, verde el brócoli; tenue mientras carga). Si
  una tecla no puede hacer nada, un cartelito dice por qué (no hay brazo/pierna de ese lado, atontado, poder al N %). La
  guía de teclas no desaparece: a los 7 s queda chica y transparente. Al terminar un round se cortan los golpes en curso.
- Formato: al mejor de 3 rounds, 90 s, vida 100, empate exacto = ronda extra. CONTROLES = un botón por CUADRANTE del chizito
  (mano izquierda, como se ve al armarlo): Q brazos izquierdos, W brazos derechos, A piernas izquierdas, S piernas derechas;
  cada toque usa la SIGUIENTE extremidad de ese cuadrante (de a una, cada cuadrante lleva su cuenta: mil escarbadientes de un
  lado y una aceituna del otro = un botón los usa de a uno, el otro carga sólo la pesada). D guardia (mantener). Flechas:
  ← → moverse, ↑ saltar (un brazo en el aire = en picada), ↓ agacharse. Esc pausa. Atajos: Z/X/C (o J/K/L) = cualquier brazo,
  cualquier pierna, guardia. El HUD muestra el chizito dividido con la tecla y cuántas extremidades hay en cada cuadrante.
  Mira siempre al rival.
- APAGÓN + PRESENTACIÓN = LA CANCIÓN (2026-12-26, "que no se descubra el brocoloco hasta que dice: yo soy brocoloco"): `fight/present.ts`.
  Cada rival tiene su guion en `SONG_CUES` (planos y subtítulos en SEGUNDOS DE LA CANCIÓN; letras y tiempos en
  `docs/audio/letras-tiempos.md`). El reloj es el de la música (`audio.songTime()`): si la canción tarda, espera a oscuras.
  A la luz de una vela: tu chizito "¿Quién anda ahí?" → los PIES del rival → la SILUETA con los ojos que brillan → prenden los focos justo
  cuando canta su nombre (4,38 s brocoloco, 3,14 huevo, 4,68 quinoa) → canta → se burla de las piernas de tu chizito → piñas → VS. Se saltea con cualquier
  tecla; los consejos (`hud.tips()`) salen recién después. Capturas: `NIVEL=1 node scripts/present-shots.mjs <dir> criatura t1,t2`.
- PELEAR pide una CARA: sin ningún trazo de ketchup avisa "¡Usá el ketchup para dibujarle un rostro!" y NO entra nunca (obligatorio;
  el diseño es libre).
- KO: el que cae se desploma (medio segundo) y rueda hasta su reposo físico (`restTilt`: el primer pozo de altura del centro
  de masa), con las extremidades aflojadas pegadas al cuerpo. Nada queda apuntalado en el aire.
- EL BROCOLOCO se para como un peleador (`FighterModel.stance`: guardia de boxeador, respira, se mece con el paso). La IA se
  acomoda con pasos decididos (no toques de un cuadro, que la hacían temblar como una marioneta).
- PASO: al caminar, la pierna que avanza se levanta (gira hacia afuera, `FIGHT.gaitLift`) y el cuerpo queda sobre la otra.
- CHUPETÍN: pesa más que el chizito (5 g contra 3,3) y lo inclina hacia su lado; pega girando el torso entero (`twist.swing`),
  el que más pega (`pieceDmg`); si pifia, da la vuelta entera hacia el lado del golpe (`whirl`).
- CUERPO ENTERO: el torso gira con el golpe (`FIGHT.twist`: el hombro va atrás al cargar y adelante al soltar; física y dibujo
  con el mismo giro, `f.yaw`) y las piernas apoyadas ponen el pie bajo el centro de masa (`FIGHT.support`; mucho más mientras
  otra patea: se para sobre ésa).
- Escenario (`stage.ts`), con el arte clave `docs/arte/arte-clave-pelea.jpg` como norte: la misma mesa de NOCHE, el cuarto en penumbra
  que se ADIVINA (G1: entorno ×0,16, fondo ×0,11; foco principal BLANCO neutro, tabla desaturada a madera en el shader,
  zanahorias corridas a naranja; antes ×0,06, sólo lucecitas y velas como bokeh, sombras apenas frías con `look.lift`). Arena = tabla de picar grande
  (50 × 32 cm, corrida hacia atrás para que el foco caiga sobre madera; `public/assets/fight/tabla.jpg`, se precarga con
  `preloadFightSet`; `GROUND` = 1,2 cm: el piso del motor está ahí). Foco CENITAL apenas detrás (sombras hacia adelante, sobre la
  madera) con su haz visible (columna aditiva + 260 motas de polvo), FOCOS DE CARA que siguen a cada luchador y se cambian de lado
  al darse vuelta (sin sombra, baratos), contorno frío, AO, más contraste y viñeta. Se esconden los
  recipientes y su sombra de grupo. Calidad adaptativa: AO → DoF → resolución. RESTOS DE FIESTA (`render/PartyProps.ts`, los
  mismos en el constructor, al fondo de la mesa): caramelos masticables envueltos (`public/assets/fight/sugus.jpg`, genérico,
  sin marca), carozos de aceituna comidos y servilletas usadas hechas un bollo con ketchup, en capas detrás y delante de los
  luchadores (sobre el borde de la tabla), desenfocados por la profundidad.
- CARGA SIN ESPERA: mientras se arma, en ratos libres (`requestIdleCallback`), un ENSAYO invisible deja la pelea lista: modelos
  del brócoli, foto de la tabla, la arena armada (`getArena`, queda guardada entre peleas) y los shaders de toda la escena
  compilados con la luz de la pelea (`prewarmFight`: `renderer.compile` con los focos en una escena aparte y apuntando al
  buffer del posprocesado, que cambia la variante del shader). Medido: abrir la pelea pasa de ~1 s a ~0,1 s y no compila
  ningún shader nuevo (antes 28). Al abrir la web, cargador animado con CSS (sigue andando aunque el JS esté ocupado); la
  utilería repetida de los bowls se genera una vez por forma (`AssetRegistry`, caché de 'prop').
- Brócoli (`brocoli.ts`): modelos 3D hechos en Higgsfield (imagen Nano Banana → SAM 3D): `public/assets/models/brocoli-cuerpo.glb`
  (cara hacia −Z, se gira) y `zanahoria.glb` (una zanahoria real por extremidad); arte en `docs/arte/`. Del GLB se usa SOLO LA
  COPA (un plano recorta todo lo que está debajo de `CROWN_CUT`; `syncCrownClip` lo lleva al mundo cada cuadro): su tallo es
  angosto y trae restos de cara deformes que, mezclados con la cara pegada, daban "muchos ojos". El tallo es propio
  (`stalk`, radio del boceto, se abre arriba hacia las ramas) y la cara del boceto va sobre él (`addFace`, superficie exacta
  con `onStalk`): dos rodajas de remolacha SEPARADAS con pupila y brillo, una tira de morrón por ceja en V sobre su ojo y una
  sonrisa malvada en media luna con dientes blancos arriba y abajo. Zanahorias CLAVADAS: la punta queda adentro del tallo y
  asoma la parte gruesa. Laboratorio rápido (sólo el brócoli, sin posprocesado): `lab/brocoli.html` con `npm run dev`. EL BROCOLOCO tiene su propio giro hacia la cámara (`FIGHT.broccoli.yaw` 0,62 ≈ 35°, apenas más de frente que
  la criatura): PRIORIDAD del usuario, su cara se tiene que entender fácil. Si faltan los GLB, queda el procedural entero.
- OJO: `Hurt` clona los materiales para el destello; `clone()` NO copia `onBeforeCompile`: se pasa a mano (si no, se pierden
  la zanahoria naranja y el látigo del huevo).
- Render: la parte de la vara que queda adentro del chizito se recorta con un plano por extremidad (`clippingPlanes`), así al girar
  no asoma. El squash de la criatura se integra en subpasos (a < 24 fps divergía: era el bug del zoom que crecía y parpadeaba).
- PELEA CONTRA UN AMIGO (O1, `fight/net.ts` + bloque "Sala contra un amigo" de mount.ts): botón INVITAR A UN AMIGO → sala con link
  `?sala=<código>`; el que abre el link es el invitado. Cada uno arma su chizito y aprieta PELEAR (queda fijo, no se edita más);
  cuando están los dos, se mandan el archivo de la criatura (para dibujarla: `buildOther` arma una segunda `Construction`) y el
  `FighterModel` ya calculado y pasado por JSON (los dos simulan con los mismos números). Sincronía por pasos (`Lockstep`): por la
  red sólo viajan las entradas, con 3 cuadros de retardo; un cuadro se simula cuando están las dos (si no, espera). Cada 60 cuadros
  comparan una huella (`hashMatch`); si difiere, el que invitó manda su estado entero (`packMatch`, conserva los Float64Array)
  y el invitado lo pisa y rehace los pasos que ya simuló (`Lockstep.since`, guarda 10 s); `e` en las huellas = reenvíos. Si el
  otro no manda su entrada por medio segundo: subtítulo "Esperando a tu amigo…". `vs.me` = qué luchador soy (0 el que invitó): HUD, ayudas y
  carteles usan `me()`. Sin presentación, sin niveles, sin pausa (Esc abre un menú; la pelea sigue). Revancha = pelea `gen + 1`
  en los dos lados. Salir cierra la sala. Red: WebRTC con PeerJS y su servidor público de presentación; `?sala=local-x` (+
  `&anfitrion` en una de las dos) usa BroadcastChannel entre dos pestañas del mismo navegador, sin internet (para probar).
  Pruebas: lockstep puro en `creature-fight-test.mjs`; de punta a punta `node scripts/versus-test.mjs <dir>` (~7 min por software; 6 de 6 OK). OJO: si se instala un paquete con el server prendido, reiniciarlo con `npx vite --force` (queda sirviendo dependencias viejas y la página no arranca).
- JUGABLE PRIMERO (pedido del usuario, 2026-11-19): palito 11–13 cuadros al impacto, aceituna ~24, chupetín ~27; daño por
  recorrido con piso 0,75; brazo con aceituna = golpe pesado siempre. Los DOS hombros giran igual (atrás al cargar, adelante al
  soltar; `twist.armWind/armFwd` para el de adelante). El chupetín hace un gesto corto (`swing.gesture`) para que se vea con cuál
  pega; la vuelta al pifiar es UN movimiento (`whirl.end`: afloja apenas, sin frenar). KO: el cuerpo pierde la estructura, cae
  ACOSTADO (±90°) y cada extremidad se afloja sobre la tabla (`limp`, `joint.limp`), todos los luchadores.
- PODER v4 (2026-11-20, pedido del usuario): sin ESCAPE. Barra en dos mitades para TU CHIZITO: media = OLOR A PATA (marea, zona
  de 4 s, sonido `poder-olor`; también como remate justo después de acertar); llena = CALESITA DEL DOLOR (el ex trompo: 3 vueltas,
  3 golpes de 7; sonido `poder-trompo`). Los poderes según lo armado (nube, carozazo, acupuntura, muralla) quedaron sin uso.
  RIVALES (2026-11-21), DOS poderes cada uno con la lógica de su comida (`power2` media barra / `power` llena; el VAPORAZO se
  sacó: "no tiene sentido"): EL BROCOLOCO arbolitos ("¡LLUVIA DE ARBOLITOS!", nombre del usuario, NO "arboletes": 22 ramitos con copa y tronquito que suben de la copa y llueven sobre una franja de
  5 cm alrededor del rival, 0,7 cada uno: quieto debajo saca ~10, cubierto ~6; antes 0,45 en 9 cm y "ni me rasguña") / RAÍCES (2026-11-22, el gas "era como el olor a pata sin sentido": la
  tabla se agrieta bajo el rival 40 cuadros —grietas en zigzag que se abren, astillas que tiemblan, polvo y un aro oscuro con el
  alcance— y brotan raíces gruesas retorcidas que se cierran hacia el centro, con brotes verdes; si sigue parado ahí, 6 de daño
  y lo ATA 150 cuadros (`f.rooted`: no camina, no salta ni da pasitos; sí pega y se cubre) con dos lazos de raíz enroscados en
  las piernas; se salta o se sale); HUEVO
  rodada / cáscaras ("¡CASCARITAS!": 8 cáscaras grandes y blancas, LENTAS y en arco alto con estela de brillo, para que se vean; las que no pegan QUEDAN EN LA TABLA, `m.traps`, tres pedazos
  rotos juntos, a la vista: pisarlas saca 2,5 y frena;
  duran 12 s, tope 8); QUINOA ¡REAGRUPARSE! (`rearme`, 2026-11-24: la bola de quinoa "no se veía", DESCARTADA; 2026-11-27 "no se nota": ahora 140
  cuadros (2,3 s) de TORBELLINO: granos de toda la tabla giran en espiral cerrándose y subiendo hasta el cuerpo (`lg` estado 4 en
  mount), polvo en dos brazos de espiral y anillos; los montoncitos se absorben ×2; +8 de vida repartida; quieta y expuesta: un golpe
  que entra lo corta; aviso "¡PEGALE AHORA QUE SE ESTÁ ARMANDO!") / ¡TSUNAMI DE QUINOA! (`avalancha`: UNA ola
  de 1600 granos de 5 cm de alto, más alta que el chizito, que se enrosca hacia adelante y barre la tabla; pega 18 y voltea al que
  está apoyado; sólo se esquiva saltando más de 1,2 cm).
  QUINOA = MASA QUE CAMBIA DE FORMA (2026-11-27, "nunca hace nada con eso"): `MoveKey.stretch` estira cada extremidad (×0,6–2,1,
  interpolado entre claves; `f.st` en el motor escala los puntos desde el hombro: lo que se ve es lo que pega; el dibujo la alarga y
  la afina con el mismo volumen) y el cuerpo sigue a los brazos (se aprieta si se encogen, se alarga si se estiran). Ataques: PUÑO
  ELÁSTICO (`canon`: se encoge atrás y se dispara al doble, 11 cm, 7), MARTILLO (`mazazo`: puños en dos mazas ×1,8, 6 + 6, rompe
  guardia), LÁTIGO DE GRANOS (`barrido`: barre al ras estirado ×1,9, hay que saltarlo, derriba, 6), DERRUMBE Y GÉISER (`derrumbe`:
  charco invulnerable que corre por la tabla y se rearma de golpe estirándose alto con los brazos arriba, 6). Núcleo con TEXTURA de
  granos (`quinoaSkin`): antes se veía una base marrón entre los granos, más al achicarse.
  Sonidos `poder-arbolitos/raices/cascaras/avalancha`. La IA usa el chico con poca frecuencia (puede esperar el grande). El corte de cámara del súper es sólo para el poder lleno del jugador (con el
  vaporazo del rival era un zoom indeseado).
- MÚSICA POR VILLANO: `musica-brocoloco` / `musica-huevo` / `musica-quinoa` (en `public/assets/sounds/`), desde que se entra a la
  pelea (también con la presentación); si falta, `musica-pelea`; si falta, la base sintetizada. Contra un amigo: `musica-pelea`.
- HINCHADA: el bowl de chizitos (`hinchada`, pegado a la tabla atrás a la izquierda): cada chizito salta por su cuenta con los
  golpes fuertes y hacen LA OLA una vez por pelea (primer golpe fuerte de tu chizito). Sin caras ni sonido (`FightSet.wave`).
- CÁMARA: la lateral de siempre (el usuario: "la cámara está bien"); V pasa a AÉREA (38°, más lejos) y a PRIMERA PERSONA: la cámara
  ES tu chizito (en su cara de ketchup, mira y se mueve con su cuerpo, 20 mm, banda nítida amplia) y en ese modo los dos se
  enfrentan DE FRENTE (se les saca el 3/4 sólo al dibujar, `fpK`); en el KO vuelve la lateral. Los poderes NO
  hacen zoom (se sacó el corte de cámara).
- KO (v2): cae al piso con `koFall` (gravedad y caída × 3,5; con la cámara lenta parecía que flotaba). Los rivales ponen cara de
  noqueado (`face(..., dead)`: ojos en rendija, sin pupila ni brillo, boca floja).
- CARTELES: el número de daño sólo con 8+ o en cadenas; ¡PIFIÓ! sólo cuando pifia lo pesado.
- OLOR A PATA NO SACA VIDA (2026-11-27, pedido del usuario): sólo marea y frena (sirve para pegarle después).
- NUBE DE QUESO (media barra sin piezas pesadas) y OLOR A PATA: al soltarlos MAREAN al que está adentro (nube 60 cuadros, olor 70;
  la guardia no tapa la nariz). Antes la nube "no hacía nada".
- CHUPETÍN (2026-11-20): al pifiar, la VUELTA es todo el castigo (`whirl.after` 0): ni un cuadro quieto después; golpe y vuelta
  son el mismo movimiento y sólo frena si pega.
- PATADAS PAREJAS (2026-11-24): las piernas también cargan el MISMO ARCO (`FIGHT.sweep/sweepHeavy`) sin importar hacia qué lado
  mira: una aceituna en la pierna de adelante pateaba sin recorrido (rápido y sacando mucho) y al darse vuelta, entera. Prueba:
  `node scripts/kick-probe.mjs`.
- PIÑAS DE TU CHIZITO = GANCHO de afuera hacia adentro con los dos brazos (`startStrike`, `hook`: gira alrededor de la vertical,
  apenas inclinado hacia el rival); los rivales con `moves` no cambian. DE CERCA PEGA: rápido ×0,85, aporreo −20 % por golpe (piso
  45 %), recorrido mínimo 90 %.
- KO = CADÁVER: el cuerpo cae sobre la tabla y NINGUNA extremidad lo apuntala (`settle`/`contactPoint` ignoran las extremidades
  noqueadas). Cada extremidad va DERECHO a su pose floja final, calculada una vez con el cuerpo ya acostado (`koSettle`): no gira
  ni se acomoda en el piso.
- PIFIAR = UN movimiento: el golpe apunta desde el principio más allá del objetivo (`follow`) y el pifio se decide al pasar el
  punto de impacto (antes frenaba en el final del arco y volvía a arrancar).
- OLOR A PATA: deja quieto y mareado 2,2 s (también al entrar a la nube, una vez por nube).
- HINCHADA: chizitos PARADOS en el bowl (`fillCrowd`), sueltos (antes se fusionaban con `bakeStatic` y nunca saltaban). Cada
  anillo se para a la altura en que entra SIN ATRAVESAR la pared (mismo perfil que `makeBowl`); sólo suben y se inclinan
  pivotando en el pie. Saltan más con los golpes, se MECEN TODOS JUNTOS como una tribuna que canta y se echan hacia la arena; en
  el KO festejan a los saltos girando (ganaste) o se desinflan echados atrás (perdiste) (`FightSet.ko`).
- QUINOA CON CODOS Y RODILLAS (2026-11-22, "articulaciones rectas no condice con un monstruo de mil pelotitas"): cada extremidad
  son dos tramos (`q-codo` a media altura, con una bola de granos en la unión); `render.ts` los dobla con el resorte del látigo
  (más lento y con el doble de recorrido) sobre una flexión de reposo (los dos codos igual, `side · 0,6`: antes uno quedaba al
  revés). Sólo dibujo. Respira hinchándose (cambia de forma).
- CODOS DE VERDAD (2026-11-23, "los codos están al revés, en contra de la articulación"): quinoa (`q-codo`) y huevo (el látigo)
  se doblan sobre UN eje (hacia el frente de la cara; rodillas hacia atrás), sin hiperextensión (0–2,3 rad): reposo doblado, se
  ESTIRAN al pegar (según la velocidad del brazo), se DOBLAN cubriéndose (antebrazos delante de la cara), con retraso y respiración.
- DEFENSA QUE SE LEE: cubriéndose, además de agacharse y la cara de fuerza, el dibujo se ABRE hacia la cámara (+0,5 rad de giro):
  de perfil no se entendía.
- SHOW DE PODERES: cargando, aura de chispas del color del poder que sube y ondas; al soltar, estallido de chispas, onda doble,
  destello y aberración. CALESITA DEL DOLOR: remolino
  dorado mientras gira y cada golpe es una explosión dorada y rosa con confeti, golpe de cámara y la hinchada salta. La
  avalancha (tsunami) es una ola de granos que levanta polvo. Dientes en DOS filas con `userData.ty` (se movían aparte de la boca).
- BLOQUEO VISIBLE PARA TODOS (2026-11-22, "al bloquear NUNCA parece que bloquea"): con la guardia (o aguantando un golpe,
  `RenderPose.guard/block`) el dibujo se AGACHA (más bajo y ancho), se echa hacia el golpe y los rivales ponen CARA DE FUERZA
  (`face(…, effort)`: ojos apretados, cejas abajo, boca cerrada y ancha, temblando). Los rivales recogen los brazos JUNTOS delante
  de la cara y el pecho (con los brazos largos del huevo uno quedaba arriba de la cabeza y el otro en el piso); tu chizito sigue
  con la diagonal.
- CHICANAS (2026-12-30, `SONG_CUES[…].chat`): entre rounds del huevo. "—¿Qué vas a saber vos? ¡Sos un chizito!" / "—Y vos sos puro cascarón." · "Con las mujeres
  vos no podés. Es sólo lástima, bro." Se llama EL HUEVO REDURO: si gana, "GANA EL HUEVO REDURO".
- TU TURNO Y EL DE ÉL (2026-12-30, "son muy rápidos y muy precisos para cubrirse y atacar… es simplemente apretar los botones"): todo ataque de un rival AVISA 27–31
  cuadros (`TELL` en moves.ts: el brazo queda atrás, cargado) y después queda ABIERTO 46 (`OPEN`): pegarle ahí saca ×1,5 (`FIGHT.open`), revienta a la
  quinoa y se ve y suena como un golpe fuerte. APORREAR no sirve: gastado hasta 35 %, no cuenta como "abierto", no le corta el ataque y la
  aceituna y el chupetín también se gastan (`repeat.slow`). Se cubren menos (`AI_LEVELS`). Medido con el bot `humano`: ver BALANCE.md.
- SIN CONSEJOS NI AVISOS EN PANTALLA (2026-12-29, "sacame todo eso"; tampoco al inicio de la pelea): ni consejo por rival, ni qué hacer contra cada poder, ni "¡GUARDIA ROTA!", ni "¡SE
  HUNDE!". Tampoco chispas en el cuerpo del Brocoloco en la presentación. RAÍCES se llama "¡TE PLANTÓ!" (provisorio: lo decide en el guion).
- NIVELES PROGRESIVOS: la quinoa recibe ×0,72; bot medio 79 % / 29 % / 5 %, el que juega bien 100 % / 73 % / 45 % (la quinoa, jefe final).
- QUINOA MASA CON INERCIA (sólo dibujo): se inclina hacia donde camina con un resorte (al frenar se bambolea) y rebota en cada paso.
- PRIMERA PERSONA ESTABILIZADA (2026-11-22, "se mueve demasiado, no se ve nada"): ojo en la cara de ketchup, pero mira al rival
  (85 %, 15 % hacia donde apunta el cuerpo), horizonte siempre derecho, posición suavizada rápido y mirada lento; 24 mm.
- Huevo: sin dibujo de fase 2 (la grieta oscura eran las "pestañas"). Brócoli: dos filas de dientes; la de abajo baja con la
  mandíbula (`userData.ty`). CENSURAR también calla la música.
- CHUPETÍN: la IA no corta su carga (antes la cortaba siempre: "no puedo golpear con el chupetín"); se aleja para que pifie. Al
  pifiar: vuelta entera limpia (sin bamboleo, `whirl.wobble` 0) y expuesto `whirl.after` (40) cuadros más. `swing.poiseHits`
  (aguantar un golpe cargando) quedó en 0: con 1, el doble chupetín ganaba todo.
- QUINOA jugable sin chupetín: lo rápido saca 75 % (antes 40 %), traba 4 cuadros, cada grano devuelve 0,08; recibe × 0,9.
- VOLVER A ARMAR: la próxima pelea arranca contra el primer rival (antes seguía en el nivel en el que se salió).
- Huevo: sin el grano de arroz en los ojos (se leía amarillo); grieta y yema de la fase 2 abajo, en la panza.
- BALANCE (medido, `docs/creature/BALANCE.md`): el sangrado no sale de golpes gastados por aporrear (`bleed.minWorn`); frente a una
  carga LENTA el rival no se cubre: la corta con su ataque más rápido (`AI_LEVELS.cut`) o da un paso atrás para que pifie y
  castiga; al salir del aturdimiento decide enseguida. Los granos de la quinoa saltan hacia el que pegó (`grains.spill`): quedan
  entre los dos. Probado y descartado: chupetín que aguanta toques sin cortarse (invencible en niveles 2 y 3).
- Balance: `node scripts/make-archetypes.mjs` (arquetipos con el frente real en `src/creature/fixtures/arq/`) y
  `node scripts/fight-matrix.mjs [semillas]` (≈ 2 min) → pegar la salida en `docs/creature/BALANCE.md`.
- Pruebas: `node scripts/creature-fight-test.mjs` (puras: modelo, apoyo, contrapeso, caminar, golpes, peso, guardia, escudos,
  carga, chupetín, rounds, tiempo, determinismo, rendimiento) y con `npm run dev`: `node scripts/fight-ui-test.mjs [dir] [criatura]`
  (navegador, teclado real, capturas con HUD). Balance: `node scripts/fight-balance.mjs <criatura>`.
- HUD v2 (2026-11-20): RETRATOS (foto de la cara de cada uno con la cámara y el posprocesado de la pelea, al empezar el round 1,
  `portraits` en mount.ts) y RELOJ con dígito que cae (en los últimos 10 s, golpea). Al entrar cada round el FOCO BARRE la tabla
  (`arena.sweep`: haz y polvo cuelgan de un soporte en la lámpara). En el KO las LUCECITAS se apagan de un soplido en barrida
  (`Bulbs.blow`) y vuelven titilando en el round siguiente. Contra un amigo, si falta la entrada del otro medio segundo: "Esperando
  a tu amigo…". Capas de música por combo: NO (con una canción entera en mp3 no hay pistas que sumar; haría falta tenerla en stems).
  ABERRACIÓN CROMÁTICA de impacto (`Stage.aberration`, en 0 no hace nada; en la pelea golpe pesado o poder = 1 y se apaga en ~0,3 s).
- HUD v3 (2026-11-20): vida con segmentos (dorada tu chizito, verde el rival), PODER azul eléctrico → magenta llena, etiqueta en
  Bungee con contorno (antes blanco sobre amarillo no se leía). Sin tira de teclas: botón CONTROLES abajo al centro = pausa con la
  lista (queda el mapita del chizito). Botón CENSURAR (abajo a la derecha, ícono de parlante tachado; NO se recuerda: dejaba el juego mudo sin que se supiera por qué):
  la voz de los villanos (`*-frase*`, `risa`, `rugido`) suena como el pitido de la tele y sus subtítulos salen `#@$%&*!`.
  Retratos: encuadran la CARA (ojos/boca de los rivales; los trazos de ketchup de tu chizito). Rival con cara de ASCO al oler el
  olor a pata (`face(…, sick)`); la boca de los rivales se estira poco y los dientes nunca (`mouthStretch`: en el huevo, estirados,
  parecían pestañas despegadas).
- MÚSICA: fundido cruzado de 2,2 s al cambiar de canción; `musica-brocoloco.mp3`, `musica-huevo.mp3` y `musica-quinoa.mp3` ("El Monstruo de
  la Quinoa", de Franco) ya están.
- Ketchup del constructor: PLATITO PLAYO (`makePlate`) con dos sobres acostados, cada uno apoyado en lo de abajo.
- TANDA 2026-11-28 (pedidos de Franco):
  - "ATAJADA" no va: el cartel dice ¡BLOQUEADO!. ¡TUKI! se turna con ¡JAPISH! en golpes fuertes al cuerpo (sonido `tuki`).
  - GUARDIAS REALES: sin codo (palitos, zanahorias, espárragos) una vara SUBE delante de la cara y la otra cruza el pecho
    (apenas baja); la quinoa (`absorb`) pone el brazo adelante y el codo sube el antebrazo. Los rivales se cubren menos
    (`AI_LEVELS.guard` 0,36 / 0,45; tope de lectura 0,8).
  - HUEVO: brazos COLGANDO en reposo (`stance` con `jelly`), un CODO a media altura (`whipify` dobla en L·0,48 con el 85 %;
    nudo de escamas ahí), espárragos más gruesos (r 3,6–4 mm).
  - RAÍCES: al agarrar, `r.x` pasa a la posición del atrapado; el dibujo lo sigue y lo hace temblar; 3 lazos gruesos.
  - QUINOA: el estiramiento se dibuja sólo en el tramo de arriba (`stretchy` en render.ts: 2s − 1, más fino) con el puño redondo y
    un resorte (420 / 16) que rebota; estirada, el codo se endereza. Torbellino: los granos se PEGAN al cuerpo (estado 5) 1,6 s.
    Boca en anillos (la de abanico se hundía detrás del núcleo y asomaba quinoa).
  - CURACIÓN VISIBLE (hud.ts): la barra brilla verde con un barrido y salen "+N".
  - PRESENTACIÓN: la vela se esconde después del plano del brócoli; mapita del chizito chico (×0,62) y translúcido. El ENSAYO
    compila con `localClippingEnabled` (si no, la copa del brócoli compilaba en plena intro: ~2 s trabado), incluye la vela y lo
    que tiran los poderes, y al abrir la pelea se recompila tu chizito como está (piezas nuevas) a oscuras.

- TANDA 2 del 2026-11-28 (pedidos de Franco):
  - CHUPETÍN QUE PEGA DE LOS DOS LADOS ("el brazo izquierdo con chupetín pifia siempre"): el golpe cuenta mientras el cuerpo se
    inclina O GIRA (`twistV`; clavado de costado pega girando y antes nunca contaba) y el giro termina pasado de donde apunta la bola
    (`twist.swingOver` 0,45, tope `swingMax` 2,7), no un giro fijo. Prueba: `node scripts/chupetin-probe.mjs` (ángulos y lados).
  - ESCUDOS: los ataques hechos a mano de los rivales (`moveHit`) ahora pegan en papitas/nachos (×`shieldPass`, se astillan y
    se rompen); antes los ignoraban. Sin píldora "ESCUDO ▮▮" en el HUD (tapaba al personaje).
  - PIERNAS DESPAREJAS: el piso común sale de lo más bajo que alcanza cada pierna girando hasta `stanceMax` (no "derecha hacia
    abajo"); la larga puede abrirse hasta `stanceOut` (1,5). Antes la corta y abierta quedaba flotando. Prueba:
    `node scripts/legs-probe.mjs`.
  - GUARDIA DEL BROCOLOCO Y LA QUINOA: cada brazo apunta a un punto delante de la CARA en el marco propio (x = cara), uno a la
    altura de la cara y otro del pecho, cruzados; la quinoa más afuera (el cuerpo es grande). El huevo sigue como estaba (bien).
  - TORBELLINO de ¡REAGRUPARSE!: los granos corren AL RAS de la tabla en espiral y al llegar TREPAN por el cuerpo y se pegan; el
    polvo va al ras y el cuerpo se infla de a golpecitos (antes subían y se leían como partículas en el aire).
  - CALIDAD: la pelea va a la resolución entera (hasta 1,5; antes 1,25); si va lenta baja primero a 1,25, después AO, DoF y 0,8.
- TANDA 3 del 2026-11-28 (pedidos de Franco):
  - GUARDIA DE LA QUINOA: cubriéndose ESTIRA los brazos (`f.st` 1 + 0,7 · guardia; con su largo el codo quedaba pegado al cuerpo y
    el antebrazo se hundía en los granos), cada brazo de SU lado y el codo a 90° (`render.ts`): guardia de boxeador. EL BROCOLOCO:
    la zanahoria de adelante sube hacia el rival delante de la copa y la otra cruza abajo, delante de la cara.
  - GUARDIA QUE AGUANTA: durante el bloqueo (`f.block`) sigue cubierto si mantiene la guardia (antes se le caía y lo siguiente
    entraba igual).
  - TORBELLINO: los granos trepan hasta el CUERPO REAL (`model.body[0]`, centro en f.y): antes se pegaban 4 cm más arriba, en la
    cabeza, flotando. Los montoncitos también vuelven al centro del cuerpo.
  - ESCUDOS: lo roto queda roto toda la pelea (no se rearma en el round siguiente) y "¡ESCUDO ROTO!" sólo sale si el escudo seguía
    entero en pantalla.
  - RAÍCES: atado al piso (velocidad 0: ni caminar ni el envión ni lo que recibe lo mueve); no patea y lo pesado (chupetín,
    aceituna: `rigid` o `kind` 'heavy') no arma el golpe; sólo pegan los brazos livianos. Cartel "¡ATADO! SÓLO PEGAN LOS BRAZOS
    LIVIANOS". Prueba en `node scripts/roots-probe.mjs`.
  - LLUVIA DE ARBOLITOS: 10 ramitos en UNA capa (antes 22 en 5 capas, "muy rápidos, no se nota"): suben en ~0,25 s hasta arriba del
    rival y bajan DESPACIO (`fall` 0,07 m/s) meciéndose como hojas (`sway`), inclinados hacia donde van. 1,5 cada uno: quieto ~10,
    cubierto ~3 (la guardia los tapa vengan de donde vengan y no aturden).
  - HUEVO RÁPIDO (su característica): ataques 25 % más rápidos (33 % rajado) y camina más ligero (`legKind.quick` 1,35). Con más
    quedaba más difícil que la quinoa.
  - QUINOA KO = MONTAÑITA: al quedar en 0 se desarma en 0,7 s en una pirámide despareja de granos apoyada en la tabla, con la cara
    corrida a la ladera (ojos cerrados, boca floja), los brazos y patas se funden en el montón y el núcleo se aplasta adentro
    (`mound` en `modelView`; `face` suma el corrimiento a boca y cejas). Se rearma al empezar otro round.

- TANDA 2026-12-31 (pedidos de Franco; pisa lo anterior; qué falta: `docs/PENDIENTES.md`):
  - K.O.: UNA secuencia sin cortes de cámara. Desde el golpe final TODO es cómic en blanco y negro (también los textos y Effekseer), en cámara
    lenta, y después vuelve el color. `InkEffect` (GPU) en la última pasada de `Stage`. No volver a las viñetas con cortes.
  - Barra: dice OLOR A PATA desde cero y CALESITA DEL DOLOR en la segunda mitad. HUEVO REVUELTO (ex rodante) rueda más rápido.
  - Los combos NO se explican en CONTROLES. Barrida (↓ + A/S) y gancho (↓ + Q/W) se tiran hacia adelante mientras cargan (`dash.moveFrames`): sin eso
    no llegaban. Cubrirse resta daño de TODOS los poderes (`covered`). Pesado = más lento (`loadSlow`) pero SIEMPRE intenta saltar (`tryJump`).
  - BROCOLOCO: zanahorias que doblan en codo y rodilla (`whipify` sobre la malla GLB; `pinned` en render.ts: la punta queda donde la tiene el motor),
    pies sobre la tabla con sombra de contacto; noqueado apoya copa y tronco (`koTilt`). QUINOA: granos chicos y parejos (`GRAIN`), en la presentación
    entra ENTERA en silueta.
  - ARMADO PARA PELEAR: dos carteles que tapan la vista (`war-why`, `war-how`); `CoachStep.card.list` = renglones.

## Ranking semanal (2026-11-29) — `docs/RANKING.md`
- `fight/run.ts` (puro): puntaje de la CORRIDA (los 3 rivales seguidos desde el primero), repetición (entradas que cambian, por
  cuadro) y re-simulación; `fight/ranking.ts` (botón RANKING, apodo, envío). `mount.ts` graba en `step` (corrida) y en `stepVs`
  (desafío; si hubo resincronización `applyFix`, el desafío no cuenta). Funciones en `api/` (Upstash Redis por REST, sin
  dependencias); `api/_lib/sim.js` es el motor empaquetado (`npm run sim`). NO cambiar el motor sin regenerarlo: las repeticiones
  viejas dejan de dar lo mismo (por eso cuenta sólo la semana).
- Las teclas del juego y del constructor se ignoran mientras se escribe en un `<input>` (el apodo).
- El NOMBRE se pide sólo al TERMINAR una corrida o un desafío ("¿TE ANOTÁS?", con el último ya escrito; "NO, GRACIAS" = no se
  manda). No hay botón de apodo.

## Aventura "¡QUE NO TE COMAN!" (A3, 2026-12-04/05) — estado y pedidos en `docs/creature/RESUMEN_NUEVA_CONVERSACION.md`; lo que sigue, en `docs/ROADMAP.md`
- EL JUEGO ARRANCA POR LA AVENTURA. ETAPAS (`STAGES` en mount.ts, `?mision=1…6`), y ANTES DE CADA UNA SE REARMA EL CHIZITO en la zona de
  armado (pedido central de Franco: "el objetivo es tener que armar y rearmar para diferentes objetivos"): 1 ¡A CORRER! (cara + 2
  piernas; cruzar la mesa hasta la torta) → 2 ¡A TREPAR! (brazos, SÓLO de palitos; escalada, cima, bola de fuego) y, sin volver a
  armar, 3 ¡A BAJAR! (bajada en almendra, vuelo y EMBOSCADA; `?mision=3` entra directo) →
  4 ¡A PELEAR! (los tres rivales) → 5 ¡A VOLAR! (qué papel hace de avión) → 6 ¡AL HORNO! (una rueda en cada pie; carrera). En todas SE PUEDE
  PERDER. PELEAR sigue directo. CADA ARMADO SE DISTINGUE: color, frase ("ARMÁ EL CHIZITO PARA CAMINAR / TREPAR / PELEAR…") y luz propia.
  SIN íconos, sin lista de requisitos, sin oscurecer la pantalla y sin ofrecer "otra pierna". En el de pelear, cada recipiente lleva su etiqueta con lo que
  pega o aguanta y lo que pesa (`adventure/stats.ts`, con los números de `tuning.ts`) y el cartel de arriba dice CÓMO VA A PELEAR lo armado
  (`buildNotes`, hasta 2 frases): esos textos van acá y NUNCA al empezar la pelea.
  Historia entera en el navegador: `node scripts/story-test.mjs [A|B|C|D]` (sin letra, todas a la vez; C = perder, D = caminar y volver).
  OJO: la luz y la nitidez del armado se sacan con `disarm()` ANTES de abrir cualquier modo (la pelea avisa con `onOpen`): cada modo guarda y
  apaga las luces que encuentra; por no hacerlo, la pelea quedó de día una tanda entera.
  En la etapa 1 toda vara clavada en el chizito raíz ES una pierna (si se la pone alta, se desliza sola a la zona de piernas).
- TUTORIAL QUE TAPA LA VISTA (`adventure/coach.ts`, 2026-12-25; "no quiero texto explicativo abajo, arriba, al costado… un cartel que
  bloquee la vista y diga: hacé esto"): cartel de dos o tres palabras; después todo a oscuras menos LO QUE HAY QUE TOCAR (los agujeros
  se recortan de verdad: por el resto no pasan los clics; si dos se pisan, se achican) y una mano que señala. Qué paso toca lo decide
  `coachStep` mirando la construcción. Las ayudas viejas arrancan apagadas (H las prende); en juego las teclas se achican a los 11 s y la
  misión se va a los 8. Prueba con el mouse de verdad: `node scripts/coach-test.mjs`.
  En una SALA contra un amigo no hay etapas ni tutorial (`inRoom`): le tapaba PELEAR al invitado (lo cuida `versus-test.mjs`). Con `?dev` tampoco hay tutorial (tapaba el panel).
- LO QUE VA EN LOS PIES (`PieceDefinition.wheel`, `InteractionController.feet`): papita, nacho y palito de la selva van de RUEDA (la ACEITUNA NO: pedido de Franco; el
  número es cuánto entra la pierna: hasta el eje). Se montan en la punta (`mount: 'tail'`). Los esquíes no se arman: son los dos brazos.
- EL FRENTE ES EL FRENTE: la cara son sólo los trazos del lado de adelante (`Construction.faceStrokes()`); lo que se dibuje atrás no gira
  nada. CLAVAR ya no es automático: al apretar entra `STAB` (3,2 mm) y para hundir hay que mantener.
- LA MESA ENTERA POR DELANTE (`ROOM.cx`): el armado quedó en la ESQUINA opuesta a la torta (la habitación está corrida `cx` a la derecha;
  el constructor y la pelea siguen en x = 0). Al llegar a la torta: "—¿Y ahora cómo escalo… sin brazos?" y VUELVE CAMINANDO (ahí se enseña SHIFT; el cartel sigue hasta que corre) al armado (misión `vuelta`, `goBack`; pedido de Franco: "no puede simplemente
  aparecer"); el cartel dice AHORA PONELE BRAZOS PARA TREPAR. Al principio el nene mira menos
  (`calm` en engine.ts: come más tiempo cuanto más lejos estás de él).
- BRÓCOLIS SIN ALMA (`assets/procedural/broccoli.ts`): en platos por la mesa y en el del nene, caídos, con ojitos de verdura que miran la nada.
  Come BRÓCOLI: la palabra BROCOLOCO sólo existe en la pelea.
- CÁMARA (2026-12-30, pedido de Franco): al empezar RECORRE la mesa (`tour`: el mapa, una sola vez) y después va A LA ALTURA DEL CHIZITO, corrida lo
  justo para que el nene quede en cuadro (`viewYaw`); C alterna con la general. Movimiento según el
  ARMADO: largo de piernas, peso y reparto cambian velocidad, salto, giro e inclinación.
- `adventure/rig.ts`: pose de extremidades compartida por la escalada, la bajada y el vuelo (no copiarla en cada modo).
- RENDIMIENTO (2026-12-30, "se traba infinito"): PROHIBIDO `transmission` en los materiales (three dibuja TODA la escena otra vez por cuadro). Al entrar a cada
  etapa, `Stage.settle()`: telón, compila todos los shaders juntos contra el buffer del posprocesado (`Stage.compile`) y recién ahí sigue; lo
  nuevo que aparezca a mitad de una escena tiene que estar en la escena desde el arranque (invisible no alcanza si cambia la variante).
- RENDIMIENTO (2026-12-11, "está todo EXTREMADAMENTE lento"): medido en la aventura, ~650 mil triángulos, 1254 llamadas de dibujo
  y todo otra vez para la sombra; el JS no pesa (< 2 %): es GPU. REGULADOR DE CALIDAD GLOBAL (`Stage.autoQuality`/`setQuality`,
  reloj propio): si no llega a 50 fps baja un escalón (o dos o tres, si va muy lento) y no vuelve a subir: 1 sin AO · 2
  resolución 1 y sombra 1024 cada 2 cuadros · 3 sin desenfoque · 4 resolución 0,75 · 5 resolución 0,6. `?calidad=N` lo fija de entrada, se
  recuerda en el navegador y `?fps` muestra cuadros, escalón y placa (es lo que hay que pedirle a Franco si algo va lento). Los focos y las
  lucecitas existen sólo en la pelea: cada luz puntual encarece TODOS los materiales. La pelea lo apaga y usa su `degrade`.
  Palito héroe 160×40 (antes 280×64 = 36 mil triángulos cada uno).
- NENE JIPI v3 (2026-12-24, "armate en 3d algo mejor que ese diseño"): dos GLB (`nene-cabeza.glb`, `nene-cuerpo.glb`; Higgsfield: imagen →
  SAM 3D; concepto en `docs/arte/nene-concepto.jpg`), `loadKid()` los pide en ratos libres; los brazos siguen siendo `SkinnedMesh` de dos
  huesos (goma) con manga y mano en código. Come BRÓCOLI (ramitos sin alma, `assets/procedural/broccoli.ts`). Laboratorios: `lab/nene.html`, `lab/glb.html`.
- EL NENE GORDO JIPI (`adventure/kid.ts`): parado al lado de
  la mesa a la derecha (x 3,33, z −2,6; el plato al borde en (2,9; −2,68)), mira hacia −x. Ciclo (`engine.ts`, `Kid`): COME mirando el
  plato (sólo ve a 75 cm del plato) → LEVANTA LA CABEZA (aviso, `kidUp`) → BARRE la mesa (±1,35 rad con pausa) → come. SOSPECHA
  ("?", sigue mirando donde te vio), MIRA el ruido de lo que cae de la mesa. Medidor (`meter`): × centro de la mirada × cercanía
  × movimiento (quieto 0,35, caminando 0,85, corriendo 1,7) × agachado 0,55; en 1: cara de ASCO en primer plano (70 mm, "¡IUUU,
  UN CHIZITO! ¡QUÉ ASCO!") → te agarra → te REVOLEA AL PISO a su derecha (caída cenital desde su mano: se ve su figura). Sin cono
  de visión dibujado ("come y mira, sin cono"); HUD: ojo arriba a la izquierda con párpado y medidor, "?"/"!" sobre su cabeza.
  Sonidos `nene-hmm`, `nene-asco`, `nene-tira`. Laboratorio: `lab/nene.html?mood=eat|look|sus|disgust`.
- AVISO SIEMPRE (2026-12-06, "no me avisa cuando el gordo mira, es aleatorio"): levantar la cabeza dura 80 cuadros (1,3 s, sin ver
  nada) y CADA VEZ: `nene-hmm`, cartel "¡VA A MIRAR!", "!" amarillo que salta sobre su cabeza y el ojo del HUD que late; al volver a
  comer, "SIGUE COMIENDO".
- EL AGARRE (2026-12-06, "muy mal resuelto"; ya no hay mano suelta: `hand3d` → `blob.ts`, sólo la sombra): el BRAZO DE GOMA del
  nene (`kid.ts` `solve`: si no llega, los dos huesos se alargan y afinan, codo apenas doblado hacia arriba) sale rápido por arriba
  de la mesa hasta el chizito (plano de 3/4 desde atrás y al costado del chizito, del lado del centro de la mesa, mirando al nene:
  el brazo cruza en arco, de perfil), la mano abierta baja, se cierra en la PUNTA y lo levanta colgando DEBAJO del puño y pataleando
  (`hold()` = medio alto − 1,2 cm: la punta queda DENTRO del puño; `palmTo` corrige que `reach` mueve la MUÑECA y la palma está
  unos cm más allá: antes lo agarraba a ~10 cm, "de un hilo invisible"). Después (`toss`, 130 cuadros, plano medio desde la mesa): lo trae, lo
  tiene LEJOS DE LA CARA con asco y lo sacude, toma envión por arriba del hombro y lo revolea hacia abajo a su derecha; mientras
  cae se limpia la mano en la remera (el tiempo de la caída sigue la animación: el motor ya terminó). `KidPose.reachRate` alto =
  la mano va exacta. Subtítulo "¡IUUU…!" 1,6 s (más largo tapaba al chizito levantado). OJO: dentro del `switch` del nene
  `g.pivot.position` NO sirve (el constructor lo devuelve al centro de la mesa cada cuadro antes de la aventura; por eso el brazo
  iba siempre al medio de la mesa): usar el estado del motor (`s.x + off.x`, `dispY`, `s.z + off.z`).
- LÍNEA DE VISIÓN EXACTA (`lineOfSight`): segmento ojo → cabeza del chizito contra cada cilindro; tapa si el rayo sale por debajo
  del borde de arriba. Como el nene mira desde 37 cm, lo alto tapa sólo si estás PEGADO a eso.
- ESCONDERSE: E cerca de algo alto (≥ 3 cm, no trepable, r ≤ 30 cm, a 12 cm del borde): VA SOLO rodeando la cosa (`goCover`,
  0,34 m/s, se lo puede ver mientras va) hasta el lado CONTRARIO al nene y queda de espaldas (`coverSpot`); la
  cámara pasa ADELANTE del chizito, baja y al costado de la cosa (se lo ve de espaldas a ella y al nene comiendo asomado por el
  borde; la mirada va a la bisectriz entre los dos, 22 mm, banda nítida amplia); ← → ESPÍA por ese lado y el chizito SE MUEVE: se corre 3 cm, se gira y se asoma (`peekK`); ↑, E o saltar sale
  MIRANDO HACIA DONDE IBA (`coverFrom`; la cámara no se movió). CARTEL DE LA E (`.act`): dice qué hace la E ahí (ESCONDERTE DETRÁS,
  SALIR). METERSE ABAJO
  DE UN VASO se SACÓ entero (2026-12-24, Franco: "un movimiento de mierda con brazos a 4 cm… eliminalo"): no volver a ponerlo.
  Cubierto ya no se hunde en la mesa: el cuerpo nunca baja de la mesa según las esquinas reales de su malla (`bodyCorners`). SHIFT corre
  (×1,9; se ve el doble). DISTRAER: empujar algo fuera de la mesa → el nene mira el ruido.
- CONTROLES (2026-12-06, "la movilidad es mala al girar con las flechas"): las flechas apuntan SEGÚN LA CÁMARA (`AdvInput.aim`: se da
  vuelta a 11 rad/s y camina, más lento mientras gira); sin `aim` el motor sigue con tanque (las pruebas). CÁMARA PEREZOSA: no gira
  con el chizito; sólo se acomoda despacio detrás cuando camina alejándose (±70° de donde mira); arrastrar el mouse la gira.
- CUERPO SUAVIZADO (2026-12-06, "cuando baja salta de cuadro a cuadro"): la solución exacta de las piernas sigue igual, pero lo que se
  DIBUJA (`dispY`, `dispRoll`) la sigue suavizado (sube a 45/s para no hundir la vara, baja a 15/s). Sin confites rodando (`lanes: []`).
- LA TORTA TAPA: un cilindro extra (r = 0,8 · `CAKE.r`, hasta arriba de todo) en `plats` (los pisos de arriba no entran como cosas
  de la mesa).
- PIERNAS QUE PISAN (`poseBody` en mount.ts): las DOS primeras piernas (una de cada lado) son los apoyos; cada pie queda CLAVADO
  en la mesa mientras apoya; el cuerpo sube, baja y se ladea (Newton en alto + inclinación) para que las dos lleguen (cualquier
  largo); da UN paso por vez con arco cuando el pie se atrasa (más corto y rápido corriendo); agachado (antes del salto, al caer,
  cubierto) abre los pies; en el aire las recoge y las estira para caer; estirar y aplastar (escala del pivote). Las varas que
  atraviesan quedan fijas. Brazos al revés de las piernas, atrás cubierto, arriba en el aire. El cuerpo va EXACTO a la solución
  (con retraso la vara atravesaba la mesa o el pie quedaba fuera de alcance, patinaba y daba pasitos sin parar estando quieto); el
  lugar de reposo de cada pie sale del cuerpo DERECHO (no del ladeo); la punta del eje va a r·sen θ sobre la mesa (el borde de la
  vara apoya, `Foot.rad`). OJO: `scene.updateMatrixWorld(true)` antes de medir las plataformas (`scenePlats`): el plato del nene
  recién movido se medía en el origen y dejaba un "plato invisible" de 1,2 cm en el centro de la mesa (el chizito flotaba).
- SOMBRAS en la aventura: el sol (`stage.sun`) sigue al chizito con el mapa en ±0,5 m (nítido) y proyectan el chizito, los
  recipientes (en el constructor tienen la sombra de grupo), todo lo de la mesa y el nene; al salir se devuelve.
- TORTA DE AVENA PROTEICA (2026-12-07; antes carrot cake: "si son jipis no hay azúcar"; `render/Party.ts`, `CAKE`): 15 pisos de
  bizcochuelo de avena con copos y semillas y capas de YOGUR griego, ≈ 1,42 m + la vela, apenas torcida; frutillas, arándanos con
  menta y rodajas de banana; vela de cera de abejas. Frutas y gotas = `InstancedMesh`. SÓLIDA: cada piso choca entero en la
  aventura (`cake.userData.tiers`; antes la caja girada de cada piso pasaba 0,25 y `scenePlats` lo salteaba: se atravesaba).
  Exporta también `userData.drips` (dos chorreadas largas y brillantes por piso desde el 2). (El alero se sacó.)
- LA TORTA (2026-12-24): motor puro `climb.ts` (`node scripts/climb-test.mjs`), `slope.ts` (`slope-test.mjs`); dibujo y secuencia
  `climbMode.ts`, `slopeView.ts`, `candle.ts`, `ambush.ts` (los abre `mount.ts` al llegar con brazos; la aventura espera).
  Capturas: `node scripts/climb-shots.mjs <dir> escalada|cima|arriba|bajada|tapado|vuelo|emboscada` (`TRAMO=desde,hasta,cuántas`; a la vez se puede).
  - ESCALADA (rehecha el 2026-12-27, "no funcionan los botones… no termina de subir"): DE PRESA EN PRESA y NINGÚN BOTÓN FALLA: las flechas
    dicen hacia dónde va la mano (si queda lejos, salta sola), ESPACIO se saltea presas (gasta más), lo apretado en medio de una movida queda
    guardado. ALMENDRA firme, ARÁNDANO que se suelta, BANANA que lo dispara, PALITO DE CANELA = descanso y punto de control. SIN plataformas,
    SIN VIENTO y SIN ALERO (no volver a ponerlos). El cuerpo NUNCA pasa la altura de la torta: apenas la mano toca el borde, corte a la cima.
  - LA CÁMARA SIEMPRE CON EL CHIZITO EN CUADRO, también mirando para abajo (C). EL RESBALÓN DEL 75 % VOLVIÓ (2026-12-31, "tiene que estar y no se puede
    saltear"; `mode: 'slip'`, tiempos en `SLIP`): se parte la canela, cae, se agarra justo, los del bowl opinan, él contesta y sigue. LA
    CARA NO SE TOCA: sólo se deforma al caer de la mesa y cuando lo agarra el nene.
  - LA CIMA: abraza la vela, tironea, la levanta; los chizitos hablan de a uno ("estamos salvados") y el globo aparece SOLO mientras festeja
    (nadie lo nombra). BOLA DE FUEGO (`blaze`, llamas con `smokeAtlas(true)`) → PRIMERO se derrite la torta y DESPUÉS el nene grita, llora y se va corriendo
    (tiempos en `SUM`).
  - NADA APARECE DE LA NADA (Franco, 2026-12-31, "prohibítelo"): lo que se usa ya estaba a la vista ahí y tiene motivo.
  - LA BAJADA (2026-12-31): parado de costado en una ALMENDRA medio hundida en el yogur, de las mismas con las que trepó ("—Con almendras subí… con
    almendra bajo."); la vela, en alto con los dos brazos. SIN esquíes de brazos, SIN ola, SIN reloj, SIN árboles. Se cuida LA LLAMA (`flame`): cada GRIETA la achica, a la
    segunda se apaga y se repite (después aguanta más). ← → doblan, ESPACIO salta, las RAMPAS dan velocidad. `slope.ts` puro (`slope-test.mjs`).
  - LA EMBOSCADA (`ambush.ts`, tiempos en `AMB`): "¡HIJO! ¿QUÉ PASÓ?", la madre (sin rostro) suelta LA TABLA (`makeBoard`, la misma donde se
    pelea) y EL TUPPER (`makeTupper`, dice COMIDA SANA) entre él y el bowl. Se corta la luz y, a contraluz de la puerta de la cocina, bajan de
    a uno (el brócoli cae pesado, el huevo rebota, la quinoa se vuelca grano por grano): pies, sombras y siluetas, sin cara. El porqué (de Franco): "¿VOS hiciste
    llorar al niño gordo hippie? Ese nene era el ÚNICO que nos iba a comer." NO le apagan la vela (la sopla la madre después de la pelea). La vela va
    al COSTADO (tapaba la cara). OJO: al terminar cierra la aventura en medio del cuadro (`if (!open) return` después de `climbM.update`).
  - Las escenas filmadas comparten `shots.ts` (cámara con lente y temblor, sol, público, "una vez").
- LA MANO Y EL BRAZO (`hand.ts`, `arm.ts`): UNA piel continua (campo de distancia + surface nets, 16 huesos), la misma para el nene y los
  grandes. Laboratorio: `lab/mano.html`.
- LA CARRERA (2026-12-26; `race.ts` puro, `raceMode.ts`, `raceView.ts`; `node scripts/race-test.mjs`; capturas `node scripts/race-shots.mjs <dir>
  <rueda> largada|carrera|gana|pierde|arma`): tres vueltas por una pista de papel en el PISO, por abajo de la mesa, contra los tres rivales
  sobre rodajas. Acelera solo; ← → doblan, ESPACIO mantenido DERRAPA y al soltarlo da TURBO (con turbo, tocar a otro lo hace trompo), ↓
  frena. Manchas de aceite que empujan, charcos de ketchup, ladrillitos y brócolis que se le caen al nene. PAPITA corre y
  patina, NACHO arranca (y salta: es un triángulo), PALITO DE LA SELVA no se inmuta (`WHEELS`). El que llega primero CIERRA LA PUERTA; cada
  derrota afloja a los rivales. La cocina detrás de la puerta NO está modelada: es un shader que traza una caja (piso, azulejos, horno).
- EL VUELO (2026-12-24, `fly.ts` puro, `flyMode.ts`, `flyView.ts`; `node scripts/fly-test.mjs`): avión plegado con el papel del PALITO DE LA
  SELVA (rápido y ágil) o una SERVILLETA (lenta, flota). Planeador sin motor: trompa abajo = velocidad, sin velocidad entra en
  pérdida; los aros dan velocidad; la criatura pesada baja más y la torcida tira para un lado. Meta: la caja del KIOSCO en el piso.
  Al final todos siguen crudos ("¡Una velita no alcanza!") y eso abre la carrera. Capturas: `node scripts/fly-shots.mjs <dir>`.
- TIPOGRAFÍA (2026-12-24): SÓLO dos familias, por variable: `--display` (Bagel Fat One: títulos, botones, números de 17 px o más) y
  `--text` (Baloo 2: todo lo demás). Texto sobre la escena = contorno de tinta (`-webkit-text-stroke` + `paint-order:stroke fill`).
  Teclas en tapitas con `keyHints()` (`ui/keyHints.ts`). Los cuatro botones van ARRIBA A LA
  DERECHA y el cartel de misión es bajo y a dos columnas: abajo tapaban espaditas y aceitunas, y el cartel las papitas, en una
  notebook de 1366×650. Si se agrega algo fijo, medir con esa ventana que no tape ningún recipiente.
- SONIDO (2026-12-27, "la música no se escucha… los efectos se escuchan mucho más"): efectos y música van por CANALES APARTE
  (`AudioManager.graph`). LA MÚSICA VA SIEMPRE A PLENO Y ARRIBA DE LOS EFECTOS (2026-12-29): nada la baja, la filtra ni la corta (ni golpes, ni poderes, ni
  K.O., ni escenas); al cambiar de canción, la vieja sigue hasta que la nueva bajó. Suena desde el PRIMER CLIC (antes no deja el navegador).
  Canciones propias del camino, sintetizadas (`python3 scripts/make-music.py`): `musica-cumple` (inicio y armado), `musica-mesa`, `musica-torta`.
  Efectos y voces: `python3 scripts/make-sfx.py [id…]`, después `node scripts/audio-probe.mjs --write` mide y nivela. Cualquiera se pisa
  grabando `<id>.wav/.ogg/.mp3`.
- SONIDOS (2026-12-24, "son absolutamente chotos, todos"): cada acción tiene su PROPIO sintetizado (se acabaron los alias). De los de
  ElevenLabs quedan `golpe`, `golpe-pesado`, `pifio`, `round`, `globo-fuego`, `vela-levanta`, `esqui`; `pick`, `crack`, `bloqueo`, `escudo`,
  `derrite` y `ko` se sacaron a `docs/audio-viejo/` porque MEDIDOS no servían (nivel del 1–3 %, o el golpe llegaba tarde: `crack` a
  0,65 s, `ko` a 2 s). Antes de poner un archivo nuevo, medirlo: nivel ≥ 20 % y golpe antes de 50 ms. Plan gratis: pide
  atribución y no permite uso comercial. No gastar sin OK de Franco.
- CAÍDA DE LA MESA (cuenta apenas pasa el borde, `ADV.fallY` −2 cm, o cuando el nene lo tira): PLANO CENITAL que cae CON el chizito,
  en cámara SÚPER LENTA (~6,5 s hasta el piso; si existe `public/assets/sounds/caida.(mp3|ogg|wav)`, suena al empezar y la caída dura
  lo que el audio, entre 3 y 14 s). Se da vuelta BOCA ARRIBA con la cara (la que dibujó) mirando a la cámara, la cabeza hacia atrás de
  por donde va, PATALEA y pone CARA DE PREOCUPADO (`adventure/face.ts`). La cámara frena 30 cm antes del piso y él se parte
  (`breakGeometry`; el palito del chupetín NO se parte, se separa entero). Franjas negras de cine. Desde el borde, el envión lo
  saca 4,5 cm a velocidad real (`fall.clear`, si no caía detrás del faldón). PISO DE TABLAS (canvas en `Room.ts`).
- CARA DE PREOCUPADO (`face.ts`, `planFace` puro): interpreta los trazos de ketchup sobre el chizito raíz en el plano de la cara:
  BOCA = el trazo más bajo con lo que tenga adentro (comisuras abajo; línea → además ondulada; abierta → más angosta y alta),
  CEJAS = trazos alargados (hasta ~65°) con un ojo debajo: quedan en "/ \" en un ángulo ABSOLUTO (unas cejas enojadas se dan
  vuelta), una sola ceja sobre los dos ojos sube al medio; PELO = lo alargado arriba de las cejas (no se toca); OJOS = el resto de
  arriba AGRUPADO EN RASGOS (un ojo de varios trazos se agranda entero, ×1,2); nariz igual. Sin cejas y con dos ojos: agrega dos
  cejas preocupadas durante la caída. Prueba: `node scripts/face-test.mjs`. Se rehace cada trazo con `createKetchupStroke` en 3 pasos (geometrías armadas al entrar; mismo
  material, no compila nada). Límite: pensado para la cara clásica; un dibujo raro se deforma igual pero puede leerse menos.
- HABITACIÓN CERRADA: pared de adelante en `Room.ts` y SIN fondo pintado (`scene.background` = color de la pared). Antes el fondo
  era un cubo del living procedural "al infinito": no hacía paralaje y en la aventura se veía deslizarse (y ocupaba ~70 MB de video).
- `engine.ts` (puro): flechas según la cámara (o tanque), cilindros, salto con lógica, empujar, esconderse/cubrirse, confites, charcos y el nene. Se sacaron
  la mano que bajaba del cielo, las vidas y el forcejeo.
- Pruebas: `node scripts/adventure-test.mjs` (motor, 37 OK), capturas `node scripts/adventure-shots.mjs [dir]` (misión, caminar,
  correr, salto, cubierto, sospecha, te ve, te agarra, te revolea, caída, torta).
- RENDIMIENTO (2026-12-04): las canciones se bajan y decodifican recién al entrar a la pelea (antes, al primer clic: ~150 MB y un
  tirón); `probeFile` pregunta con HEAD antes de bajar (no baja index.html por cada sonido que no existe); hilos de los globos sin
  rehacer mallas por cuadro; servilletas = una malla por pila con un material (antes ~800 llamadas de dibujo); la tapa y las patas de
  la mesa sin la veta procedural de 1024² (estaba tapada por el mantel y costaba ~370 ms al abrir).
- PARTÍCULAS QUE SE FUNDEN CON LA TABLA (2026-11-29, `fight/fx.ts`): cada cuadradito de humo/chispas se desvanece al acercarse a la
  tabla (altura de cada punto del sprite, sin textura de profundidad); lo que cae queda apoyado un poco arriba y se funde abajo.
- ESCARBADIENTES CONTRA LA QUINOA: se hunde igual pero no se traba y desgrana (sangrado). Ver BALANCE.md.
