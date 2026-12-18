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

export function tileId(x: number, y: number): number {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y > 9 || x > 9 || y < 0) {
    throw new Error("Los valores de una ficha deben estar entre 0 y 9.");
  }
  const a = Math.min(x, y);
  const b = Math.max(x, y);
  return a * 10 + b;
}

export function tileFromId(id: number): [number, number] {
  return [Math.floor(id / 10), id % 10];
}

export function displayTile(id: number): string {
  const [a, b] = tileFromId(id);
  return `${a}–${b}`;
}

export function legalMoves(hand: number[], left: number | null, right: number | null): Move[] {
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
  const seen = new Set<number>();
  for (const t of hand) {
    if (seen.has(t)) throw new Error("Tienes una ficha repetida en la mano.");
    seen.add(t);
  }
  for (const row of playedBy) {
    for (const t of row) {
      if (seen.has(t)) throw new Error("Una ficha aparece más de una vez.");
      seen.add(t);
    }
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
