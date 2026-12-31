# ROADMAP — CUMPLEAÑITO (al 2026-12-31)

**LO QUE SIGUE, ANTES QUE NADA:** `docs/PENDIENTES.md`: Franco ya contestó el cuestionario; quedan las preguntas del final (qué pasa después de ganarles: la mamá se lleva el fuego y hay que buscarlo en
la cocina). Con eso se rehacen el viaje, la carrera y el final, con voces sintetizadas propias. Hasta la pelea, el guion ya está corregido y hecho.
DESCARTÓ el ACTO DOS de abajo ("todas las opciones de juegos son una mierda", "malísimo el perilla y malísimo disfraz") y la caja del kiosco.
ElevenLabs, más adelante y con su permiso.

**La regla que ordena todo:** el chizito se ARMA distinto para cada objetivo. Un modo entra al juego sólo si contesta tres preguntas:
¿qué le clavo?, ¿cómo cambia eso lo que hace?, ¿cómo pierdo?

## 1. Lo que ya se juega

| # | Etapa | Qué se arma | Cómo se pierde |
|---|---|---|---|
| – | Título → película en la cocina (el tío, los padres sin rostro, el café, la vela) | – | – |
| 1 | ¡A CORRER! hasta la torta, sin que el nene te vea | cara + 2 piernas | te ve y te revolea, o te caés de la mesa |
| 2 | ¡A TREPAR! la torta | brazos de palitos | se acaba el agarre y te partís |
| 3 | ¡A BAJAR! por la misma torta derretida | nada: los brazos pasan a los pies | te tapa la ola |
| 4 | ¡A PELEAR! Los tres del tupper | armas y escudos | nocaut |
| 5 | ¡A VOLAR! a la caja del kiosco (RECHAZADO, espera el cuestionario) | qué papel hace de avión | te caés |
| 6 | ¡AL HORNO! carrera por el piso (RECHAZADO, espera el cuestionario) | una rueda en cada pie | otro llega antes y te cierra la puerta |

La historia termina hoy en la puerta de la cocina: "Continuará…".

## 2. ACTO DOS: LA COCINA (DESCARTADO por Franco el 2026-12-29; queda sólo como registro)

El objetivo ya está plantado: *una velita no alcanza, hay que llegar al horno*. Cada modo está pensado con lo que ya existe.

| Modo | La idea | Qué se arma | Cómo se pierde | Ya está hecho | Tamaño |
|---|---|---|---|---|---|
| **A. EL DISFRAZ** | Cruzar la cocina haciéndose pasar por verdura. Los padres miran; si parecés comida sana, siguen. Pero si parecés DEMASIADO rico, te agregan a la ensalada | un disfraz: hojas, rodajas, ramitas. Cuenta cuánto chizito queda a la vista | te descubren, o vas a la ensaladera | sigilo, mirada, esconderse, los padres, la cocina de la película | grande |
| **B. LA PERILLA** | Prender el horno: la perilla está altísima. Hay que construir una criatura que LLEGUE y no se caiga | una torre. El peso y el equilibrio son los reales | se desploma | centro de masa, apoyos, todo el constructor | chico |
| **C. AL PUNTO** | Adentro del horno: girar para tostarse parejo, a ritmo. Crudo, dorado, quemado | un pincho: dónde lo clavás decide cómo gira | te quemás de un lado | clavado, rotación, la canción como metrónomo | mediano |
| **D. LA CUCHARA** | Catapulta: tirar a los chizitos del bowl al horno, de a uno. El público son los que faltan | el contrapeso de la cuchara | te quedás sin chizitos | masas reales, vuelo, los del bowl que hablan | mediano |
| **E. LA PILETA** | Una balsa en la pileta que se vacía: llegar al otro lado antes del remolino | balsa: papita o nacho de vela, palitos de remos | te traga el desagüe | física del esquí y del vuelo | mediano |
| **F. SUMO DE BOWL** | Contra un amigo, por link: sacar al otro de la tabla. Rondas de 20 segundos | ancho y pesado, o liviano y rápido | te caés | la pelea y la sala por link | chico |

**El final que propongo.** Tostados todos, vuelven a la mesa. El nene, solo, mira para los costados… y prueba uno. Le encanta. Era
eso lo que querían desde el principio: que alguien los quiera. Cierra lo que abre la película y le da vuelta el sentido al título
*¡Que no te coman!*.

**Orden recomendado:** B → A → C → final. B es la más barata y la más pura (el juego ES armar); A es la que mejor cuenta la historia.
F se puede hacer en cualquier momento y sirve para que lo pasen entre amigos.

## 3. Lo que falta pulir de lo que hay

1. **Jugarlo con manos de verdad.** Las etapas 2, 3, 5 y 6 están probadas por un robot, no por una persona. La dificultad se ajusta con
   lo que cuente Franco: en qué lugar murió, cuántas veces, si le dio bronca de la buena o de la mala.
2. **Sonido.** Los efectos y las voces son sintetizados por nosotros. Nada reemplaza a las voces grabadas: `madre-grito`, `tio-voz`,
   `padre-voz`, `chizito-voz`, `nene-grito`, `ahi-tene`, `japish`, `pimba`, `soplamoco`. Se pisan poniendo un archivo con ese nombre en
   `public/assets/sounds/`. Las canciones del camino (`musica-cumple`, `musica-mesa`, `musica-torta`) son
   nuestras y sintetizadas: si Franco hace las suyas, se pisan igual. Falta una para la carrera: `musica-carrera`.
3. **Imagen**, por orden de lo que más se nota:
   - la luz cálida del horno pintando el piso y a los corredores en la última recta;
   - huella y polvo de las ruedas sobre el papel;
   - el nene de cerca: ropa con pliegues que se mueven, y que mire al chizito cuando pasa corriendo por el piso;
   - la torta mordida o con porciones sacadas a medida que avanza la fiesta;
   - la cocina de verdad (hoy, desde la carrera, es una ilusión de profundidad en el vano de la puerta).
4. **Que valga volver:** elegir etapa desde el inicio una vez pasada, y el mejor tiempo de cada una.

## 4. Tecnología

| Qué | Por qué | Cuándo |
|---|---|---|
| Medir en la máquina de Franco con `?fps` | es lo único que dice si va lento y por qué; acá no hay placa de video | primero |
| Aligerar los modelos (`brocoli-cuerpo.glb` 2,9 MB, `zanahoria.glb` 1,2 MB) | se bajan antes de la primera pelea | con la próxima tanda |
| Preparar cada etapa mientras se arma, como ya hace la pelea | saca el tirón al salir | si `?fps` muestra tirones al empezar |
| Una "etapa" común (abrir, reloj, perder, ganar, salir) | hay cuatro modos con la misma forma; el quinto y el sexto salen más rápido | al empezar B |
| Guardar el progreso en el navegador | hoy, recargar vuelve al principio | junto con elegir etapa |

## 5. Lo que decide Franco

El cuestionario se lo pasé en el chat el 2026-12-27 (no había entendido los nombres): **la perilla** = armar una torre que llegue a prender el
horno; **el disfraz** = cruzar la cocina vestido de verdura para que los padres no se den cuenta.

- ¿Primero **B (la perilla)** o **A (el disfraz)**?
- ¿Te gusta ese final, con el nene probando uno?
- ¿Grabás las voces o las hacemos con ElevenLabs? (gasta créditos y el plan gratis no permite uso comercial)
- El escondite abajo del vaso: lo sacaste el 24/12. ¿Lo querés de vuelta, bien hecho, para la cocina?
