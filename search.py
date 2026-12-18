#!/usr/bin/env python3
"""Búsqueda minimax exacta para finales con las cuatro manos conocidas.

No fija una profundidad máxima: continúa hasta salida o cierre por bloqueo.
El coste crece exponencialmente; úsese en finales o repartos concretos, no como
sustituto del análisis de información oculta al inicio de la partida.
"""
from __future__ import annotations

from functools import lru_cache
from typing import Sequence

from domino_cubano import ALL_TILES, tile_from_id, tile_id


def _pip_total(mask: int) -> int:
    total = 0
    while mask:
        bit = mask & -mask
        index = bit.bit_length() - 1
        a, b = tile_from_id(ALL_TILES[index])
        total += a + b
        mask ^= bit
    return total


def _moves(mask: int, left: int, right: int):
    """Devuelve jugadas legales como (tile_id, lado, nuevo_izq, nuevo_der)."""
    out = []
    seen = set()
    while mask:
        bit = mask & -mask
        index = bit.bit_length() - 1
        tile = ALL_TILES[index]
        a, b = tile_from_id(tile)
        mask ^= bit
        if left in (a, b):
            nl = b if a == left else a
            item = (tile, "L", nl, right)
            key = (tile, nl, right)
            if key not in seen:
                out.append(item)
                seen.add(key)
        if right in (a, b):
            nr = b if a == right else a
            item = (tile, "R", left, nr)
            key = (tile, left, nr)
            if key not in seen:
                out.append(item)
                seen.add(key)
    # Ordenar primero las salidas inmediatas y luego las fichas de más tantos.
    out.sort(key=lambda m: (bool(mask), -(sum(tile_from_id(m[0]))), m[0]))
    return out


def solve_complete_deal(
    hands: Sequence[Sequence[tuple[int, int] | int]],
    left: int,
    right: int,
    turn: int = 0,
) -> dict:
    """Resuelve exactamente una posición con las cuatro manos visibles.

    Retorna valor desde el punto de vista del equipo 0/2:
      +1 victoria, 0 empate por bloqueo, -1 derrota.
    Los jugadores 0 y 2 maximizan ese valor; 1 y 3 lo minimizan.
    """
    if len(hands) != 4:
        raise ValueError("Se necesitan exactamente cuatro manos.")
    if not (0 <= left <= 9 and 0 <= right <= 9):
        raise ValueError("Los extremos deben estar entre 0 y 9.")
    if turn not in range(4):
        raise ValueError("Turno inválido.")

    masks = []
    seen = set()
    for hand in hands:
        mask = 0
        for item in hand:
            tile = tile_id(*item) if isinstance(item, tuple) else int(item)
            if tile not in ALL_TILES or tile in seen:
                raise ValueError("Hay fichas inválidas o repetidas entre las manos.")
            seen.add(tile)
            mask |= 1 << ALL_TILES.index(tile)
        masks.append(mask)

    nodes = 0
    table = {}

    def terminal_score(state):
        for player, mask in enumerate(state[:4]):
            if mask == 0:
                return 1 if player % 2 == 0 else -1
        if state[6] >= 4:
            team02 = _pip_total(state[0]) + _pip_total(state[2])
            team13 = _pip_total(state[1]) + _pip_total(state[3])
            return (team13 > team02) - (team13 < team02)
        return None

    def search(state, alpha, beta):
        nonlocal nodes
        nodes += 1
        terminal = terminal_score(state)
        if terminal is not None:
            return terminal

        original_alpha, original_beta = alpha, beta
        cached = table.get(state)
        if cached is not None:
            value, flag = cached
            if flag == "EXACT":
                return value
            if flag == "LOWER":
                alpha = max(alpha, value)
            else:
                beta = min(beta, value)
            if alpha >= beta:
                return value

        h0, h1, h2, h3, lft, rgt, passes, player = state
        available = _moves(state[player], lft, rgt)
        if not available:
            child = list(state)
            child[7] = (player + 1) % 4
            child[6] = passes + 1
            value = search(tuple(child), alpha, beta)
        else:
            maximize = player % 2 == 0
            value = -2 if maximize else 2
            for tile, side, nl, nr in available:
                child = list(state)
                child[player] &= ~(1 << ALL_TILES.index(tile))
                child[4], child[5] = nl, nr
                child[6] = 0
                child[7] = (player + 1) % 4
                candidate = search(tuple(child), alpha, beta)
                if maximize:
                    value = max(value, candidate)
                    alpha = max(alpha, value)
                else:
                    value = min(value, candidate)
                    beta = min(beta, value)
                if alpha >= beta:
                    break

        if value <= original_alpha:
            flag = "UPPER"
        elif value >= original_beta:
            flag = "LOWER"
        else:
            flag = "EXACT"
        previous = table.get(state)
        # Preserve an exact result if already known.
        if previous is None or flag == "EXACT" or previous[1] != "EXACT":
            table[state] = (value, flag)
        return value

    initial = (*masks, left, right, 0, turn)
    terminal = terminal_score(initial)
    if terminal is not None:
        return {"value": terminal, "best_moves": [], "nodes": 1, "states": len(table)}

    root_moves = _moves(masks[turn], left, right)
    if not root_moves:
        child = list(initial)
        child[7] = (turn + 1) % 4
        child[6] = 1
        value = search(tuple(child), -2, 2)
        return {"value": value, "best_moves": [], "nodes": nodes, "states": len(table)}

    candidates = []
    for tile, side, nl, nr in root_moves:
        child = list(initial)
        child[turn] &= ~(1 << ALL_TILES.index(tile))
        child[4], child[5] = nl, nr
        child[6] = 0
        child[7] = (turn + 1) % 4
        value = search(tuple(child), -2, 2)
        a, b = tile_from_id(tile)
        candidates.append({
            "tile": tile,
            "display": f"{a}-{b}",
            "side": side,
            "new_left": nl,
            "new_right": nr,
            "value": value,
        })

    best = max(c["value"] for c in candidates) if turn % 2 == 0 else min(c["value"] for c in candidates)
    best_moves = [c for c in candidates if c["value"] == best]
    candidates.sort(key=lambda c: (c["value"], c["tile"]), reverse=(turn % 2 == 0))
    return {
        "value": best,
        "best_moves": best_moves,
        "candidates": candidates,
        "nodes": nodes,
        "states": len(table),
        "exact": True,
    }
