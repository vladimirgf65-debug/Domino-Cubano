export type Move = { tile: number; side: "L" | "R"; newLeft: number; newRight: number };
export type Candidate = {
  tile: number;
  display: string;
  side: "L" | "R";
  nextPlayerProbability: number;
  blockedProbability: number;
  teamEdge: number;
  compatibleDeals: string;
  score: number;
};
export type Analysis = { candidates: Candidate[]; totalDeals: string };

export const ALL_TILES: number[] = Array.from({ length: 10 }, (_, a) =>
  Array.from({ length: 10 - a }, (_, offset) => a * 10 + a + offset),
).flat();
const ALL_TILE_SET = new Set<number>(ALL_TILES);
const TILES_BY_VALUE: number[][] = Array.from({ length: 10 }, (_, value) =>
  ALL_TILES.filter(tile => Math.floor(tile / 10) === value || tile % 10 === value),
);

function hasNoTilesOfSuit(passed: Set<number>, value: number): boolean {
  return TILES_BY_VALUE[value].every(tile => passed.has(tile));
}

function validateEnds(left: number | null, right: number | null): void {
  if ((left === null) !== (right === null)) {
    throw new Error("La mesa debe tener los dos extremos definidos o ninguno.");
  }
  for (const value of [left, right]) {
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > 9)) {
      throw new Error("Los extremos deben ser números enteros entre 0 y 9.");
    }
  }
}

/**
 * Estima el primer asiento que todavía podría responder usando solo los pases
 * públicos y la mano conocida del jugador que acaba de mover. Nunca inspecciona
 * las manos ocultas de los otros tres asientos.
 */
export function firstPotentialResponder(
  currentPlayer: number,
  left: number,
  right: number,
  forbidden: Set<number>[],
  ownHand: number[],
): number | null {
  if (!Number.isInteger(currentPlayer) || currentPlayer < 0 || currentPlayer > 3) {
    throw new Error("El turno debe ser uno de los cuatro asientos.");
  }
  validateEnds(left, right);
  if (left === null || right === null || forbidden.length !== 4) {
    throw new Error("Se necesitan una mesa abierta y cuatro registros de pases.");
  }

  for (const tile of ownHand) tileFromId(tile);
  for (let offset = 1; offset <= 4; offset++) {
    const seat = (currentPlayer + offset) % 4;
    if (seat === currentPlayer) {
      const canContinue = ownHand.some(tile => {
        const [a, b] = tileFromId(tile);
        return a === left || b === left || a === right || b === right;
      });
      if (canContinue) return seat;
      continue;
    }
    const passed = forbidden[seat];
    if (!(passed instanceof Set)) {
      throw new Error("Los pases deben estar registrados como conjuntos de fichas.");
    }
    const certainlyCannotPlay =
      hasNoTilesOfSuit(passed, left) && hasNoTilesOfSuit(passed, right);
    if (!certainlyCannotPlay) return seat;
  }
  return null;
}

export function tileId(x: number, y: number): number {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y > 9 || x > 9 || y < 0) {
    throw new Error("Los valores de una ficha deben estar entre 0 y 9.");
  }
  const a = Math.min(x, y);
  const b = Math.max(x, y);
  return a * 10 + b;
}

export function tileFromId(id: number): [number, number] {
  if (!Number.isInteger(id) || !ALL_TILE_SET.has(id)) {
    throw new Error("El código de ficha no pertenece al dominó doble-nueve.");
  }
  return [Math.floor(id / 10), id % 10];
}

export function displayTile(id: number): string {
  const [a, b] = tileFromId(id);
  return `${a}–${b}`;
}

export function legalMoves(hand: number[], left: number | null, right: number | null): Move[] {
  validateEnds(left, right);
  const result: Move[] = [];
  for (const tile of hand) {
    const [a, b] = tileFromId(tile);
    if (left === null || right === null) {
      result.push({ tile, side: "L", newLeft: a, newRight: b });
      continue;
    }
    if (left === a || left === b) {
      result.push({ tile, side: "L", newLeft: a === left ? b : a, newRight: right });
    }
    if (right === a || right === b) {
      const next = b === right ? a : b;
      const candidate = { tile, side: "R" as const, newLeft: left, newRight: next };
      if (!result.some(m => m.tile === tile && m.newLeft === candidate.newLeft && m.newRight === candidate.newRight)) {
        result.push(candidate);
      }
    }
  }
  return result;
}

function responseDistribution(
  unknown: number[],
  caps: [number, number, number],
  forbidden: Set<number>[],
  ends: [number, number],
): bigint[] {
  const eligible = unknown.map(tile => [0, 1, 2].filter(j => !forbidden[j + 1]?.has(tile)));
  const playable = unknown.map(tile => {
    const [a, b] = tileFromId(tile);
    return ends[0] === a || ends[0] === b || ends[1] === a || ends[1] === b;
  });
  const memo = new Map<string, bigint[]>();
  const zeros = () => Array<bigint>(8).fill(0n);

  function visit(i: number, c0: number, c1: number, c2: number): bigint[] {
    const counts: [number, number, number] = [c0, c1, c2];
    if (c0 > caps[0] || c1 > caps[1] || c2 > caps[2]) return zeros();
    const left = unknown.length - i;
    const needed = caps[0] + caps[1] + caps[2] - c0 - c1 - c2;
    if (needed < 0 || needed > left) return zeros();
    if (i === unknown.length) {
      const out = zeros();
      if (c0 === caps[0] && c1 === caps[1] && c2 === caps[2]) out[0] = 1n;
      return out;
    }
    const key = `${i},${c0},${c1},${c2}`;
    const cached = memo.get(key);
    if (cached) return cached;
    const out = [...visit(i + 1, c0, c1, c2)]; // copiar: no mutar una entrada memoizada
    for (const playerIndex of eligible[i]) {
      const next = [...counts] as [number, number, number];
      next[playerIndex] += 1;
      const sub = visit(i + 1, next[0], next[1], next[2]);
      const bit = playable[i] ? 1 << playerIndex : 0;
      for (let mask = 0; mask < 8; mask++) {
        if (sub[mask] !== 0n) out[mask | bit] += sub[mask];
      }
    }
    memo.set(key, out);
    return out;
  }
  return visit(0, 0, 0, 0);
}

export function analyzeMoves(
  hand: number[],
  playedBy: number[][],
  forbidden: Set<number>[],
  left: number | null,
  right: number | null,
  turn = 0,
): Analysis {
  if (playedBy.length !== 4 || forbidden.length !== 4) throw new Error("El juego requiere cuatro jugadores.");
  if (!Number.isInteger(turn) || turn < 0 || turn > 3) throw new Error("El turno debe ser uno de los cuatro asientos.");
  validateEnds(left, right);
  if (playedBy.some(row => !Array.isArray(row) || row.length > 10)) {
    throw new Error("Cada jugador puede registrar como máximo diez fichas jugadas.");
  }
  if (hand.length !== 10 - playedBy[0].length) {
    throw new Error("Tu mano y tus fichas jugadas no suman las diez fichas iniciales.");
  }
  if (forbidden.some(row => !(row instanceof Set))) {
    throw new Error("Los pases deben estar registrados como conjuntos de fichas.");
  }
  for (const row of forbidden) for (const tile of row) tileFromId(tile);
  const seen = new Set<number>();
  for (const t of hand) {
    tileFromId(t);
    if (seen.has(t)) throw new Error("Tienes una ficha repetida en la mano.");
    seen.add(t);
  }
  for (const row of playedBy) {
    for (const t of row) {
      tileFromId(t);
      if (seen.has(t)) throw new Error("Una ficha aparece más de una vez.");
      seen.add(t);
    }
  }
  if (hand.some(tile => forbidden[0].has(tile))) {
    throw new Error("Un pase tuyo contradice una ficha que todavía aparece en tu mano.");
  }
  const unknown = ALL_TILES.filter(t => !seen.has(t));
  const caps: [number, number, number] = [
    10 - playedBy[1].length,
    10 - playedBy[2].length,
    10 - playedBy[3].length,
  ];
  if (caps.some(n => n < 0) || unknown.length !== caps[0] + caps[1] + caps[2] + 15) {
    throw new Error("Los datos no cuadran con diez fichas iniciales y quince fichas fuera del reparto.");
  }
  const moves = legalMoves(hand, left, right);
  const cache = new Map<string, bigint[]>();
  const candidates: Candidate[] = [];
  const nextPlayer = (turn + 1) % 4;
  const remainingHand = hand.length - 1;

  for (const move of moves) {
    const key = `${move.newLeft},${move.newRight}`;
    let distribution = cache.get(key);
    if (!distribution) {
      distribution = responseDistribution(unknown, caps, forbidden, [move.newLeft, move.newRight]);
      cache.set(key, distribution);
    }
    const total = distribution.reduce((sum, n) => sum + n, 0n);
    if (total === 0n) throw new Error("No hay repartos compatibles con los pases registrados.");
    const ownCan = hand.some(t => {
      if (t === move.tile) return false;
      const [a, b] = tileFromId(t);
      return a === move.newLeft || b === move.newLeft || a === move.newRight || b === move.newRight;
    });
    const first = [0n, 0n, 0n, 0n];
    let blocked = 0n;
    for (let mask = 0; mask < 8; mask++) {
      const count = distribution[mask];
      if (count === 0n) continue;
      let found = false;
      for (let offset = 0; offset < 4; offset++) {
        const player = (nextPlayer + offset) % 4;
        const can = player === 0 ? ownCan : (mask & (1 << (player - 1))) !== 0;
        if (can) {
          first[player] += count;
          found = true;
          break;
        }
      }
      if (!found) blocked += count;
    }
    const probability = (n: bigint) => Number(n) / Number(total);
    const ownTeam = probability(first[0] + first[2]);
    const rivalTeam = probability(first[1] + first[3]);
    const teamEdge = ownTeam - rivalTeam;
    const nextProbability = probability(first[nextPlayer]);
    const [a, b] = tileFromId(move.tile);
    const control = hand.filter(t => t !== move.tile).filter(t => {
      const [x, y] = tileFromId(t);
      return x === move.newLeft || y === move.newLeft || x === move.newRight || y === move.newRight;
    }).length;
    const score = remainingHand === 0 ? 1000 : teamEdge * 100 + (a + b) * 0.001 + control * 0.0001;
    candidates.push({
      tile: move.tile,
      display: `${a}–${b}`,
      side: move.side,
      nextPlayerProbability: nextProbability,
      blockedProbability: probability(blocked),
      teamEdge,
      compatibleDeals: total.toString(),
      score,
    });
  }
  candidates.sort((a, b) => b.score - a.score);
  const totalDeals = cache.size ? [...cache.values()][0].reduce((sum, n) => sum + n, 0n).toString() : "0";
  return { candidates, totalDeals };
}


export type RolloutCandidate = {
  tile: number;
  display: string;
  side: "L" | "R";
  winRate: number;
  drawRate: number;
  lossRate: number;
  expectedTeamValue: number;
  confidence95: [number, number];
};
export type RolloutAnalysis = {
  candidates: RolloutCandidate[];
  simulations: number;
  requestedSimulations: number;
  seed: number;
  cancelled: boolean;
  exactEndgameRollouts: number;
  totalRollouts: number;
  endgameThreshold: number;
};

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
}

function randomBelow(limit: bigint, random: () => number): bigint {
  if (limit <= 1n) return 0n;
  const bits = limit.toString(2).length;
  const chunks = Math.ceil(bits / 32);
  const mask = (1n << BigInt(bits)) - 1n;
  while (true) {
    let value = 0n;
    for (let i = 0; i < chunks; i++) {
      const word = BigInt(Math.floor(random() * 0x100000000));
      value = (value << 32n) | word;
    }
    value &= mask;
    if (value < limit) return value;
  }
}

function createDealSampler(
  hand: number[],
  playedBy: number[][],
  forbidden: Set<number>[],
  seed: number,
): () => [number[], number[], number[]] {
  const seen = new Set<number>(hand);
  for (const row of playedBy) for (const tile of row) seen.add(tile);
  const unknown = ALL_TILES.filter(tile => !seen.has(tile));
  const caps: [number, number, number] = [
    10 - playedBy[1].length, 10 - playedBy[2].length, 10 - playedBy[3].length,
  ];
  if (caps.some(n => n < 0) || unknown.length !== caps[0] + caps[1] + caps[2] + 15) {
    throw new Error("Los datos no cuadran con diez fichas iniciales y quince fichas fuera del reparto.");
  }
  const eligible = unknown.map(tile => [0, 1, 2].filter(j => !forbidden[j + 1]?.has(tile)));
  const memo = new Map<string, bigint>();
  function completions(i: number, c0: number, c1: number, c2: number): bigint {
    if (c0 > caps[0] || c1 > caps[1] || c2 > caps[2]) return 0n;
    const left = unknown.length - i;
    const needed = caps[0] + caps[1] + caps[2] - c0 - c1 - c2;
    if (needed < 0 || needed > left) return 0n;
    if (i === unknown.length) return c0 === caps[0] && c1 === caps[1] && c2 === caps[2] ? 1n : 0n;
    const key = `${i},${c0},${c1},${c2}`;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    let total = completions(i + 1, c0, c1, c2);
    for (const j of eligible[i]) {
      const next = [c0, c1, c2];
      next[j] += 1;
      total += completions(i + 1, next[0], next[1], next[2]);
    }
    memo.set(key, total);
    return total;
  }
  if (completions(0, 0, 0, 0) === 0n) throw new Error("No existe un reparto compatible con los pases registrados.");
  const random = seededRandom(seed);

  return () => {
    const pools: [number[], number[], number[], number[]] = [[], [], [], []];
    const counts: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < unknown.length; i++) {
      const choices: { target: number; ways: bigint }[] = [
        { target: 3, ways: completions(i + 1, counts[0], counts[1], counts[2]) },
      ];
      for (const j of eligible[i]) {
        if (counts[j] >= caps[j]) continue;
        const next = [...counts] as [number, number, number];
        next[j] += 1;
        const ways = completions(i + 1, next[0], next[1], next[2]);
        if (ways > 0n) choices.push({ target: j, ways });
      }
      const total = choices.reduce((sum, c) => sum + c.ways, 0n);
      let ticket = randomBelow(total, random);
      for (const choice of choices) {
        if (ticket < choice.ways) {
          pools[choice.target].push(unknown[i]);
          if (choice.target < 3) counts[choice.target] += 1;
          break;
        }
        ticket -= choice.ways;
      }
    }
    return [pools[0], pools[1], pools[2]];
  };
}

function sampleDeals(
  hand: number[],
  playedBy: number[][],
  forbidden: Set<number>[],
  simulations: number,
  seed: number,
): [number[], number[], number[]][] {
  const nextDeal = createDealSampler(hand, playedBy, forbidden, seed);
  return Array.from({ length: simulations }, () => nextDeal());
}

function handPips(hand: Set<number>): number {
  let total = 0;
  for (const tile of hand) {
    const [a, b] = tileFromId(tile);
    total += a + b;
  }
  return total;
}

export const EXACT_ENDGAME_THRESHOLD = 10;

export type ExactEndgameResult = {
  value: -1 | 0 | 1;
  nodes: number;
  states: number;
};

/**
 * Resuelve con minimax y poda alfa-beta un reparto completo conocido.
 * Solo se admite un máximo de EXACT_ENDGAME_THRESHOLD fichas en total:
 * este solver está pensado para finales, no para el árbol completo inicial.
 * El valor es para el equipo 0-2: +1 gana, 0 bloquea empatado, -1 pierde.
 */
export function solveKnownHandsEndgame(
  knownHands: number[][],
  left: number,
  right: number,
  turn = 0,
  consecutivePasses = 0,
): ExactEndgameResult {
  if (!Array.isArray(knownHands) || knownHands.length !== 4) {
    throw new Error("El final necesita las cuatro manos completas.");
  }
  validateEnds(left, right);
  if (left === null || right === null) throw new Error("El final debe tener los dos extremos definidos.");
  if (!Number.isInteger(turn) || turn < 0 || turn > 3) {
    throw new Error("El turno debe ser uno de los cuatro asientos.");
  }
  if (!Number.isInteger(consecutivePasses) || consecutivePasses < 0 || consecutivePasses > 4) {
    throw new Error("La cantidad de pases consecutivos debe estar entre cero y cuatro.");
  }

  const seen = new Set<number>();
  const initialHands = knownHands.map(hand => {
    if (!Array.isArray(hand) || hand.length > 10) {
      throw new Error("Cada mano debe ser una lista válida de hasta diez fichas.");
    }
    const normalized = new Set<number>();
    for (const tile of hand) {
      tileFromId(tile);
      if (seen.has(tile)) throw new Error("Una ficha aparece en más de una mano.");
      seen.add(tile);
      normalized.add(tile);
    }
    return normalized;
  });
  const totalTiles = initialHands.reduce((sum, hand) => sum + hand.size, 0);
  if (totalTiles > EXACT_ENDGAME_THRESHOLD) {
    throw new Error(`El minimax exacto está reservado para finales de hasta ${EXACT_ENDGAME_THRESHOLD} fichas.`);
  }

  let nodes = 0;
  const memo = new Map<string, number>();

  function blockedValue(hands: Set<number>[]): -1 | 0 | 1 {
    const team02 = handPips(hands[0]) + handPips(hands[2]);
    const team13 = handPips(hands[1]) + handPips(hands[3]);
    // En bloqueo gana la pareja con menos tantos: mismo signo que el solver Python.
    return team13 > team02 ? 1 : team13 < team02 ? -1 : 0;
  }

  function stateKey(
    hands: Set<number>[],
    l: number,
    r: number,
    player: number,
    passes: number,
  ): string {
    const handsKey = hands.map(hand => [...hand].sort((a, b) => a - b).join(",")).join("|");
    return `${handsKey};${l};${r};${player};${passes}`;
  }

  function search(
    hands: Set<number>[],
    l: number,
    r: number,
    player: number,
    passes: number,
    alpha: number,
    beta: number,
  ): number {
    nodes++;

    const emptySeat = hands.findIndex(hand => hand.size === 0);
    if (emptySeat >= 0) return emptySeat % 2 === 0 ? 1 : -1;
    if (passes >= 4) return blockedValue(hands);

    const originalAlpha = alpha;
    const originalBeta = beta;
    const key = stateKey(hands, l, r, player, passes);
    const cached = memo.get(key);
    if (cached !== undefined) return cached;

    const moves = legalMoves([...hands[player]], l, r);
    let value: number;

    if (moves.length === 0) {
      value = search(hands, l, r, (player + 1) % 4, passes + 1, alpha, beta);
    } else {
      const maximizing = player % 2 === 0;
      value = maximizing ? -2 : 2;
      for (const move of moves) {
        const nextHands = hands.slice();
        const nextHand = new Set(hands[player]);
        nextHand.delete(move.tile);
        nextHands[player] = nextHand;

        const candidate = search(
          nextHands,
          move.newLeft,
          move.newRight,
          (player + 1) % 4,
          0,
          alpha,
          beta,
        );
        if (maximizing) {
          value = Math.max(value, candidate);
          alpha = Math.max(alpha, value);
        } else {
          value = Math.min(value, candidate);
          beta = Math.min(beta, value);
        }
        if (alpha >= beta) break;
      }
    }

    // Guardar solo valores exactos dentro de la ventana de búsqueda.
    // Los nodos que cortaron alfa-beta quedan como límites, no como exactos.
    if (value > originalAlpha && value < originalBeta) memo.set(key, value);
    return value;
  }

  const value = search(initialHands, left, right, turn, consecutivePasses, -2, 2);
  return {
    value: value as -1 | 0 | 1,
    nodes,
    states: memo.size,
  };
}

function rolloutPick(
  hand: Set<number>,
  moves: Move[],
  player: number,
  publicForbidden: Set<number>[],
  random: () => number,
): Move {
  const ranked = moves.map(move => {
    const remaining = new Set(hand);
    remaining.delete(move.tile);
    const [a, b] = tileFromId(move.tile);
    const remainingTiles = [...remaining];
    const leftOptions = remainingTiles.filter(tile => {
      const [x, y] = tileFromId(tile);
      return x === move.newLeft || y === move.newLeft;
    });
    const rightOptions = remainingTiles.filter(tile => {
      const [x, y] = tileFromId(tile);
      return x === move.newRight || y === move.newRight;
    });
    const flexibility = new Set([...leftOptions, ...rightOptions]).size;
    const strongestSuit = Math.max(leftOptions.length, rightOptions.length);
    const firstPossible = firstPotentialResponder(
      player, move.newLeft, move.newRight, publicForbidden, remainingTiles,
    );
    const partnerTempo = firstPossible === null
      ? 0
      : firstPossible % 2 === player % 2 ? 1 : -1;
    const score = 0.25 * (a + b) + flexibility + 0.25 * strongestSuit + 0.75 * partnerTempo;
    return { move, score };
  });
  // Todos los jugadores maximizan su propia utilidad. La evaluación del final
  // de partida determina si gana la pareja 0-2 o la pareja 1-3.
  const target = Math.max(...ranked.map(item => item.score));
  const ties = ranked.filter(item => Math.abs(item.score - target) < 1e-12);
  return ties[Math.floor(random() * ties.length)].move;
}

function simulateDeal(
  startingHand: number[],
  deal: [number[], number[], number[]],
  forbidden: Set<number>[],
  rootMove: Move,
  seed: number,
): { value: -1 | 0 | 1; usedExactEndgame: boolean } {
  const hands = [
    new Set(startingHand),
    new Set(deal[0]),
    new Set(deal[1]),
    new Set(deal[2]),
  ];
  hands[0].delete(rootMove.tile);
  if (hands[0].size === 0) return { value: 1, usedExactEndgame: false };
  let left = rootMove.newLeft;
  let right = rootMove.newRight;
  let player = 1;
  let passes = 0;
  const publicForbidden = forbidden.map(row => new Set(row));
  const random = seededRandom(seed);

  while (true) {
    const remainingTiles = hands.reduce((sum, currentHand) => sum + currentHand.size, 0);
    if (remainingTiles <= EXACT_ENDGAME_THRESHOLD) {
      const exact = solveKnownHandsEndgame(
        hands.map(currentHand => [...currentHand]),
        left,
        right,
        player,
        passes,
      );
      return { value: exact.value, usedExactEndgame: true };
    }
    const moves = legalMoves([...hands[player]], left, right);
    if (moves.length === 0) {
      for (const tile of ALL_TILES) {
        const [a, b] = tileFromId(tile);
        if (a === left || b === left || a === right || b === right) publicForbidden[player].add(tile);
      }
      passes += 1;
      if (passes === 4) {
        const team02 = handPips(hands[0]) + handPips(hands[2]);
        const team13 = handPips(hands[1]) + handPips(hands[3]);
        return { value: team13 > team02 ? 1 : team13 < team02 ? -1 : 0, usedExactEndgame: false };
      }
      player = (player + 1) % 4;
      continue;
    }
    const chosen = rolloutPick(hands[player], moves, player, publicForbidden, random);
    hands[player].delete(chosen.tile);
    left = chosen.newLeft;
    right = chosen.newRight;
    passes = 0;
    if (hands[player].size === 0) return { value: player % 2 === 0 ? 1 : -1, usedExactEndgame: false };
    player = (player + 1) % 4;
  }
}

export function recommendWithRollouts(
  hand: number[],
  playedBy: number[][],
  forbidden: Set<number>[],
  left: number | null,
  right: number | null,
  simulations = 100,
  seed = 20261218,
): RolloutAnalysis {
  if (simulations < 1 || !Number.isInteger(simulations)) throw new Error("Indica una cantidad positiva de simulaciones.");
  const moves = legalMoves(hand, left, right);
  if (!moves.length) return {
    candidates: [], simulations: 0, requestedSimulations: simulations, seed, cancelled: false,
    exactEndgameRollouts: 0, totalRollouts: 0, endgameThreshold: EXACT_ENDGAME_THRESHOLD,
  };
  const deals = sampleDeals(hand, playedBy, forbidden, simulations, seed);
  let exactEndgameRollouts = 0;
  const candidates: RolloutCandidate[] = moves.map((move, moveIndex) => {
    let wins = 0, draws = 0, losses = 0;
    deals.forEach((deal, index) => {
      const outcome = simulateDeal(hand, deal, forbidden, move, seed + index * 1000003 + moveIndex * 9176);
      if (outcome.usedExactEndgame) exactEndgameRollouts++;
      if (outcome.value === 1) wins++;
      else if (outcome.value === 0) draws++;
      else losses++;
    });
    const p = (wins + 0.5 * draws) / simulations;
    const margin = 1.96 * Math.sqrt((p * (1 - p)) / simulations);
    const [a, b] = tileFromId(move.tile);
    return {
      tile: move.tile,
      display: `${a}–${b}`,
      side: move.side,
      winRate: wins / simulations,
      drawRate: draws / simulations,
      lossRate: losses / simulations,
      expectedTeamValue: (wins - losses) / simulations,
      confidence95: [Math.max(0, p - margin), Math.min(1, p + margin)],
    };
  });
  candidates.sort((a, b) => b.expectedTeamValue - a.expectedTeamValue || b.winRate - a.winRate);
  return {
    candidates,
    simulations,
    requestedSimulations: simulations,
    seed,
    cancelled: false,
    exactEndgameRollouts,
    totalRollouts: simulations * moves.length,
    endgameThreshold: EXACT_ENDGAME_THRESHOLD,
  };
}


export async function recommendWithRolloutsAsync(
  hand: number[],
  playedBy: number[][],
  forbidden: Set<number>[],
  left: number | null,
  right: number | null,
  simulations = 100,
  seed = 20261218,
  onProgress?: (completed: number, total: number) => void,
  shouldCancel?: () => boolean,
): Promise<RolloutAnalysis> {
  if (!Number.isSafeInteger(simulations) || simulations < 1) {
    throw new Error("Indica una cantidad entera positiva de simulaciones.");
  }
  const moves = legalMoves(hand, left, right);
  if (!moves.length) {
    return {
      candidates: [], simulations: 0, requestedSimulations: simulations, seed, cancelled: false,
      exactEndgameRollouts: 0, totalRollouts: 0, endgameThreshold: EXACT_ENDGAME_THRESHOLD,
    };
  }

  // Una misma tabla DP y una misma secuencia de repartos sirven para todas las candidatas.
  const nextDeal = createDealSampler(hand, playedBy, forbidden, seed);
  const counts = moves.map(() => ({ wins: 0, draws: 0, losses: 0 }));
  let completed = 0;
  let exactEndgameRollouts = 0;

  for (let index = 0; index < simulations; index++) {
    if (shouldCancel?.()) break;
    const deal = nextDeal();
    for (let moveIndex = 0; moveIndex < moves.length; moveIndex++) {
      const outcome = simulateDeal(
        hand, deal, forbidden, moves[moveIndex],
        seed + index * 1000003 + moveIndex * 9176,
      );
      if (outcome.usedExactEndgame) exactEndgameRollouts++;
      if (outcome.value === 1) counts[moveIndex].wins++;
      else if (outcome.value === 0) counts[moveIndex].draws++;
      else counts[moveIndex].losses++;
    }
    completed = index + 1;
    onProgress?.(completed, simulations);

    // Ceder el hilo periódicamente permite actualizar la pantalla y atender "Detener".
    if (completed % 2 === 0 || completed === simulations) {
      await new Promise<void>(resolve => setTimeout(resolve, 0));
    }
  }

  const candidates: RolloutCandidate[] = moves.map((move, index) => {
    const { wins, draws, losses } = counts[index];
    const n = completed || 1;
    const p = (wins + 0.5 * draws) / n;
    const margin = 1.96 * Math.sqrt((p * (1 - p)) / n);
    const [a, b] = tileFromId(move.tile);
    return {
      tile: move.tile,
      display: `${a}–${b}`,
      side: move.side,
      winRate: wins / n,
      drawRate: draws / n,
      lossRate: losses / n,
      expectedTeamValue: (wins - losses) / n,
      confidence95: [Math.max(0, p - margin), Math.min(1, p + margin)],
    };
  });
  candidates.sort((a, b) => b.expectedTeamValue - a.expectedTeamValue || b.winRate - a.winRate);
  return {
    candidates,
    simulations: completed,
    requestedSimulations: simulations,
    seed,
    cancelled: completed < simulations,
    exactEndgameRollouts,
    totalRollouts: completed * moves.length,
    endgameThreshold: EXACT_ENDGAME_THRESHOLD,
  };
}
