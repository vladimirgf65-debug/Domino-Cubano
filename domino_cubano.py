#!/usr/bin/env python3
"""Motor de análisis para dominó cubano doble-nueve, cuatro jugadores, sin robo."""
from __future__ import annotations
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Iterable
import random

HAND_SIZE=10
DEAD_SIZE=15

def tile_id(a:int,b:int)->int:
    if not (0<=a<=9 and 0<=b<=9): raise ValueError("Los valores deben estar entre 0 y 9.")
    if a>b: a,b=b,a
    return a*10+b

def tile_from_id(t:int)->tuple[int,int]:
    return divmod(t,10)

ALL_TILES=tuple(tile_id(a,b) for a in range(10) for b in range(a,10))

@dataclass(frozen=True)
class Move:
    tile:int
    side:str
    new_left:int
    new_right:int

@dataclass
class Position:
    hand:set[int]
    played_by:list[list[int]]=field(default_factory=lambda:[[],[],[],[]])
    left:int|None=None
    right:int|None=None
    history:list[tuple]=field(default_factory=list)
    forbidden:list[set[int]]=field(default_factory=lambda:[set(),set(),set(),set()])
    turn:int=0

    def __post_init__(self):
        self.hand=set(self.hand)
        if len(self.played_by)!=4 or len(self.forbidden)!=4: raise ValueError("Se requieren cuatro jugadores.")
        if not self.hand.issubset(set(ALL_TILES)): raise ValueError("Ficha inválida en tu mano.")
        if (self.left is None)!=(self.right is None): raise ValueError("Debes indicar ambos extremos.")
        if self.left is not None and not (0<=self.left<=9 and 0<=self.right<=9): raise ValueError("Extremos inválidos.")
        seen=set(self.hand)
        for row in self.played_by:
            for t in row:
                if t not in ALL_TILES or t in seen: raise ValueError("Hay fichas repetidas o inválidas.")
                seen.add(t)

    def remaining_counts(self):
        counts=[HAND_SIZE-len(self.played_by[p]) for p in range(4)]
        if any(x<0 for x in counts): raise ValueError("Un jugador tiene más de 10 fichas jugadas.")
        return counts

    def unknown_tiles(self):
        known=set(self.hand)
        for row in self.played_by: known.update(row)
        return [t for t in ALL_TILES if t not in known]

    def legal_moves(self):
        out=[]
        for t in sorted(self.hand):
            a,b=tile_from_id(t)
            if self.left is None: out.append(Move(t,"L",a,b))
            else:
                if self.left in (a,b): out.append(Move(t,"L",b if a==self.left else a,self.right))
                if self.right in (a,b): out.append(Move(t,"R",self.left,b if a==self.right else a))
        return out

    def record_play(self,player:int,a:int,b:int,side:str):
        if player not in range(4) or side not in ("L","R"): raise ValueError("Jugador o lado inválido.")
        t=tile_id(a,b)
        if t in self.hand and player!=0: raise ValueError("La ficha está en tu mano, no en la del rival.")
        if player==0 and t not in self.hand: raise ValueError("Esa ficha no está en tu mano.")
        if any(t in row for row in self.played_by): raise ValueError("Esa ficha ya fue jugada.")
        if self.left is not None:
            legal=[m for m in self.legal_moves() if m.tile==t and m.side==side] if player==0 else []
            if player==0 and not legal: raise ValueError("La ficha no conecta con ese extremo.")
            x,y=tile_from_id(t); end=self.left if side=="L" else self.right
            if player!=0 and end not in (x,y): raise ValueError("La ficha rival no conecta con el extremo.")
        x,y=tile_from_id(t)
        if self.left is None: self.left,self.right=x,y
        elif side=="L": self.left=y if x==self.left else x
        else: self.right=y if x==self.right else x
        if player==0: self.hand.remove(t)
        self.played_by[player].append(t)
        self.history.append(("play",player,t,side,self.left,self.right))
        self.turn=(player+1)%4

    def record_pass(self,player:int):
        if player not in range(4): raise ValueError("Jugador inválido.")
        if self.left is None: raise ValueError("No se puede pasar antes de abrir la mesa.")
        if player==0 and self.legal_moves(): raise ValueError("No puedes pasar: tienes una jugada legal.")
        self.forbidden[player].update(t for t in ALL_TILES if self.left in tile_from_id(t) or self.right in tile_from_id(t))
        self.history.append(("pass",player,self.left,self.right))
        self.turn=(player+1)%4

    def _deal_counter(self,target_player:int,target_ends:tuple[int,int]):
        unknown=self.unknown_tiles()
        caps=self.remaining_counts()[1:]
        if len(unknown)!=sum(caps)+DEAD_SIZE:
            raise ValueError("Los datos no cuadran con 10 fichas iniciales y 15 fuera de juego.")
        for j,p in enumerate((1,2,3)):
            if sum(1 for t in unknown if t not in self.forbidden[p])<caps[j]:
                raise ValueError("No existe un reparto compatible con los pases registrados.")
        masks=[]; playable=[]
        for t in unknown:
            mask=8
            for j,p in enumerate((1,2,3)):
                if t not in self.forbidden[p]: mask|=1<<j
            masks.append(mask)
            a,b=tile_from_id(t)
            playable.append(target_ends[0] in (a,b) or target_ends[1] in (a,b))
        @lru_cache(maxsize=None)
        def count(i,c0,c1,c2,has):
            if c0>caps[0] or c1>caps[1] or c2>caps[2]: return 0
            if i==len(unknown): return int((c0,c1,c2)==tuple(caps))
            left=len(unknown)-i; need=sum(caps)-(c0+c1+c2)
            if need<0 or need>left: return 0
            ans=0; mask=masks[i]
            if mask&1: ans+=count(i+1,c0+1,c1,c2,has or (target_player==1 and playable[i]))
            if mask&2: ans+=count(i+1,c0,c1+1,c2,has or (target_player==2 and playable[i]))
            if mask&4: ans+=count(i+1,c0,c1,c2+1,has or (target_player==3 and playable[i]))
            if mask&8: ans+=count(i+1,c0,c1,c2,has)
            return ans
        @lru_cache(maxsize=None)
        def favorable(i,c0,c1,c2,has):
            if c0>caps[0] or c1>caps[1] or c2>caps[2]: return 0
            if i==len(unknown): return int((c0,c1,c2)==tuple(caps) and has)
            left=len(unknown)-i; need=sum(caps)-(c0+c1+c2)
            if need<0 or need>left: return 0
            ans=0; mask=masks[i]
            if mask&1: ans+=favorable(i+1,c0+1,c1,c2,has or (target_player==1 and playable[i]))
            if mask&2: ans+=favorable(i+1,c0,c1+1,c2,has or (target_player==2 and playable[i]))
            if mask&4: ans+=favorable(i+1,c0,c1,c2+1,has or (target_player==3 and playable[i]))
            if mask&8: ans+=favorable(i+1,c0,c1,c2,has)
            return ans
        return count(0,0,0,0,False),favorable(0,0,0,0,False)

    def probability_next_can_play(self,move:Move):
        ends=(move.new_left,move.new_right)
        nxt=(self.turn+1)%4
        if nxt==0:
            return float(any(ends[0] in tile_from_id(t) or ends[1] in tile_from_id(t) for t in self.hand if t!=move.tile))
        total,fav=self._deal_counter(nxt,ends)
        return fav/total if total else 0.0

    def recommend(self):
        moves=self.legal_moves()
        if not moves: return {"move":None,"reason":"No tienes una ficha legal.","candidates":[]}
        scored=[]
        for m in moves:
            p=self.probability_next_can_play(m); a,b=tile_from_id(m.tile)
            flexibility=sum(1 for t in self.hand if t!=m.tile and (a in tile_from_id(t) or b in tile_from_id(t)))
            penalty=0.015 if a==b else 0.0
            score=(-p if self.turn%2==0 else p)+0.012*(a+b)-0.018*flexibility-penalty
            scored.append({"tile":m.tile,"display":f"{a}-{b}","side":m.side,"prob_next_can_play":round(p,6),"score":round(score,6)})
        scored.sort(key=lambda x:x["score"],reverse=True)
        return {"move":scored[0],"reason":"Probabilidad combinatoria exacta condicionada por fichas conocidas y pases; desempate heurístico de control.","candidates":scored}

    def sample_hidden_deal(self,seed:int|None=None):
        rng=random.Random(seed); unknown=self.unknown_tiles(); caps=self.remaining_counts()[1:]
        if len(unknown)!=sum(caps)+DEAD_SIZE: raise ValueError("Estado incompatible con el reparto cubano.")
        for j,p in enumerate((1,2,3)):
            if sum(1 for t in unknown if t not in self.forbidden[p])<caps[j]:
                raise ValueError("No existe un reparto compatible con los pases registrados.")
        pools={1:set(),2:set(),3:set(),4:set()}; remaining=caps[:]
        order=unknown[:]; rng.shuffle(order)
        def dfs(i):
            if i==len(order): return all(x==0 for x in remaining)
            t=order[i]; opts=[p for p in (1,2,3) if t not in self.forbidden[p] and remaining[p-1]>0]+[4]
            rng.shuffle(opts)
            for p in opts:
                if p==4:
                    pools[p].add(t)
                    if dfs(i+1): return True
                    pools[p].remove(t)
                else:
                    remaining[p-1]-=1; pools[p].add(t)
                    if dfs(i+1): return True
                    pools[p].remove(t); remaining[p-1]+=1
            return False
        if not dfs(0): raise ValueError("No existe un reparto compatible con los pases registrados.")
        return pools

def new_position(hand:Iterable[tuple[int,int]])->Position:
    return Position({tile_id(a,b) for a,b in hand})

if __name__=="__main__":
    import argparse,json
    ap=argparse.ArgumentParser(description="Analizador de dominó cubano doble-nueve")
    ap.add_argument("--hand",required=True,help="Ejemplo: 9-9,9-7,3-1")
    ap.add_argument("--left",type=int); ap.add_argument("--right",type=int)
    args=ap.parse_args()
    hand=[tuple(map(int,x.strip().split("-"))) for x in args.hand.split(",")]
    pos=new_position(hand); pos.left=args.left; pos.right=args.right
    print(json.dumps(pos.recommend(),ensure_ascii=False,indent=2))
