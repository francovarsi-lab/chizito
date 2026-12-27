---
name: effekseer-vfx
description: Reglas de oficio para efectos de juego (golpes, tajos, proyectiles, explosiones, cargas, escudos, humo, fuego) aplicadas al motor propio de este proyecto (Three.js, `src/creature/fight/fx.ts`). Usar al crear, cambiar o juzgar cualquier efecto visual del juego.
license: MIT
---

# Efectos de juego (adaptada de effekseer-vfx, KanaWorks_AI, v0.3.0, MIT)

La skill original arma efectos para Effekseer en Godot y Unity. Acá se guarda SÓLO el oficio (los textos de `references/`), sin sus
programas: no hay comandos `vfx`, ni instalador, ni descargas. Donde un texto diga `vfx …` o nombre un helper de Python, leelo como
"hacelo con nuestras partículas" (`FightFx`: humo, destello, chispas, onda; estallidos de historieta en `hud.impact`).

Antes de tocar un efecto leer `craft.md`, `layering.md` y `timing.md`; después el que toque: `skeletons.md` (por tipo de efecto),
`motion.md`, `shapes.md`, `stylized.md`, `realism.md` (explosiones y fuego), `cases.md` (fallas típicas).

Lo que más pesa, en orden:
1. Tiempo: anticipación → contacto (2 a 5 cuadros) → cuerpo → secundario → se disipa (la parte más larga).
2. Valores: núcleo casi blanco y chico, cuerpo saturado, borde o resto OSCURO. Todo sumado (aditivo) termina en mancha blanca.
3. El cuerpo cambia de forma (se rompe, barre, se deshace); nunca sólo crece y se desvanece.
4. Las partículas salen rápido y frenan; van en la dirección del golpe, no en esfera.
5. Un elemento distinto cambia forma, movimiento y ritmo, no sólo el color.
6. Se juzga MIRANDO una tira de cuadros (`node scripts/fight-look.mjs`), corrigiendo una cosa por vuelta.
