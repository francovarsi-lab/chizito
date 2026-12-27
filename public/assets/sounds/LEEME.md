# Sonidos y canciones

Subí acá tus archivos (`.mp3`, `.ogg` o `.wav`) con estos nombres exactos:

- `musica-brocoloco.mp3`: canción de la pelea contra EL BROCOLOCO (arranca apenas se entra a la pelea).
- `musica-huevo.mp3`: canción de la pelea contra HUEVO RE DURO.
- `musica-quinoa.mp3`: canción de la pelea contra el MONSTRUO DE QUINOA.
- `musica-cumple`, `musica-mesa`, `musica-torta`: las del camino (inicio y armado, cruzar la mesa, la torta). Hoy son sintetizadas; pisalas con las tuyas.
- `musica-pelea.mp3`: la que suena si falta la del villano (y contra un amigo).

Cualquier otro sonido del juego se reemplaza igual: mismo nombre que su id (ver `src/audio/AudioManager.ts`).

Los que más se notan, por parte del juego:

- Armar: `pick` (agarrar), `drop` (soltar), `crack` (entra la punta), `crunch` (se hunde), `out` (sale).
- Correr: `paso`, `salto`, `logro`, `nene-hmm`, `nene-asco`, `nene-tira`, `caida`, `rompe`.
- Torta: `mano`, `escalada-resbala`, `latido`, `miedo`, `agarrate`, `arandano`, `vela-levanta`, `globo-fuego`, `derrite`, `esqui`, `apaga`, `caja`.
- Volar: `papel`, `avion`, `aro`.
- Pelea: `golpe`, `golpe-pesado`, `bloqueo`, `pifio`, `escudo`, `ko`, `round`, `japish`, `ahi-tene` (¡AHÍ TENÉ!), `tuki`, `pimba`, `soplamoco`, `risa`, `rugido`, `remate`, `retumbe`, `aire`, `quejido`, `grunido`, `hinchada-uh`, `hinchada-eh` y la frase `<rival>-frase1`.

Que el golpe del sonido esté al principio del archivo (sin silencio adelante) y a buen volumen.
