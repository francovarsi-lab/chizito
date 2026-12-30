# Para seguir en un chat nuevo — CUMPLEAÑITO

Pegá esto al empezar: *"Leé `CLAUDE.md`, `docs/ROADMAP.md` y `docs/creature/RESUMEN_NUEVA_CONVERSACION.md` y seguí."*

- Repo `francovarsi-lab/chizito`, rama **`claude/ecstatic-feynman-82d6mr`** (sigue a `claude/kind-volta-c99xof`). Nunca a `main` (no comparte historia con esta rama), sin pull request.
- Para jugar: https://chizito-git-claude-ecstatic-feynman-82d6mr-el-mejor-lugar.vercel.app (`?mision=1…6` arranca en una etapa, `?sinintro` saltea
  la película, `?fps` muestra cuadros por segundo).
- `CLAUDE.md` tiene las decisiones, medidas, controles y arquitectura. `docs/ROADMAP.md`, lo que sigue y lo que tiene que decidir Franco.
- **Está esperando que Franco corrija el guion**: https://claude.ai/artifact/WihCrRh5iJZZGwsnmGRXuk. No rehacer intro, torta, bajada, vuelo ni carrera antes.
- Franco usa **Claude de escritorio** con Windows. Español rioplatense, reportes cortos, un commit y un push por tanda, y SIEMPRE el link.

## Probar (con `npx vite --port 5173`)
- Motores puros (segundos, sin navegador): `node scripts/{race,adventure,climb,slope,fly,face,creature-fight}-test.mjs`.
- Navegador, con mouse y teclado de verdad: `coach-test` (tutorial, esquíes y ruedas), `story-test` (la historia entera, tres partes a la vez), `clavar-test`,
  `fight-ui-test`, `versus-test`. En la nube hace falta `export CHROMIUM=/opt/pw-browsers/chromium`; no más de tres o cuatro a la vez.
- Capturas: `prologue-shots`, `climb-shots`, `fly-shots`, `race-shots`, `fight-look`, `present-shots`. Mirarlas ANTES de mostrarle algo a Franco.
