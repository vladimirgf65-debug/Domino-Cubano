const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

const sourcePath = path.join(__dirname, "src", "analysis.ts");
const source = fs.readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
});
const loaded = new Module(sourcePath, module);
loaded.filename = sourcePath;
loaded.paths = Module._nodeModulePaths(__dirname);
loaded._compile(compiled.outputText, sourcePath);

const {
  ALL_TILES,
  tileId,
  tileFromId,
  legalMoves,
  analyzeMoves,
  firstPotentialResponder,
  solveKnownHandsEndgame,
  EXACT_ENDGAME_THRESHOLD,
  recommendWithRolloutsAsync,
} = loaded.exports;
const SAMPLE_HAND = [99, 79, 48, 26, 55, 14, 3, 22, 1, 0];

function passedOnSuits(...values) {
  return new Set(ALL_TILES.filter(tile => {
    const [a, b] = tileFromId(tile);
    return values.some(value => a === value || b === value);
  }));
}

function factorial(n) {
  let value = 1n;
  for (let i = 2n; i <= BigInt(n); i++) value *= i;
  return value;
}

function initialState(hand = SAMPLE_HAND) {
  return {
    hand,
    playedBy: [[], [], [], []],
    forbidden: [new Set(), new Set(), new Set(), new Set()],
  };
}

test("el catálogo contiene las 55 fichas válidas y cada código es reversible", () => {
  assert.equal(ALL_TILES.length, 55);
  assert.equal(new Set(ALL_TILES).size, 55);
  for (const id of ALL_TILES) {
    const [a, b] = tileFromId(id);
    assert.equal(tileId(a, b), id);
  }
});

test("rechaza códigos que no pertenecen al doble-nueve", () => {
  assert.throws(() => tileFromId(10), /no pertenece/);
  assert.throws(() => tileFromId(100), /no pertenece/);
  assert.throws(() => tileFromId(1.5), /no pertenece/);
});

test("legalMoves detecta los dos extremos y conserva el lado de cada jugada", () => {
  const moves = legalMoves([tileId(4, 9), tileId(6, 7), tileId(2, 2)], 9, 6);
  assert(moves.some(move => move.tile === tileId(4, 9) && move.side === "L" && move.newLeft === 4));
  assert(moves.some(move => move.tile === tileId(6, 7) && move.side === "R" && move.newRight === 7));
  assert(!moves.some(move => move.tile === tileId(2, 2)));
});

test("rechaza una mesa con un solo extremo definido o extremos inválidos", () => {
  assert.throws(() => legalMoves(SAMPLE_HAND, 9, null), /dos extremos/);
  assert.throws(() => legalMoves(SAMPLE_HAND, 10, 6), /entre 0 y 9/);
});

test("el conteo inicial coincide con el número combinatorio exacto de repartos", () => {
  const { hand, playedBy, forbidden } = initialState();
  const result = analyzeMoves(hand, playedBy, forbidden, 9, 6, 0);
  const expected = factorial(45) / (factorial(10) ** 3n * factorial(15));
  assert.equal(result.totalDeals, expected.toString());
  assert(result.candidates.length > 0);
  for (const item of result.candidates) {
    assert(item.blockedProbability >= 0 && item.blockedProbability <= 1);
    assert(item.nextPlayerProbability >= 0 && item.nextPlayerProbability <= 1);
    assert(item.teamEdge >= -1 && item.teamEdge <= 1);
  }
});

test("rechaza una ficha inválida aunque la mano tenga diez elementos", () => {
  const state = initialState([...SAMPLE_HAND.slice(0, 9), 10]);
  assert.throws(
    () => analyzeMoves(state.hand, state.playedBy, state.forbidden, 9, 6, 0),
    /no pertenece/,
  );
});

test("rechaza una mano que no cuadra con las diez fichas iniciales", () => {
  const state = initialState(SAMPLE_HAND.slice(1));
  assert.throws(
    () => analyzeMoves(state.hand, state.playedBy, state.forbidden, 9, 6, 0),
    /no suman las diez fichas/,
  );
});

test("rechaza un pase propio incompatible con una ficha que aún se tiene", () => {
  const state = initialState();
  state.forbidden[0].add(SAMPLE_HAND[0]);
  assert.throws(
    () => analyzeMoves(state.hand, state.playedBy, state.forbidden, 9, 6, 0),
    /contradice una ficha/,
  );
});

test("rechaza turnos fuera de los cuatro asientos", () => {
  const state = initialState();
  assert.throws(
    () => analyzeMoves(state.hand, state.playedBy, state.forbidden, 9, 6, 4),
    /cuatro asientos/,
  );
});


test("un pase público en ambos extremos permite saltar al jugador que pasó", () => {
  const forbidden = [
    new Set(),
    passedOnSuits(9, 6),
    new Set(),
    new Set(),
  ];
  assert.equal(firstPotentialResponder(0, 9, 6, forbidden, []), 2);
});

test("haber pasado en un solo palo no demuestra que el jugador no pueda responder", () => {
  const forbidden = [
    new Set(),
    passedOnSuits(9),
    new Set(),
    new Set(),
  ];
  assert.equal(firstPotentialResponder(0, 9, 6, forbidden, []), 1);
});

test("tras una vuelta sin respuestas se reconoce la posibilidad propia", () => {
  const forbidden = [
    new Set(),
    passedOnSuits(9, 6),
    passedOnSuits(9, 6),
    passedOnSuits(9, 6),
  ];
  assert.equal(firstPotentialResponder(0, 9, 6, forbidden, [tileId(9, 4)]), 0);
  assert.equal(firstPotentialResponder(0, 9, 6, forbidden, []), null);
});


test("el minimax detecta una salida inmediata como victoria exacta", () => {
  const hands = [
    [tileId(1, 9)],
    [tileId(2, 2)],
    [tileId(3, 3)],
    [tileId(4, 4)],
  ];
  const result = solveKnownHandsEndgame(hands, 9, 5, 0);
  assert.equal(result.value, 1);
  assert(result.nodes > 0);
  assert(result.states >= 0);
});

test("en un bloqueo gana la pareja con menos tantos", () => {
  const team02Lower = [
    [tileId(0, 0)],
    [tileId(1, 1)],
    [tileId(2, 2)],
    [tileId(3, 3)],
  ];
  const team02LowerResult = solveKnownHandsEndgame(team02Lower, 9, 8, 0);
  assert.equal(team02LowerResult.value, 1);

  const team13Lower = [
    [tileId(4, 4)],
    [tileId(0, 0)],
    [tileId(5, 5)],
    [tileId(1, 1)],
  ];
  const team13LowerResult = solveKnownHandsEndgame(team13Lower, 9, 8, 0);
  assert.equal(team13LowerResult.value, -1);

  const tiedPips = [
    [tileId(0, 0)],
    [tileId(0, 2)],
    [tileId(2, 2)],
    [tileId(1, 1)],
  ];
  const tiedResult = solveKnownHandsEndgame(tiedPips, 9, 8, 0);
  assert.equal(tiedResult.value, 0);
});

test("el solucionador exacto limita el árbol a finales cortos", () => {
  assert.equal(EXACT_ENDGAME_THRESHOLD, 10);
  const hands = [
    [tileId(0, 0), tileId(0, 1), tileId(0, 2)],
    [tileId(1, 1), tileId(1, 2), tileId(1, 3)],
    [tileId(2, 2), tileId(2, 3), tileId(2, 4)],
    [tileId(3, 3), tileId(3, 4), tileId(3, 5)],
  ];
  assert.throws(() => solveKnownHandsEndgame(hands, 9, 8, 0), /hasta 10 fichas/);
});


test("la simulación completa usa minimax al quedar diez fichas o menos", async () => {
  const hand = [tileId(9, 9), tileId(7, 9)];
  const unseen = ALL_TILES.filter(tile => !hand.includes(tile));
  const playedBy = [
    unseen.slice(0, 8),
    unseen.slice(8, 16),
    unseen.slice(16, 23),
    unseen.slice(23, 30),
  ];
  const forbidden = [new Set(), new Set(), new Set(), new Set()];

  const result = await recommendWithRolloutsAsync(
    hand, playedBy, forbidden, 9, 6, 1, 12345,
  );

  assert.equal(result.simulations, 1);
  assert(result.totalRollouts > 0);
  assert.equal(result.exactEndgameRollouts, result.totalRollouts);
  assert.equal(result.endgameThreshold, EXACT_ENDGAME_THRESHOLD);
});

const persistencePath = path.join(__dirname, "src", "persistence.ts");
const persistenceSource = fs.readFileSync(persistencePath, "utf8");
const persistenceCompiled = ts.transpileModule(persistenceSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
});
const persistenceModule = new Module(persistencePath, module);
persistenceModule.filename = persistencePath;
persistenceModule.paths = Module._nodeModulePaths(__dirname);
persistenceModule._compile(persistenceCompiled.outputText, persistencePath);
const { serializeGameState, parseGameState } = persistenceModule.exports;

test("la partida se serializa y recupera sin perder fichas ni restricciones", () => {
  const state = {
    hand: SAMPLE_HAND,
    left: 9,
    right: 6,
    playedBy: [[], [], [], [69]],
    playedTiles: [69],
    forbidden: [[], [], [], []],
    turn: 0,
    history: ["J3: 9–6 · apertura"],
    isDemo: true,
    openingPlayer: 3,
  };
  assert.deepEqual(parseGameState(serializeGameState(state)), state);
});

test("el guardado local rechaza fichas duplicadas y datos corruptos", () => {
  const state = {
    hand: SAMPLE_HAND,
    left: 9,
    right: 6,
    playedBy: [[], [], [], [69]],
    playedTiles: [69],
    forbidden: [[], [], [], []],
    turn: 0,
    history: [],
    isDemo: false,
    openingPlayer: 3,
  };
  const duplicate = { ...state, hand: [...SAMPLE_HAND, 69] };
  assert.equal(parseGameState(serializeGameState(duplicate)), null);
  assert.equal(parseGameState("{esto no es json"), null);
  assert.equal(parseGameState(JSON.stringify({ version: 99 })), null);
});
