export type StoredGame = {
  hand: number[];
  left: number | null;
  right: number | null;
  playedBy: number[][];
  playedTiles: number[];
  forbidden: number[][];
  turn: number;
  history: string[];
  isDemo: boolean;
  openingPlayer: number;
};

const VERSION = 1;

function assertValidTile(tile: number): void {
  if (!Number.isInteger(tile) || tile < 0 || tile > 99 || Math.floor(tile / 10) > tile % 10) {
    throw new Error("Ficha inválida");
  }
}

export function serializeGameState(state: StoredGame): string {
  return JSON.stringify({ version: VERSION, ...state });
}

/** Devuelve null ante datos corruptos, incompatibles o que no representan una partida válida. */
export function parseGameState(raw: string): StoredGame | null {
  try {
    const value = JSON.parse(raw);
    if (!value || value.version !== VERSION) return null;
    if (!Array.isArray(value.hand) || !Array.isArray(value.playedBy) || value.playedBy.length !== 4) return null;
    if (!value.playedBy.every(Array.isArray)) return null;
    if (!Array.isArray(value.playedTiles) || !Array.isArray(value.forbidden) || value.forbidden.length !== 4) return null;
    if (!value.forbidden.every(Array.isArray) || !Array.isArray(value.history) || !value.history.every((item: unknown) => typeof item === "string")) return null;
    if (!Number.isInteger(value.turn) || value.turn < 0 || value.turn > 3) return null;
    if (!Number.isInteger(value.openingPlayer) || value.openingPlayer < 0 || value.openingPlayer > 3) return null;
    if (typeof value.isDemo !== "boolean") return null;
    if ((value.left === null) !== (value.right === null)) return null;
    for (const end of [value.left, value.right]) {
      if (end !== null && (!Number.isInteger(end) || end < 0 || end > 9)) return null;
    }

    const known = [...value.hand, ...value.playedBy.flat()];
    const unique = new Set<number>();
    for (const tile of known) {
      assertValidTile(tile);
      if (unique.has(tile)) return null;
      unique.add(tile);
    }
    const played = value.playedBy.flat();
    if (played.length !== value.playedTiles.length) return null;
    const playedSet = new Set<number>();
    for (const tile of value.playedTiles) {
      assertValidTile(tile);
      if (playedSet.has(tile)) return null;
      playedSet.add(tile);
    }
    if (played.some((tile: number) => !playedSet.has(tile))) return null;
    for (const row of value.forbidden) for (const tile of row) assertValidTile(tile);
    return {
      hand: [...value.hand],
      left: value.left,
      right: value.right,
      playedBy: value.playedBy.map((row: number[]) => [...row]),
      playedTiles: [...value.playedTiles],
      forbidden: value.forbidden.map((row: number[]) => [...new Set(row)]),
      turn: value.turn,
      history: value.history.slice(0, 100).map((item: string) => item.slice(0, 200)),
      isDemo: value.isDemo,
      openingPlayer: value.openingPlayer,
    };
  } catch {
    return null;
  }
}
