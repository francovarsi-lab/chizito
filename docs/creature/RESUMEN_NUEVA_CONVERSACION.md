# Resumen para un chat nuevo — CUMPLEAÑITO / Chizito Fight (al 2026-12-04)

## PROMPT PARA PEGAR EN EL CHAT NUEVO
> Proyecto CUMPLEAÑITO / Chizito Fight: repo francovarsi-lab/chizito, rama `claude/determined-bardeen-ciacxz` (sigue a `claude/stoic-newton-87biy2`; nunca main, sin pull
> requests). Antes de tocar nada leé enteros `CLAUDE.md`, `docs/creature/RESUMEN_NUEVA_CONVERSACION.md` (este archivo),
> `docs/PLAN_RANKING_Y_AVENTURA.md` y `docs/RANKING.md`. Forma de trabajo: un commit y un push por tanda, firmados por Franco
> Varsi; reportes cortos (qué cambió, qué mirar, qué quedó sin probar) y SIEMPRE el link para jugar:
> https://chizito-git-claude-determined-bardeen-ciacxz-el-mejor-lugar.vercel.app. "Avanzá fuerte" = hacé toda la lista antes de volver.
> Fluidez primero (60 fps). La dificultad de la pelea está FIJADA (`docs/creature/BALANCE.md`): no cambiarla sin avisar. Lo que
> sigue es la AVENTURA: leé "Lo que dijo Franco de la aventura" y "Pendiente" de este archivo y seguí desde ahí. Antes de
> mostrarle algo, mirá las capturas vos (`node scripts/adventure-shots.mjs <dir>` con `npx vite --port 5173`) y no le mandes
> nada que se vea roto.

## Reglas permanentes (Franco)
- Español rioplatense. Usa Claude de ESCRITORIO. Un commit y un push por tanda, firmados por Franco Varsi. Reportes CORTOS y
  SIEMPRE el link para jugar (arriba). Vercel: proyecto `chizito`, equipo `team_JOLVbkkbKQEXlwexy9OhUAzu`, protección apagada.
- Apuntar al 100, fluidez primero. Coherencia de arte con el mundo del constructor (3D, luz, texturas).
- DESCARTADO, no volver a poner: barra de aire, "NIVEL N", "¡MAREADO!", "trastabilla"/"se está estabilizando"/"atajada"
  (se dice ¡BLOQUEADO!), pasteles, granitos flotando en la quinoa, la bola de quinoa, "arboletes" (son ARBOLITOS), la mano que
  barre de costado en la aventura, la historia de "se cortó la luz" (la fiesta está iluminada: no tiene sentido).

## Hecho el 2026-12-04 (detalle en CLAUDE.md, sección Aventura A3)
- El juego ARRANCA POR LA AVENTURA: cartel de MISIÓN después de la intro ("¡A CORRER!: ponele DOS PIERNAS", 0/2 → ✔) y botón
  ¡A CORRER! que late. La aventura pide sólo 2 piernas. PELEAR sigue directo. Llegar a la torta = fin de la misión 1 (cámara
  que mira la torta de abajo hacia arriba, "vas a necesitar BRAZOS") → misión 2 "¡A TREPAR!" (brazos; la escalada NO existe aún).
- TORTA SANA (zanahoria, yogur, frutillas, arándanos, kiwi, menta, vela de cera de abejas) y EXAGERADAMENTE ALTA (~1,15 m).
- CAÍDA: plano cenital que cae CON él en cámara súper lenta (~6,5 s, o lo que dure `sounds/caida.mp3`), boca arriba mirando a
  cámara, pataleando, con su cara de ketchup convertida en CARA DE PREOCUPADO (`adventure/face.ts`: lee ojos y bocas de varios
  trazos, cejas en cualquier ángulo —las enojadas se dan vuelta— y deja el pelo); contra el piso (ahora de tablas) se parte.
- Paredes fijas: la habitación se cerró (pared de adelante) y se sacó el fondo pintado que se deslizaba.
- Fluidez: música bajo demanda (antes ~150 MB decodificados al primer clic), sonidos que no existen no bajan nada, globos y
  servilletas sin costo extra, ~370 ms menos al abrir (veta de madera tapada por el mantel).

## Hecho entre el 2026-11-29 y el 30 (detalle en CLAUDE.md)
- RANKING SEMANAL (R1–R4, `docs/RANKING.md`): puntaje de la corrida contra los 3 rivales con desglose, repetición grabada y
  re-simulada en Node (anti-trampa), funciones de Vercel `api/corrida.js`, `api/ranking.js`, `api/desafio.js` (Upstash Redis por
  REST, sin dependencias; ya responden en Vercel "todavía no está conectado"), botón RANKING, desafío rankeado contra un amigo
  (cuenta cuando llegan las dos repeticiones iguales). El NOMBRE se pide sólo al terminar ("¿TE ANOTÁS?").
  FALTA QUE FRANCO CREE LA BASE: Vercel → chizito → Storage → Upstash for Redis (Free) → conectar a Production y Preview →
  Redeploy. Pendiente R5 (cierre semanal con Cron, podio) y retrato en la tabla.
- PELEA: música de la quinoa (`musica-quinoa.mp3`, de Franco); partículas que se funden con la tabla; escarbadientes que
  desgranan la quinoa (pinchudo 13 → 38 % sin mover la referencia). Desparejo sigue en 0 %: su escarbadientes alcanza 2,1 cm y
  pifia; arreglarlo es tocar el alcance (decisión de Franco).
- MESA GIGANTE PARA TODO (6 × 4,7 m) con la torta de 3 pisos al fondo a la derecha y 85 cosas de fiesta repartidas; la
  gaseosa del fondo ahora es una COLA genérica (líquido oscuro, etiqueta roja con onda blanca, sin marca); servilletas = pila de
  servilletas impresas (antes eran cuadrados rosas y blancos que "no se entendían"); cajitas de jugo con sorbete.
- AVENTURA "¡QUE NO TE COMAN!" (A1 → A2): ver abajo.

## Aventura: cómo está hoy (`src/adventure/`)
- Botón AVENTURA (rojo, arriba de PELEAR). Exige CARA (ketchup), BRAZOS y PIERNAS; si falta algo, el cartelito dice qué.
- Motor puro `engine.ts` (determinista, 60 Hz; prueba `node scripts/adventure-test.mjs`, 18 OK): tanque (← → girar, ↑ caminar,
  ↓ atrás), cosas de la mesa = cilindros con altura (lo de ≤ 1 cm se pisa, lo bajo se sube saltando con carrera, la crema de la
  torta se trepa manteniendo ↑), SALTO con lógica (se agacha antes, despega con la velocidad que traía + envión de las piernas, en
  el aire casi no se corrige, al caer amortigua y frena), confites que ruedan, charcos de cola pegajosos, la mano que agarra (sombra
  CON FORMA DE MANO, apunta adonde vas, 3 agarrones = te comen), EMPUJAR vasos parados y cajitas caminando contra ellos (si se los
  tira de la mesa, se caen al piso), ESCONDERSE debajo de un vaso dado vuelta (E: la mano no te ve), caerse de la mesa = perder.
- `mount.ts`: camina con sus extremidades (las articulaciones de la pelea, `FighterView.limbs`): piernas alternadas, brazos al
  revés, se agacha al saltar, trepa con los brazos; agarra LA VELA con la mano del primer brazo. Cámara baja detrás; en la
  historia, de frente. CAÍDA: cámara lenta ×0,15 con la cámara ADELANTE mirándole la CARA; contra el piso queda boca arriba y
  las piezas SE ROMPEN según su forma (`breakGeometry`: cada palo se quiebra en 2–3 tramos de su propia malla, lo redondo como
  la bola del chupetín o la aceituna estalla en cascos); el chizito queda entero con su cara. Hay que empezar de nuevo.
- Historia PROVISORIA (`STORY`): la vela de cumpleaños cumple deseos; los chizitos del bowl quieren pedir "que no nos coman";
  tu chizito se la lleva… y los TUESTA para que las manos vayan a ellos y no a él. Franco está pensando la suya.

## Lo que dijo Franco de la aventura (pedidos acumulados, en orden)
1. A1 "bastante pelotudo": cámara DETRÁS y casi a ras de la mesa; tiene que tener CARA sí o sí. ✔
2. El cartel de ingredientes se esconde en la aventura. ✔
3. Mesa más grande (para TODO: aventura, constructor, pelea), con más obstáculos y que te puedas caer. ✔ (gigante: 6 × 4,7 m)
4. Historia: robar UNA VELA para un objetivo X que parece bueno y es mentira: el chizito traiciona y la usa para Y (malvado,
   sorpresa). Storytelling en secuencia, combinada con las peleas (los rivales como jefes en la mesa). PROVISORIA, ver arriba.
5. La sombra de la mano con forma de MANO, no un círculo. ✔
6. Movilidad según lo armado: una pierna salta, dos se apoyan y caminan; tiene que poder saltar. ✔ (falta pulir con lo de abajo)
7. Mundo tipo RPG: esquivar cosas que se acercan, USAR LAS COSAS DE LA MESA, torta mucho más alta al otro lado para trepar. ✔ en
   parte (trepar, empujar, esconderse; falta más uso de objetos: puentes, rampas, tirar cosas a las manos, etc.).
8. "Se mueve flotando": tiene que caminar con las piernas. ✔
9. Más obstáculos que el confite. ✔ (charcos, vasos, torres, empujables)
10. Caerse de la mesa: la cámara lo sigue hasta el piso en CÁMARA LENTA desde arriba, revoleando las extremidades, y se parte en
    pedazos; muere y vuelve a empezar. ✔
11. La luz: no tiene sentido decir que no se ve si todo está iluminado → otro enfoque de historia. ✔
12. Tiene que AGARRAR la vela de verdad (con la mano). Para la aventura hacen falta brazos, cara y piernas. ✔
13. (Última tanda) La caída no era cámara lenta y caía DE ESPALDAS: la cámara tiene que seguirle la CARA. El chupetín no se
    "parte en palitos": la bola se ROMPE como esfera; los palos se QUIEBRAN en tramos del mismo palo (no se reinventan). Sacar la
    mano de costado. Poder INTERACTUAR con las cosas de la mesa. La gaseosa tiene que ser tipo cola (no amarilla). El salto más
    lógico desde la física. ¿Qué son los cuadrados rosas y blancos? (eran las servilletas: se rehicieron). ✔ todo en código;
    revisar con capturas (ver "Pendiente").

14. (2026-12-04) Que el juego empiece por la aventura (un recorrido), pudiendo pelear directo. El juego te pide 2 piernas porque
    hay que correr; corrés por la mesa hasta la torta. La torta SANA (cumpleañito del hijo de padres hippies; "después pensamos")
    y EXAGERADAMENTE ALTA porque arriba va un juego de ESCALAR (esquivar cosas mientras se sube; quizás bajar esquiando: "vemos").
    La caída: plano supino, desde arriba, cayendo con el chizito en SÚPER ULTRA cámara lenta, de espaldas, mirando a cámara,
    moviendo piernas; cara de PREOCUPADO interpretando la cara dibujada ("si es muy difícil, avisame"). Va a pasar un AUDIO para
    ese momento (id `caida`). Contradicción resuelta por Franco: la caída sólo con piernas; después se sigue con la lógica de
    ARMAR Y REARMAR (brazos en la torta). Paredes que se movían → espacio fijo. Revisar bugs y lentitud. ✔ todo en código.

## Pendiente (aventura)
- AUDIO de la caída: Franco lo pasa → `public/assets/sounds/caida.mp3` (la cámara lenta se ajusta sola a su duración).
- DISEÑAR LA ESCALADA de la torta con Franco (misión 2: brazos): qué cae o qué hay que esquivar, cómo se trepa, ¿bajar esquiando?
- La torta sana es una primera versión ("después pensamos").
- Que Franco lo juegue y diga si se siente bien: caminar, saltar con carrera, trepar, empujar, esconderse, la caída.
- Definir la historia con Franco (X/Y) y armar la SECUENCIA: escenas, jefes (BROCOLOCO, HUEVO, QUINOA) en puntos de la mesa que
  abren la pelea de siempre, más interacción con objetos (puentes con serpentinas, globo para planear, tirar la aceituna para
  distraer a la mano, usar el chupetín para que suelte), habilidades según lo clavado (plan A3).
- La cámara a veces queda pegada a un vaso (se la empuja afuera de los cilindros, pero con 85 cosas a veces tapa). Probar a
  60 fps con la mesa llena (no medido). La intro con la habitación nueva no se revisó en captura.
- Preguntas que siguen abiertas: nombre del modo; ¿desbloquear piezas con la aventura?; ¿si te comen perdés el chizito armado o
  sólo la misión?

## Cómo probar
- `node scripts/creature-fight-test.mjs` (240 OK), `node scripts/replay-test.mjs`, `node scripts/api-test.mjs`,
  `node scripts/adventure-test.mjs`, `npm run typecheck`, `npm run build`.
- Navegador (WebGL por software, lento): `npx vite --port 5173` y `CHROMIUM=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome
  node scripts/adventure-shots.mjs <dir>` (~20 min), `node scripts/run-browser-test.mjs`. No editar `src/` mientras corren.
- Balance de la pelea: `node scripts/fight-matrix.mjs 8` (~50 s). Referencia: aporrea 46/0/14 · ia 80/13/9 · listo 100/75/54.
