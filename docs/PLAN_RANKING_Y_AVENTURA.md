# Plan: ranking semanal y modo aventura "¡QUE NO TE COMAN!" (2026-11-28)

Dos frentes nuevos pedidos por Franco. Este documento es el punto de partida del chat que los construya: leerlo entero junto con
`CLAUDE.md` y `docs/creature/RESUMEN_NUEVA_CONVERSACION.md`.

---

## 1. Ranking semanal con puntos (y desafíos entre amigos)

### Lo que hay hoy
- El juego es un sitio estático (Vite) publicado en Vercel. NO hay backend ni base de datos.
- El motor de pelea (`src/creature/fight/engine.ts`) es PURO y DETERMINISTA a 60 Hz: con el mismo modelo de luchador y la misma
  lista de entradas da siempre el mismo resultado (lo usa la pelea contra un amigo con `Lockstep` y `hashMatch`).

### Decisión que tiene que tomar Franco ANTES de construir
El ranking necesita guardar puntos en algún lado. Recomendado: **funciones de Vercel (`/api`) + Upstash Redis** (se agrega desde
el Marketplace de Vercel, tiene plan gratis; los "sorted sets" de Redis son exactamente una tabla de posiciones). Alternativas:
Supabase (Postgres, también gratis) o Firebase. Hay que crear la base en la cuenta de Vercel de Franco: Claude no puede crear la
cuenta ni poner la tarjeta; sí puede escribir todo el código y decirle qué tocar.

### Puntos (propuesta, ajustable)
- Una CORRIDA = los 3 rivales seguidos (BROCOLOCO → HUEVO → QUINOA) con el mismo chizito. Perder un rival termina la corrida.
- Por rival ganado: base 100 / 200 / 300 (nivel 1 / 2 / 3)
  + vida que te queda × 1 (máx. 100 por rival)
  + rounds sin perder: +50 si ganaste 2-0
  + tiempo: +1 por cada segundo que sobró del reloj en el round ganador (máx. 90)
  + KO perfecto (sin recibir daño en un round): +100.
- Corrida completa (los 3): ×1,25 al total.
- El puntaje de la semana es tu MEJOR corrida de la semana (no la suma: así no gana el que más juega sino el que mejor juega).
- Semana: lunes 00:00 a domingo 23:59, hora de Argentina (America/Argentina/Buenos_Aires). Al cerrar se guarda el podio de la
  semana (top 3 con su chizito) y empieza de cero.

### Anti-trampa (barata y fuerte gracias al motor determinista)
- Cada corrida se manda como: la criatura (archivo `CreatureFileV1`), la semilla y la LISTA DE ENTRADAS cuadro a cuadro
  (comprimida: sólo los cambios). La función de Vercel vuelve a simular la pelea con el mismo motor (se importa `engine.ts`, que
  no usa three.js) y calcula el puntaje ella misma. Lo que manda el navegador como "puntaje" no se cree nunca.
- Límite de envíos por dispositivo y por IP; tope de duración de la repetición.

### Identidad (sin login al principio)
- Apodo + un id de dispositivo al azar guardado en el navegador (localStorage). Más adelante, si hace falta, login con Google.
- Apodos filtrados (malas palabras) y de 3 a 16 letras.

### Desafiar a un amigo EN el ranking
- La pelea chizito contra chizito ya existe (`?sala=`). Se le suma un modo "RANKEADA": al terminar, el que invitó manda la
  repetición (las dos listas de entradas + las dos criaturas); el servidor la re-simula y, si da lo mismo, suma puntos de
  DESAFÍO a los dos (ganador +30, perdedor +5, máx. 5 desafíos contra el mismo amigo por semana para que no se inflen).
- Tabla aparte: "RANKING DE DESAFÍOS" de la semana, y un "historial contra este amigo" (3-1, etc.).

### Pantallas
- Botón RANKING en el constructor (junto a PELEAR): top 20 de la semana, tu posición, cuánto falta para la semana que viene.
- Al terminar una corrida: puntaje desglosado (qué sumó cada cosa), puesto, "¡SUPERASTE TU MEJOR MARCA!".
- Retrato del chizito de cada uno en la tabla (la foto que ya se saca para el HUD, chiquita).

### Fases
- R1: puntaje local (se calcula y se muestra al terminar la corrida, sin servidor). Sirve para ajustar los números.
- R2: grabar la repetición (entradas por cuadro) y re-simularla en Node para verificar que da lo mismo (prueba automática).
- R3: base de datos + `/api/corrida` (verifica y guarda) + `/api/ranking` (lee la tabla) + pantalla de ranking.
- R4: desafíos rankeados entre amigos.
- R5: cierre semanal (podio guardado) con una tarea programada de Vercel (Cron).

---

## 2. Modo aventura: "¡QUE NO TE COMAN!" (nombre provisorio)

### La idea en una frase
Tu chizito armado tiene que cruzar la mesa de la fiesta de cumpleaños en 3D mientras manos gigantes de nenes (sólo brazos y
manos, nunca caras) bajan a agarrarlo para comérselo. Lo que le clavaste en el constructor le da habilidades. Hay misiones cortas
que se van desbloqueando.

### Por qué encaja
- El mundo ya existe: la habitación, la mesa de cumpleaños, el mantel, los recipientes, la torta, los vasos, los globos
  (`render/Room.ts`, `render/Party.ts`, `render/Backdrop.ts`). La escala ya es real (1 unidad = 1 m; el chizito mide 5 cm): una
  mesa de 1,9 × 1,5 m es ENORME para él, ideal para una aventura.
- El constructor ya define el personaje: piernas = cómo camina y salta (`legKind`), brazos, escudos, chupetín, aceituna.

### Cómo se juega (propuesta)
- Cámara en tercera persona detrás y arriba del chizito (no es un GTA: niveles chicos y dirigidos, no un mundo abierto).
- Movimiento: flechas / WASD sobre la mesa (plano x-z), salto, agacharse. Reusar la locomoción del motor de pelea (marcha, salto
  según piernas y peso) pero en 2D sobre la mesa (x, z) en vez del plano de la pelea.
- LAS MANOS (el peligro): primero aparece la SOMBRA en el mantel (aviso, ~1 s), después la mano baja abierta, se cierra y sube.
  Si te agarra: perdés una "vida" (te escapás a los golpes: apretar rápido), a la tercera te comen. Tipos de mano:
  - la que baja y agarra (básica);
  - la que barre la mesa de costado (hay que saltar o esconderse);
  - la que pellizca rápido (nene impaciente);
  - la que golpea la mesa y hace saltar todo (sacude: lo que está suelto se mueve).
  Las manos NO muestran la cara de los nenes: entran desde fuera de cuadro (desde el borde de la mesa / arriba).
- ESCONDERSE Y USAR LAS COSAS DE LA FIESTA:
  - debajo de una servilleta o un vaso dado vuelta = la mano no te ve;
  - gaseosa derramada = pegajoso (lento);
  - globo = subir/planear; serpentina = puente; plato = plataforma;
  - empujar un vaso para tapar a una mano o tirarle un carozo.
- LO QUE TIENE CLAVADO SIRVE:
  - piernas largas/rápidas = corre más; palito de la selva = salto con garrocha;
  - chupetín = golpe que hace soltar a la mano (contra el pellizco);
  - papita / nacho = escudo: aguanta un agarrón (se rompe);
  - aceituna = tirarla (distrae a la mano);
  - ketchup = la cara (obligatoria, como en la pelea).
  Esto convierte el constructor en estrategia: para cada misión conviene armar distinto.
- MISIONES (cortas, de 1 a 3 minutos):
  1. "Cruzá la mesa": llegar del bowl de chizitos a la torta.
  2. "Rescatá a los palitos": juntar 5 palitos tirados y llevarlos al vasito.
  3. "Robale una velita a la torta" (zona con muchas manos).
  4. "Escondete hasta que canten el feliz cumpleaños" (sobrevivir 60 s).
  5. Jefes: EL BROCOLOCO, HUEVO DURO y MONSTRUO DE QUINOA esperan en puntos de la mesa; al llegar, empieza LA PELEA de siempre (se
     reusa todo). Ganarle abre la zona siguiente.
- Progreso: cada misión ganada da estrellas (1 a 3, por tiempo y por no ser agarrado). Las estrellas desbloquean misiones nuevas
  y pueden desbloquear PIEZAS para el constructor (ej. el palito de la selva se gana en la misión 2). Sin tienda ni monedas.
- Ranking: cada misión puede tener su tabla semanal de mejor tiempo (misma infraestructura del ranking de peleas).

### Arquitectura propuesta
- `src/adventure/` nuevo, al lado de `src/creature/fight/`:
  - `engine.ts` PURO y determinista (como la pelea: sirve para repeticiones y ranking): chizito (x, z, y, velocidad), manos
    (máquina de estados: aviso → baja → agarra → sube), objetos interactivos (círculos y cajas simples, sin motor de física).
  - `missions.ts`: cada misión es DATO (zona de inicio, meta, manos y sus horarios, objetos, condiciones de estrella).
  - `render.ts` / `mount.ts`: cámara de seguimiento, manos 3D, sombras de aviso, HUD (vidas, tiempo, objetivo).
  - Manos 3D: generarlas en Higgsfield (imagen → SAM 3D, como el brócoli) o modelarlas por partes con primitivas; con dedos
    articulados para abrir/cerrar. Mantener el mismo mundo y luz que el constructor.
- Botón nuevo en el constructor: AVENTURA (junto a PELEAR).

### Fases
- A1 PROTOTIPO: caminar por la mesa con cámara de seguimiento + UNA mano básica con sombra de aviso + misión 1. Sin arte final.
  Probar si es divertido antes de seguir (lo mismo que se hizo con el constructor: validar UNA cosa).
- A2: esconderse (vaso, servilleta), gaseosa pegajosa, los 4 tipos de mano.
- A3: habilidades según lo clavado (escudo, chupetín, aceituna, garrocha).
- A4: misiones 2 a 4, estrellas, desbloqueo de piezas.
- A5: jefes = las peleas actuales dentro de la aventura.
- A6: tabla semanal por misión.

### Preguntas abiertas para Franco
- ¿Nombre del modo? (provisorio: "¡QUE NO TE COMAN!").
- ¿Las manos son de nenes chiquitos (regordetas, con curitas, uñas pintadas, pulseritas de cumpleaños) para que se lean como
  nenes sin mostrar la cara?
- ¿Desbloquear piezas con la aventura (hoy todas están disponibles desde el principio)?
- ¿Se puede perder el chizito armado (te lo comen = hay que armar otro) o sólo se pierde la misión?
