//#region src/creature/fight/tuning.ts
/**
* Números de la pelea (juego, no física real). Todo lo que se calibra está acá; el motor (`engine.ts`) no tiene números sueltos.
* Unidades: metros, segundos, kg, radianes. La simulación corre a 60 pasos por segundo.
*/
const FIGHT = {
	dt: 1 / 60,
	hp: 100,
	roundsToWin: 2,
	roundSeconds: 90,
	/** Cuadros de "ROUND N · ¡A PELEAR!", de cámara lenta del KO y de cartel de fin de round. */
	introFrames: 110,
	koFrames: 100,
	endFrames: 130,
	arenaHalf: .15,
	/** rad: los luchadores se enfrentan con la cara hacia el rival, girados esto hacia la cámara (3/4 claro, como el arte clave: se ven las caras). */
	stanceYaw: .5,
	/** rad: cuánto puede girar una pierna para apoyar en la postura. */
	stanceMax: .9,
	/** rad: cuánto puede abrirse hacia afuera una pierna larga para apoyar a la altura de la corta. */
	stanceOut: 1.5,
	startGap: .15,
	massGrams: {
		chizito: 3.3,
		palito: .4,
		escarbadientes: .2,
		"escarbadientes:espadita": .6,
		"palito-selva": 1.1,
		papita: 1,
		nacho: 1.5,
		aceituna: 4,
		chupetin: .3,
		"chupetin-caramelo": 4.7,
		default: .5
	},
	/** Golpes que aguanta cada escudo antes de saltar (propuesta del chat de mecánicas). */
	shieldHits: {
		papita: 2,
		nacho: 6
	},
	/** m: una vara ATRAVIESA el chizito (queda fija: girarla lo rompería) si asoma al menos esto del otro lado. */
	throughMin: .004,
	/** m: lo que asoma menos que esto (p. ej. un palito clavado al 90 %) no es extremidad: no llega a nada, es solo peso. */
	minReach: .01,
	/** Gramos que carga cada pierna según su pieza: si la criatura pesa más que lo que cargan sus piernas, camina lento y no salta. */
	legCarryGrams: {
		palito: 4,
		escarbadientes: 2.5,
		"palito-selva": 6,
		default: 3
	},
	/**
	* Cada tipo de pierna: FUERZA (empuja el salto) y RAPIDEZ (la marcha y lo que tarda en agacharse para saltar). Palito de la
	* selva: lento pero fuerte; escarbadientes: rápido pero débil. Más piernas suman fuerza, pero el peso la reparte.
	*/
	legKind: {
		palito: {
			power: 1,
			quick: 1
		},
		escarbadientes: {
			power: .6,
			quick: 1.35
		},
		"palito-selva": {
			power: 1.6,
			quick: .7
		},
		zanahoria: {
			power: 1.25,
			quick: 1
		},
		default: {
			power: 1,
			quick: 1
		}
	},
	/** Las piernas se acomodan contra la inclinación del cuerpo (fracción): la criatura se para SOBRE ellas. */
	legPlant: .85,
	/** `yaw`: el brócoli se planta más de frente que la criatura (≈ 60°, como en el arte clave): su cara se tiene que leer. */
	broccoli: {
		bodyGrams: 6,
		carrotGrams: 1,
		carrotCarryGrams: 6,
		yaw: .62
	},
	/** m/s²: gravedad de juego (más flotante que la real, para que los saltos se lean). */
	gravity: 3.4,
	/** Noqueado: gravedad y caída del cuerpo × esto (se desploma al piso, no flota). */
	koFall: 3.5,
	/** m/s: caminar con piernas que cargan justo su peso. */
	walkSpeed: .1,
	massRef: .006,
	/** Velocidad ∝ (lo que cargan las piernas / masa)^esto, acotado. Sin piernas: (massRef / masa)^massSpeedExp. */
	carrySpeedExp: .8,
	massSpeedExp: .5,
	speedClamp: [.15, 1.3],
	/** Factor de velocidad según cantidad de piernas: 0 (se arrastra), 1 (salta en una pata), 2+ (camina). */
	legSpeed: [
		.38,
		.8,
		1
	],
	groundAccel: 1.6,
	airAccel: .5,
	/**
	* m/s: velocidad del salto (↑) = jumpSpeed · √(fuerza de las piernas / gramos / jumpRef), acotada. Solo con piernas, y si
	* cargan al menos `jumpMinCarry` de la masa. Antes de despegar se agacha `squat` cuadros (más con piernas lentas).
	*/
	jumpSpeed: .56,
	jumpRef: .4,
	jumpClamp: [.3, .85],
	jumpMinCarry: .6,
	/** m/s: lo mínimo que se despega cualquiera al querer saltar (demasiado pesado o sin piernas: un saltito de nada). */
	tryJump: .17,
	/** Cuánto frena al caminar cada chizito de peso de más (`heavyLoad`). */
	loadSlow: 1.1,
	squat: {
		base: 3,
		slow: 5
	},
	/** Saltito de una sola pierna al avanzar. */
	hopSpeed: .26,
	hopRest: 7,
	/** El cuerpo rebota apenas al caer. */
	landBounce: .12,
	/** m: si venía apoyado y se despega menos que esto (por inclinarse), vuelve a apoyar. */
	stickMax: .005,
	/** Rigidez del "querer estar derecho", relativa a peso × altura de referencia. */
	balanceK: 1.4,
	balanceZeta: .8,
	/** m: altura de referencia del centro de masa. */
	balanceH: .025,
	/** Cuánto inclina el contrapeso (centro de masa corrido del apoyo). */
	leanGain: .35,
	/** Cuánto vuelca cuando el centro de masa queda FUERA del apoyo. */
	tipGain: 3,
	/** m: cuánto cuenta como máximo el centro de masa fuera del apoyo. */
	tipMax: .004,
	/** Cuánto empuja al cuerpo el giro de una extremidad (reacción). */
	reactGain: .7,
	maxTilt: .85,
	/** m: lo que está hasta esta altura sobre lo más bajo cuenta como apoyo. */
	supportBand: .004,
	/** rad/s: frecuencia natural de cada fase y amortiguación. */
	joint: {
		rest: {
			wn: 26,
			zeta: .42
		},
		windup: {
			wn: 34,
			zeta: .75
		},
		strike: {
			wn: 30,
			zeta: .3
		},
		recover: {
			wn: 22,
			zeta: .38
		},
		guard: {
			wn: 34,
			zeta: .6
		},
		limp: {
			wn: 20,
			zeta: .35
		}
	},
	/** Torque máximo = tau0 · (I / I0)^tauExp: una extremidad pesada tiene más "músculo", pero no tanto como su inercia. */
	tau0: 9e-5,
	I0: 33e-8,
	tauExp: .55,
	/** El golpe usa más torque que el resto. */
	strikeBoost: 1.6,
	/** Frenar puede usar este múltiplo del torque. */
	brakeBoost: 3,
	/** rad: cuánto pasa de largo el golpe más allá de apuntar al rival. */
	overshoot: .38,
	windup: .55,
	windupHeavy: .8,
	/** rad: arco total (carga + golpe) de una piña, igual para el brazo de adelante y el de atrás; tope de la carga hacia atrás. */
	sweep: 2.9,
	sweepHeavy: 3.1,
	windupCap: 1.6,
	/** Cuadros: mínimo y máximo de la carga, máximo del golpe y de la recuperación. */
	windMin: 7,
	/** El golpe no avanza más de arco / esto por cuadro: dura al menos estos cuadros (se ve). */
	strikeMinFrames: 6,
	windMax: 16,
	strikeMax: 22,
	recoverMax: 34,
	/** Cuadros entre dos golpes seguidos (y nunca dos a la vez). */
	strikeGap: 16,
	/** Golpes sin pausa (cada uno arranca antes de `window` cuadros del anterior): daño × (1 − step · seguidos), piso `min`.
	*  El chupetín y la aceituna tardan más en dar cada golpe: su ventana es `slow` veces más larga. */
	repeat: {
		window: 75,
		slow: 1.35,
		step: .25,
		min: .35
	},
	/** T3. Mantener el botón del cuadrante: soltar antes de `quick` = RÁPIDO (daño × quickMul, carga × quickArc); mantener =
	*  CARGADO (1 → fullMul hasta `max` cuadros; la carga completa rompe la guardia). */
	hold: {
		quick: 12,
		max: 30,
		quickMul: .85,
		quickArc: .6,
		fullMul: 1.6
	},
	/** ↓ + brazo = GANCHO: levanta al rival; en el aire, hasta 3 golpes con este daño. */
	upper: {
		lift: .55,
		juggle: [
			1,
			.8,
			.6
		]
	},
	/** ↓ + pierna = BARRIDA: derriba estos cuadros; al levantarse queda invulnerable `getUpInv`. */
	sweepDown: 40,
	/** Huevo: vida bajo la cual se raja (fase 2: recibe × phase2Mul y ataca 20 % más rápido); rebote con golpe cargado. */
	phase2: 40,
	phase2Mul: 1.04,
	bounce: {
		kb: 1.8,
		up: .35
	},
	/** Quinoa (T8): golpe con poder < burstPower se hunde (daño × absorb, el brazo trabado `stuck` cuadros); lo cargado revienta y
	*  deja un montoncito (n = daño) que vuelve a la quinoa si lo pisa (pickR) o a los `life` cuadros (+ back de vida por grano).
	*  Un golpe a menos de sweepH del piso y sweepR del montón lo desparrama. */
	grains: {
		burstPower: 1.05,
		absorb: .75,
		stuck: 4,
		life: 480,
		pickR: .02,
		spill: .034,
		back: .08,
		sweepH: .022,
		sweepR: .014
	},
	getUpInv: 10,
	/** Doble toque de flecha (dentro de `taps` cuadros) = PASITO de `dist` en `frames`; hacia atrás, invulnerable `backInv`.. Gancho y barrida se tiran hacia adelante `moveFrames`. */
	dash: {
		taps: 12,
		frames: 10,
		dist: .03,
		backInv: 6,
		moveFrames: 15
	},
	/** ATAJADA: guardia apretada hasta `window` cuadros antes del impacto → sin daño, el otro abierto `open`, + `meter` de poder. */
	parry: {
		window: 6,
		open: 24,
		meter: 25
	},
	/** GUARDIA ROTA: `blocks` bloqueos en `window` cuadros → `frames` sin poder cubrirse. */
	guardBreak: {
		blocks: 4,
		window: 180,
		frames: 40
	},
	/** Cuadros sin poder seguir después de pegarle a una guardia. */
	blockedLock: 16,
	/** Cuadros sin poder golpear después de acertar. */
	hitLock: 9,
	/**
	* Errar: lo que se movió sigue de largo. Cuadros sin poder golpear ni cubrirse = base + k · (masa de la extremidad / masa del
	* chizito); el giro que traía pasa al cuerpo (`transfer`) y lo arrastra hacia adelante (`lurch`); si se inclina más que
	* `stumbleTilt`, trastabilla. Una aceituna puede pesar más que el chizito.
	*/
	whiff: {
		base: 10,
		k: 16,
		max: 48,
		transfer: .9,
		lurch: .3,
		lurchBase: .05,
		slack: 12
	},
	stumbleTilt: .45,
	stumbleFrames: 26,
	/** rad/s: hasta que el cuerpo no se bambolea menos que esto, no vuelve a golpear después de pifiar. */
	stableW: .8,
	/** Carga del golpe: cuadros = k · (masa extremidad / masa chizito − free). Temblor mientras carga (rad). */
	charge: {
		k: 11,
		free: .3,
		tremble: .05
	},
	/**
	* Golpe de cuerpo entero con una pieza fija (chupetín): se inclina atrás (`back`), y de golpe adelante (`fwd`) con más rigidez
	* (`stiff`); pega mientras gira más rápido que `activeW`. Es lento y el que más pega (`pieceDmg.chupetin`). Pifiar cuesta `whiffMul` veces más y da la vuelta entera (`whirl`).
	*/
	swing: {
		back: .5,
		fwd: .75,
		stiff: 6,
		backStiff: 3.2,
		activeW: 1.6,
		windFrames: 12,
		maxCharge: 16,
		loadCharge: .25,
		strikeFrames: 26,
		chargeMul: 2,
		turnSpeed: 9,
		massShare: .85,
		whiffMul: 1.1,
		lunge: .22,
		gesture: {
			back: .45,
			fwd: .55,
			frames: 6
		},
		poiseHits: 0
	},
	/** Escudo de frente: si está a menos de `shieldFront` del frente no se mueve; a más de `shieldBack`, se da vuelta. */
	shieldFront: .35,
	shieldBack: 2.2,
	/** Daño al rival que quedó ABIERTO después de su propio ataque: el momento de pegar. */
	open: 1.5,
	/** Cuadros que se recuerda un botón apretado antes de poder golpear. */
	buffer: 9,
	/** m/s de envión del cuerpo al SOLTAR el golpe (no al cargarlo: mientras carga, el peso va atrás). */
	lunge: .12,
	/** Inclinación (rad) del cuerpo: el peso va atrás al cargar y adelante al soltar (piña); al revés para patear. */
	bodyWind: .1,
	bodyThrow: .16,
	/** Al pifiar el brazo sigue de largo: rad de más (+ k · masa extremidad / masa chizito) durante `frames`. */
	follow: {
		angle: .55,
		k: .35,
		frames: 14
	},
	/** Al acertar, el que pega frena contra el otro: m/s hacia atrás por (masa efectiva / su masa). */
	impactBack: .5,
	/**
	* Giro del torso (rad) al pegar con el cuerpo entero: el hombro que pega va atrás al cargar y adelante al soltar (piña); la
	* cadera gira menos en una patada. `rate` = qué tan rápido sigue al objetivo (1/s).
	*/
	twist: {
		arm: -.2,
		armWind: .45,
		armFwd: .25,
		armBack: 1.5,
		kick: .15,
		swing: .95,
		swingOver: .45,
		swingMax: 2.7,
		wind: .6,
		rate: {
			strike: 16,
			windup: 9,
			rest: 6
		},
		min: -.9,
		max: 2.2
	},
	/** Pies bajo el centro de masa: cuánto corrigen las piernas apoyadas (normal / mientras otra patea) y hasta cuánto (rad). */
	support: {
		rest: .25,
		kick: .9,
		max: .45
	},
	/** Ángulo de la marcha (rad) y de las piernas al agacharse. */
	gait: .42,
	/** rad: cuánto se levanta (hacia afuera) la pierna que da el paso; la otra queda pisando. */
	gaitLift: .65,
	crouch: .62,
	/** Las piernas abren el paso cada `stride` metros recorridos (por metro de pierna). */
	strideK: 2.2,
	/**
	* Daño base de cada pieza (pedido del usuario, de más a menos): chupetín > aceituna > palito de la selva > palito > espadita >
	* escarbadientes. Cada extremidad pega con su pieza más fuerte (un palito con una aceituna en la punta pega como aceituna). Las piernas pegan
	* `legMul` más (más fuerza). El daño se escala por el RECORRIDO del golpe al tocar (`dmgTravel`): apoyar el brazo no
	* es pegar. Rivales: su extremidad.
	*/
	pieceDmg: {
		chupetin: 10.8,
		aceituna: 10.2,
		"palito-selva": 7.6,
		palito: 6.2,
		"escarbadientes:espadita": 5,
		escarbadientes: 4,
		papita: 4,
		nacho: 4.4,
		zanahoria: 6.2,
		huevo: 5.6,
		quinoa: 7.6,
		default: 5
	},
	legMul: 1.15,
	/** Daño × recorrido del golpe al tocar (rad recorridos desde la carga / `dmgArc`; lo fijo: giro del torso / `dmgTwist`), entre estos topes. */
	dmgTravel: [.9, 1],
	dmgArc: 1.4,
	dmgTwist: .45,
	/** m/s: por debajo de esto el contacto no lastima (apoyar no es pegar). */
	minHitSpeed: .14,
	hitPad: .0015,
	/** m entre los cuerpos (los muñones cortos no alcanzan a tocar). */
	bodyGap: .004,
	/** Guardia: la cubren los BRAZOS (si el golpe toca un brazo levantado). Fracción de daño que pasa, cuadros de bloqueo. */
	chip: .15,
	blockstun: 10,
	guardReady: .55,
	/** Escudo: fracción del daño que pasa al cuerpo. */
	shieldPass: .3,
	/** Aturdimiento: cuadros = base + k · daño. Los pesados además llenan el mareo. */
	hitstun: {
		base: 9,
		k: .9
	},
	dizzyMax: 38,
	dizzyFrames: 90,
	dizzyDecay: .06,
	/** Sangrado del corte: vida por segundo, cuadros que dura, y cuántos a la vez. */
	bleed: {
		dps: 1.1,
		frames: 150,
		max: 2,
		minWorn: .7
	},
	/** Empujón: m/s por (kg·m/s del golpe / kg del rival), acotado. */
	knockback: 2.4,
	kbClamp: [.1, .62],
	kbUp: .28,
	/** Giro que da un golpe al cuerpo del rival (arriba del centro de masa lo echa para atrás). */
	hitTilt: 70,
	/** La extremidad que pega rebota. */
	recoil: .35,
	/** Cuadros de congelamiento al impacto (da peso al golpe). */
	hitstop: {
		base: 4,
		k: .4,
		max: 15
	},
	/** Un combo cuenta si el golpe llega antes de esta cantidad de cuadros del anterior. */
	comboWindow: 50,
	/**
	* Combinaciones (encadenar después de ACERTAR, dentro de `window` cuadros; la siguiente sale sin carga y sin esperar el
	* castigo): UNO-DOS (piña + piña con otro brazo, 2+ brazos), RÁFAGA (tercera piña, 3+ brazos), PIÑA Y PATADA (piña + patada,
	* 2+ piernas para quedar parado en una), CONTRA (piña justo después de bloquear con la guardia). `mul` = daño.
	*/
	/**
	* Chupetín que pifia: el peso lo arrastra y la criatura da una VUELTA ENTERA (360°) sobre sí misma, desestabilizada: `frames`
	* cuadros girando y `stun` cuadros sin poder hacer nada (queda expuesta).
	*/
	whirl: {
		after: 0,
		wobble: 0,
		minSpeed: 9,
		end: .6
	},
	/**
	* PODER: barra que se llena pegando (daño × `onHit`), recibiendo (× `onHurt`) y de a poco sola. Llena, se suelta el poder del
	* luchador (ver `POWERS`).
	*/
	power: {
		max: 100,
		onHit: 1.5,
		onHurt: 1,
		blockedMul: .4,
		passive: .3
	},
	/** T4. Tres usos de la barra: REMATE (E justo después de acertar: cancela la vuelta y suelta el poder corto), ESCAPE (E mientras
	*  te pegan: estallido que separa), SÚPER (E con la barra llena). `short`: carga × wind, daño × dmg del poder corto. */
	powerUse: { half: 50 },
	chain: {
		window: 26,
		counterWindow: 22,
		mul: { CONTRA: 1.35 },
		/** Cada golpe de la cadena pega 10 % menos que el anterior (100 / 90 / 80 / 70), con piso. */
		scale: .1,
		floor: .5
	}
};
/**
* Poderes (lógica de cada comida). Cuadros de carga (`wind`, se ve venir: se puede esquivar o cubrir) y de acción (`go`).
*  queso    TU CHIZITO: NUBE DE QUESO, sopla el polvito naranja de su cáscara: marea al rival si está cerca.
*  Cada rival tiene DOS (media barra / llena): EL BROCOLOCO arbolitos (tira ramitos de la copa) / RAÍCES (brotan de la tabla bajo el rival: se salta o se sale);
*  HUEVO rodada / cáscaras (se descascara y las tira en abanico); QUINOA rearme / avalancha (ola de granos por la tabla: se salta).
*  rodada   HUEVO REDURO: HUEVO REVUELTO, se hace bola y rueda contra el rival (los huevos ruedan): se salta o se bloquea.
*/
const POWERS = {
	queso: {
		name: "NUBE DE QUESO",
		wind: 14,
		go: 26,
		reach: .075,
		ahead: .03,
		dmg: 4,
		dizzy: 80,
		guardDizzy: 0
	},
	arbolitos: {
		name: "¡LLUVIA DE ARBOLITOS!",
		wind: 20,
		go: 14,
		n: 10,
		speed: .55,
		spread: .45,
		dmg: 1.5,
		r: .0075,
		life: 200,
		rain: .05,
		fall: .07,
		sway: .02
	},
	raices: {
		name: "¡TE PLANTÓ!",
		wind: 24,
		go: 30,
		delay: 40,
		show: 60,
		r: .018,
		dmg: 6,
		stun: 12,
		hold: 150
	},
	cascaras: {
		name: "¡CASCARITAS!",
		wind: 20,
		go: 16,
		n: 8,
		speed: .42,
		spread: .8,
		dmg: 1.5,
		r: .0075,
		life: 160,
		trapDmg: 2.5,
		trapStun: 10,
		trapR: .005,
		trapLife: 720,
		maxTraps: 8
	},
	avalancha: {
		name: "¡TSUNAMI DE QUINOA!",
		wind: 30,
		go: 40,
		speed: .26,
		dmg: 18,
		r: .022,
		h: .05,
		jumpH: .012,
		life: 150,
		stun: 46,
		kb: .32
	},
	rodada: {
		name: "¡HUEVO REVUELTO!",
		wind: 22,
		go: 48,
		speed: .4,
		spin: 38,
		dmg: 13,
		kb: .5,
		stun: 34
	},
	rearme: {
		name: "¡REAGRUPARSE!",
		wind: 14,
		go: 140,
		heal: 8,
		pileMul: 2
	},
	nube: {
		name: "¡NUBE DE QUESO!",
		wind: 16,
		go: 20,
		life: 150,
		r: .055,
		dps: 2,
		blind: .7,
		dmg: 3,
		dizzy: 60
	},
	trompo: {
		name: "¡CALESITA DEL DOLOR!",
		wind: 18,
		go: 42,
		reach: .07,
		dmg: 7,
		hits: [
			8,
			20,
			32
		],
		kb: .18,
		stun: 14
	},
	carozo: {
		name: "¡CAROZAZO!",
		wind: 18,
		go: 10,
		speed: .55,
		dmg: 9,
		r: .004,
		life: 70,
		dizzy: 50
	},
	acupuntura: {
		name: "¡ACUPUNTURA!",
		wind: 12,
		go: 34,
		reach: .06,
		dmg: 2.6,
		hits: [
			4,
			10,
			16,
			22,
			28
		],
		stun: 8
	},
	muralla: {
		name: "¡MURALLA!",
		wind: 10,
		go: 8,
		frames: 180
	},
	olor: {
		name: "¡OLOR A PATA!",
		wind: 16,
		go: 22,
		life: 240,
		r: .075,
		dps: 0,
		blind: .55,
		dmg: 0,
		dizzy: 130
	}
};
/** Jalea del huevo: los golpes seguidos (dentro de `window` cuadros) rebotan en la gelatina y pegan menos. */
const JELLY = {
	window: 36,
	step: .22,
	min: .45
};
/** Rival: cuán bien juega el brócoli en cada nivel. */
const AI_LEVELS = [
	{
		reaction: 26,
		guard: .15,
		aggression: .035,
		jump: .002,
		retreat: .2,
		chain: 0,
		think: 13,
		cut: .07
	},
	{
		reaction: 20,
		guard: .22,
		aggression: .05,
		jump: .004,
		retreat: .3,
		chain: .06,
		think: 15,
		cut: .1
	},
	{
		reaction: 16,
		guard: .3,
		aggression: .065,
		jump: .006,
		retreat: .35,
		chain: .09,
		think: 13,
		cut: .14
	}
];
//#endregion
//#region src/creature/fight/moves.ts
/** Clave de reposo: todas las extremidades vuelven a su postura. */
const MOVE_REST = {};
const REST = MOVE_REST;
const MOVES = {
	zanahoriazo: {
		id: "zanahoriazo",
		hits: [{
			from: 10,
			to: 14,
			with: ["armF"]
		}],
		total: 30,
		dmg: 6,
		kb: .28,
		stun: 12,
		guard: "block",
		reach: .055,
		tell: "zumbido",
		w: [
			3,
			2,
			0
		],
		keys: [
			{
				t: 0,
				limbs: REST
			},
			{
				t: 8,
				limbs: { armF: [
					-.6,
					.35,
					.6
				] }
			},
			{
				t: 12,
				limbs: { armF: [
					1,
					.12,
					0
				] },
				vx: .12
			},
			{
				t: 18,
				limbs: { armF: [
					1,
					.12,
					0
				] }
			},
			{
				t: 30,
				limbs: REST
			}
		]
	},
	doble: {
		id: "doble",
		hits: [{
			from: 12,
			to: 15,
			with: ["armF"]
		}, {
			from: 26,
			to: 29,
			with: ["armB"]
		}],
		total: 44,
		dmg: 5,
		kb: .2,
		stun: 12,
		guard: "block",
		reach: .055,
		tell: "zumbido",
		w: [
			2,
			2,
			0
		],
		keys: [
			{
				t: 0,
				limbs: REST
			},
			{
				t: 10,
				limbs: {
					armF: [
						-.6,
						.35,
						.6
					],
					armB: [
						.2,
						.5,
						.6
					]
				}
			},
			{
				t: 14,
				limbs: {
					armF: [
						1,
						.12,
						0
					],
					armB: [
						-.5,
						.35,
						.6
					]
				},
				vx: .1
			},
			{
				t: 24,
				limbs: {
					armF: [
						.2,
						.5,
						.6
					],
					armB: [
						-.6,
						.35,
						.6
					]
				}
			},
			{
				t: 28,
				limbs: {
					armF: [
						.2,
						.5,
						.6
					],
					armB: [
						1,
						.12,
						0
					]
				},
				vx: .1
			},
			{
				t: 44,
				limbs: REST
			}
		]
	},
	cabezazo: {
		id: "cabezazo",
		hits: [{
			from: 32,
			to: 40,
			with: ["body"]
		}],
		total: 64,
		dmg: 10,
		kb: .45,
		stun: 22,
		guard: "break",
		reach: .07,
		tell: "rugido",
		w: [
			1,
			2,
			1
		],
		keys: [
			{
				t: 0,
				limbs: REST
			},
			{
				t: 6,
				limbs: {
					armL: [
						-.7,
						-.4,
						.7
					],
					armR: [
						-.7,
						-.4,
						.7
					]
				},
				wt: -3
			},
			{
				t: 14,
				wt: 1.5
			},
			{
				t: 20,
				wt: -1.5
			},
			{
				t: 26,
				wt: 1.5
			},
			{
				t: 31,
				limbs: {
					armL: [
						-.9,
						-.2,
						.4
					],
					armR: [
						-.9,
						-.2,
						.4
					]
				},
				vx: .42,
				wt: 9
			},
			{
				t: 40,
				limbs: {
					armL: [
						-.9,
						-.2,
						.4
					],
					armR: [
						-.9,
						-.2,
						.4
					]
				}
			},
			{
				t: 64,
				limbs: REST
			}
		]
	},
	pisoton: {
		id: "pisoton",
		hits: [{
			from: 22,
			to: 34,
			with: ["legL", "legR"]
		}],
		total: 52,
		dmg: 6.5,
		kb: .3,
		stun: 16,
		guard: "break",
		reach: .08,
		tell: "risa",
		w: [
			0,
			1,
			1
		],
		keys: [
			{
				t: 0,
				limbs: REST
			},
			{
				t: 8,
				limbs: {
					legL: [
						.3,
						-1,
						.3
					],
					legR: [
						.3,
						-1,
						.3
					],
					armL: [
						0,
						1,
						.5
					],
					armR: [
						0,
						1,
						.5
					]
				}
			},
			{
				t: 10,
				vy: .5,
				vx: .32
			},
			{
				t: 20,
				limbs: {
					legL: [
						.5,
						-.6,
						.5
					],
					legR: [
						.5,
						-.6,
						.5
					],
					armL: [
						0,
						1,
						.6
					],
					armR: [
						0,
						1,
						.6
					]
				}
			},
			{
				t: 30,
				limbs: {
					legL: [
						.4,
						-1,
						.2
					],
					legR: [
						.4,
						-1,
						.2
					]
				}
			},
			{
				t: 52,
				limbs: REST
			}
		]
	}
};
MOVES.pinchazo = {
	id: "pinchazo",
	hits: [{
		from: 16,
		to: 21,
		with: ["armF"]
	}],
	total: 40,
	dmg: 6.8,
	kb: .3,
	stun: 13,
	guard: "block",
	reach: .085,
	tell: "zumbido",
	w: [
		1,
		3,
		2
	],
	keys: [
		{
			t: 0,
			limbs: REST
		},
		{
			t: 14,
			limbs: { armF: [
				-.5,
				.2,
				.85
			] }
		},
		{
			t: 18,
			limbs: { armF: [
				1,
				.05,
				0
			] },
			vx: .08
		},
		{
			t: 24,
			limbs: { armF: [
				1,
				.05,
				0
			] }
		},
		{
			t: 40,
			limbs: REST
		}
	]
};
MOVES.latigo = {
	id: "latigo",
	hits: [{
		from: 20,
		to: 27,
		with: ["armF", "armB"]
	}],
	total: 48,
	dmg: 5.8,
	kb: .22,
	stun: 12,
	guard: "low",
	reach: .08,
	tell: "risa",
	w: [
		1,
		2,
		1
	],
	down: 36,
	keys: [
		{
			t: 0,
			limbs: REST
		},
		{
			t: 18,
			limbs: {
				armF: [
					-.6,
					-.7,
					.4
				],
				armB: [
					-.4,
					-.8,
					.5
				]
			}
		},
		{
			t: 23,
			limbs: {
				armF: [
					.9,
					-.55,
					0
				],
				armB: [
					.8,
					-.6,
					.2
				]
			},
			vx: .15
		},
		{
			t: 30,
			limbs: {
				armF: [
					.9,
					-.5,
					-.2
				],
				armB: [
					.8,
					-.5,
					0
				]
			}
		},
		{
			t: 48,
			limbs: REST
		}
	]
};
MOVES.canon = {
	id: "canon",
	hits: [{
		from: 22,
		to: 30,
		with: ["armF"]
	}],
	total: 62,
	dmg: 7,
	kb: .55,
	stun: 20,
	guard: "block",
	reach: .11,
	tell: "zumbido",
	w: [
		1,
		3,
		3
	],
	keys: [
		{
			t: 0,
			limbs: REST
		},
		{
			t: 18,
			limbs: { armF: [
				-.8,
				.55,
				.5
			] },
			stretch: { armF: .7 },
			vx: -.06
		},
		{
			t: 24,
			limbs: { armF: [
				1,
				.1,
				0
			] },
			stretch: { armF: 2.1 },
			vx: .2
		},
		{
			t: 32,
			limbs: { armF: [
				1,
				.1,
				0
			] },
			stretch: { armF: 2.1 }
		},
		{
			t: 44,
			limbs: { armF: [
				.8,
				.1,
				.2
			] },
			stretch: { armF: 1 }
		},
		{
			t: 62,
			limbs: REST
		}
	]
};
MOVES.mazazo = {
	id: "mazazo",
	hits: [{
		from: 36,
		to: 41,
		with: ["armF", "armB"]
	}, {
		from: 52,
		to: 57,
		with: ["armF", "armB"]
	}],
	total: 76,
	dmg: 6,
	kb: .4,
	stun: 20,
	guard: "break",
	reach: .08,
	tell: "rugido",
	w: [
		3,
		2,
		0
	],
	keys: [
		{
			t: 0,
			limbs: REST
		},
		{
			t: 30,
			limbs: {
				armF: [
					.1,
					1,
					.3
				],
				armB: [
					.1,
					1,
					.3
				]
			},
			stretch: {
				armF: 1.3,
				armB: 1.3
			}
		},
		{
			t: 38,
			limbs: {
				armF: [
					.9,
					-.3,
					.1
				],
				armB: [
					.9,
					-.3,
					.1
				]
			},
			stretch: {
				armF: 1.1,
				armB: 1.1
			},
			vx: .15
		},
		{
			t: 46,
			limbs: {
				armF: [
					.1,
					1,
					.3
				],
				armB: [
					.1,
					1,
					.3
				]
			},
			stretch: {
				armF: 1.3,
				armB: 1.3
			}
		},
		{
			t: 54,
			limbs: {
				armF: [
					.9,
					-.3,
					.1
				],
				armB: [
					.9,
					-.3,
					.1
				]
			},
			stretch: {
				armF: 1.1,
				armB: 1.1
			},
			vx: .1
		},
		{
			t: 76,
			limbs: REST
		}
	]
};
MOVES.barrido = {
	id: "barrido",
	hits: [{
		from: 22,
		to: 28,
		with: ["armF"]
	}],
	total: 58,
	dmg: 6,
	kb: .3,
	stun: 14,
	guard: "low",
	reach: .12,
	tell: "risa",
	w: [
		1,
		3,
		2
	],
	down: 30,
	keys: [
		{
			t: 0,
			limbs: REST
		},
		{
			t: 16,
			limbs: { armF: [
				-.5,
				-.6,
				.9
			] },
			stretch: { armF: .9 }
		},
		{
			t: 24,
			limbs: { armF: [
				1,
				-.55,
				0
			] },
			stretch: { armF: 1.9 }
		},
		{
			t: 30,
			limbs: { armF: [
				1,
				-.5,
				-.2
			] },
			stretch: { armF: 1.9 }
		},
		{
			t: 42,
			stretch: { armF: 1 }
		},
		{
			t: 58,
			limbs: REST
		}
	]
};
MOVES.derrumbe = {
	id: "derrumbe",
	hits: [{
		from: 34,
		to: 40,
		with: [
			"body",
			"armF",
			"armB"
		]
	}],
	total: 66,
	dmg: 6,
	kb: .45,
	stun: 18,
	guard: "block",
	reach: .11,
	tell: "risa",
	w: [
		1,
		2,
		2
	],
	keys: [
		{
			t: 0,
			limbs: REST
		},
		{
			t: 2,
			inv: 30,
			limbs: {
				armF: [
					.3,
					-1,
					.6
				],
				armB: [
					.3,
					-1,
					.6
				]
			},
			stretch: {
				armF: .6,
				armB: .6
			}
		},
		{
			t: 6,
			vx: .2
		},
		{
			t: 14,
			vx: .2
		},
		{
			t: 22,
			vx: .2
		},
		{
			t: 34,
			limbs: {
				armF: [
					.5,
					1,
					.2
				],
				armB: [
					.3,
					1,
					.4
				]
			},
			stretch: {
				armF: 1.6,
				armB: 1.6
			},
			vy: .45,
			vx: .15
		},
		{
			t: 46,
			stretch: {
				armF: 1,
				armB: 1
			}
		},
		{
			t: 66,
			limbs: REST
		}
	]
};
/**
* SU TURNO Y EL TUYO (Franco: "son muy rápidos y muy precisos… no requiere habilidad"): todo ataque AVISA el tiempo que tarda una persona en
* verlo y reaccionar (el brazo se queda atrás, cargado) y después de pegar o pifiar el rival queda ABIERTO lo que se tarda en contestarle
* (`FIGHT.open`). Lo que se alarga es el aviso y la vuelta: el golpe en sí sale igual de rápido.
*/
const TELL = {
	zanahoriazo: 27,
	doble: 27,
	pinchazo: 29,
	latigo: 31,
	canon: 26,
	barrido: 27
};
const OPEN = 46;
for (const mv of Object.values(MOVES)) {
	const [first, last] = [mv.hits[0].from, mv.hits[mv.hits.length - 1].to];
	const back = Math.max(...mv.keys.map((k) => k.t).filter((t) => t < first));
	const wait = Math.max(0, (TELL[mv.id] ?? 0) - first);
	const rest = Math.max(1, OPEN / (mv.total - last));
	const at = (t) => Math.round(t <= back ? t * (1 + wait / back) : t <= last ? t + wait : last + wait + (t - last) * rest);
	for (const h of mv.hits) [h.from, h.to] = [at(h.from), at(h.to)];
	for (const k of mv.keys) k.t = at(k.t);
	mv.total = at(mv.total);
}
/** Ataques de cada rival (por nombre del modelo). */
const RIVAL_MOVES = {
	"EL BROCOLOCO": [
		"zanahoriazo",
		"doble",
		"cabezazo",
		"pisoton"
	],
	"EL HUEVO REDURO": ["pinchazo", "latigo"],
	"EL MONSTRUO DE QUINOA": [
		"canon",
		"mazazo",
		"barrido",
		"derrumbe"
	]
};
//#endregion
//#region src/creature/fight/ai.ts
const newAi = (seed = 1, level = 1) => ({
	seed,
	level: Math.max(1, Math.min(AI_LEVELS.length, level)),
	react: 0,
	doing: "none",
	quad: null,
	think: 0,
	stepDir: 1,
	left: 0,
	seenStrike: false,
	wasAttack: false
});
/** Azar chico y determinista (mulberry32). */
function rnd(m) {
	m.seed = m.seed + 1831565813 | 0;
	let t = Math.imul(m.seed ^ m.seed >>> 15, 1 | m.seed);
	t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
	return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
/** Cuadros que le faltan al golpe más lento que está cargando (0 = no carga nada). */
function windLeft(foe) {
	return foe.limbs.reduce((mx, q, k) => q.phase === "windup" ? Math.max(mx, (foe.model.limbs[k].rigid ? FIGHT.swing.windFrames : FIGHT.windMin) + q.charge - q.t) : mx, 0);
}
/**
* Entrada del luchador `who` manejado por la máquina: se acerca hasta su alcance, pega con cadencia según el nivel, a veces se
* guarda al ver venir un golpe (con tiempo de reacción), patea si el otro se agacha y se aleja un poco después de pegar.
*/
function aiInput(s, mem, who = 1) {
	const L = AI_LEVELS[mem.level - 1];
	const me = s.f[who];
	const foe = s.f[1 - who];
	if (s.phase !== "fight" || me.ko) return { x: 0 };
	const dx = foe.x - me.x;
	const dir = dx >= 0 ? 1 : -1;
	const near = Math.abs(dx);
	const reach = Math.max(.02, ...me.model.limbs.filter((l) => l.role === "arm").map((l) => l.reach + Math.max(0, l.pivot[0] * .5))) + .012;
	const foeStriking = foe.limbs.some((q) => q.phase === "windup" || q.phase === "strike");
	const readable = foe.repeat >= 1;
	const dodge = !!me.model.moves?.length && windLeft(foe) > 12;
	if (dodge && mem.doing === "guard") mem.left = 0;
	if (foeStriking && !mem.seenStrike) {
		mem.seenStrike = true;
		mem.react = readable ? Math.max(3, Math.round(L.reaction * .45)) : L.reaction;
	}
	if (!foeStriking) mem.seenStrike = false;
	if (mem.react > 0) {
		mem.react--;
		const guardP = readable ? Math.min(.8, Math.max(L.guard, .45 + .15 * foe.repeat)) : L.guard;
		if (mem.react === 0 && !dodge && foeStriking && near < reach * 1.8 && rnd(mem) < guardP) {
			mem.doing = "guard";
			mem.left = 18 + Math.floor(rnd(mem) * 14);
		}
	}
	if (readable && !dodge && mem.left <= 0 && me.stun <= 0 && near < reach * 1.8 && rnd(mem) < (mem.level === 1 ? .24 : .18 + .05 * mem.level)) {
		mem.doing = "guard";
		mem.left = 22 + Math.floor(rnd(mem) * 16);
	}
	if (mem.doing === "guard" && foe.lock > 4 && me.stun <= 0 && near < reach * 1.15 && rnd(mem) < .3 + .12 * mem.level) {
		if (me.model.moves?.length) {
			mem.doing = "none";
			mem.left = 0;
			return rivalDecide(s, mem, who, near, dir);
		}
		mem.doing = "none";
		mem.left = 0;
		return {
			x: 0,
			punch: true
		};
	}
	if (mem.left > 0) {
		mem.left--;
		if (mem.doing === "guard") return {
			x: 0,
			guard: true
		};
		if (mem.doing === "retreat") return { x: -dir };
		if (mem.doing === "crouch") return {
			x: 0,
			down: true
		};
		if (mem.doing === "step") return { x: mem.stepDir * dir };
		if (mem.doing === "charge") return me.stun > 0 ? {
			x: 0,
			quadHeld: null
		} : {
			x: 0,
			quadHeld: mem.left > 0 ? mem.quad : null
		};
		if (mem.doing === "dash") return { x: mem.left === 1 ? 0 : mem.stepDir * dir };
	}
	mem.doing = "none";
	const full = me.meter >= FIGHT.power.max;
	const k = full ? me.model.power : me.meter >= FIGHT.powerUse.half ? me.model.power2 : void 0;
	if (k && me.stun <= 0) {
		if ((k === "raices" ? foe.grounded && foe.stun <= 0 && near < .2 : k === "rodada" || k === "avalancha" ? near > .05 && near < .22 && foe.grounded : k === "rearme" ? me.hp < 70 && near > .08 : k === "arbolitos" || k === "cascaras" ? near > .06 : near < POWERS.queso.reach) && rnd(mem) < (full ? .02 + .02 * mem.level : .0015 + .004 * mem.level)) return {
			x: 0,
			power: true
		};
	}
	const attackPrev = mem.wasAttack;
	mem.wasAttack = false;
	if (me.stun > 0) {
		mem.think = Math.min(mem.think, L.reaction >> 2);
		return { x: 0 };
	}
	if (me.model.moves?.length) return rivalDecide(s, mem, who, near, dir);
	if (foe.lock > 4 && near < reach * 1.15 && rnd(mem) < .3 + .12 * mem.level) return {
		x: 0,
		punch: true
	};
	if (me.counter > 0 && me.block <= 0 && near < reach * 1.2 && rnd(mem) < .35 + .15 * mem.level) return {
		x: 0,
		punch: true
	};
	if (me.chain && rnd(mem) < L.chain) {
		const kick = me.legs.length >= 2 && rnd(mem) < .3;
		return {
			x: 0,
			punch: !kick,
			kick
		};
	}
	if (near > reach) return {
		x: dir,
		up: rnd(mem) < L.jump && near < reach * 3
	};
	if (!attackPrev && rnd(mem) < L.aggression) {
		mem.wasAttack = true;
		const arm = me.arms.find((k) => !me.model.limbs[k].rigid);
		if (mem.level >= 2 && arm !== void 0 && rnd(mem) < .25 + .1 * (mem.level - 2)) {
			mem.doing = "charge";
			mem.quad = `${me.model.limbs[arm].side}A`;
			mem.left = 14 + Math.floor(rnd(mem) * 17);
			return {
				x: 0,
				quad: mem.quad,
				quadHeld: mem.quad
			};
		}
		const kick = me.legs.length > 0 && (foe.crouch > .5 || rnd(mem) < .22);
		if (rnd(mem) < L.retreat) {
			mem.doing = "retreat";
			mem.left = 10 + Math.floor(rnd(mem) * 20);
		}
		return {
			x: 0,
			punch: !kick,
			kick
		};
	}
	const r = rnd(mem);
	if (mem.level >= 2 && r < .008) {
		mem.doing = "dash";
		mem.stepDir = near > reach * .8 ? 1 : -1;
		mem.left = 2;
		return { x: mem.stepDir * dir };
	}
	if (r < .025) {
		mem.doing = "step";
		mem.stepDir = rnd(mem) < .6 ? 1 : -1;
		mem.left = 12 + Math.floor(rnd(mem) * 10);
	}
	return { x: 0 };
}
/**
* Rivales con ataques propios: una máquina de estados que decide cada `think` cuadros (no una moneda por cuadro) entre atacar
* (pesos por distancia y por vida), acercarse, esperar o alejarse; y castiga apenas el otro queda trabado.
*/
function rivalDecide(s, mem, who, near, dir) {
	const L = AI_LEVELS[mem.level - 1];
	const me = s.f[who];
	const foe = s.f[1 - who];
	const ids = me.model.moves;
	const inReach = ids.filter((id) => MOVES[id].reach >= near && MOVES[id].hits.length > 0);
	const slow = windLeft(foe);
	const mashing = foe.repeat >= 1;
	if (slow > 0 && foe.swing && !mashing && near < .12 && rnd(mem) < L.cut * 2.5) {
		mem.doing = "retreat";
		mem.left = Math.min(slow + 8, 26);
		return { x: -dir };
	}
	if (slow > 0 && (!foe.swing || mashing) && inReach.length && rnd(mem) < L.cut) {
		const fast = inReach.reduce((a, b) => MOVES[a].hits[0].from <= MOVES[b].hits[0].from ? a : b);
		if (slow > MOVES[fast].hits[0].from + 2) return {
			x: 0,
			move: fast
		};
	}
	if (slow > 14 && !inReach.length && near < .1 && rnd(mem) < L.cut * 2) {
		mem.doing = "retreat";
		mem.left = Math.min(slow, 18);
		return { x: -dir };
	}
	if (foe.lock > 12 && !inReach.length && near < .12) return { x: dir };
	if (foe.limbs.some((q) => q.phase === "windup" || q.phase === "strike") && slow <= 12 && near < .085 && rnd(mem) < .06 + .04 * mem.level + (foe.repeat >= 1 ? .25 : 0)) {
		mem.doing = "guard";
		mem.left = 16 + Math.floor(rnd(mem) * 12);
		return {
			x: 0,
			guard: true
		};
	}
	if (foe.lock > 4 && inReach.length && rnd(mem) < .2 + .1 * mem.level + (foe.repeat >= 1 && mem.level >= 2 ? .3 : 0)) return {
		x: 0,
		move: inReach.reduce((a, b) => MOVES[a].hits[0].from <= MOVES[b].hits[0].from ? a : b)
	};
	if (mem.think > 0) {
		mem.think--;
		return { x: 0 };
	}
	mem.think = L.think + Math.floor(rnd(mem) * L.think);
	const angry = me.hp < 45 ? .15 : 0;
	const band = near < .06 ? 0 : near < .1 ? 1 : 2;
	if (rnd(mem) < .35 + .07 * mem.level + angry + (foe.repeat >= 1 ? .3 : 0)) {
		const pool = ids.filter((id) => MOVES[id].w[band] > 0 && MOVES[id].reach >= near * .85);
		if (pool.length) {
			let r = rnd(mem) * pool.reduce((a, id) => a + MOVES[id].w[band], 0);
			for (const id of pool) if ((r -= MOVES[id].w[band]) <= 0) return {
				x: 0,
				move: id
			};
		}
	}
	const best = Math.max(...ids.map((id) => MOVES[id].reach));
	mem.doing = "step";
	mem.stepDir = near > best * .8 ? 1 : near < .035 || rnd(mem) < .25 ? -1 : 1;
	mem.left = 8 + Math.floor(rnd(mem) * 12);
	if (rnd(mem) < .3) {
		mem.doing = "none";
		return { x: 0 };
	}
	return { x: mem.stepDir * dir };
}
//#endregion
//#region src/creature/fight/quat.ts
const QI = () => [
	0,
	0,
	0,
	1
];
function qAxis(axis, angle) {
	const s = Math.sin(angle / 2);
	return [
		axis[0] * s,
		axis[1] * s,
		axis[2] * s,
		Math.cos(angle / 2)
	];
}
function qMul(a, b) {
	return [
		a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
		a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
		a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
		a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
	];
}
const qConj = (q) => [
	-q[0],
	-q[1],
	-q[2],
	q[3]
];
function qNorm(q) {
	const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
	return [
		q[0] / l,
		q[1] / l,
		q[2] / l,
		q[3] / l
	];
}
function qRot(q, v) {
	const [x, y, z, w] = q;
	const tx = 2 * (y * v[2] - z * v[1]);
	const ty = 2 * (z * v[0] - x * v[2]);
	const tz = 2 * (x * v[1] - y * v[0]);
	return [
		v[0] + w * tx + (y * tz - z * ty),
		v[1] + w * ty + (z * tx - x * tz),
		v[2] + w * tz + (x * ty - y * tx)
	];
}
/** Rotación como vector (eje × ángulo, ángulo en [0, π]). */
function qToVec(q) {
	const r = q[3] < 0 ? [
		-q[0],
		-q[1],
		-q[2],
		-q[3]
	] : q;
	const s = Math.hypot(r[0], r[1], r[2]);
	if (s < 1e-9) return [
		0,
		0,
		0
	];
	const a = 2 * Math.atan2(s, r[3]);
	return [
		r[0] / s * a,
		r[1] / s * a,
		r[2] / s * a
	];
}
/** Integra una velocidad angular `w` (rad/s, mismo marco) durante `dt`: q' = exp(w·dt) · q. */
function qIntegrate(q, w, dt) {
	const a = Math.hypot(w[0], w[1], w[2]) * dt;
	if (a < 1e-12) return q;
	const k = 1 / (Math.hypot(w[0], w[1], w[2]) || 1);
	return qNorm(qMul(qAxis([
		w[0] * k,
		w[1] * k,
		w[2] * k
	], a), q));
}
/** Rotación más corta que lleva la dirección unitaria `a` a la `b`. */
function qFromTo(a, b) {
	const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
	if (d < -.999999) {
		const p = Math.abs(a[0]) < .9 ? [
			0,
			-a[2],
			a[1]
		] : [
			-a[2],
			0,
			a[0]
		];
		const l = Math.hypot(p[0], p[1], p[2]);
		return qAxis([
			p[0] / l,
			p[1] / l,
			p[2] / l
		], Math.PI);
	}
	const c = [
		a[1] * b[2] - a[2] * b[1],
		a[2] * b[0] - a[0] * b[2],
		a[0] * b[1] - a[1] * b[0]
	];
	return qNorm([
		c[0],
		c[1],
		c[2],
		1 + d
	]);
}
//#endregion
//#region src/creature/fight/engine.ts
const IDLE = { x: 0 };
const GUARD_ONLY = {
	x: 0,
	guard: true
};
const dt = FIGHT.dt;
const G = FIGHT.gravity;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sub$1 = (a, b) => [
	a[0] - b[0],
	a[1] - b[1],
	a[2] - b[2]
];
const addv = (a, b) => [
	a[0] + b[0],
	a[1] + b[1],
	a[2] + b[2]
];
const scl = (a, k) => [
	a[0] * k,
	a[1] * k,
	a[2] * k
];
const dotv = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossv = (a, b) => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const lenv = (a) => Math.hypot(a[0], a[1], a[2]);
const normv = (a) => {
	const l = lenv(a) || 1;
	return [
		a[0] / l,
		a[1] / l,
		a[2] / l
	];
};
/** Rotación de `v` por `q` (inline de qRot para el bucle caliente). */
function rot(q, v) {
	const [x, y, z, w] = q;
	const tx = 2 * (y * v[2] - z * v[1]);
	const ty = 2 * (z * v[0] - x * v[2]);
	const tz = 2 * (x * v[1] - y * v[0]);
	return [
		v[0] + w * tx + (y * tz - z * ty),
		v[1] + w * ty + (z * tx - x * tz),
		v[2] + w * tz + (x * ty - y * tx)
	];
}
/** Punto de una extremidad (local, en reposo) llevado a su pose actual (local). */
const posed = (q, pivot, p) => addv(pivot, rot(q, sub$1(p, pivot)));
/** Coordenada "hacia el rival" de un punto (o dirección) local. */
const fwd = (f, p) => p[0] * f.yc - f.facing * p[2] * f.ys;
/** Eje "hacia el rival" en el marco local. */
const fwdAxis = (f) => [
	f.yc,
	0,
	-f.facing * f.ys
];
/** Eje de la marcha (perpendicular al avance y a la vertical), en el marco local. */
const gaitAxis = (f) => [
	f.facing * f.ys,
	0,
	f.yc
];
/** Hacia dónde girar el torso para llevar el hombro de `pivot` hacia el rival (signo de la derivada de fwd respecto del giro). */
const shoulderSign = (f, pivot) => -pivot[0] * f.ys - f.facing * pivot[2] * f.yc >= 0 ? 1 : -1;
function makeFighter(model, x, facing) {
	const legs = model.limbs.map((l, i) => l.role === "leg" && !l.rigid ? i : -1).filter((i) => i >= 0);
	const pegs = model.limbs.map((l, i) => l.role === "leg" && l.rigid ? i : -1).filter((i) => i >= 0);
	const arms = model.limbs.map((l, i) => l.role === "arm" ? i : -1).filter((i) => i >= 0).sort((a, b) => model.limbs[b].pivot[0] + model.limbs[b].dir[0] * model.limbs[b].reach - (model.limbs[a].pivot[0] + model.limbs[a].dir[0] * model.limbs[a].reach));
	const legLen = legs.length ? legs.reduce((s, i) => s + model.limbs[i].reach, 0) / legs.length : .02;
	const carry = legs.reduce((s, i) => s + model.limbs[i].carry, 0) / model.mass;
	const massF = legs.length ? clamp(Math.pow(carry, FIGHT.carrySpeedExp), FIGHT.speedClamp[0], FIGHT.speedClamp[1]) : clamp(Math.pow(FIGHT.massRef / model.mass, FIGHT.massSpeedExp), FIGHT.speedClamp[0], FIGHT.speedClamp[1]);
	const legF = FIGHT.legSpeed[Math.min(2, legs.length)] * (legs.length ? clamp(Math.pow(legLen / .022, .35), .75, 1.25) : 1);
	const quick = legs.length ? legs.reduce((s, i) => s + model.limbs[i].quick, 0) / legs.length : 1;
	const power = legs.reduce((s, i) => s + model.limbs[i].power, 0);
	const jump = legs.length && carry >= FIGHT.jumpMinCarry ? clamp(FIGHT.jumpSpeed * Math.sqrt(power / (model.mass * 1e3) / FIGHT.jumpRef), FIGHT.jumpClamp[0], FIGHT.jumpClamp[1]) : 0;
	const stance = model.limbs.map(() => QI());
	if (legs.length) {
		const bottom = Math.min(...model.body.map((b) => Math.min(b.a[1], b.b[1]) - b.r));
		const a0s = legs.map((k) => Math.acos(clamp(-model.limbs[k].dir[1], -1, 1)));
		const lowest = legs.map((k, n) => model.limbs[k].pivot[1] - model.limbs[k].reach * Math.cos(Math.max(0, a0s[n] - FIGHT.stanceMax)));
		const ground = Math.min(Math.max(...lowest), bottom - .001);
		legs.forEach((k, n) => {
			const l = model.limbs[k];
			const axis = crossv(l.dir, [
				0,
				-1,
				0
			]);
			if (lenv(axis) < 1e-6) return;
			const a = Math.acos(clamp((l.pivot[1] - ground) / l.reach, -1, 1));
			stance[k] = qAxis(normv(axis), clamp(a0s[n] - a, -FIGHT.stanceOut, FIGHT.stanceMax));
		});
	}
	let It = model.bodyMass * 375e-6;
	for (const l of model.limbs) for (const p of l.points) It += p.m * (p.p[0] * p.p[0] + p.p[1] * p.p[1]);
	for (const p of model.armor) It += p.m * (p.p[0] * p.p[0] + p.p[1] * p.p[1]);
	const f = {
		model,
		x,
		y: .04,
		vx: 0,
		vy: 0,
		tilt: 0,
		wt: 0,
		facing,
		turnT: 99,
		grounded: false,
		air: 0,
		hp: FIGHT.hp,
		stun: 0,
		block: 0,
		dizzy: 0,
		dizzyT: 0,
		bleed: [],
		guard: 0,
		crouch: 0,
		limbs: model.limbs.map((_, i) => ({
			q: stance[i],
			w: [
				0,
				0,
				0
			],
			phase: "rest",
			t: 0,
			axis: [
				0,
				0,
				1
			],
			windup: 0,
			target: 0,
			phi: 0,
			landed: false,
			active: false,
			slack: 0,
			charge: 0,
			follow: 0,
			combo: null,
			worn: 1,
			hold: -1,
			holdQuad: null,
			released: false,
			power: 1,
			breaker: false,
			move: "normal"
		})),
		nextArm: 0,
		strikeCool: 0,
		lock: 0,
		wobbly: false,
		swing: null,
		shieldPose: null,
		buffer: null,
		nextQ: {
			LA: 0,
			RA: 0,
			LL: 0,
			RL: 0
		},
		gait: 0,
		hopCool: 0,
		shields: { ...model.shields },
		broken: [],
		ko: false,
		combo: 0,
		lastHit: -999,
		lastHurt: -999,
		support: null,
		cur: model.limbs.map((l) => new Float64Array(l.points.length * 2)),
		prev: model.limbs.map((l) => new Float64Array(l.points.length * 2)),
		speed: FIGHT.walkSpeed * massF * legF * quick,
		jump,
		legs,
		arms,
		It,
		stance,
		pegs,
		squat: 0,
		squatN: Math.round(FIGHT.squat.base + FIGHT.squat.slow * Math.max(0, 1 / quick - .75)),
		chain: null,
		counter: 0,
		yaw: model.yaw ?? FIGHT.stanceYaw,
		twist: 0,
		comX: 0,
		yc: Math.cos(model.yaw ?? FIGHT.stanceYaw),
		ys: Math.sin(model.yaw ?? FIGHT.stanceYaw),
		meter: 0,
		pw: null,
		roll: 0,
		whirl: 0,
		whirlDir: 1,
		whirlV: 0,
		whirlD: 0,
		whirlA: 0,
		twistV: 0,
		repeat: 0,
		lastStrikeF: -999,
		heavyLoad: 0,
		jellyN: 0,
		st: model.limbs.map(() => 1),
		rooted: 0,
		held: void 0,
		lastX: 0,
		tapDir: 0,
		tapT: -999,
		dash: 0,
		dashDir: 0,
		inv: 0,
		guardT: 999,
		guardIn: false,
		blocks: [],
		guardBreak: 0,
		down: 0,
		juggle: -1,
		wall: 0,
		blind: 0,
		blindMul: 1,
		pwBuf: 0,
		mv: null
	};
	const legMass = legs.reduce((sum, k) => sum + model.limbs[k].mass, 0);
	f.heavyLoad = Math.max(0, (model.mass - model.bodyMass - legMass) / model.bodyMass - .6);
	f.speed /= 1 + FIGHT.loadSlow * f.heavyLoad;
	f.jump = f.jump / (1 + f.heavyLoad);
	settle(f);
	f.prev = f.cur.map((a) => a.slice());
	return f;
}
/** Empieza una pelea: el jugador (0) a la izquierda mirando a la derecha, el rival (1) a la derecha. */
function createMatch(models) {
	return {
		frame: 0,
		round: 1,
		wins: [0, 0],
		timer: FIGHT.roundSeconds * 60,
		phase: "intro",
		phaseT: 0,
		f: [makeFighter(models[0], -FIGHT.startGap / 2, 1), makeFighter(models[1], FIGHT.startGap / 2, -1)],
		events: [{
			type: "round",
			round: 1
		}],
		hitstop: 0,
		roundWinner: null,
		winner: null,
		shots: [],
		zones: [],
		piles: [],
		traps: [],
		roots: [],
		nextShot: 1
	};
}
function resetRound(m) {
	const keep = m.f.map((f) => ({
		meter: f.meter,
		shields: f.shields,
		broken: f.broken
	}));
	m.f = [makeFighter(m.f[0].model, -FIGHT.startGap / 2, 1), makeFighter(m.f[1].model, FIGHT.startGap / 2, -1)];
	m.f.forEach((f, i) => Object.assign(f, keep[i]));
	m.shots = [];
	m.zones = [];
	m.piles = [];
	m.traps = [];
	m.roots = [];
	m.timer = FIGHT.roundSeconds * 60;
	m.phase = "intro";
	m.phaseT = 0;
	m.roundWinner = null;
	m.events.push({
		type: "round",
		round: m.round
	});
}
/** Local (sin girar extremidades) → mundo 2D, con la inclinación y el lado al que mira. */
function toWorld(f, p) {
	const c = Math.cos(f.tilt);
	const s = Math.sin(f.tilt);
	const fx = fwd(f, p);
	const x = fx * c + p[1] * s;
	const y = -fx * s + p[1] * c;
	return [f.x + f.facing * x, f.y + y];
}
/** Recalcula los puntos de mundo y apoya el cuerpo en el piso (lo más bajo toca y = 0). Devuelve si aterrizó. */
function settle(f, stick = false) {
	const M = f.model;
	let low = Infinity;
	for (const b of M.body) for (const e of [b.a, b.b]) low = Math.min(low, toWorld(f, e)[1] - b.r);
	for (const p of M.armor) if (!f.broken.includes(p.piece)) low = Math.min(low, toWorld(f, p.p)[1] - p.r * .5);
	M.limbs.forEach((l, k) => {
		const q = f.limbs[k].q;
		const arr = f.cur[k];
		const st = f.st[k];
		l.points.forEach((p, j) => {
			const w = toWorld(f, posed(q, l.pivot, st === 1 ? p.p : addv(l.pivot, scl(sub$1(p.p, l.pivot), st))));
			arr[2 * j] = w[0];
			arr[2 * j + 1] = w[1];
			if (!p.inside && !f.broken.includes(p.piece) && !f.ko) low = Math.min(low, w[1] - p.r * .5);
		});
	});
	let landed = false;
	const wasAir = !f.grounded;
	if (low < 0 || stick && low < FIGHT.stickMax) {
		f.y -= low;
		for (const arr of f.cur) for (let j = 1; j < arr.length; j += 2) arr[j] -= low;
		if (f.vy < 0) {
			landed = wasAir && f.vy < -.15;
			f.vy = f.vy < -.3 ? -f.vy * FIGHT.landBounce : 0;
		}
		f.grounded = true;
	} else f.grounded = low < .0015;
	if (f.grounded) {
		const pts = [];
		for (const b of M.body) for (const e of [b.a, b.b]) pts.push([fwd(f, e), e[1] - b.r]);
		M.limbs.forEach((l, k) => {
			const q = f.limbs[k].q;
			for (const p of l.points) {
				if (p.inside || f.broken.includes(p.piece)) continue;
				const v = posed(q, l.pivot, p.p);
				pts.push([fwd(f, v), v[1] - p.r * .5]);
			}
		});
		const lowY = Math.min(...pts.map((p) => p[1]));
		const touch = pts.filter((p) => p[1] < lowY + FIGHT.supportBand).map((p) => p[0]);
		f.support = [Math.min(...touch), Math.max(...touch)];
	} else f.support = null;
	return landed;
}
/** Punto (local, en su pose actual) que está más abajo en el mundo: sobre él pivota el cuerpo apoyado. */
function contactPoint(f) {
	let best = null;
	let lo = Infinity;
	const test = (v, r) => {
		const y = toWorld(f, v)[1] - r;
		if (y < lo) {
			lo = y;
			best = v;
		}
	};
	for (const b of f.model.body) {
		test(b.a, b.r);
		test(b.b, b.r);
	}
	if (!f.ko) f.model.limbs.forEach((l, k) => {
		for (const p of l.points) if (!p.inside && !f.broken.includes(p.piece)) test(posed(f.limbs[k].q, l.pivot, p.p), p.r * .5);
	});
	return best;
}
/** Inercia de una extremidad alrededor del eje `a` (local, unitario) que pasa por su pivote, en la pose `q`. */
function inertia(f, k, a) {
	const l = f.model.limbs[k];
	const ar = rot(qConj(f.limbs[k].q), a);
	let I = 0;
	for (const p of l.points) {
		const r = sub$1(p.p, l.pivot);
		const c = crossv(r, ar);
		I += p.m * dotv(c, c);
	}
	return Math.max(I, 1e-9);
}
/** Motor de una articulación: lleva `q` hacia `target` con frecuencia `wn` y amortiguación `zeta`, sin pasar el torque máximo. */
function drive(f, k, target, gains, boost = 1) {
	const s = f.limbs[k];
	const e = qToVec(qMul(target, qConj(s.q)));
	const a = [
		gains.wn * gains.wn * e[0] - 2 * gains.zeta * gains.wn * s.w[0],
		gains.wn * gains.wn * e[1] - 2 * gains.zeta * gains.wn * s.w[1],
		gains.wn * gains.wn * e[2] - 2 * gains.zeta * gains.wn * s.w[2]
	];
	const al = lenv(a);
	if (al < 1e-12) return 0;
	const I = inertia(f, k, scl(a, 1 / al));
	const braking = dotv(a, s.w) < 0 && s.slack <= 0 ? FIGHT.brakeBoost : 1;
	const tauMax = FIGHT.tau0 * Math.pow(I / FIGHT.I0, FIGHT.tauExp) * boost * braking;
	const k2 = Math.min(1, tauMax / I / al);
	const acc = scl(a, k2);
	s.w = addv(s.w, scl(acc, dt));
	s.q = qIntegrate(s.q, s.w, dt);
	s.phi += dotv(s.w, s.axis) * dt;
	return I * dotv(acc, gaitAxis(f));
}
/** Ángulo recorrido a lo largo del eje del golpe (proyección de la rotación actual). */
const phiOf = (s) => dotv(qToVec(s.q), s.axis);
function startStrike(m, i, k, kind, combo = null, move = "normal") {
	const f = m.f[i];
	const foe = m.f[1 - i];
	const l = f.model.limbs[k];
	const s = f.limbs[k];
	const d0 = l.dir;
	let tx = (foe.x - f.x) * f.facing - fwd(f, l.pivot);
	let ty = foe.y + (move === "upper" ? .03 : move === "sweep" ? -.022 : kind === "kick" ? -.012 : .004) - f.y - l.pivot[1];
	if (kind === "air") ty -= Math.abs(tx) * .9;
	tx = Math.max(tx, Math.abs(ty) * .35 + .004);
	const T = normv(addv(scl(fwdAxis(f), tx), [
		0,
		ty,
		0
	]));
	let axis = crossv(d0, T);
	const sn = lenv(axis);
	const cs = dotv(d0, T);
	const heavy = l.kind === "heavy";
	let target;
	let windup = -(heavy ? FIGHT.windupHeavy : FIGHT.windup);
	const hd = [
		d0[0],
		0,
		d0[2]
	];
	const hT = [
		T[0],
		0,
		T[2]
	];
	if (!f.model.moves && kind === "arm" && move === "normal" && lenv(hd) > .3 * lenv(d0)) {
		const yc = crossv(hd, hT)[1];
		const v = [
			0,
			Math.abs(yc) > .05 * lenv(hd) * lenv(hT) ? Math.sign(yc) : -Math.sign(l.pivot[2] || d0[2] || 1),
			0
		];
		const c = sn > 1e-6 ? scl(axis, 1 / sn) : v;
		axis = dotv(c, v) > 0 ? normv(addv(scl(v, .75), scl(c, .25))) : v;
		const pr = (u) => sub$1(u, scl(axis, dotv(u, axis)));
		const a0 = pr(d0), a1 = pr(T);
		let ang = Math.atan2(dotv(crossv(a0, a1), axis), dotv(a0, a1));
		if (ang < 0) ang += Math.PI * 2;
		target = Math.min(ang, Math.PI * 1.2) + FIGHT.overshoot;
		windup = Math.min(windup, Math.max(target - (heavy ? FIGHT.sweepHeavy : FIGHT.sweep), -FIGHT.windupCap));
	} else if (sn < .25 && cs > 0) {
		axis = crossv(d0, [
			0,
			-1,
			0
		]);
		if (lenv(axis) < 1e-6) axis = [
			0,
			0,
			-1
		];
		target = .5;
		windup = -1.05;
	} else if (sn < .25) {
		axis = crossv(d0, [
			0,
			1,
			0
		]);
		if (lenv(axis) < 1e-6) axis = [
			0,
			0,
			-1
		];
		target = Math.PI + FIGHT.overshoot * .5;
		windup = -.3;
	} else {
		target = Math.atan2(sn, cs) + FIGHT.overshoot;
		windup = Math.min(windup, Math.max(target - (heavy ? FIGHT.sweepHeavy : FIGHT.sweep), -FIGHT.windupCap));
	}
	s.axis = normv(axis);
	s.windup = windup;
	s.target = target;
	s.phi = phiOf(s);
	s.w = [
		0,
		0,
		0
	];
	s.move = move;
	s.hold = -1;
	s.holdQuad = null;
	s.released = false;
	s.power = 1;
	s.breaker = false;
	s.phase = "windup";
	s.t = 0;
	s.landed = false;
	s.active = false;
	s.follow = 0;
	s.combo = combo;
	const ratio = l.mass / f.model.bodyMass * (l.rigid ? FIGHT.swing.chargeMul : 1);
	s.charge = combo ? 0 : Math.min(l.rigid ? Math.round(FIGHT.swing.maxCharge * (1 + FIGHT.swing.loadCharge * f.heavyLoad)) : 99, Math.round(FIGHT.charge.k * Math.max(0, ratio - FIGHT.charge.free)));
	if (combo) s.windup *= .5;
	if (combo === "CONTRA") f.counter = 0;
	if (l.rigid) {
		let cy = 0;
		for (const p of l.points) cy += p.m * p.p[1];
		f.swing = {
			k,
			sign: cy >= 0 ? 1 : -1
		};
	}
	f.strikeCool = Math.max(f.strikeCool, FIGHT.strikeGap);
	m.events.push({
		type: "swing",
		who: i,
		limb: k,
		heavy
	});
}
const ready = (s) => s.phase === "rest" || s.phase === "recover" && s.t > 7;
/**
* Qué combinación sería el próximo golpe de este tipo (o null). Solo se encadena después de ACERTAR (el otro queda aturdido y el
* impulso sigue): con otro brazo (UNO-DOS), una tercera piña si hay 3 brazos (RÁFAGA), una patada parado en otra pierna (PIÑA Y
* PATADA); y una piña justo después de bloquear (CONTRA).
*/
function comboFor(f, kind) {
	if (kind === "arm" && f.counter > 0 && f.arms.length) return "CONTRA";
	const c = f.chain;
	if (!c || c.t <= 0) return null;
	const arms = f.arms.filter((k) => !f.model.limbs[k].rigid).length;
	if (kind === "arm" && c.last === "arm") return c.n === 1 && arms >= 2 ? "UNO-DOS" : c.n >= 2 && c.n < arms ? "RÁFAGA" : null;
	if (kind === "kick" && c.last === "arm" && f.legs.length >= 2) return "PIÑA Y PATADA";
	return null;
}
/**
* Con el botón de un cuadrante: la siguiente extremidad lista de ESE cuadrante (de a una; cada cuadrante lleva su cuenta). Sin
* cuadrante (la máquina, Z/X): piña = el brazo siguiente; patada = la pierna lista más adelantada. Sin brazos no hay piña, sin
* piernas no hay patada.
*/
function pickLimb(f, kind, chained = false, quad) {
	const L = f.model.limbs;
	if (f.rooted > 0 && kind !== "arm") return -1;
	const tied = (k) => f.rooted > 0 && (L[k].rigid || L[k].kind === "heavy");
	if (quad) {
		const side = quad[0];
		const pool = (kind === "kick" ? chained || !f.legs.length ? f.legs : [...f.legs, ...f.pegs] : f.arms).filter((k) => L[k].side === side && !(chained && L[k].rigid) && !tied(k));
		for (let n = 0; n < pool.length; n++) {
			const idx = (f.nextQ[quad] + n) % pool.length;
			if (!ready(f.limbs[pool[idx]])) continue;
			f.nextQ[quad] = idx + 1;
			return pool[idx];
		}
		return -1;
	}
	if (kind === "kick") {
		const ahead = (k) => fwd(f, L[k].pivot) + fwd(f, L[k].dir) * L[k].reach;
		const c = (chained || !f.legs.length ? f.legs : [...f.legs, ...f.pegs]).filter((k) => ready(f.limbs[k])).sort((a, b) => ahead(b) - ahead(a));
		return c.length ? c[0] : -1;
	}
	for (let n = 0; n < f.arms.length; n++) {
		const idx = (f.nextArm + n) % f.arms.length;
		if (chained && L[f.arms[idx]].rigid || tied(f.arms[idx])) continue;
		if (ready(f.limbs[f.arms[idx]])) {
			f.nextArm = idx + 1;
			return f.arms[idx];
		}
	}
	return -1;
}
/**
* Terminó un golpe. Si erró, lo que se movió sigue de largo: el giro que traía pasa al cuerpo (lo inclina y lo arrastra), el
* freno queda flojo un rato y la criatura pierde tiempo de reacción en proporción a lo que pesa la extremidad frente al chizito.
*/
function endStrike(m, i, k) {
	const f = m.f[i];
	const l = f.model.limbs[k];
	const s = f.limbs[k];
	s.phase = "recover";
	s.t = 0;
	s.active = false;
	if (s.landed) {
		f.lock = Math.max(f.lock, FIGHT.hitLock);
		f.swing = null;
		return;
	}
	const W = FIGHT.whiff;
	f.chain = null;
	const mul = l.rigid ? FIGHT.swing.whiffMul : 1;
	const lock = Math.min(W.max * mul, Math.round((W.base + W.k * (l.mass / f.model.bodyMass)) * mul * (1 + .4 * f.heavyLoad)));
	if (!(l.rigid && f.swing)) f.lock = Math.max(f.lock, lock);
	if (l.rigid && f.swing) {
		f.wt += f.swing.sign * FIGHT.whirl.wobble;
		f.whirlDir = Math.sign(f.twist) || shoulderSign(f, l.pivot);
		f.whirlD = Math.PI * 2 - Math.abs(f.twist);
		f.whirlV = Math.max(Math.abs(f.twistV), FIGHT.whirl.minSpeed);
		const vEnd = f.whirlV * FIGHT.whirl.end;
		f.whirlA = (f.whirlV * f.whirlV - vEnd * vEnd) / (2 * f.whirlD);
		if (f.whirl <= 0) f.whirl = 1e-4;
		const spin = Math.ceil(2 * f.whirlD / (f.whirlV + vEnd) / dt) + Math.round(FIGHT.whirl.after * (1 + .5 * f.heavyLoad));
		f.stun = Math.max(f.stun, spin);
		f.lock = Math.max(f.lock, spin);
	} else {
		const wAx = dotv(s.w, s.axis);
		const I = inertia(f, k, s.axis);
		f.wt += W.transfer * I * wAx * dotv(s.axis, gaitAxis(f)) / f.It;
		f.vx += f.facing * (W.lurchBase + W.lurch * (l.mass / f.model.mass) * Math.abs(wAx) * l.reach);
		s.follow = FIGHT.follow.frames;
		s.target += FIGHT.follow.angle + FIGHT.follow.k * (l.mass / f.model.bodyMass);
	}
	s.slack = W.slack;
	f.wobbly = true;
	m.events.push({
		type: "whiff",
		who: i,
		heavy: l.kind === "heavy" || l.rigid,
		lock
	});
	f.swing = null;
}
/** El escudo entero con más golpes por aguantar (o null). */
function liveShield(f) {
	let best = null;
	for (const [id, n] of Object.entries(f.shields)) if (n > 0 && !f.broken.includes(id) && (!best || n > f.shields[best])) best = id;
	return best;
}
/**
* Cómo ponerse para cubrirse con ESE escudo: se mide dónde está (centro de sus puntos, en el plano de la pelea) y el cuerpo se
* inclina lo necesario para dejarlo de frente: en la cabeza → inclina la cabeza hacia adelante; abajo → se pone de cabeza; en la
* espalda → se da vuelta.
*/
function shieldPose(f, id) {
	let x = 0;
	let y = 0;
	let n = 0;
	const add = (p) => {
		x += p[0];
		y += p[1];
		n++;
	};
	for (const p of f.model.armor) if (p.piece === id) add(p.p);
	f.model.limbs.forEach((l, k) => l.points.forEach((p) => p.piece === id && add(posed(f.limbs[k].q, l.pivot, p.p))));
	if (!n) return {
		tilt: 0,
		turned: false
	};
	const a = Math.atan2(y / n, x / n);
	const turned = Math.abs(a) > FIGHT.shieldBack;
	const t = turned ? a - Math.PI * Math.sign(a) : a;
	return {
		tilt: Math.abs(t) < FIGHT.shieldFront ? 0 : clamp(t, -Math.PI * .9, Math.PI * .9),
		turned
	};
}
/**
* Inclinación de reposo de un cuerpo caído: desde la actual, hacia donde baja el centro de masa, hasta el primer mínimo (rueda
* cuesta abajo y se queda en el primer pozo, como un objeto de verdad). Mide la altura del centro de masa sobre el punto más bajo.
*/
/**
* Pose de una extremidad SIN rigidez (noqueado): cae hacia la tabla desde su articulación, todo lo que la altura le deja (no
* apuntala el cuerpo), abierta hacia donde ya apuntaba. `up` = el "arriba" del mundo en el marco del luchador inclinado.
*/
function limp(f, k, tilt = f.tilt, hAt) {
	const l = f.model.limbs[k];
	const fa = fwdAxis(f);
	const c = Math.cos(tilt);
	const sn = Math.sin(tilt);
	const up = [
		-sn * fa[0],
		c,
		-sn * fa[2]
	];
	let flat = sub$1(l.dir, scl(up, dotv(l.dir, up)));
	if (lenv(flat) < .2) flat = sub$1([
		0,
		l.dir[1] >= 0 ? 1 : -1,
		0
	], scl(up, (l.dir[1] >= 0 ? 1 : -1) * up[1]));
	flat = normv(flat);
	const h = hAt ?? toWorld(f, l.pivot)[1];
	const droop = Math.asin(clamp((h - .004) / Math.max(l.reach, .001), 0, 1));
	return qFromTo(l.dir, normv(sub$1(scl(flat, Math.cos(droop)), scl(up, Math.sin(droop)))));
}
/**
* Noqueado = cadáver: cada extremidad va DERECHO a su pose floja final (la del cuerpo ya acostado, ±90°), sin fuerza ni
* vueltas: se calcula una vez al caer y se llega con una caída que sólo frena (nunca se pasa ni se acomoda en el piso).
*/
/**
* Cómo queda tirado: acostado, apoyado en sus DOS puntas. El que es más ancho arriba (el brócoli) no queda paralelo con el tronco en el aire: la
* copa hace de almohada y el pie del tronco baja hasta tocar la tabla.
*/
function koTilt(f) {
	const sg = Math.sign(Math.abs(f.tilt) > .05 ? f.tilt : f.wt || -1);
	const low = (T, up) => {
		let y = Infinity;
		for (const b of f.model.body) for (const e of [b.a, b.b]) if (e[1] > 0 === up) y = Math.min(y, -fwd(f, e) * Math.sin(T) + e[1] * Math.cos(T) - b.r);
		return y;
	};
	for (let a = Math.PI / 2; a > .7; a -= .02) if (low(sg * a, false) <= low(sg * a, true) + 5e-4) return sg * a;
	return sg * Math.PI / 2;
}
function koSettle(f, k) {
	const s = f.limbs[k];
	if (!s.koQ) {
		const T = koTilt(f);
		const yOf = (p) => -fwd(f, p) * Math.sin(T) + p[1] * Math.cos(T);
		let low = Infinity;
		for (const b of f.model.body) for (const e of [b.a, b.b]) low = Math.min(low, yOf(e) - b.r);
		s.koQ = limp(f, k, T, yOf(f.model.limbs[k].pivot) - low);
	}
	const a = s.q, b = s.koQ;
	const sg = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1;
	const t = .14;
	s.q = qNorm([
		a[0] + (sg * b[0] - a[0]) * t,
		a[1] + (sg * b[1] - a[1]) * t,
		a[2] + (sg * b[2] - a[2]) * t,
		a[3] + (sg * b[3] - a[3]) * t
	]);
	s.w = [
		0,
		0,
		0
	];
}
/**
* Daño que de verdad entra según el cuerpo del que recibe: la coraza (huevo blandito ×1,25, quinoa ×0,6, menos coraza si tiró
* granos) y la gelatina del huevo (los golpes seguidos rebotan y pegan cada vez menos).
*/
/**
* Le pegaron: se le corta el golpe en curso. La CARGA del chupetín no se pierde (pedido del usuario: "se anula la carga"): queda
* en pausa mientras está aturdido y sigue después. Lo que ya estaba girando (fase de golpe) sí se corta.
*/
function interrupt(b) {
	let kept = false;
	b.limbs.forEach((q, k) => {
		if (q.phase === "windup" && b.model.limbs[k].rigid && b.swing?.k === k && !b.swing.held && FIGHT.swing.poiseHits > 0) kept = b.swing.held = true;
		else if (q.phase === "windup" || q.phase === "strike") {
			q.phase = "recover";
			q.t = 0;
		}
	});
	if (!kept) b.swing = null;
}
function soak(m, b, dmg) {
	let mul = (b.model.armorMul ?? 1) * (b.model.jelly && b.hp < FIGHT.phase2 ? FIGHT.phase2Mul : 1);
	if (b.model.jelly) {
		b.jellyN = m.frame - b.lastHurt < JELLY.window ? b.jellyN + 1 : 0;
		mul *= Math.max(JELLY.min, 1 - JELLY.step * b.jellyN);
	}
	return dmg * mul;
}
/** Cubierto de verdad: la guardia arriba (brazos o escudo) y los pies en la tabla. */
const covered = (b) => b.guard >= FIGHT.guardReady && b.grounded && (b.arms.length > 0 || !!b.shieldPose);
/** Un poder (o un grano) le pega a `1 − i`. Se puede bloquear con la guardia de frente. */
function powerHit(m, i, kind, at, dmg, o) {
	const a = m.f[i];
	const b = m.f[1 - i];
	const dir = Math.sign(b.x - a.x) || a.facing;
	const fromFront = dir === -b.facing;
	const blocked = o.blocked ?? (covered(b) && fromFront);
	const d = soak(m, b, dmg * (blocked ? FIGHT.chip * 2 : 1));
	b.hp = Math.max(0, b.hp - d);
	b.lastHurt = m.frame;
	b.meter = Math.min(FIGHT.power.max, b.meter + d * FIGHT.power.onHurt);
	b.vx = dir * o.kb * (blocked ? .45 : 1) * (b.wall > 0 ? 0 : 1);
	if (blocked) b.block = Math.max(b.block, FIGHT.blockstun);
	else if (b.wall > 0) b.chain = null;
	else {
		b.vy = Math.max(b.vy, o.up);
		if (o.up > 0) b.grounded = false;
		b.stun = Math.max(b.stun, o.stun);
		b.chain = null;
		b.buffer = null;
		b.mv = null;
		b.squat = 0;
		interrupt(b);
		if (o.dizzy) {
			b.dizzyT = o.dizzy;
			b.stun = Math.max(b.stun, o.dizzy);
			m.events.push({
				type: "dizzy",
				who: 1 - i
			});
		}
		b.wt += (fromFront ? -1 : 1) * Math.min(4, 10 * o.kb);
	}
	m.hitstop = Math.max(m.hitstop, o.stun > 10 ? 7 : 2);
	m.events.push({
		type: "powerHit",
		by: i,
		kind,
		at,
		damage: d,
		blocked
	});
}
/** Avanza el poder en curso: primero se carga (se ve venir) y después actúa. */
function stepPower(m, i) {
	const f = m.f[i];
	const foe = m.f[1 - i];
	const pw = f.pw;
	pw.t++;
	if (f.ko || m.phase !== "fight") {
		f.pw = null;
		return;
	}
	const gap = Math.abs(foe.x - f.x);
	const center = [f.x + f.facing * .02, f.y + .02];
	const sm = 1;
	if (pw.phase === "wind") {
		if (pw.t < POWERS[pw.kind].wind) return;
		pw.phase = "go";
		pw.t = 0;
		m.events.push({
			type: "power",
			who: i,
			kind: pw.kind,
			phase: "go"
		});
		if (pw.kind === "raices") m.roots.push({
			id: m.nextShot++,
			x: foe.x,
			by: i,
			t: 0
		});
		else if (pw.kind === "nube" || pw.kind === "olor") {
			const P = POWERS[pw.kind];
			const zone = {
				x: f.x + f.facing * .035,
				y: f.y + .02,
				r: P.r,
				life: P.life,
				by: i,
				kind: pw.kind
			};
			m.zones.push(zone);
			if (Math.abs(foe.x - (f.x + f.facing * .035)) < P.r * 1.8 && !foe.ko && (zone.dazed = true)) powerHit(m, i, pw.kind, [foe.x, foe.y + .03], P.dmg, {
				kb: .06,
				up: 0,
				stun: 20,
				dizzy: P.dizzy,
				blocked: false
			});
		} else if (pw.kind === "carozo") {
			const P = POWERS.carozo;
			m.shots.push({
				id: m.nextShot++,
				by: i,
				x: center[0],
				y: foe.y + .02,
				vx: f.facing * P.speed,
				vy: 0,
				r: P.r,
				dmg: P.dmg * sm,
				life: P.life,
				kind: "carozo"
			});
		} else if (pw.kind === "muralla") f.wall = POWERS.muralla.frames;
		else if (pw.kind === "trompo") {
			const P = POWERS.trompo;
			f.whirlDir = f.facing;
			f.whirlD = Math.PI * 6;
			f.whirlV = f.whirlD / (P.go * dt);
			f.whirlA = 0;
			f.whirl = 1e-4;
		}
		if (pw.kind === "queso") {
			const P = POWERS.queso;
			const cx = f.x + f.facing * P.ahead;
			if (Math.abs(foe.x - cx) < P.reach && Math.abs(foe.y - f.y) < .05) {
				const guard = foe.guard >= FIGHT.guardReady && foe.grounded && foe.arms.length > 0;
				powerHit(m, i, "queso", [cx, f.y + .025], P.dmg * sm, {
					kb: .08,
					up: 0,
					stun: guard ? 0 : 20,
					dizzy: guard ? 0 : P.dizzy,
					blocked: guard
				});
			}
		} else if (pw.kind === "arbolitos") {
			const P = POWERS.arbolitos;
			const top = Math.max(...f.model.body.map((b) => Math.max(b.a[1], b.b[1]) + b.r));
			const x0 = f.x + f.facing * .005;
			const y0 = f.y + top * .9;
			const g = G * .6;
			for (let n = 0; n < P.n; n++) {
				const u = n * 7 % P.n / (P.n - 1);
				const xt = foe.x + (u - .5) * P.rain;
				const T = .22 + .08 * (n * 5 % 7 / 6);
				m.shots.push({
					id: m.nextShot++,
					by: i,
					x: x0,
					y: y0,
					vx: (xt - x0) / T,
					vy: g * T,
					r: P.r,
					dmg: P.dmg * sm,
					life: P.life,
					kind: "arbolitos"
				});
			}
		} else if (pw.kind === "cascaras") {
			const P = POWERS.cascaras;
			const top = Math.max(...f.model.body.map((b) => Math.max(b.a[1], b.b[1]) + b.r));
			const x0 = f.x + f.facing * .01;
			const y0 = f.y + top * .6;
			const base = Math.atan2(foe.y + .04 - y0, foe.x - x0) + f.facing * .75;
			for (let n = 0; n < P.n; n++) {
				const a = base + (n / (P.n - 1) - .5) * P.spread * f.facing;
				const sp = P.speed * (.85 + .3 * (n * 7 % 5) / 4);
				m.shots.push({
					id: m.nextShot++,
					by: i,
					x: x0,
					y: y0,
					vx: Math.cos(a) * sp,
					vy: Math.sin(a) * sp,
					r: P.r,
					dmg: P.dmg * sm,
					life: P.life,
					kind: pw.kind
				});
			}
		} else if (pw.kind === "avalancha") {
			const P = POWERS.avalancha;
			m.shots.push({
				id: m.nextShot++,
				by: i,
				x: f.x + f.facing * .02,
				y: 0,
				vx: f.facing * P.speed,
				vy: 0,
				r: P.r,
				dmg: P.dmg * sm,
				life: P.life,
				kind: "avalancha"
			});
		} else if (pw.kind === "rearme") {
			const P = POWERS.rearme;
			for (const p of m.piles) {
				f.hp = Math.min(FIGHT.hp, f.hp + p.n * FIGHT.grains.back * P.pileMul);
				m.events.push({
					type: "reabsorb",
					who: i,
					pile: p.id
				});
			}
			m.piles = [];
		}
		return;
	}
	if (pw.kind === "rearme") {
		f.vx = 0;
		if (f.stun > 0) pw.t = POWERS.rearme.go;
		else f.hp = Math.min(FIGHT.hp, f.hp + POWERS.rearme.heal / POWERS.rearme.go);
	}
	if (pw.kind === "rodada") {
		const P = POWERS.rodada;
		if (!pw.hit) {
			f.vx = f.facing * P.speed;
			f.roll += P.spin * dt;
			const ra = Math.max(...f.model.body.map((b) => b.r));
			if (gap < ra + Math.max(...foe.model.body.map((b) => b.r)) + .008 && (foe.grounded || foe.air < 4) && Math.sign(foe.x - f.x) === f.facing) {
				pw.hit = true;
				powerHit(m, i, "rodada", [f.x + f.facing * ra, f.y + ra], P.dmg * sm, {
					kb: P.kb,
					up: .25,
					stun: P.stun
				});
				f.vx = -f.facing * .15;
				pw.t = Math.max(pw.t, P.go - 10);
			}
			if (Math.abs(f.x) >= FIGHT.arenaHalf - 1e-4) pw.t = Math.max(pw.t, P.go - 10);
		}
	}
	if (pw.kind === "trompo" || pw.kind === "acupuntura") {
		const P = POWERS[pw.kind];
		if (P.hits.includes(pw.t) && gap < P.reach && Math.abs(foe.y - f.y) < .06) powerHit(m, i, pw.kind, [(f.x + foe.x) / 2, f.y + .025], P.dmg * sm, {
			kb: pw.kind === "trompo" ? POWERS.trompo.kb : .03,
			up: 0,
			stun: P.stun
		});
	}
	if (pw.t >= POWERS[pw.kind].go) f.pw = null;
}
/** Nombres de la extremidad k para las claves: por lado ('armR') y por posición frente al rival ('armF' adelante, 'armB' atrás). */
function tagsOf(f, k) {
	const l = f.model.limbs[k];
	const role = l.role === "leg" ? "leg" : "arm";
	const front = f.model.limbs.map((_, j) => j).filter((j) => (f.model.limbs[j].role === "leg" ? "leg" : "arm") === role).reduce((a, b) => fwd(f, f.model.limbs[a].pivot) >= fwd(f, f.model.limbs[b].pivot) ? a : b);
	return [`${role}${l.side}`, `${role}${k === front ? "F" : "B"}`];
}
/** Pose de la extremidad k en el cuadro actual del ataque: interpola entre claves (suave); sin clave, su reposo. */
function movePose(f, k) {
	const mv = MOVES[f.mv.id];
	const l = f.model.limbs[k];
	const tags = tagsOf(f, k);
	const t = f.mv.t;
	const rest = l.role === "leg" && f.stance[k] ? f.stance[k] : QI();
	const dirOf = (key) => {
		const v = key.limbs?.[tags[0]] ?? key.limbs?.[tags[1]];
		if (!v) return qRot(rest, l.dir);
		const F = fwdAxis(f), D = gaitAxis(f);
		const out = Math.sign(dotv(l.pivot, D)) || (l.side === "L" ? 1 : -1);
		return normv(addv(addv(scl(F, v[0]), [
			0,
			v[1],
			0
		]), scl(D, v[2] * out)));
	};
	let a = mv.keys[0], b = mv.keys[mv.keys.length - 1];
	for (const key of mv.keys) {
		const has = key.limbs && (key.limbs === MOVE_REST || tags.some((g) => key.limbs[g]));
		if (key.t <= t && has) a = key;
		if (key.t >= t && has) {
			b = key;
			break;
		}
	}
	const span = b.t - a.t;
	const e0 = span > 0 ? clamp((t - a.t) / span, 0, 1) : 1;
	const e = e0 * e0 * (3 - 2 * e0);
	const d0 = dirOf(a), d1 = dirOf(b);
	return qFromTo(l.dir, normv(addv(scl(d0, 1 - e), scl(d1, e))));
}
/** Avanza el ataque hecho a mano: impulsos de las claves, fases (para que el otro lo lea) y ventanas de golpe. */
function stepMove(m, i) {
	const f = m.f[i];
	const b = m.f[1 - i];
	const mv = MOVES[f.mv.id];
	const t = ++f.mv.t;
	for (const key of mv.keys) if (key.t === t) {
		if (key.vx) f.vx = f.facing * key.vx;
		if (key.vy) {
			f.vy = key.vy;
			f.grounded = false;
		}
		if (key.wt) f.wt += key.wt;
		if (key.inv) f.inv = Math.max(f.inv, key.inv);
		if (key.dx) f.x = clamp(f.x + f.facing * key.dx, -FIGHT.arenaHalf, FIGHT.arenaHalf);
	}
	f.model.limbs.forEach((_, k) => {
		const tg = tagsOf(f, k);
		const val = (key) => key.stretch?.[tg[0]] ?? key.stretch?.[tg[1]] ?? 1;
		let a = mv.keys[0], b2 = mv.keys[mv.keys.length - 1];
		for (const key of mv.keys) {
			if (key.t <= t) a = key;
			if (key.t >= t) {
				b2 = key;
				break;
			}
		}
		const e0 = b2.t > a.t ? clamp((t - a.t) / (b2.t - a.t), 0, 1) : 1;
		f.st[k] = val(a) + (val(b2) - val(a)) * e0 * e0 * (3 - 2 * e0);
	});
	const live = mv.hits.findIndex((h) => t >= h.from && t <= h.to);
	const tags = new Set(mv.hits.flatMap((h) => h.with));
	f.limbs.forEach((s, k) => {
		s.active = false;
		if (!tagsOf(f, k).some((g) => tags.has(g))) return;
		s.phase = live >= 0 ? "strike" : t < mv.hits[mv.hits.length - 1].to ? "windup" : "recover";
		s.t = t;
	});
	if (live >= 0 && !f.mv.hit[live] && !b.ko && b.inv <= 0 && b.down <= 0) {
		const h = mv.hits[live];
		const bodies = b.model.body.map((sh) => {
			return {
				A: toWorld(b, sh.a),
				B: toWorld(b, sh.b),
				r: sh.r
			};
		});
		const shields = shieldPoints(b);
		let at = null;
		let shield = null;
		for (const w of h.with) {
			if (w === "body") {
				for (const mine of f.model.body) {
					const A = toWorld(f, mine.a), B = toWorld(f, mine.b);
					for (const sp of shields) if (!shield && segD(sp.x, sp.y, A[0], A[1], B[0], B[1]) < mine.r + sp.r + .004) {
						shield = sp.piece;
						at = [sp.x, sp.y];
					}
					if (!shield) {
						for (const o of bodies) if (segSegD(A[0], A[1], B[0], B[1], o.A[0], o.A[1], o.B[0], o.B[1]) < mine.r + o.r + .004) at = [(A[0] + o.A[0]) / 2, (A[1] + o.A[1]) / 2];
					}
				}
				continue;
			}
			f.model.limbs.forEach((l, k) => {
				if (!tagsOf(f, k).includes(w)) return;
				const c = f.cur[k];
				l.points.forEach((p, j) => {
					if (p.inside || shield) return;
					const x = c[2 * j], y = c[2 * j + 1];
					for (const sp of shields) if (!shield && Math.hypot(x - sp.x, y - sp.y) < sp.r + p.r) {
						shield = sp.piece;
						at = [x, y];
					}
					if (!shield) {
						for (const o of bodies) if (segD(x, y, o.A[0], o.A[1], o.B[0], o.B[1]) < o.r + p.r) at = [x, y];
					}
				});
			});
		}
		if (at && mv.guard === "low" && !b.grounded) at = null;
		if (at) {
			f.mv.hit[live] = true;
			moveHit(m, i, mv, at, shield);
		}
	}
	if (t >= mv.total) {
		f.mv = null;
		for (const s of f.limbs) if (s.phase !== "rest") {
			s.phase = "recover";
			s.t = FIGHT.recoverMax - 6;
		}
	}
}
/** Un ataque hecho a mano toca al rival: guardia (bloquea, se rompe o no sirve), atajada, daño, aturdimiento y empujón. */
function moveHit(m, i, mv, at, shield = null) {
	const a = m.f[i];
	const b = m.f[1 - i];
	const dir = Math.sign(b.x - a.x) || a.facing;
	const guarding = b.guard >= FIGHT.guardReady && b.grounded && (b.arms.length > 0 || !!b.shieldPose) && dir === -b.facing && mv.guard !== "low";
	if (guarding && b.guardT <= FIGHT.parry.window) {
		a.lock = Math.max(a.lock, FIGHT.parry.open);
		a.mv = null;
		b.meter = Math.min(FIGHT.power.max, b.meter + FIGHT.parry.meter);
		m.events.push({
			type: "parry",
			who: 1 - i
		});
		m.hitstop = Math.max(m.hitstop, 4);
		return;
	}
	const blocked = guarding && mv.guard === "block";
	if (guarding && mv.guard === "break") {
		b.guardBreak = FIGHT.guardBreak.frames;
		m.events.push({
			type: "guardBreak",
			who: 1 - i
		});
	}
	if (shield) {
		b.shields[shield] = (b.shields[shield] ?? 1) - 1;
		if (b.shields[shield] <= 0 && !b.broken.includes(shield)) {
			b.broken.push(shield);
			m.events.push({
				type: "shieldBreak",
				who: 1 - i,
				piece: shield,
				at,
				vel: [dir * .2, .25]
			});
		}
	}
	const d = soak(m, b, mv.dmg * (blocked ? FIGHT.chip : 1) * (shield ? FIGHT.shieldPass : 1));
	b.hp = Math.max(0, b.hp - d);
	b.lastHurt = m.frame;
	b.meter = Math.min(FIGHT.power.max, b.meter + d * FIGHT.power.onHurt);
	a.meter = Math.min(FIGHT.power.max, a.meter + d * FIGHT.power.onHit * (blocked ? FIGHT.power.blockedMul : 1));
	b.vx = dir * mv.kb * (blocked ? .45 : 1) * (b.wall > 0 ? 0 : 1);
	if (blocked) {
		b.block = Math.max(b.block, FIGHT.blockstun);
		b.counter = FIGHT.blockstun + FIGHT.chain.counterWindow;
	} else if (b.wall <= 0) {
		b.stun = Math.max(b.stun, mv.stun);
		b.chain = null;
		b.buffer = null;
		b.mv = null;
		b.squat = 0;
		interrupt(b);
		b.wt += (dir === -b.facing ? -1 : 1) * Math.min(4, 10 * mv.kb);
		if (mv.down && b.grounded) {
			b.down = mv.down;
			m.events.push({
				type: "down",
				who: 1 - i
			});
		}
	}
	m.hitstop = Math.max(m.hitstop, blocked ? 3 : 5);
	m.events.push({
		type: "hit",
		by: i,
		at,
		damage: d,
		kind: "light",
		blocked,
		shield: !!shield,
		shieldPiece: shield,
		piece: mv.id,
		speed: 1,
		combo: 1,
		heavy: mv.dmg >= 9,
		chain: null
	});
}
/** Granos en la tabla: la quinoa los reabsorbe al pisarlos (o solos, al rato) y recupera vida; un golpe al ras los dispersa. */
function stepPiles(m) {
	const G2 = FIGHT.grains;
	for (let n = m.piles.length - 1; n >= 0; n--) {
		const p = m.piles[n];
		p.t++;
		const found = m.f.findIndex((f) => f.model.absorb);
		if (found < 0) {
			m.piles.splice(n, 1);
			continue;
		}
		const qi = found;
		const q = m.f[qi], o = m.f[1 - qi];
		let scattered = false;
		o.limbs.forEach((s, k) => {
			if (scattered || s.phase !== "strike") return;
			const c = o.cur[k];
			for (let j = 0; j < c.length; j += 2) if (c[j + 1] < G2.sweepH && Math.abs(c[j] - p.x) < G2.sweepR) scattered = true;
		});
		if (scattered) {
			m.piles.splice(n, 1);
			m.events.push({
				type: "scatter",
				who: qi,
				pile: p.id
			});
		} else if (!q.ko && (Math.abs(q.x - p.x) < G2.pickR || p.t >= G2.life)) {
			q.hp = Math.min(FIGHT.hp, q.hp + p.n * G2.back);
			m.piles.splice(n, 1);
			m.events.push({
				type: "reabsorb",
				who: qi,
				pile: p.id
			});
		}
	}
}
/** Lo que hay en la tabla: cáscaras que se pisan y raíces que brotan. */
function stepGround(m) {
	const P = POWERS.cascaras;
	for (let n = m.traps.length - 1; n >= 0; n--) {
		const t = m.traps[n];
		const b = m.f[1 - t.by];
		let step = false;
		if (!b.ko && b.grounded && b.inv <= 0) {
			b.model.limbs.forEach((l, k) => {
				if (step || l.role !== "leg") return;
				const arr = b.cur[k];
				l.points.forEach((q, j) => {
					if (!q.inside && arr[2 * j + 1] < q.r + .003 && Math.abs(arr[2 * j] - t.x) < q.r + P.trapR) step = true;
				});
			});
			if (!b.legs.length && Math.abs(b.x - t.x) < P.trapR * 2) step = true;
		}
		if (step) {
			powerHit(m, t.by, "cascaras", [t.x, .004], P.trapDmg, {
				kb: .03,
				up: 0,
				stun: P.trapStun,
				blocked: false
			});
			m.traps.splice(n, 1);
			m.events.push({
				type: "trap",
				who: t.by,
				x: t.x,
				step: true
			});
		} else if (--t.life <= 0) m.traps.splice(n, 1);
	}
	const R = POWERS.raices;
	for (let n = m.roots.length - 1; n >= 0; n--) {
		const r = m.roots[n];
		if (++r.t === R.delay) {
			const b = m.f[1 - r.by];
			const hit = !b.ko && b.grounded && b.inv <= 0 && Math.abs(b.x - r.x) < R.r;
			if (hit) {
				const blocked = covered(b);
				powerHit(m, r.by, "raices", [r.x, .01], R.dmg, {
					kb: 0,
					up: 0,
					stun: R.stun,
					blocked
				});
				b.vx = 0;
				b.rooted = blocked ? Math.round(R.hold / 2) : R.hold;
				r.held = true;
				r.x = b.x;
			}
			m.events.push({
				type: "roots",
				who: r.by,
				x: r.x,
				hit
			});
		}
		if (r.held && m.f[1 - r.by].rooted > 0 && !m.f[1 - r.by].ko) r.t = Math.min(r.t, R.delay + R.show - 16);
		if (r.t >= R.delay + R.show) m.roots.splice(n, 1);
	}
}
/** Zonas en la tabla: daño por segundo y el rival pifia más mientras está adentro. */
function stepZones(m) {
	for (let n = m.zones.length - 1; n >= 0; n--) {
		const z = m.zones[n];
		const b = m.f[1 - z.by];
		if (!b.ko && Math.abs(b.x - z.x) < z.r && Math.abs(b.y - z.y) < z.r) {
			b.hp = Math.max(0, b.hp - soak(m, b, POWERS[z.kind].dps * dt));
			b.blind = Math.max(b.blind, 2);
			b.blindMul = POWERS[z.kind].blind;
			if (!z.dazed && b.stun <= 0) {
				z.dazed = true;
				b.dizzyT = POWERS[z.kind].dizzy;
				b.stun = Math.max(b.stun, POWERS[z.kind].dizzy);
				m.events.push({
					type: "dizzy",
					who: 1 - z.by
				});
			}
		}
		if (--z.life <= 0) m.zones.splice(n, 1);
	}
}
/** Granos en el aire: caen con la gravedad y pegan al tocar el cuerpo del rival (o rebotan en su guardia). */
function stepShots(m) {
	for (let n = m.shots.length - 1; n >= 0; n--) {
		const sh = m.shots[n];
		if (sh.kind === "arbolitos" && sh.vy <= 0) {
			const P = POWERS.arbolitos;
			sh.vy = Math.max(sh.vy - G * .6 * dt, -P.fall);
			sh.vx = P.sway * Math.sin(sh.life * .08 + sh.id);
		} else if (sh.kind !== "carozo" && sh.kind !== "avalancha") sh.vy -= G * .6 * dt;
		sh.x += sh.vx * dt;
		sh.y += sh.vy * dt;
		const b = m.f[1 - sh.by];
		if (sh.kind === "avalancha") {
			const P = POWERS.avalancha;
			if (!sh.hit && !b.ko && b.inv <= 0 && Math.abs(b.x - sh.x) < sh.r && (b.grounded || b.y < P.jumpH)) {
				sh.hit = true;
				powerHit(m, sh.by, "avalancha", [sh.x, .012], sh.dmg, {
					kb: P.kb,
					up: .25,
					stun: P.stun
				});
			}
			if (--sh.life <= 0 || Math.abs(sh.x) > FIGHT.arenaHalf + .03) m.shots.splice(n, 1);
			continue;
		}
		let hit = false;
		if (!b.ko) for (const c of b.model.body) {
			const A = toWorld(b, c.a);
			const B = toWorld(b, c.b);
			if (segD(sh.x, sh.y, A[0], A[1], B[0], B[1]) < c.r + sh.r) hit = true;
		}
		if (hit) {
			const blocked = covered(b) && (sh.kind === "arbolitos" || Math.sign(sh.vx) === -b.facing);
			if (sh.kind === "carozo") powerHit(m, sh.by, "carozo", [sh.x, sh.y], sh.dmg, {
				kb: .2,
				up: 0,
				stun: 12,
				dizzy: POWERS.carozo.dizzy,
				blocked
			});
			else powerHit(m, sh.by, sh.kind ?? "cascaras", [sh.x, sh.y], sh.dmg, {
				kb: sh.kind === "arbolitos" ? .015 : .05,
				up: 0,
				stun: sh.kind === "arbolitos" ? 0 : 5,
				blocked
			});
		}
		if (!hit && sh.kind === "cascaras" && sh.y < 0 && Math.abs(sh.x) < FIGHT.arenaHalf) {
			const P = POWERS.cascaras;
			if (m.traps.length >= P.maxTraps) m.traps.shift();
			m.traps.push({
				id: m.nextShot++,
				x: sh.x,
				by: sh.by,
				life: P.trapLife
			});
			m.events.push({
				type: "trap",
				who: sh.by,
				x: sh.x,
				step: false
			});
		}
		if (hit || --sh.life <= 0 || sh.y < 0 || Math.abs(sh.x) > FIGHT.arenaHalf + .05) m.shots.splice(n, 1);
	}
}
function stepFighter(m, i, inp) {
	const f = m.f[i];
	const foe = m.f[1 - i];
	const M = f.model;
	const fighting = m.phase === "fight";
	if (f.stun > 0) f.stun--;
	if (f.block > 0) f.block--;
	if (f.strikeCool > 0) f.strikeCool--;
	if (f.lock > 0) f.lock--;
	if (f.wobbly && f.lock === 0 && Math.abs(f.wt) < FIGHT.stableW) f.wobbly = false;
	if (f.hopCool > 0) f.hopCool--;
	if (f.counter > 0) f.counter--;
	if (f.chain && --f.chain.t <= 0) f.chain = null;
	if (f.dizzyT > 0) f.dizzyT--;
	f.dizzy = Math.max(0, f.dizzy - FIGHT.dizzyDecay);
	f.turnT++;
	if (f.buffer && --f.buffer.t <= 0) f.buffer = null;
	if (fighting && !f.ko && !f.pw) f.meter = Math.min(FIGHT.power.max, f.meter + FIGHT.power.passive * dt);
	if (f.inv > 0) f.inv--;
	if (f.wall > 0) f.wall--;
	if (f.blind > 0) f.blind--;
	if (f.guardBreak > 0) f.guardBreak--;
	if (f.down > 0 && --f.down === 0) f.inv = FIGHT.getUpInv;
	if (f.juggle >= 0 && f.grounded && f.vy <= 0) f.juggle = -1;
	const canAct = fighting && !f.ko && f.stun <= 0 && f.block <= 0 && f.down <= 0;
	const input = canAct ? inp : fighting && !f.ko && f.block > 0 && f.stun <= 0 && f.down <= 0 && inp.guard ? GUARD_ONLY : IDLE;
	const busy = !!f.pw || !!f.mv || f.limbs.some((s) => s.phase === "windup" || s.phase === "strike");
	f.held = input === IDLE ? inp.quadHeld === void 0 ? void 0 : null : input.quadHeld;
	f.guardT = input.guard && !f.guardIn ? 0 : f.guardT + 1;
	f.guardIn = !!input.guard;
	if (input.x !== 0 && f.lastX === 0) {
		if (input.x === f.tapDir && m.frame - f.tapT <= FIGHT.dash.taps && f.grounded && !busy && f.dash <= 0 && f.rooted <= 0) {
			f.dash = FIGHT.dash.frames;
			f.dashDir = input.x;
			if (input.x === -f.facing) f.inv = Math.max(f.inv, FIGHT.dash.backInv);
			f.tapDir = 0;
			m.events.push({
				type: "dash",
				who: i
			});
		} else {
			f.tapDir = input.x;
			f.tapT = m.frame;
		}
	}
	f.lastX = input.x;
	const toFoeRaw = foe.x >= f.x ? 1 : -1;
	const toFoe = f.shieldPose?.turned ? -toFoeRaw : toFoeRaw;
	if (!f.ko && f.grounded && !busy && f.whirl <= 0 && toFoe !== f.facing && Math.abs(foe.x - f.x) > .004) {
		f.facing = toFoe;
		f.turnT = 0;
		f.tilt = -f.tilt;
		f.wt = -f.wt;
	}
	const shield = liveShield(f);
	const guardHeld = !!input.guard && f.grounded && f.lock <= 0 && f.guardBreak <= 0 && (f.arms.length > 0 || !!shield);
	f.shieldPose = guardHeld && shield ? shieldPose(f, shield) : null;
	const crouchHeld = !!input.down && f.grounded && !guardHeld || f.squat > 0 || f.pw?.kind === "rodada" && f.pw.phase === "wind";
	f.guard += ((guardHeld ? 1 : 0) - f.guard) * .22;
	f.crouch += ((crouchHeld ? 1 : 0) - f.crouch) * (f.squat > 0 ? .45 : .2);
	if (input.punch) f.buffer = {
		kind: f.grounded ? "arm" : "air",
		t: FIGHT.buffer
	};
	if (input.quad) f.buffer = {
		kind: input.quad[1] === "L" ? "kick" : f.grounded ? "arm" : "air",
		t: FIGHT.buffer,
		quad: input.quad,
		move: input.down && f.grounded ? input.quad[1] === "L" ? "sweep" : "upper" : "normal"
	};
	if (input.kick) f.buffer = {
		kind: "kick",
		t: FIGHT.buffer
	};
	if (f.rooted > 0) f.rooted--;
	if (input.up && f.grounded && !guardHeld && f.squat <= 0 && !busy && f.rooted <= 0) f.squat = f.jump > FIGHT.tryJump ? f.squatN : Math.round(f.squatN * 1.5);
	if (f.squat > 0 && --f.squat === 0 && f.grounded && !f.ko) {
		f.vy = Math.max(f.jump, FIGHT.tryJump);
		f.vx += input.x * f.speed * .4;
		f.grounded = false;
		m.events.push({
			type: "jump",
			who: i
		});
	}
	if (input.move && MOVES[input.move] && !busy && f.grounded && f.lock <= 0) {
		f.mv = {
			id: input.move,
			t: 0,
			hit: []
		};
		f.buffer = null;
		m.events.push({
			type: "move",
			who: i,
			id: input.move,
			tell: MOVES[input.move].tell
		});
	}
	if (f.mv) stepMove(m, i);
	else if (f.st.some((v) => v !== 1)) f.st.fill(1);
	if (!f.mv && f.model.absorb && f.guard > .02) for (const k of f.arms) f.st[k] = 1 + .7 * f.guard;
	if (f.mv && f.model.jelly && m.frame % (f.hp < FIGHT.phase2 ? 3 : 4) === 0) stepMove(m, i);
	if (f.buffer && canAct && !busy && !f.wobbly && f.guard < .3 && f.squat <= 0) {
		const combo = comboFor(f, f.buffer.kind);
		if (f.strikeCool <= 0 && f.lock <= 0 || combo) {
			const k = pickLimb(f, f.buffer.kind, !!combo, f.buffer.quad);
			if (k >= 0) {
				f.repeat = m.frame - f.lastStrikeF < FIGHT.repeat.window * (f.model.limbs[k].rigid || f.model.limbs[k].kind === "heavy" ? FIGHT.repeat.slow : 1) ? f.repeat + (combo ? 0 : 1) : 0;
				f.lastStrikeF = m.frame;
				startStrike(m, i, k, f.buffer.kind, combo, f.model.limbs[k].rigid ? "normal" : f.buffer.move);
				f.limbs[k].worn = Math.max(FIGHT.repeat.min, 1 - FIGHT.repeat.step * f.repeat) * (f.blind > 0 ? f.blindMul : 1);
				if (f.buffer.quad && f.held !== void 0 && !combo && !f.model.limbs[k].rigid) {
					f.limbs[k].hold = 0;
					f.limbs[k].holdQuad = f.buffer.quad;
				}
				f.buffer = null;
			}
		}
	}
	const U = FIGHT.powerUse;
	const wantPw = !!inp.power || f.pwBuf > 0;
	if (f.pwBuf > 0) f.pwBuf--;
	if (wantPw && canAct && f.model.power && f.grounded && f.squat <= 0 && !f.pw) {
		const mine = f.model.power === "queso";
		const remate = !!f.chain && f.chain.t > 0;
		const full = f.meter >= FIGHT.power.max;
		const halfKind = mine ? "olor" : f.model.power2;
		if ((full || halfKind && f.meter >= U.half) && (remate || !busy)) {
			f.meter -= full ? FIGHT.power.max : U.half;
			if (remate) {
				f.lock = 0;
				for (const q of f.limbs) if (q.phase !== "rest") {
					q.phase = "recover";
					q.t = FIGHT.recoverMax;
				}
			}
			const kind = full ? mine ? "trompo" : f.model.power : halfKind;
			f.pw = {
				kind,
				phase: "wind",
				t: 0,
				hit: false
			};
			f.buffer = null;
			f.pwBuf = 0;
			m.events.push({
				type: "power",
				who: i,
				kind,
				phase: "wind",
				use: full ? "super" : "remate"
			});
		}
	}
	if (f.pw) stepPower(m, i);
	if (f.roll !== 0 && f.pw?.phase !== "go") {
		const end = Math.ceil(f.roll / (Math.PI * 2) - 1e-6) * Math.PI * 2;
		f.roll = Math.min(end, f.roll + POWERS.rodada.spin * dt);
		if (f.roll >= end) f.roll = 0;
	}
	const gaitAmp = Math.abs(f.vx) > .01 && f.grounded ? FIGHT.gait * clamp(Math.abs(f.vx) / Math.max(f.speed, .001), .3, 1) : 0;
	const legLen = f.legs.length ? f.legs.reduce((s, k) => s + M.limbs[k].reach, 0) / f.legs.length : .02;
	f.gait += Math.abs(f.vx) * dt * Math.PI * 2 / (FIGHT.strideK * legLen);
	let react = 0;
	M.limbs.forEach((l, k) => {
		const s = f.limbs[k];
		if (f.ko) return koSettle(f, k);
		s.koQ = null;
		if (f.mv) {
			const q = movePose(f, k);
			s.w = scl(qToVec(qMul(q, qConj(s.q))), 1 / dt);
			s.q = q;
			return;
		}
		if (l.rigid) {
			if (s.phase !== "rest" && !(s.phase === "windup" && f.stun > 0)) s.t++;
			if (!l.through) {
				const G = FIGHT.swing.gesture;
				const a = s.phase === "windup" ? -G.back * Math.min(1, s.t / FIGHT.swing.windFrames) : s.phase === "strike" ? -G.back + (G.back + G.fwd) * Math.min(1, s.t / G.frames) : s.phase === "recover" ? G.fwd * Math.max(0, 1 - s.t / 14) : 0;
				const q = a ? qAxis(s.axis, a) : QI();
				s.w = scl(qToVec(qMul(q, qConj(s.q))), 1 / dt);
				s.q = q;
			}
			if (s.phase === "windup" && s.t >= FIGHT.swing.windFrames + s.charge) {
				s.phase = "strike";
				s.t = 0;
				if (f.swing) f.swing.t0 = f.twist;
				f.vx += f.facing * FIGHT.swing.lunge * (f.grounded ? 1 : .3);
			} else if (s.phase === "strike") {
				s.active = !s.landed && s.t < FIGHT.swing.strikeFrames && Math.max(Math.abs(f.wt), Math.abs(f.twistV)) > FIGHT.swing.activeW;
				if (s.t >= FIGHT.swing.strikeFrames || s.landed) endStrike(m, i, k);
			} else if (s.phase === "recover" && s.t > FIGHT.recoverMax) s.phase = "rest";
			return;
		}
		s.t++;
		if (s.slack > 0) s.slack--;
		const guided = (goal, g, boost = 1, ahead = 1.5) => {
			const lead = clamp(goal, s.phi - 1.5, s.phi + ahead);
			react += drive(f, k, qAxis(s.axis, lead), g, boost);
		};
		if (s.move !== "normal" && !s.landed && (s.phase === "strike" || s.phase === "windup" && s.t < FIGHT.dash.moveFrames) && f.grounded && f.rooted <= 0) {
			f.dash = 1;
			f.dashDir = f.facing;
		}
		if (s.phase === "windup") {
			const H = FIGHT.hold;
			if (s.hold >= 0 && !s.released) {
				if (f.held === s.holdQuad) s.hold++;
				else {
					s.released = true;
					if (s.hold < H.quick && l.kind !== "heavy") {
						s.power = H.quickMul;
						s.windup *= H.quickArc;
					}
				}
			}
			const charging = s.hold >= 0 && !s.released && s.hold < H.max;
			react += drive(f, k, qAxis(s.axis, clamp(s.windup, s.phi - 1.5, s.phi + 1.5) + (s.charge || charging ? Math.sin(s.t * 1.7) * FIGHT.charge.tremble : 0)), FIGHT.joint.windup);
			if (!charging && (Math.abs(s.phi - s.windup) < .12 && s.t >= FIGHT.windMin + s.charge || s.t > FIGHT.windMax + s.charge)) {
				if (s.hold >= H.quick) {
					s.power = 1 + (H.fullMul - 1) * clamp((s.hold - H.quick) / (H.max - H.quick), 0, 1);
					s.breaker = s.hold >= H.max;
				}
				s.phase = "strike";
				s.t = 0;
				f.vx += f.facing * FIGHT.lunge * (f.grounded ? 1 : .3) * (1 - f.crouch) * (l.role === "leg" ? .5 : 1);
			}
			return;
		}
		if (s.phase === "strike") {
			const phi0 = s.phi;
			const through = FIGHT.follow.angle + FIGHT.follow.k * (l.mass / M.bodyMass);
			guided(s.target + through, FIGHT.joint.strike, FIGHT.strikeBoost, (s.target - s.windup) / FIGHT.strikeMinFrames);
			s.active = !s.landed && phi0 < s.target - .12 && s.t < FIGHT.strikeMax;
			if (!s.active) endStrike(m, i, k);
			return;
		}
		if (s.phase === "recover" && s.follow > 0) {
			s.follow--;
			guided(s.target, FIGHT.joint.recover);
			return;
		}
		if (s.phase === "recover" && Math.abs(s.phi) > .45 && s.t < FIGHT.recoverMax) {
			guided(0, FIGHT.joint.recover);
			return;
		}
		s.active = false;
		if (s.phase === "recover" && s.t > FIGHT.recoverMax) s.phase = "rest";
		let target = QI();
		let g = s.phase === "recover" ? FIGHT.joint.recover : FIGHT.joint.rest;
		if (f.down > 12 || f.pw?.phase === "go" && f.pw.kind === "rodada") {
			const along = l.dir[1] >= 0 ? 1 : -1;
			const out = normv([
				l.dir[0] * .25,
				along,
				l.dir[2] * .25
			]);
			target = qFromTo(l.dir, out);
			g = FIGHT.joint.recover;
		} else if (l.role === "leg" && f.legs.length) {
			const n = f.legs.indexOf(k);
			const front = fwd(f, l.dir) >= 0 ? 1 : -1;
			let ang = gaitAmp * Math.sin(f.gait + n % 2 * Math.PI) + front * FIGHT.crouch * f.crouch;
			if (f.air > 5) ang = front * .35 + (f.vy > 0 ? -.15 : .1);
			else if (f.legs.length >= 2) {
				ang += FIGHT.legPlant * f.tilt;
				const kicking = f.legs.some((j) => j !== k && (f.limbs[j].phase === "windup" || f.limbs[j].phase === "strike"));
				const foot = fwd(f, posed(f.stance[k], l.pivot, addv(l.pivot, scl(l.dir, l.reach))));
				const gain = kicking ? FIGHT.support.kick : FIGHT.support.rest;
				if (s.phase === "rest" || s.phase === "recover") ang += clamp(gain * (f.comX - foot) / l.reach, -FIGHT.support.max, FIGHT.support.max);
			}
			target = qMul(qAxis(gaitAxis(f), ang), f.stance[k]);
			if (gaitAmp > 0 && f.air <= 5 && f.legs.length >= 2) {
				const ph = f.gait + n % 2 * Math.PI;
				const lift = FIGHT.gaitLift * Math.max(0, Math.cos(ph)) * (gaitAmp / FIGHT.gait);
				const fa = fwdAxis(f);
				const ga = gaitAxis(f);
				target = qMul(qAxis(fa, (Math.sign(dotv(l.pivot, ga)) || (n % 2 ? 1 : -1)) * (Math.sign(dotv(rot(qAxis(fa, 1), [
					0,
					-1,
					0
				]), ga)) || 1) * lift), target);
			}
		} else if (M.stance && l.role === "arm" && s.phase === "rest" && f.guard <= .02 && !f.shieldPose && f.pw?.kind === "rearme") {
			const want = f.pw.phase === "wind" ? addv(scl(fwdAxis(f), -.2), [
				0,
				1,
				0
			]) : addv(scl(fwdAxis(f), .6), [
				0,
				-.3 + .7 * Math.sin(f.pw.t * .22 + f.arms.indexOf(k) * Math.PI),
				0
			]);
			target = qFromTo(l.dir, normv(want));
			g = FIGHT.joint.windup;
		} else if (M.stance && l.role === "arm" && s.phase === "rest" && f.guard <= .02 && !f.shieldPose) {
			const n = f.arms.indexOf(k);
			const lead = n % 2 === 0;
			const dep = dotv(l.dir, gaitAxis(f));
			const breath = fighting ? .06 * Math.sin(m.frame * .07 + n) + .05 * Math.sin(f.gait) : 0;
			const [fw, up] = M.absorb ? [lead ? .8 : .55, lead ? -.45 : -.6] : M.jelly ? [0, -1] : [lead ? .8 : .45, lead ? .45 : .8];
			const want = normv(addv(addv(scl(fwdAxis(f), fw), [
				0,
				up + breath,
				0
			]), scl(gaitAxis(f), dep * .5)));
			target = qFromTo(l.dir, want);
			g = FIGHT.joint.guard;
		} else if (l.role === "arm" && f.guard > .02 && s.phase === "rest" && !f.shieldPose) {
			const n = f.arms.indexOf(k);
			Math.max(...M.body.map((b) => Math.max(fwd(f, b.a), fwd(f, b.b)) + b.r)) + (M.moves ? .008 : l.reach * .3);
			const top = Math.max(...M.body.map((b) => Math.max(b.a[1], b.b[1]) + b.r));
			const elbows = !!M.absorb;
			let gq;
			if (M.moves && !M.jelly) {
				const front = Math.max(...M.body.map((q) => Math.max(q.a[0], q.b[0]) + q.r));
				const side = Math.sign(l.pivot[2]) || (n % 2 ? 1 : -1);
				const tgt = elbows ? [
					front + .02,
					top * .3,
					side * .011
				] : n % 2 === 0 ? [
					front + .014,
					top * .8,
					-side * .004
				] : [
					front + .012,
					top * .02,
					-side * .006
				];
				const d = sub$1(tgt, l.pivot);
				gq = !elbows && n % 2 === 0 ? qFromTo(l.dir, normv(addv(scl(fwdAxis(f), .55), [
					0,
					1,
					0
				]))) : qFromTo(l.dir, lenv(d) > 1e-5 ? normv(d) : [
					1,
					0,
					0
				]);
			} else gq = elbows ? qFromTo(l.dir, normv(addv(scl(fwdAxis(f), 1), [
				0,
				n % 2 === 0 ? -.05 : -.25,
				0
			]))) : qFromTo(l.dir, normv(addv(scl(fwdAxis(f), n % 2 === 0 ? .55 : 1), [
				0,
				n % 2 === 0 ? 1 : -.15,
				0
			])));
			target = slerpI(gq, f.guard);
			g = FIGHT.joint.guard;
		} else if (f.air > 5 && l.role === "arm") target = qAxis(gaitAxis(f), .3);
		react += drive(f, k, target, g);
	});
	const pin = f.grounded ? contactPoint(f) : null;
	const pinOff = pin ? toWorld(f, pin)[0] - f.x : 0;
	{
		const base = M.yaw ?? FIGHT.stanceYaw;
		const T = FIGHT.twist;
		let want = 0;
		let rate = T.rate.rest;
		const sk = f.limbs.findIndex((q) => q.phase === "windup" || q.phase === "strike");
		if (sk >= 0 && !f.ko) {
			const l = M.limbs[sk];
			const sg = shoulderSign(f, l.pivot);
			const back = l.role === "arm" && shoulderSign(f, l.pivot) * Math.sign(base) < 0;
			const amt = l.rigid ? T.swing : l.role === "leg" ? T.kick : back ? T.armBack : T.arm;
			const front = l.role === "arm" && !l.rigid && !back;
			want = f.limbs[sk].phase === "windup" ? -sg * (front ? T.armWind : amt * T.wind) : sg * (front ? T.armFwd : amt);
			if (l.rigid) {
				let far = l.points[0];
				for (const q of l.points) if (Math.hypot(q.p[0], q.p[2]) > Math.hypot(far.p[0], far.p[2])) far = q;
				const beta = Math.atan2(-f.facing * far.p[2], far.p[0]);
				const dir = Math.sign(beta) || sg;
				want = (f.limbs[sk].phase === "windup" ? -dir * amt * T.wind : dir * Math.min(Math.abs(beta) + T.swingOver, T.swingMax)) - base;
			}
			rate = f.limbs[sk].phase === "windup" ? T.rate.windup : T.rate.strike;
		}
		const tw0 = f.twist;
		if (f.whirl > 0) {
			f.whirl += f.whirlV * dt;
			f.whirlV = Math.max(FIGHT.whirl.minSpeed * FIGHT.whirl.end, f.whirlV - f.whirlA * dt);
			if (f.whirl >= f.whirlD) {
				f.whirl = 0;
				f.twist = 0;
			}
		} else if (sk >= 0 && M.limbs[sk].rigid && f.limbs[sk].phase === "strike" && !f.ko) {
			const d = want - f.twist;
			const stepA = FIGHT.swing.turnSpeed * dt;
			f.twist += Math.sign(d) * Math.min(Math.abs(d), stepA);
			if (Math.abs(d) <= stepA && !f.limbs[sk].landed) {
				f.twistV = Math.sign(d) * FIGHT.swing.turnSpeed;
				endStrike(m, i, sk);
				f.whirl = Math.max(1e-4, stepA - Math.abs(d));
			}
		} else f.twist += (want - f.twist) * Math.min(1, rate * dt);
		if (!(f.whirl > 0 && tw0 === f.twist)) f.twistV = (f.twist - tw0) / dt;
		f.yaw = f.whirl > 0 || f.swing ? base + f.twist + (f.whirl > 0 ? f.whirlDir * f.whirl : 0) : clamp(base + f.twist, T.min, T.max);
		f.yc = Math.cos(f.yaw);
		f.ys = Math.sin(f.yaw);
	}
	const wantVx = canAct && f.rooted <= 0 ? input.x * f.speed * (1 - .65 * f.guard) * (1 - f.crouch) : 0;
	const acc = f.grounded ? FIGHT.groundAccel : FIGHT.airAccel;
	if (f.grounded || input.x !== 0) f.vx += clamp(wantVx - f.vx, -acc * dt, acc * dt);
	if (f.dash > 0) {
		f.dash--;
		f.vx = f.dashDir * FIGHT.dash.dist / (FIGHT.dash.frames * dt);
	}
	if (f.rooted > 0 && f.grounded) f.vx = 0;
	if (f.legs.length === 1 && f.grounded && canAct && input.x !== 0 && f.hopCool <= 0 && !busy) {
		f.vy = FIGHT.hopSpeed;
		f.grounded = false;
		f.hopCool = FIGHT.hopRest;
	}
	if (!f.grounded) f.vy -= G * dt * (f.ko ? FIGHT.koFall : 1);
	f.x += f.vx * dt;
	f.y += f.vy * dt;
	let comX = 0;
	M.limbs.forEach((l, k) => {
		const q = f.limbs[k].q;
		for (const p of l.points) if (!f.broken.includes(p.piece)) comX += p.m * fwd(f, posed(q, l.pivot, p.p));
	});
	for (const p of M.armor) if (!f.broken.includes(p.piece)) comX += p.m * fwd(f, p.p);
	comX /= M.mass;
	f.comX = comX;
	const W = M.mass * G;
	let tau = 0;
	if (f.down > 0) {
		const target = f.down > 12 ? -1.2 : 0;
		const K = W * FIGHT.balanceH * 3;
		tau = -K * (f.tilt - target) - 1.6 * Math.sqrt(K * f.It) * f.wt;
	} else if (f.ko) {
		const target = koTilt(f);
		const K = W * FIGHT.balanceH * 3 * FIGHT.koFall;
		tau = -K * (f.tilt - target) - 1.4 * Math.sqrt(K * f.It) * f.wt;
	} else {
		if (f.support && f.grounded) {
			const [lo, hi] = f.support;
			const out = clamp(comX - clamp(comX, lo, hi), -FIGHT.tipMax, FIGHT.tipMax);
			tau += W * (out * FIGHT.tipGain + (comX - (lo + hi) / 2) * FIGHT.leanGain);
		} else if (f.legs.length === 0 && f.grounded && Math.abs(f.vx) > .005) tau += W * FIGHT.balanceH * .5 * Math.sin(f.gait * 1.3);
		const K = W * FIGHT.balanceH * FIGHT.balanceK * (f.stun > 0 ? .6 : 1);
		let aim = -.12 * f.crouch + .1 * f.guard;
		let k = 1;
		if (f.shieldPose) aim = f.shieldPose.tilt * f.guard;
		const sk = f.limbs.findIndex((q, j) => !M.limbs[j].rigid && (q.phase === "windup" || q.phase === "strike"));
		if (sk >= 0) {
			const sg = M.limbs[sk].role === "leg" ? -1 : 1;
			aim += sg * (f.limbs[sk].phase === "windup" ? -FIGHT.bodyWind : FIGHT.bodyThrow);
		}
		if (f.swing) {
			const sp = f.limbs[f.swing.k];
			if (sp.phase === "windup") {
				aim = -f.swing.sign * FIGHT.swing.back;
				k = FIGHT.swing.backStiff;
			}
			if (sp.phase === "strike") {
				aim = f.swing.sign * FIGHT.swing.fwd;
				k = FIGHT.swing.stiff;
			}
		}
		if (f.grounded) tau += -K * k * (f.tilt - aim) - 2 * FIGHT.balanceZeta * Math.sqrt(K * k * f.It) * f.wt;
		else tau += -.3 * Math.sqrt(K * f.It) * f.wt;
	}
	tau += FIGHT.reactGain * react;
	f.wt += tau / f.It * dt;
	f.tilt += f.wt * dt;
	const lim = f.ko ? 3 : f.shieldPose ? Math.PI * .95 : FIGHT.maxTilt;
	if (Math.abs(f.tilt) > lim) {
		f.tilt = Math.sign(f.tilt) * lim;
		if (f.wt * f.tilt > 0) f.wt = 0;
	}
	if (pin) f.x -= toWorld(f, pin)[0] - f.x - pinOff;
	if (f.wobbly && !f.ko && Math.abs(f.tilt) > FIGHT.stumbleTilt) {
		f.wobbly = false;
		f.stun = Math.max(f.stun, FIGHT.stumbleFrames);
		m.events.push({
			type: "stumble",
			who: i
		});
	}
	for (let k = 0; k < f.cur.length; k++) f.prev[k].set(f.cur[k]);
	const before = f.grounded;
	if (settle(f, before && f.vy <= .02) && !before) m.events.push({
		type: "land",
		who: i
	});
	f.air = f.grounded ? 0 : f.air + 1;
	if (f.grounded) {
		if (wantVx === 0) f.vx *= 1 - Math.min(1, 6 * dt);
	}
	const lim2 = FIGHT.arenaHalf;
	if (Math.abs(f.x) > lim2) {
		f.x = Math.sign(f.x) * lim2;
		f.vx = 0;
	}
}
/** slerp desde la identidad. */
function slerpI(q, t) {
	const v = qToVec(q);
	const a = lenv(v);
	return a < 1e-9 ? QI() : qAxis(scl(v, 1 / a), a * t);
}
/** Distancia de (px, py) al segmento ab (mundo 2D). */
function segD(px, py, ax, ay, bx, by) {
	const vx = bx - ax;
	const vy = by - ay;
	const t = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1);
	return Math.hypot(px - ax - vx * t, py - ay - vy * t);
}
/** Distancia entre los segmentos pq y ab (mundo 2D): 0 si se cruzan. */
function segSegD(px, py, qx, qy, ax, ay, bx, by) {
	const side = (ox, oy, ux, uy, vx, vy) => (ux - ox) * (vy - oy) - (uy - oy) * (vx - ox);
	if (side(px, py, qx, qy, ax, ay) * side(px, py, qx, qy, bx, by) < 0 && side(ax, ay, bx, by, px, py) * side(ax, ay, bx, by, qx, qy) < 0) return 0;
	return Math.min(segD(px, py, ax, ay, bx, by), segD(qx, qy, ax, ay, bx, by), segD(ax, ay, px, py, qx, qy), segD(bx, by, px, py, qx, qy));
}
/** Puntos escudo del rival todavía en pie (mundo). */
function shieldPoints(f) {
	const out = [];
	const M = f.model;
	for (const p of M.armor) {
		if (p.kind !== "shield" || f.broken.includes(p.piece) || p.inside) continue;
		const w = toWorld(f, p.p);
		out.push({
			x: w[0],
			y: w[1],
			r: p.r,
			piece: p.piece
		});
	}
	M.limbs.forEach((l, k) => l.points.forEach((p, j) => {
		if (p.kind !== "shield" || f.broken.includes(p.piece) || p.inside) return;
		out.push({
			x: f.cur[k][2 * j],
			y: f.cur[k][2 * j + 1],
			r: p.r,
			piece: p.piece
		});
	}));
	return out;
}
function comY(f) {
	return f.y;
}
function resolveHits(m) {
	for (const i of [0, 1]) {
		const a = m.f[i];
		const b = m.f[1 - i];
		if (a.ko || b.ko || b.inv > 0 || b.down > 0 || b.juggle >= FIGHT.upper.juggle.length && !b.grounded) continue;
		const bodies = b.model.body.map((sh) => {
			const A = toWorld(b, sh.a);
			const B = toWorld(b, sh.b);
			return {
				ax: A[0],
				ay: A[1],
				bx: B[0],
				by: B[1],
				r: sh.r
			};
		});
		const shields = shieldPoints(b);
		const blockers = [];
		if (b.guard >= FIGHT.guardReady && b.grounded && !b.shieldPose) for (const k of b.arms) b.model.limbs[k].points.forEach((p, j) => {
			if (!p.inside) blockers.push({
				x: b.cur[k][2 * j],
				y: b.cur[k][2 * j + 1],
				r: p.r,
				limb: k
			});
		});
		a.model.limbs.forEach((l, k) => {
			const s = a.limbs[k];
			if (!s.active || s.landed) return;
			for (let j = 0; j < l.points.length; j++) {
				const p = l.points[j];
				if (p.inside || a.broken.includes(p.piece)) continue;
				const px = a.cur[k][2 * j];
				const py = a.cur[k][2 * j + 1];
				const ox = a.prev[k][2 * j];
				const oy = a.prev[k][2 * j + 1];
				const reach = p.r + FIGHT.hitPad;
				const blocker = blockers.find((q) => segD(q.x, q.y, ox, oy, px, py) < q.r + reach);
				let shield = null;
				if (!blocker) {
					for (const sp of shields) if (segD(sp.x, sp.y, ox, oy, px, py) < sp.r + reach) shield = sp.piece;
				}
				const legs = s.move === "sweep" && b.grounded && b.legs.some((q) => b.model.limbs[q].points.some((o, n) => !o.inside && segD(b.cur[q][2 * n], b.cur[q][2 * n + 1], ox, oy, px, py) < o.r + reach));
				const body = legs || !blocker && !shield && bodies.some((q) => segSegD(ox, oy, px, py, q.ax, q.ay, q.bx, q.by) < q.r + reach);
				if (!blocker && !shield && !body) continue;
				const vx = (px - a.prev[k][2 * j]) / dt - b.vx;
				const vy = (py - a.prev[k][2 * j + 1]) / dt - b.vy;
				const speed = Math.hypot(vx, vy);
				if (speed < FIGHT.minHitSpeed) continue;
				applyHit(m, i, k, j, px, py, speed, legs ? null : shield, blocker && !legs ? blocker.limb : null);
				return;
			}
		});
	}
}
function applyHit(m, i, k, j, px, py, speed, shield, blockedBy) {
	const a = m.f[i];
	const b = m.f[1 - i];
	const l = a.model.limbs[k];
	const s = a.limbs[k];
	const p = l.points[j];
	const r = lenv(sub$1(p.p, l.pivot));
	const I = inertia(a, k, s.axis);
	const mEff = l.rigid ? l.mass * FIGHT.swing.massShare : clamp(I / Math.max(r * r, 1e-8), .2 * l.mass, l.mass);
	const kind = p.kind === "shield" || l.kind === "heavy" ? l.kind : p.kind;
	const D = FIGHT.pieceDmg;
	let base = 0;
	for (const q of l.points) if (!q.inside) base = Math.max(base, D[q.tier] ?? D.default);
	const travel = l.rigid ? Math.abs(a.twist - (a.swing?.t0 ?? a.twist)) / FIGHT.dmgTwist : (s.phi - s.windup) / FIGHT.dmgArc;
	let dmg = base * clamp(travel, FIGHT.dmgTravel[0], FIGHT.dmgTravel[1]) * (l.role === "leg" ? FIGHT.legMul : 1);
	const chain = s.combo;
	if (chain === "CONTRA") dmg *= FIGHT.chain.mul.CONTRA;
	else if (chain) dmg *= Math.max(FIGHT.chain.floor, 1 - FIGHT.chain.scale * (a.chain?.n ?? 1));
	dmg *= s.worn * s.power;
	const own = b.mv && MOVES[b.mv.id].hits.at(-1);
	const open = !!own && b.mv.t > own.to && s.worn >= FIGHT.bleed.minWorn;
	if (open) dmg *= FIGHT.open;
	if (b.juggle >= 0 && !b.grounded) dmg *= FIGHT.upper.juggle[Math.min(b.juggle, FIGHT.upper.juggle.length - 1)];
	const fromFront = Math.sign(a.x - b.x || 1) === b.facing;
	const blocked = blockedBy !== null;
	if (blocked) {
		const bs = b.limbs[blockedBy];
		bs.w = [
			bs.w[0],
			bs.w[1],
			bs.w[2] + (py > b.y ? 1 : -1) * Math.min(30, speed * 12)
		];
	}
	if (shield) {
		dmg *= FIGHT.shieldPass;
		b.shields[shield] = (b.shields[shield] ?? 1) - 1;
		if (b.shields[shield] <= 0 && !b.broken.includes(shield)) {
			b.broken.push(shield);
			m.events.push({
				type: "shieldBreak",
				who: 1 - i,
				piece: shield,
				at: [px, py],
				vel: [a.facing * (.15 + speed * .2), .25]
			});
		}
	}
	const absorbed = !!b.model.absorb && !open && blockedBy === null && !shield && s.power < FIGHT.grains.burstPower && (kind !== "heavy" && !l.rigid || s.worn < FIGHT.bleed.minWorn);
	if (absorbed) {
		dmg *= FIGHT.grains.absorb;
		const thin = kind === "cut";
		a.lock = Math.max(a.lock, FIGHT.hitLock + (thin ? 0 : FIGHT.grains.stuck));
		if (thin && s.worn >= FIGHT.bleed.minWorn && b.bleed.length < FIGHT.bleed.max) b.bleed.push(FIGHT.bleed.frames);
		m.events.push({
			type: "absorb",
			who: 1 - i,
			at: [px, py]
		});
	} else if (b.model.absorb && blockedBy === null) {
		const n = Math.max(1, Math.round(dmg));
		const pile = {
			id: m.nextShot++,
			x: clamp(b.x - a.facing * (FIGHT.grains.spill + .006 * (n % 3)), -FIGHT.arenaHalf, FIGHT.arenaHalf),
			n,
			t: 0
		};
		m.piles.push(pile);
		m.events.push({
			type: "grains",
			who: 1 - i,
			at: [px, py],
			n,
			pile: pile.id,
			x: pile.x
		});
	}
	let parry = false;
	if (blocked && b.guardT <= FIGHT.parry.window) {
		parry = true;
		dmg = 0;
		a.lock = Math.max(a.lock, FIGHT.parry.open);
		b.meter = Math.min(FIGHT.power.max, b.meter + FIGHT.parry.meter);
		m.events.push({
			type: "parry",
			who: 1 - i
		});
	} else if (blocked) {
		b.blocks = b.blocks.filter((t) => m.frame - t < FIGHT.guardBreak.window);
		b.blocks.push(m.frame);
		if (s.breaker || l.rigid || b.blocks.length >= FIGHT.guardBreak.blocks) {
			b.guardBreak = FIGHT.guardBreak.frames;
			b.blocks = [];
			m.events.push({
				type: "guardBreak",
				who: 1 - i
			});
		}
	}
	if (blocked) {
		if (!parry) dmg *= FIGHT.chip;
		b.block = FIGHT.blockstun;
		b.counter = FIGHT.blockstun + FIGHT.chain.counterWindow;
		a.lock = Math.max(a.lock, FIGHT.blockedLock);
		a.chain = null;
	} else if (absorbed) a.chain = null;
	else {
		a.chain = {
			n: (a.chain && a.chain.t > 0 ? a.chain.n : 0) + 1,
			last: l.role === "leg" && !l.rigid ? "kick" : "arm",
			t: FIGHT.chain.window
		};
		b.chain = null;
		if (!(!!b.mv && !open && s.worn < FIGHT.bleed.minWorn && kind !== "heavy")) {
			b.squat = 0;
			b.stun = b.wall > 0 ? 0 : Math.round(FIGHT.hitstun.base + FIGHT.hitstun.k * dmg);
			if (b.wall <= 0) interrupt(b);
			b.buffer = null;
			b.mv = null;
		}
		if (kind === "heavy") {
			b.dizzy += dmg;
			if (b.dizzy >= FIGHT.dizzyMax) {
				b.dizzy = 0;
				b.stun = FIGHT.dizzyFrames;
				b.dizzyT = FIGHT.dizzyFrames;
				m.events.push({
					type: "dizzy",
					who: 1 - i
				});
			}
		}
		if (kind === "cut" && s.worn >= FIGHT.bleed.minWorn && b.bleed.length < FIGHT.bleed.max) b.bleed.push(FIGHT.bleed.frames);
		if (b.juggle >= 0 && !b.grounded) b.juggle++;
	}
	if (!blocked && s.move === "sweep" && b.grounded) {
		b.down = FIGHT.sweepDown;
		b.mv = null;
		m.events.push({
			type: "down",
			who: 1 - i
		});
	}
	dmg = soak(m, b, dmg);
	b.hp = Math.max(0, b.hp - dmg);
	b.lastHurt = m.frame;
	a.meter = Math.min(FIGHT.power.max, a.meter + dmg * FIGHT.power.onHit * (blocked ? FIGHT.power.blockedMul : 1));
	b.meter = Math.min(FIGHT.power.max, b.meter + dmg * FIGHT.power.onHurt);
	const kb = clamp(FIGHT.knockback * mEff * speed / b.model.mass, FIGHT.kbClamp[0], FIGHT.kbClamp[1]) * (blocked ? .45 : 1) * (chain === "RÁFAGA" ? 1.4 : 1);
	b.vx = a.facing * kb * (b.wall > 0 ? 0 : 1);
	if (a.vx * a.facing > 0) a.vx = 0;
	a.vx -= a.facing * clamp(FIGHT.impactBack * mEff * speed / a.model.mass, .015, .08);
	if (!blocked && b.model.jelly && s.power >= 1.3) {
		b.vx *= FIGHT.bounce.kb;
		b.vy = Math.max(b.vy, FIGHT.bounce.up);
	}
	if (!blocked) {
		b.vy = Math.max(b.vy, kb * FIGHT.kbUp);
		b.grounded = false;
		if (s.move === "upper" && b.juggle < 0) {
			b.vy = FIGHT.upper.lift;
			b.juggle = 0;
			m.events.push({
				type: "launch",
				who: 1 - i
			});
		}
	}
	const h = (py - comY(b)) / FIGHT.balanceH;
	b.wt += -FIGHT.hitTilt * kb * clamp(h, -1.5, 1.5) * (fromFront ? 1 : -1) * (blocked ? .3 : 1);
	s.w = scl(s.w, -FIGHT.recoil);
	s.landed = true;
	s.active = false;
	s.phase = "recover";
	s.t = 0;
	a.lock = Math.max(a.lock, FIGHT.hitLock);
	a.combo = m.frame - a.lastHit < FIGHT.comboWindow && !blocked ? a.combo + 1 : 1;
	a.lastHit = m.frame;
	m.hitstop = Math.min(FIGHT.hitstop.max, Math.round(FIGHT.hitstop.base + FIGHT.hitstop.k * dmg) + (open && !blocked ? 3 : 0));
	m.events.push({
		type: "hit",
		by: i,
		at: [px, py],
		damage: dmg,
		kind,
		blocked,
		shield: !!shield,
		shieldPiece: shield,
		piece: p.piece,
		speed,
		combo: a.combo,
		heavy: kind === "heavy",
		chain: blocked ? null : chain,
		open: open && !blocked
	});
}
/** Los cuerpos no se atraviesan (las extremidades sí pasan por delante y por detrás). */
function separate(m) {
	const [a, b] = m.f;
	const ra = Math.max(...a.model.body.map((s) => s.r));
	const rb = Math.max(...b.model.body.map((s) => s.r));
	const d = b.x - a.x;
	const gap = ra + rb + FIGHT.bodyGap;
	if (Math.abs(d) < gap && Math.abs(a.y - b.y) < .05) {
		const push = (gap - Math.abs(d)) / 2;
		const sgn = d >= 0 ? 1 : -1;
		a.x -= sgn * push;
		b.x += sgn * push;
	}
}
/** Un paso (1/60 s). Muta `m` y deja los eventos de este paso en `m.events`. */
function stepMatch(m, inputs) {
	m.events = [];
	if (m.hitstop > 0) {
		m.hitstop--;
		m.f.forEach((f, i) => {
			if (m.phase !== "fight" || f.ko) return;
			if (inputs[i].punch) f.buffer = {
				kind: f.grounded ? "arm" : "air",
				t: FIGHT.buffer
			};
			const q = inputs[i].quad;
			if (q) f.buffer = {
				kind: q[1] === "L" ? "kick" : f.grounded ? "arm" : "air",
				t: FIGHT.buffer,
				quad: q,
				move: inputs[i].down && f.grounded ? q[1] === "L" ? "sweep" : "upper" : "normal"
			};
			if (inputs[i].kick) f.buffer = {
				kind: "kick",
				t: FIGHT.buffer
			};
			if (inputs[i].power) f.pwBuf = FIGHT.buffer;
		});
		return;
	}
	m.frame++;
	m.phaseT++;
	if (m.phase === "intro" && m.phaseT >= FIGHT.introFrames) {
		m.phase = "fight";
		m.phaseT = 0;
		m.events.push({ type: "fight" });
	}
	const play = m.phase === "fight";
	stepFighter(m, 0, play ? inputs[0] : IDLE);
	stepFighter(m, 1, play ? inputs[1] : IDLE);
	separate(m);
	if (play) {
		resolveHits(m);
		stepShots(m);
		stepZones(m);
		stepGround(m);
		stepPiles(m);
		for (const f of m.f) {
			const rg = f.model.regen;
			if (rg && !f.ko && m.frame - f.lastHurt > rg.delay) f.hp = Math.min(FIGHT.hp, f.hp + rg.hps * dt);
			for (let k = f.bleed.length - 1; k >= 0; k--) {
				f.hp = Math.max(0, f.hp - FIGHT.bleed.dps * dt);
				if (--f.bleed[k] <= 0) f.bleed.splice(k, 1);
			}
		}
		m.timer--;
		const dead = m.f.map((f) => f.hp <= 0);
		if (dead[0] || dead[1]) {
			m.phase = "ko";
			m.phaseT = 0;
			m.f.forEach((f, i) => {
				if (dead[i]) {
					f.ko = true;
					f.wt = -3;
					m.events.push({
						type: "ko",
						who: i
					});
				}
			});
			m.roundWinner = dead[0] && dead[1] ? "draw" : dead[0] ? 1 : 0;
		} else if (m.timer <= 0) {
			m.phase = "ko";
			m.phaseT = FIGHT.koFrames;
			const [h0, h1] = [m.f[0].hp, m.f[1].hp];
			m.roundWinner = Math.abs(h0 - h1) < 1e-9 ? "draw" : h0 > h1 ? 0 : 1;
		}
		if (m.phase === "ko") {
			m.shots = [];
			m.zones = [];
			m.roots = [];
		}
		if (m.phase === "ko") for (const f of m.f) {
			f.pw = null;
			f.mv = null;
			f.buffer = null;
			f.chain = null;
			for (const q of f.limbs) if (q.phase === "windup" || q.phase === "strike") {
				q.phase = "recover";
				q.t = 0;
			}
		}
	}
	if (m.phase === "ko" && m.phaseT >= FIGHT.koFrames) {
		m.phase = "end";
		m.phaseT = 0;
		const w = m.roundWinner ?? "draw";
		if (w !== "draw") m.wins[w]++;
		m.events.push({
			type: "roundEnd",
			winner: w,
			reason: m.f.some((f) => f.ko) ? "ko" : "time"
		});
	}
	if (m.phase === "end" && m.phaseT >= FIGHT.endFrames) {
		const champ = m.wins.findIndex((w) => w >= FIGHT.roundsToWin);
		if (champ >= 0) {
			m.phase = "over";
			m.phaseT = 0;
			m.winner = champ;
			m.events.push({
				type: "matchEnd",
				winner: champ
			});
		} else {
			m.round++;
			resetRound(m);
		}
	}
}
//#endregion
//#region src/creature/math/vec.ts
const sub = (a, b) => [
	a[0] - b[0],
	a[1] - b[1],
	a[2] - b[2]
];
const scale = (a, k) => [
	a[0] * k,
	a[1] * k,
	a[2] * k
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
	a[1] * b[2] - a[2] * b[1],
	a[2] * b[0] - a[0] * b[2],
	a[0] * b[1] - a[1] * b[0]
];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const dist = (a, b) => len(sub(a, b));
const norm = (a) => {
	const l = len(a);
	return l < 1e-12 ? [
		0,
		0,
		0
	] : [
		a[0] / l,
		a[1] / l,
		a[2] / l
	];
};
const lerp = (a, b, t) => [
	a[0] + (b[0] - a[0]) * t,
	a[1] + (b[1] - a[1]) * t,
	a[2] + (b[2] - a[2]) * t
];
const mid = (a, b) => lerp(a, b, .5);
//#endregion
//#region src/creature/math/basis.ts
/** Ortonormaliza (frente manda; `up` se corrige para ser perpendicular al frente). */
function makeBasis(front, up) {
	const f = norm(front);
	let u = norm(sub(up, scale(f, dot(up, f))));
	if (Math.hypot(u[0], u[1], u[2]) < 1e-9) u = norm(sub([
		0,
		1,
		0
	], scale(f, f[1])));
	if (Math.hypot(u[0], u[1], u[2]) < 1e-9) u = norm(sub([
		1,
		0,
		0
	], scale(f, f[0])));
	return {
		f,
		u,
		s: norm(cross(f, u))
	};
}
//#endregion
//#region src/creature/zones.ts
/**
* Secciones del chizito, compartidas por el constructor (la línea punteada y los carteles) y la pelea (qué es brazo y qué es
* pierna). Sin imports: lo usan el juego y el intérprete.
*
* A lo largo del eje largo (desde el centro, en fracción de medio largo): abajo de `legBelow` = PIERNAS (el 37 % de abajo: con
* el 25 % la punta redonda se comía casi toda la sección y lo que uno ponía de pierna salía brazo),
* arriba de `headAbove` = CABEZA (no es brazo: escudo, un chupetín porque sí), el resto = BRAZOS. Izquierda y derecha, como
* se ve el chizito al armarlo (de frente, con la cara de la F hacia uno): izquierda = +Y del chizito raíz.
*/
const ZONES = {
	legBelow: -.25,
	headAbove: .62
};
const zoneOf = (along, half) => along < ZONES.legBelow * half ? "leg" : along > ZONES.headAbove * half ? "head" : "arm";
//#endregion
//#region src/creature/fight/fighter.ts
const ROD_TYPES = /* @__PURE__ */ new Set([
	"palito",
	"escarbadientes",
	"palito-selva",
	"chupetin"
]);
const SHIELD_TYPES = /* @__PURE__ */ new Set(["papita", "nacho"]);
/** Gramos → kg según la tabla de la realidad (chat de mecánicas). */
function pieceMass(p) {
	const key = p.variant ? `${p.type}:${p.variant}` : p.type;
	return (FIGHT.massGrams[key] ?? FIGHT.massGrams[p.type] ?? FIGHT.massGrams.default) / 1e3;
}
function pieceKind(p) {
	if (SHIELD_TYPES.has(p.type)) return "shield";
	if (p.type === "escarbadientes") return "cut";
	if (p.type === "aceituna" || p.type === "chupetin-caramelo") return "heavy";
	return "light";
}
const STEP = .005;
const addS = (a, d, k) => [
	a[0] + d[0] * k,
	a[1] + d[1] * k,
	a[2] + d[2] * k
];
/** Reparte la masa de una pieza en puntos a lo largo de su forma (en el marco que devuelve `L`). */
function sample(p, L, coreInside) {
	const m = pieceMass(p);
	const kind = pieceKind(p);
	const sh = p.shape;
	const raw = [];
	if (sh.kind === "capsule") {
		const n = Math.max(2, Math.ceil(dist(sh.a, sh.b) / STEP) + 1);
		for (let i = 0; i < n; i++) {
			const t = i / (n - 1);
			raw.push({
				v: [
					sh.a[0] + (sh.b[0] - sh.a[0]) * t,
					sh.a[1] + (sh.b[1] - sh.a[1]) * t,
					sh.a[2] + (sh.b[2] - sh.a[2]) * t
				],
				r: Math.max(sh.radius, .0016)
			});
		}
	} else if (sh.kind === "disc") {
		raw.push({
			v: sh.center,
			r: sh.radius * .45
		});
		const n = norm(sh.normal);
		const e1 = norm(Math.abs(n[0]) < .9 ? cross(n, [
			1,
			0,
			0
		]) : cross(n, [
			0,
			1,
			0
		]));
		const e2 = cross(n, e1);
		for (let k = 0; k < 8; k++) {
			const a = k / 8 * Math.PI * 2;
			const c = Math.cos(a) * sh.radius * .72;
			const s = Math.sin(a) * sh.radius * .72;
			raw.push({
				v: [
					sh.center[0] + e1[0] * c + e2[0] * s,
					sh.center[1] + e1[1] * c + e2[1] * s,
					sh.center[2] + e1[2] * c + e2[2] * s
				],
				r: sh.radius * .3
			});
		}
	} else return [];
	const tier = p.type === "chupetin-caramelo" ? "chupetin" : p.variant ? `${p.type}:${p.variant}` : p.type;
	return raw.map((q) => ({
		p: L(q.v),
		m: m / raw.length,
		r: q.r,
		piece: p.id,
		kind,
		inside: coreInside(q.v),
		tier
	}));
}
/** Distancia de un punto al segmento ab. */
function segDist(p, a, b) {
	const ab = sub(b, a);
	const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
	return dist(p, [
		a[0] + ab[0] * t,
		a[1] + ab[1] * t,
		a[2] + ab[2] * t
	]);
}
/**
* Luchador a partir de la criatura armada (el snapshot que ya produce el resolver del constructor). `loose` (la aventura): toda vara
* se articula, también el chupetín y la que atraviesa (en la pelea son fijas y pegan con el cuerpo entero; caminando, sólo temblaban).
*/
function fighterFromSnapshot(s, name = "TU CHIZITO", loose = false) {
	const basis = makeBasis(s.orientation.front, s.orientation.up);
	const core = s.pieces.find((p) => p.id === s.coreId);
	if (!core || core.shape.kind !== "capsule") throw new Error("la criatura no tiene chizito raíz");
	const half0 = dist(core.shape.a, core.shape.b) / 2;
	const ax = norm(sub(core.shape.b, core.shape.a));
	const r0 = Math.min(core.shape.radius, half0 * .95);
	const cs = {
		a: addS(core.shape.a, ax, r0),
		b: addS(core.shape.b, ax, -r0),
		radius: r0
	};
	const origin = mid(cs.a, cs.b);
	const L = (v) => {
		const d = sub(v, origin);
		return [
			dot(d, basis.f),
			dot(d, basis.u),
			dot(d, basis.s)
		];
	};
	const inside = (v) => segDist(v, cs.a, cs.b) < cs.radius * .98;
	const byId = new Map(s.pieces.map((p) => [p.id, p]));
	const kids = /* @__PURE__ */ new Map();
	for (const l of s.links) {
		const arr = kids.get(l.parentId) ?? [];
		arr.push(l);
		kids.set(l.parentId, arr);
	}
	const subtree = (id) => [id, ...(kids.get(id) ?? []).flatMap((l) => subtree(l.childId))];
	const half = half0;
	const limbs = [];
	const armor = [];
	const shields = {};
	const walk = (parentId) => {
		for (const link of kids.get(parentId) ?? []) {
			const piece = byId.get(link.childId);
			if (!piece || piece.cosmetic || link.mode === "paint") continue;
			if (SHIELD_TYPES.has(piece.type)) shields[piece.id] = FIGHT.shieldHits[piece.type];
			if (!ROD_TYPES.has(piece.type)) {
				armor.push(...sample(piece, L, inside));
				walk(piece.id);
				continue;
			}
			const ids = subtree(piece.id);
			for (const id of ids) {
				const q = byId.get(id);
				if (q && SHIELD_TYPES.has(q.type)) shields[q.id] = FIGHT.shieldHits[q.type];
			}
			const points = ids.flatMap((id) => {
				const q = byId.get(id);
				return q && !q.cosmetic ? sample(q, L, parentId === s.coreId ? inside : () => false) : [];
			});
			const out = points.filter((q) => !q.inside);
			const through = !!link.exit && link.exit.freeTip > FIGHT.throughMin && parentId === s.coreId;
			const pivot = L(link.anchor);
			let far = out[0];
			for (const q of out) if (dist(q.p, pivot) > dist(far.p, pivot)) far = q;
			const reach = far ? dist(far.p, pivot) : 0;
			if (reach < FIGHT.minReach && !through) {
				armor.push(...points.map((q) => ({
					...q,
					kind: q.kind === "shield" ? q.kind : "light"
				})));
				continue;
			}
			const dir = norm(sub(far.p, pivot));
			const role = zoneOf(pivot[1], half);
			const rigid = role === "head" || !loose && (through || ids.some((id) => byId.get(id)?.type === "chupetin"));
			const mass = points.reduce((a, q) => a + q.m, 0);
			const kinds = new Set(points.map((q) => q.kind));
			const kind = kinds.has("heavy") ? "heavy" : kinds.has("cut") ? "cut" : "light";
			const names = ids.map((id) => byId.get(id)?.type).filter((t) => !!t && t !== "ketchup");
			limbs.push({
				id: piece.id,
				pieceIds: ids,
				role,
				side: pivot[2] + dir[2] * reach * .5 >= 0 ? "L" : "R",
				rigid,
				carry: (FIGHT.legCarryGrams[piece.type] ?? FIGHT.legCarryGrams.default) / 1e3,
				...FIGHT.legKind[piece.type] ?? FIGHT.legKind.default,
				pivot,
				dir,
				reach,
				mass,
				points,
				through,
				kind,
				clip: rigid || through ? null : {
					point: link.anchor,
					normal: link.axis
				},
				label: [...new Set(names)].join(" + ")
			});
		}
	};
	walk(s.coreId);
	const bodyMass = FIGHT.massGrams.chizito / 1e3;
	const mass = bodyMass + armor.reduce((a, q) => a + q.m, 0) + limbs.reduce((a, l) => a + l.mass, 0);
	return {
		name,
		basis,
		origin,
		body: [{
			a: L(cs.a),
			b: L(cs.b),
			r: cs.radius
		}],
		bodyMass,
		armor,
		limbs,
		mass,
		shields
	};
}
/** m por unidad del boceto (1 unidad ≈ 100 px): el brócoli mide ≈ 8 cm. */
const BROCCOLI_K = .021;
/** Altura (unidades del boceto) del centro del tronco: origen local del brócoli. */
const BROCCOLI_CY = 2.09;
/** Extremidades del brócoli (boceto 2D, de frente a la cámara): de dónde salen (dentro del tronco) y adónde llegan. Mismo orden que las mallas de `createBrocoli`. */
const SKETCH = [
	{
		id: "armL",
		arm: true,
		from: [-.24, 2.29],
		to: [-1.44, 1.61]
	},
	{
		id: "armR",
		arm: true,
		from: [.24, 2.29],
		to: [1.44, 1.61]
	},
	{
		id: "legL",
		arm: false,
		from: [-.16, 1.53],
		to: [-.38, .05]
	},
	{
		id: "legR",
		arm: false,
		from: [.16, 1.53],
		to: [.38, .05]
	}
];
/** El brócoli malvado como luchador: tronco + copa, brazos y piernas de zanahoria (gruesas afuera). */
function broccoliFighter(_level = 1) {
	const K = BROCCOLI_K;
	const P = (x, y, z = 0) => [
		z * K,
		(y - BROCCOLI_CY) * K,
		-x * K
	];
	const carrotG = FIGHT.broccoli.carrotGrams / 1e3;
	const limbs = SKETCH.map((sk) => {
		const a = P(sk.from[0], sk.from[1]);
		const b = P(sk.to[0], sk.to[1]);
		const n = Math.max(3, Math.ceil(dist(a, b) / STEP) + 1);
		const points = [];
		const wsum = Array.from({ length: n }, (_, i) => .3 + i / (n - 1)).reduce((x, y) => x + y, 0);
		for (let i = 0; i < n; i++) {
			const t = i / (n - 1);
			const p = [
				a[0] + (b[0] - a[0]) * t,
				a[1] + (b[1] - a[1]) * t,
				a[2] + (b[2] - a[2]) * t
			];
			const inTrunk = Math.hypot(p[0], p[2]) < .33 * K && p[1] > P(0, 1.45)[1];
			points.push({
				p,
				m: carrotG * (.3 + t) / wsum,
				r: (.03 + .08 * t) * K + 6e-4,
				piece: sk.id,
				kind: "light",
				inside: inTrunk,
				tier: "zanahoria"
			});
		}
		return {
			id: sk.id,
			pieceIds: [sk.id],
			role: sk.arm ? "arm" : "leg",
			side: sk.from[0] < 0 ? "L" : "R",
			rigid: false,
			carry: FIGHT.broccoli.carrotCarryGrams / 1e3,
			...FIGHT.legKind.zanahoria,
			pivot: a,
			dir: norm(sub(b, a)),
			reach: len(sub(b, a)),
			mass: carrotG,
			points,
			through: false,
			kind: "light",
			clip: null,
			label: "zanahoria"
		};
	});
	const bodyMass = FIGHT.broccoli.bodyGrams / 1e3;
	return {
		name: "EL BROCOLOCO",
		basis: {
			f: [
				0,
				0,
				1
			],
			u: [
				0,
				1,
				0
			],
			s: [
				-1,
				0,
				0
			]
		},
		origin: [
			0,
			0,
			0
		],
		body: [{
			a: P(0, 1.5),
			b: P(0, 2.75),
			r: .34 * K
		}, {
			a: P(-.6, 3.25),
			b: P(.6, 3.25),
			r: .6 * K
		}],
		bodyMass,
		armor: [],
		limbs,
		mass: bodyMass + limbs.reduce((s, l) => s + l.mass, 0),
		shields: {},
		stance: true,
		faceAt: {
			mouth: .44,
			eyes: .63
		},
		yaw: FIGHT.broccoli.yaw,
		power: "raices",
		power2: "arbolitos",
		moves: RIVAL_MOVES["EL BROCOLOCO"]
	};
}
/** HUEVO REDURO (nivel 2): pelado y gelatinoso, brazos LARGOS de espárrago (más alcance) y menos defensa. */
const EGG = {
	key: "huevo",
	name: "EL HUEVO REDURO",
	cy: .044,
	body: [{
		a: [0, .035],
		b: [0, .053],
		r: .0185
	}],
	shell: {
		rx: .0195,
		ry: .026,
		rz: .0195
	},
	limbs: [
		{
			id: "armL",
			arm: true,
			from: [
				-.012,
				.05,
				0
			],
			to: [
				-.07,
				.034,
				0
			],
			r0: .0036,
			r1: .004
		},
		{
			id: "armR",
			arm: true,
			from: [
				.012,
				.05,
				0
			],
			to: [
				.07,
				.034,
				0
			],
			r0: .0036,
			r1: .004
		},
		{
			id: "legL",
			arm: false,
			from: [
				-.008,
				.027,
				0
			],
			to: [
				-.01,
				0,
				0
			],
			r0: .0045,
			r1: .0045
		},
		{
			id: "legR",
			arm: false,
			from: [
				.008,
				.027,
				0
			],
			to: [
				.01,
				0,
				0
			],
			r0: .0045,
			r1: .0045
		}
	],
	bodyGrams: 7,
	armGrams: .6,
	legGrams: 1,
	carryGrams: 9,
	legKind: {
		power: 1.2,
		quick: 1.35
	},
	armKind: "light",
	armorMul: 1.05,
	faceAt: {
		mouth: .39,
		eyes: .6
	},
	yaw: .58,
	label: {
		arm: "espárrago",
		leg: "espárrago"
	},
	power: "cascaras",
	power2: "rodada",
	jelly: true
};
/** MONSTRUO DE QUINOA (nivel 3): enorme y compacto (recibe poco), brazos pesados y el poder de REARMARSE si no le pegan. */
const QUINOA = {
	key: "quinoa",
	name: "EL MONSTRUO DE QUINOA",
	cy: .04,
	body: [{
		a: [0, .031],
		b: [0, .049],
		r: .027
	}],
	shell: {
		rx: .03,
		ry: .027,
		rz: .025
	},
	limbs: [
		{
			id: "armL",
			arm: true,
			from: [
				-.02,
				.048,
				0
			],
			to: [
				-.054,
				.027,
				0
			],
			r0: .0075,
			r1: .0095
		},
		{
			id: "armR",
			arm: true,
			from: [
				.02,
				.048,
				0
			],
			to: [
				.054,
				.027,
				0
			],
			r0: .0075,
			r1: .0095
		},
		{
			id: "legL",
			arm: false,
			from: [
				-.012,
				.021,
				0
			],
			to: [
				-.014,
				0,
				0
			],
			r0: .009,
			r1: .0095
		},
		{
			id: "legR",
			arm: false,
			from: [
				.012,
				.021,
				0
			],
			to: [
				.014,
				0,
				0
			],
			r0: .009,
			r1: .0095
		}
	],
	bodyGrams: 16,
	armGrams: 2.4,
	legGrams: 1.6,
	carryGrams: 14,
	legKind: {
		power: 1.5,
		quick: .75
	},
	armKind: "heavy",
	armorMul: .78,
	absorb: true,
	faceAt: {
		mouth: .44,
		eyes: .67
	},
	yaw: .58,
	label: {
		arm: "puño de quinoa",
		leg: "pata de quinoa"
	},
	power: "avalancha",
	power2: "rearme"
};
/** Un rival de nivel 2 o 3 como luchador (mismo marco que el brócoli: el frente es la cara, +Z del modelo). */
function rivalFromSpec(spec) {
	const P = (x, y, z = 0) => [
		z,
		y - spec.cy,
		-x
	];
	const inBody = (p) => {
		const { rx, ry, rz } = spec.shell;
		return (p[2] / rx) ** 2 + (p[1] / ry) ** 2 + (p[0] / rz) ** 2 < .92;
	};
	const limbs = spec.limbs.map((sk) => {
		const a = P(sk.from[0], sk.from[1], sk.from[2]);
		const b = P(sk.to[0], sk.to[1], sk.to[2]);
		const n = Math.max(3, Math.ceil(dist(a, b) / STEP) + 1);
		const g = (sk.arm ? spec.armGrams : spec.legGrams) / 1e3;
		const points = [];
		for (let i = 0; i < n; i++) {
			const t = i / (n - 1);
			const p = [
				a[0] + (b[0] - a[0]) * t,
				a[1] + (b[1] - a[1]) * t,
				a[2] + (b[2] - a[2]) * t
			];
			points.push({
				p,
				m: g / n,
				r: sk.r0 + (sk.r1 - sk.r0) * t + 6e-4,
				piece: sk.id,
				kind: sk.arm ? spec.armKind : "light",
				inside: inBody(p),
				tier: spec.key
			});
		}
		return {
			id: sk.id,
			pieceIds: [sk.id],
			role: sk.arm ? "arm" : "leg",
			side: sk.from[0] < 0 ? "L" : "R",
			rigid: false,
			carry: spec.carryGrams / 1e3,
			...spec.legKind,
			pivot: a,
			dir: norm(sub(b, a)),
			reach: len(sub(b, a)),
			mass: g,
			points,
			through: false,
			kind: sk.arm ? spec.armKind : "light",
			clip: null,
			label: sk.arm ? spec.label.arm : spec.label.leg
		};
	});
	const bodyMass = spec.bodyGrams / 1e3;
	return {
		moves: RIVAL_MOVES[spec.name],
		name: spec.name,
		basis: {
			f: [
				0,
				0,
				1
			],
			u: [
				0,
				1,
				0
			],
			s: [
				-1,
				0,
				0
			]
		},
		origin: [
			0,
			0,
			0
		],
		body: spec.body.map((c) => ({
			a: P(c.a[0], c.a[1]),
			b: P(c.b[0], c.b[1]),
			r: c.r
		})),
		bodyMass,
		armor: [],
		limbs,
		mass: bodyMass + limbs.reduce((sum, l) => sum + l.mass, 0),
		shields: {},
		stance: true,
		armorMul: spec.armorMul,
		regen: spec.regen,
		faceAt: spec.faceAt,
		yaw: spec.yaw,
		power: spec.power,
		power2: spec.power2,
		jelly: spec.jelly,
		absorb: spec.absorb
	};
}
/** El rival de cada nivel: 1 EL BROCOLOCO, 2 HUEVO REDURO, 3 MONSTRUO DE QUINOA. */
function rivalFighter(level) {
	if (level >= 3) return rivalFromSpec(QUINOA);
	if (level === 2) return rivalFromSpec(EGG);
	return broccoliFighter(1);
}
//#endregion
//#region src/creature/fight/run.ts
/** Puntos (propuesta del plan, ajustable). */
const SCORE = {
	base: 100,
	lifeMax: 100,
	sweep: 50,
	timeMax: 90,
	perfect: 100,
	complete: 1.25
};
/** TU CHIZITO tal como pelea (el mismo armado en el juego y en el servidor). */
function playerModel(snap) {
	const f = fighterFromSnapshot(snap, "TU CHIZITO");
	f.power = "queso";
	return f;
}
/** Se le pasa la pelea después de cada `stepMatch`: anota cada round (vida, reloj, si recibió daño). */
var ScoreTracker = class {
	me;
	rounds = [];
	hurt = false;
	hp = FIGHT.hp;
	constructor(me = 0) {
		this.me = me;
	}
	feed(m) {
		for (const e of m.events) {
			if (e.type === "round") this.hurt = false;
			if (e.type === "roundEnd") {
				const f = m.f[this.me];
				this.rounds.push({
					result: e.winner === "draw" ? "D" : e.winner === this.me ? "W" : "L",
					hp: f.hp,
					secs: Math.floor(m.timer / 60),
					perfect: !this.hurt
				});
			}
		}
		const hp = m.f[this.me].hp;
		if (hp < this.hp - 1e-9) this.hurt = true;
		this.hp = hp;
	}
};
/** Puntaje de un rival ganado (el último round anotado es el que lo definió). */
function levelScore(level, rounds) {
	const last = rounds[rounds.length - 1];
	const base = SCORE.base * level;
	const life = Math.min(SCORE.lifeMax, Math.round(Math.max(0, last?.hp ?? 0)));
	const sweep = rounds.some((r) => r.result === "L") ? 0 : SCORE.sweep;
	const time = Math.min(SCORE.timeMax, last?.secs ?? 0);
	const perfect = SCORE.perfect * rounds.filter((r) => r.result === "W" && r.perfect).length;
	return {
		level,
		base,
		life,
		sweep,
		time,
		perfect,
		total: base + life + sweep + time + perfect
	};
}
/** Total de la corrida: suma de los rivales ganados; los 3 = ×1,25. */
function runTotal(levels) {
	const sum = levels.reduce((s, l) => s + l.total, 0);
	return Math.round(levels.length >= AI_LEVELS.length ? sum * SCORE.complete : sum);
}
/** Graba lo que se le pasa a `stepMatch` como entrada del jugador (una llamada por cuadro simulado). En el desafío, el par. */
var InputRecorder = class {
	rep;
	last = "";
	constructor(level, seed) {
		this.rep = {
			level,
			seed,
			frames: 0,
			changes: []
		};
	}
	push(inp) {
		const s = JSON.stringify(inp);
		if (s !== this.last) {
			this.rep.changes.push([this.rep.frames, JSON.parse(s)]);
			this.last = s;
		}
		this.rep.frames++;
	}
};
/** Topes de la repetición (anti-trampa: nada de repeticiones infinitas). */
const REPLAY_LIMITS = {
	maxFrames: 28800,
	maxChanges: 28800
};
/** Huella del estado final (para comparar la pelea en vivo con la re-simulada). */
function matchHash(m) {
	let h = 2166136261;
	const mix = (v) => {
		h = Math.imul(h ^ (Math.round(v * 1e6) | 0), 16777619);
	};
	mix(m.frame);
	mix(m.wins[0]);
	mix(m.wins[1]);
	for (const f of m.f) {
		mix(f.x);
		mix(f.y);
		mix(f.hp);
		mix(f.tilt);
	}
	return h >>> 0;
}
/** Vuelve a jugar un rival con el motor: mismas entradas + misma semilla = mismo resultado. */
function simulateLevel(model, lr) {
	const m = createMatch([model, rivalFighter(lr.level)]);
	const ai = newAi(lr.seed, lr.level);
	const tr = new ScoreTracker(0);
	let k = 0;
	let cur = { x: 0 };
	for (let i = 0; i < lr.frames && m.phase !== "over"; i++) {
		while (k < lr.changes.length && lr.changes[k][0] <= i) cur = lr.changes[k++][1];
		stepMatch(m, [cur, aiInput(m, ai, 1)]);
		tr.feed(m);
	}
	return {
		level: lr.level,
		winner: m.winner,
		rounds: tr.rounds,
		score: m.winner === 0 ? levelScore(lr.level, tr.rounds) : null,
		hash: matchHash(m)
	};
}
/** Valida la forma de la repetición (viene de afuera) y la re-simula entera. Tira error si algo no cierra. */
function simulateRun(rep) {
	if (!rep || rep.v !== 1 || !rep.snapshot || !Array.isArray(rep.levels)) throw new Error("repetición inválida");
	if (rep.levels.length < 1 || rep.levels.length > AI_LEVELS.length) throw new Error("cantidad de rivales inválida");
	const pcs = Array.isArray(rep.snapshot.pieces) ? rep.snapshot.pieces : [];
	const strokes = pcs.filter((p) => p.kind === "stroke").length;
	if (!pcs.length || pcs.length - strokes > 41 || strokes > 30) throw new Error("demasiadas piezas");
	const model = playerModel(rep.snapshot);
	const levels = [];
	const scores = [];
	for (const [i, lr] of rep.levels.entries()) {
		if (lr.level !== i + 1) throw new Error("los rivales van en orden desde el primero");
		if (!Number.isInteger(lr.seed) || !Number.isInteger(lr.frames) || lr.frames < 0 || lr.frames > REPLAY_LIMITS.maxFrames) throw new Error("rival con datos inválidos");
		if (!Array.isArray(lr.changes) || lr.changes.length > REPLAY_LIMITS.maxChanges) throw new Error("demasiadas entradas");
		const r = simulateLevel(model, lr);
		if (r.winner === null) throw new Error("la pelea no terminó");
		levels.push(r);
		if (!r.score) break;
		scores.push(r.score);
	}
	if (levels.length < rep.levels.length) throw new Error("hay rivales después de perder");
	return {
		levels,
		scores,
		total: runTotal(scores),
		complete: scores.length === AI_LEVELS.length
	};
}
/** Re-simula el desafío entero. Tira error si la forma no cierra o la pelea no terminó. */
function simulateDuel(rep) {
	if (!rep || rep.v !== 1 || !Array.isArray(rep.sides) || rep.sides.length !== 2 || !rep.inputs) throw new Error("desafío inválido");
	const { frames, changes } = rep.inputs;
	if (!Number.isInteger(frames) || frames < 0 || frames > REPLAY_LIMITS.maxFrames || !Array.isArray(changes) || changes.length > REPLAY_LIMITS.maxChanges) throw new Error("entradas inválidas");
	const m = createMatch([playerModel(rep.sides[0].snapshot), playerModel(rep.sides[1].snapshot)]);
	let k = 0;
	let cur = [{ x: 0 }, { x: 0 }];
	for (let i = 0; i < frames && m.phase !== "over"; i++) {
		while (k < changes.length && changes[k][0] <= i) cur = changes[k++][1];
		stepMatch(m, cur);
	}
	if (m.winner === null) throw new Error("la pelea no terminó");
	return {
		winner: m.winner,
		hash: matchHash(m)
	};
}
/** Semana del ranking: lunes 00:00 a domingo 23:59 de Argentina (UTC−3, sin horario de verano). Devuelve el lunes, AAAA-MM-DD. */
function weekKey(ms = Date.now()) {
	const d = /* @__PURE__ */ new Date(ms - 108e5);
	const dow = (d.getUTCDay() + 6) % 7;
	return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)).toISOString().slice(0, 10);
}
/** Milisegundos hasta que cierra la semana (lunes 00:00 de Argentina). */
function msToWeekEnd(ms = Date.now()) {
	return Date.parse(`${weekKey(ms)}T03:00:00Z`) + 6048e5 - ms;
}
//#endregion
export { InputRecorder, REPLAY_LIMITS, SCORE, ScoreTracker, levelScore, matchHash, msToWeekEnd, playerModel, runTotal, simulateDuel, simulateLevel, simulateRun, weekKey };
