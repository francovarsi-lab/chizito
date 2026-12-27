import * as THREE from 'three';
import { AssetRegistry } from './assets/AssetRegistry';
import { CONFIG } from './config';
import { Input } from './input/Input';
import { InteractionController } from './interaction/InteractionController';
import { TrackballRotator } from './interaction/TrackballRotator';
import { Construction } from './model/Construction';
import { ALL_DEFINITIONS, CHIZITO } from './pieces/definitions';
import { PieceRegistry } from './pieces/PieceRegistry';
import { buildBackdrop } from './render/Backdrop';
import { setupEnvironment } from './render/Environment';
import { Stage } from './render/Stage';
import { Picker } from './interaction/Picker';
import { Overlay } from './ui/Overlay';
import { AudioManager } from './audio/AudioManager';
import { Crumbs } from './fx/Crumbs';
import { Shake } from './fx/Shake';
import { CameraRig, type IntroShot } from './render/CameraRig';
import { BOWL_LAYER, ContactShadow, markBowl, markHero } from './render/ContactShadow';
import { addPhotoFade, loadPhotoBackdrop, updatePhotoResolution } from './render/PhotoBackdrop';
import { Persistence } from './persistence/Persistence';
import { Title } from './ui/Title';
import { ZoneGuides } from './render/ZoneGuides';
import { InfoCard } from './ui/InfoCard';
import { createBulbs } from './render/Bulbs';
import { cheapen } from './render/cheapen';
import type { SoundId } from './audio/AudioManager';

async function main() {
  const canvas = document.createElement('canvas');
  canvas.tabIndex = 0;
  document.body.prepend(canvas);
  const params = new URLSearchParams(location.search);

  const stage = new Stage(canvas);
  const pieces = new PieceRegistry();
  ALL_DEFINITIONS.forEach((d) => pieces.register(d));
  const assets = new AssetRegistry(pieces);
  await assets.init();
  const envKind = await setupEnvironment(stage.renderer, stage.scene);

  const backdrop = buildBackdrop(assets);
  stage.scene.add(backdrop.root);
  // Las lucecitas, sólo en la pelea: cuelgan atrás de la tabla, y de día en la mesa grande se veían flotando en el aire.
  const bulbs = createBulbs(CONFIG.chizitoCenter.z);
  backdrop.farProps.getObjectByName('solo-pelea')!.add(bulbs.group);
  cheapen(backdrop.farProps);

  // Telón fotográfico opcional (public/assets/backdrop.jpg): reemplaza la pared y el fondo modelado.
  const photo = await loadPhotoBackdrop(stage.camera);
  if (photo) {
    stage.scene.add(photo.mesh);
    backdrop.farProps.visible = false;
    for (const m of backdrop.surfaces) addPhotoFade(m.material as THREE.Material, photo, CONFIG.photoBackdrop.fadeStart, CONFIG.photoBackdrop.fadeEnd);
    stage.dof.photoDistance = CONFIG.photoBackdrop.distance;
    updatePhotoResolution(photo, stage.renderer);
    window.addEventListener('resize', () => {
      photo.layout();
      updatePhotoResolution(photo, stage.renderer);
    });
  }

  // Chizito central: raíz del árbol de piezas. El pivote es el objeto que rota.
  // Cada vez que se abre el juego, un chizito distinto (?seed=N lo fija; las capturas usan el 3).
  const rootSeed = Number(params.get('seed') ?? (params.has('capture') ? 3 : 1 + Math.floor(Math.random() * 1e5)));
  const pivot = new THREE.Group();
  pivot.name = 'chizito-root';
  pivot.position.copy(CONFIG.chizitoCenter);
  let chizitoModel = assets.create(CHIZITO.type, rootSeed, 'hero');
  pivot.add(chizitoModel);
  // Orientación inicial: parado y de frente a la cámara (F vuelve acá).
  pivot.quaternion.copy(CONFIG.creature.homeRotation);
  stage.scene.add(pivot);
  markHero(pivot);
  const contactShadow = new ContactShadow(stage.scene, CONFIG.chizitoCenter);
  stage.scene.add(contactShadow.decal);
  // Los recipientes de la mesa comparten UNA sombra suave, con la MISMA luz, oscuridad y penumbra que la del chizito
  // (antes cada una tenía las suyas y no parecían de la misma escena). Es estática: no se mueven.
  for (const bowl of backdrop.bowls.values()) markBowl(bowl);
  // Abarca la disposición de los recipientes (de z −0,03 a −0,31, x ±0,22).
  const bowlShadow = new ContactShadow(stage.scene, new THREE.Vector3(0, 0.02, -0.16), {
    layer: BOWL_LAYER,
    halfExtent: 0.27,
    size: 512,
    decal: { x: 0, z: -0.16, size: 0.62 },
    isStatic: true,
  });
  stage.scene.add(bowlShadow.decal);
  const construction = new Construction(CHIZITO.type, rootSeed, pivot);

  // Cámara casi fija con zoom (rueda): se acerca/aleja en línea recta hacia el chizito.
  const rig = new CameraRig(stage.camera, CONFIG.camera.target, CONFIG.camera.position, CONFIG.camera.minDistance, CONFIG.camera.maxDistance, CONFIG.camera.distance);
  photo?.layout();
  const input = new Input(canvas);
  input.onWheel((e) => {
    if (!e.ctrl) rig.zoom(e.dy);
  });
  const rotator = new TrackballRotator(pivot, stage.camera, CONFIG.creature.homeRotation);
  const overlay = new Overlay();
  const picker = new Picker(stage.camera, construction, pieces, backdrop.bowls);
  const interaction = new InteractionController({
    input,
    rotator,
    camera: stage.camera,
    scene: stage.scene,
    picker,
    construction,
    pieces,
    assets,
    overlay,
    center: CONFIG.chizitoCenter,
    // Al cargar una criatura con otro chizito raíz: se rehace sólo su malla (las piezas cuelgan del pivote).
    setRootSeed: (seed) => {
      chizitoModel.removeFromParent();
      chizitoModel.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      chizitoModel = assets.create(CHIZITO.type, seed, 'hero');
      markHero(chizitoModel);
      pivot.add(chizitoModel);
      guides.rebuild(chizitoModel);
    },
  });
  // Línea punteada de secciones (cabeza / brazos / piernas, izquierda / derecha) y cartel informativo de los ingredientes.
  const guides = new ZoneGuides(stage.scene, stage.camera, pivot);
  guides.rebuild(chizitoModel);
  const infoCard = new InfoCard();
  const persistence = new Persistence(interaction, pieces, overlay, CHIZITO.type);
  persistence.install();

  // Feedback del clavado: micro-sacudida del chizito, crack + crujido, migas que caen a la mesa.
  const audio = new AudioManager();
  const crumbs = new Crumbs(stage.scene);
  const shake = new Shake(pivot, CONFIG.chizitoCenter);
  let crumbBudget = 0;
  interaction.onReset = () => crumbs.clear();
  interaction.onEvent = (e, info) => {
    switch (e) {
      case 'pick':
        audio.play('pick');
        infoCard.show(false); // ya eligió un ingrediente: el cartel se va (I lo vuelve a abrir)
        break;
      case 'drop':
      case 'remove':
        audio.play('drop');
        break;
      case 'contact':
        if (!info) break;
        audio.play('crack', info.def.type === 'papita' ? 0.75 : 1);
        shake.kick(info.dir, info.def.type === 'papita' ? 0.07 : 0.1);
        shake.squash(info.def.type === 'papita' ? 0.012 : 0.018);
        crumbs.emit(info.point, info.normal, 2);
        if (info.parent) crumbs.stick(info.parent, info.localPoint, info.localNormal, 1 + Math.round(Math.random()));
        crumbBudget = 2; // "2 o 3 migas" por clavada: 2 al contacto y hasta 2 más mientras entra
        break;
      case 'inserting':
        if (!info) break;
        shake.tremble(0.7);
        if (Math.random() < info.dt * 16) audio.play('crunch', 0.7 + Math.random() * 0.3);
        if (crumbBudget > 0 && Math.random() < info.dt * 1.4) {
          crumbs.emit(info.point, info.normal, 1);
          crumbBudget--;
        }
        break;
      case 'break':
        audio.play('crack', 0.85);
        if (info) crumbs.emit(info.point, info.normal, 3);
        break;
      case 'out':
        audio.play('out');
        if (info) crumbs.emit(info.point, info.normal, 1);
        break;
    }
  };

  // Exponer para depuración y capturas automáticas.
  Object.assign(window as unknown as Record<string, unknown>, {
    __chizito: { stage, construction, pivot, rotator, envKind, THREE, contactShadow, bowlShadow, interaction, input, picker, assets, crumbs, audio, rig, persistence },
  });

  const timer = new THREE.Timer();
  let song: (() => SoundId | null) | null = null;
  void adventure.then((a) => (song = a.song)).catch(() => undefined);
  const frame = (dt: number) => {
    if (!window.__fight?.isOpen()) {
      const now = song ? song() : 'musica-cumple';
      audio.musicOn(now !== null, now ?? undefined);
    }
    rig.update(dt);
    if (rig.moved && photo) photo.layout();
    backdrop.party.update(dt);
    if (bulbs.group.parent!.visible) bulbs.update(dt);
    interaction.update(dt);
    shake.busy = interaction.busy;
    shake.update(dt);
    crumbs.update(dt);
    // Las secciones se ven con el cartel abierto o con una pieza en la mano (para saber dónde va a quedar: brazo, pierna o cabeza).
    guides.update(dt, interaction.enabled && (infoCard.open || interaction.holdingType !== null));
    stage.focusTarget.copy(rig.focus);
    if (!stage.dry) {
      contactShadow.update(stage.renderer);
      bowlShadow.update(stage.renderer);
    }
    stage.render(dt);
  };

  // ── Intro: plano general de la mesa con el título; un clic o una tecla viaja hasta el chizito. ──
  const INTRO_SHOT = { position: new THREE.Vector3(-0.08, 0.64, 1.22), target: new THREE.Vector3(0.03, 0.14, -0.55), focalLength: 26 };
  let title: Title | null = null;
  let started = false;
  const startIntro = () => {
    interaction.enabled = false;
    rig.startIntro(INTRO_SHOT);
    document.getElementById('help')?.classList.add('hidden');
    title = new Title(['CUMPLE', 'AÑITO']);
  };
  const startGame = () => {
    if (started) return;
    started = true;
    audio.play('pick');
    void title?.hide();
    const fly = (from?: IntroShot): void =>
      rig.flyIn(from ? 1.8 : 3.2, () => {
        interaction.enabled = true;
        // Al llegar, el chizito "salta" a escena y se muestra dónde está su frente.
        shake.intro(0.03);
        interaction.showFront();
        // El juego arranca por la AVENTURA: el tutorial (adventure/mount.ts) dice qué armar. Ingredientes: tecla I.
      }, from);
    // Primero la película (cocina, tío, café, fuego); si no cargó, directo a la mesa.
    void adventure.then((a) => a.prologue(fly)).catch(() => fly());
  };
  const wantsIntro = params.has('capture') ? params.has('intro') : !params.has('sinintro');

  if (params.has('capture')) {
    // Modo captura (Playwright con WebGL por software): se renderiza bajo demanda.
    if (wantsIntro) startIntro();
    Object.assign((window as unknown as { __chizito: object }).__chizito, {
      renderFrames: (n: number, dt = 1 / 60, draw = true) => {
        for (let i = 0; i < n; i++) {
          stage.dry = !draw || i < n - 1;
          frame(dt);
        }
        return draw ? canvas.toDataURL('image/png') : '';
      },
      startGame,
    });
    frame(1 / 60);
    document.body.dataset.ready = '1';
    return;
  }

  // Al abrir siempre se arranca con un chizito nuevo. La última criatura queda autoguardada en el
  // navegador y se recupera a pedido con ?recuperar (para guardarla de verdad: Ctrl+S).
  if (params.has('recuperar')) persistence.restoreAutosave();

  // Entrada: con intro, plano general + título hasta el primer clic o tecla (?sinintro la saltea);
  // sin intro, el chizito cae desde arriba con un rebote. El velo cremoso se disuelve.
  if (wantsIntro) {
    startIntro();
    const go = (e: Event) => {
      if (e instanceof KeyboardEvent && (e.ctrlKey || e.metaKey)) return;
      window.removeEventListener('pointerdown', go, true);
      window.removeEventListener('keydown', go, true);
      startGame();
    };
    window.addEventListener('pointerdown', go, true);
    window.addEventListener('keydown', go, true);
  } else {
    shake.intro(0.045);
  }
  // Shaders del constructor compilados en paralelo (KHR_parallel_shader_compile) mientras se ve el cargador,
  // así el primer cuadro no se traba. Tope de 4 s por si el driver nunca avisa.
  await Promise.race([
    stage.renderer.compileAsync(stage.scene, stage.camera).catch(() => undefined),
    new Promise((r) => window.setTimeout(r, 4000)),
  ]);
  document.body.classList.add('ready');
  // Sin placa de video nada puede andar fluido: se dice cómo prenderla (una vez por visita, se cierra con un clic).
  if (/swiftshader|llvmpipe|basic render|software/i.test(stage.gpu)) {
    const warn = document.body.appendChild(document.createElement('button'));
    warn.id = 'no-gpu';
    warn.innerHTML = '<b>VA A ANDAR LENTO</b>Chrome está sin la placa de video.<br>Configuración → Sistema → «Usar aceleración por hardware» → reiniciar Chrome.<em>ENTENDIDO</em>';
    warn.addEventListener('click', () => warn.remove());
  }
  // El cargador del arranque se desvanece con el velo; después se saca (sus animaciones no siguen corriendo).
  window.setTimeout(() => document.getElementById('boot')?.remove(), 1600);
  let frames = 0;
  const loop = (t: number) => {
    timer.update(t);
    frame(Math.min(timer.getDelta(), 1 / 12)); // por debajo de 12 fps recién va en cámara lenta (antes, de 20)
    if (++frames === 3) document.body.dataset.ready = '1';
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main().catch((err) => {
  console.error(err);
  document.body.dataset.error = String(err);
  bootMessage(
    /WebGL/i.test(String(err))
      ? 'Este navegador no puede dibujar en 3D (WebGL apagado). Abrilo en Chrome y activá «Usar aceleración por hardware» en Configuración → Sistema.'
      : `No arrancó: ${String(err)}`,
  );
});

// Si el arranque se cuelga, el cargador no se queda girando para siempre sin decir nada.
window.setTimeout(() => {
  if (!document.body.dataset.ready && !document.body.dataset.error)
    bootMessage('Está tardando mucho. Probá recargar, o abrilo en Chrome con la aceleración por hardware activada.');
}, 30000);

function bootMessage(text: string): void {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.querySelector('.chz')?.setAttribute('style', 'animation:none');
  boot.lastElementChild!.textContent = text;
  boot.style.cssText += ';max-width:560px;margin:auto;text-align:center;line-height:1.4;padding:0 24px';
}

// ── Pelea (botón PELEAR): siempre disponible, se carga aparte cuando el juego ya arrancó. ──
// ── Aventura "¡QUE NO TE COMAN!": cuando el juego ya arrancó. ──
const adventure = import('./creature/fight/install').then(async (fi) => {
  await fi.installFight();
  const { mountAdventure } = await import('./adventure/mount');
  const adv = mountAdventure(() => (window as unknown as { __chizito: import('./creature/fight/mount').Game }).__chizito);
  (window as unknown as { __adv: unknown }).__adv = adv;
  return adv;
});
// ── Herramientas de desarrollo (?dev): panel "ESTRUCTURA DETECTADA" y probador del intérprete. No son para el jugador. ──
if (new URLSearchParams(location.search).has('dev')) void import('./creature/install').then((m) => m.installCreature());
