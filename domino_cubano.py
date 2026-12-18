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

    def _response_distribution(self, ends:tuple[int,int]):
        """Cuenta exactamente los repartos compatibles por capacidad de respuesta.
        El bit 0 corresponde al jugador 1, el bit 1 al 2 y el bit 2 al 3.
        Cada reparto legal de fichas ocultas tiene el mismo peso.
        """
        unknown=self.unknown_tiles()
        caps=tuple(self.remaining_counts()[1:])
        if len(unknown)!=sum(caps)+DEAD_SIZE:
            raise ValueError("Los datos no cuadran con 10 fichas iniciales y 15 fuera de juego.")
        for j,p in enumerate((1,2,3)):
            if sum(1 for t in unknown if t not in self.forbidden[p])<caps[j]:
                raise ValueError("No existe un reparto compatible con los pases registrados.")
        eligible=[]
        playable=[]
        for t in unknown:
            eligible.append(tuple(j for j,p in enumerate((1,2,3)) if t not in self.forbidden[p]))
            a,b=tile_from_id(t)
            playable.append(ends[0] in (a,b) or ends[1] in (a,b))

        zero=(0,)*8
        @lru_cache(maxsize=None)
        def distribution(i,c0,c1,c2):
            counts=(c0,c1,c2)
            if any(counts[j]>caps[j] for j in range(3)): return zero
            left=len(unknown)-i
            need=sum(caps)-sum(counts)
            if need<0 or need>left: return zero
            if i==len(unknown):
                return (1,0,0,0,0,0,0,0) if counts==caps else zero
            out=[0]*8
            # La ficha puede quedar fuera del reparto.
            sub=distribution(i+1,c0,c1,c2)
            for mask,value in enumerate(sub): out[mask]+=value
            # O asignarse a cualquiera de los jugadores que no la hayan descartado.
            for j in eligible[i]:
                nxt=list(counts); nxt[j]+=1
                sub=distribution(i+1,*nxt)
                shift=(1<<j) if playable[i] else 0
                for mask,value in enumerate(sub):
                    if value: out[mask|shift]+=value
            return tuple(out)

        return distribution(0,0,0,0)

    def count_hidden_deals(self):
        """Número exacto de repartos ocultos compatibles con los datos conocidos."""
        unknown=self.unknown_tiles()
        caps=tuple(self.remaining_counts()[1:])
        if len(unknown)!=sum(caps)+DEAD_SIZE:
            raise ValueError("Los datos no cuadran con 10 fichas iniciales y 15 fuera de juego.")
        eligible=[tuple(j for j,p in enumerate((1,2,3)) if t not in self.forbidden[p]) for t in unknown]
        @lru_cache(maxsize=None)
        def count(i,c0,c1,c2):
            counts=(c0,c1,c2)
            if any(counts[j]>caps[j] for j in range(3)): return 0
            left=len(unknown)-i; need=sum(caps)-sum(counts)
            if need<0 or need>left: return 0
            if i==len(unknown): return int(counts==caps)
            ans=count(i+1,c0,c1,c2)  # ficha fuera del reparto
            for j in eligible[i]:
                nxt=list(counts); nxt[j]+=1
                ans+=count(i+1,*nxt)
            return ans
        return count(0,0,0,0)

    def probability_next_can_play(self,move:Move):
        dist=self._response_distribution((move.new_left,move.new_right))
        total=sum(dist)
        if not total: return 0.0
        nxt=(self.turn+1)%4
        if nxt==0:
            return float(any(move.new_left in tile_from_id(t) or move.new_right in tile_from_id(t) for t in self.hand if t!=move.tile))
        bit=1<<(nxt-1)
        return sum(value for mask,value in enumerate(dist) if mask&bit)/total

    def recommend(self):
        moves=self.legal_moves()
        if not moves: return {"move":None,"reason":"No tienes una ficha legal.","candidates":[]}
        scored=[]
        next_player=(self.turn+1)%4
        partner=(self.turn+2)%4
        for m in moves:
            dist=self._response_distribution((m.new_left,m.new_right))
            total=sum(dist)
            if not total: raise ValueError("No existe ningún reparto compatible con la información registrada.")
            own_can=any(m.new_left in tile_from_id(t) or m.new_right in tile_from_id(t) for t in self.hand if t!=m.tile)
            first=[0,0,0,0]
            blocked=0
            for mask,count in enumerate(dist):
                for offset in range(4):
                    player=(next_player+offset)%4
                    can=own_can if player==0 else bool(mask&(1<<(player-1)))
                    if can:
                        first[player]+=count
                        break
                else:
                    blocked+=count
            probabilities={str(p):first[p]/total for p in range(4)}
            partner_probability=probabilities[str(partner)]
            own_team_probability=probabilities["0"]+probabilities["2"]
            rival_team_probability=probabilities["1"]+probabilities["3"]
            team_edge=own_team_probability-rival_team_probability
            a,b=tile_from_id(m.tile)
            remaining=len(self.hand)-1
            # Una salida inmediata gana la mano; de lo contrario, se desempata
            # con control de extremos y descarga de tantos.
            going_out=remaining==0
            control=sum(1 for t in self.hand if t!=m.tile and
                        (m.new_left in tile_from_id(t) or m.new_right in tile_from_id(t)))
            score=(2.0 if going_out else team_edge+0.001*(a+b)+0.0001*control)
            scored.append({
                "tile":m.tile,"display":f"{a}-{b}","side":m.side,
                "prob_next_can_play":round(probabilities[str(next_player)],8),
                "prob_first_responder_by_player":{p:round(v,8) for p,v in probabilities.items()},
                "prob_blocked":round(blocked/total,8),
                "team_edge":round(team_edge,8),
                "compatible_deals":total,
                "score":round(score,8)
            })
        scored.sort(key=lambda x:(x["score"],x["team_edge"],-x["prob_next_can_play"]),reverse=True)
        return {
            "move":scored[0],
            "reason":"Conteo combinatorio exacto de todos los repartos compatibles para determinar quién sería el primer jugador con respuesta; desempate por salida, tantos y control. No es todavía una búsqueda completa de toda la partida.",
            "candidates":scored
        }

    def sample_hidden_deals(self,count:int,seed:int|None=None):
        """Genera repartos ocultos uniformes compartiendo una sola tabla DP."""
        if not isinstance(count,int) or count<1:
            raise ValueError("La cantidad de simulaciones debe ser un entero positivo.")
        rng=random.Random(seed)
        unknown=self.unknown_tiles()
        caps=tuple(self.remaining_counts()[1:])
        if len(unknown)!=sum(caps)+DEAD_SIZE:
            raise ValueError("Estado incompatible con el reparto cubano.")
        eligible=[tuple(j for j,p in enumerate((1,2,3)) if t not in self.forbidden[p]) for t in unknown]

        @lru_cache(maxsize=None)
        def completions(i,c0,c1,c2):
            counts=(c0,c1,c2)
            if any(counts[j]>caps[j] for j in range(3)): return 0
            left=len(unknown)-i
            need=sum(caps)-sum(counts)
            if need<0 or need>left: return 0
            if i==len(unknown): return int(counts==caps)
            ans=completions(i+1,c0,c1,c2)
            for j in eligible[i]:
                nxt=list(counts); nxt[j]+=1
                ans+=completions(i+1,*nxt)
            return ans

        if not completions(0,0,0,0):
            raise ValueError("No existe un reparto compatible con los pases registrados.")

        deals=[]
        for _ in range(count):
            pools={1:set(),2:set(),3:set(),4:set()}
            counts=[0,0,0]
            for i,t in enumerate(unknown):
                choices=[(4,completions(i+1,*counts))]
                for j,p in enumerate((1,2,3)):
                    if j in eligible[i] and counts[j]<caps[j]:
                        nxt=counts[:]; nxt[j]+=1
                        ways=completions(i+1,*nxt)
                        if ways: choices.append((p,ways))
                ticket=rng.randrange(sum(ways for _,ways in choices))
                for p,ways in choices:
                    if ticket<ways:
                        pools[p].add(t)
                        if p!=4: counts[p-1]+=1
                        break
                    ticket-=ways
            deals.append(pools)
        return deals

    def sample_hidden_deal(self,seed:int|None=None):
        """Muestrea uniformemente un reparto oculto compatible."""
        return self.sample_hidden_deals(1,seed)[0]

    @staticmethod
    def _rollout_moves(hand:set[int],left:int,right:int):
        moves=[]
        seen=set()
        for t in sorted(hand):
            a,b=tile_from_id(t)
            if left in (a,b):
                nl=b if a==left else a
                key=(t,nl,right)
                if key not in seen:
                    moves.append(Move(t,"L",nl,right)); seen.add(key)
            if right in (a,b):
                nr=b if a==right else a
                key=(t,left,nr)
                if key not in seen:
                    moves.append(Move(t,"R",left,nr)); seen.add(key)
        return moves

    @staticmethod
    def _rollout_choose(hand:set[int],moves:list[Move],player:int,rng:random.Random):
        """Política base que solo consulta la mano del jugador y la mesa."""
        evaluated=[]
        for move in moves:
            a,b=tile_from_id(move.tile)
            remaining=hand-{move.tile}
            flexibility=sum(
                1 for t in remaining
                if move.new_left in tile_from_id(t) or move.new_right in tile_from_id(t)
            )
            # Prioriza descargar tantos y conservar conexiones para turnos futuros.
            utility=0.25*(a+b)+1.0*flexibility
            evaluated.append((utility,move))
        # Los cuatro jugadores intentan descargar tantos y conservar conexiones;
        # la oposición entre equipos se refleja en el resultado terminal, no invirtiendo
        # una heurística local que haría a los rivales jugar deliberadamente peor.
        best=max(value for value,_ in evaluated)
        tied=[move for value,move in evaluated if abs(value-best)<1e-12]
        return rng.choice(tied)

    def _simulate_candidate(self,move:Move,deal:dict[int,set[int]],seed:int):
        hands=[set(self.hand),set(deal[1]),set(deal[2]),set(deal[3])]
        if move.tile not in hands[0]:
            raise ValueError("El reparto simulado no contiene la ficha elegida.")
        hands[0].remove(move.tile)
        left,right=move.new_left,move.new_right
        if not hands[0]: return 1

        forbidden=[set(row) for row in self.forbidden]
        player=(self.turn+1)%4
        consecutive_passes=0
        rng=random.Random(seed)

        while True:
            moves=self._rollout_moves(hands[player],left,right)
            if not moves:
                forbidden[player].update(
                    t for t in ALL_TILES
                    if left in tile_from_id(t) or right in tile_from_id(t)
                )
                consecutive_passes+=1
                if consecutive_passes>=4:
                    team02=sum(sum(tile_from_id(t)) for p in (0,2) for t in hands[p])
                    team13=sum(sum(tile_from_id(t)) for p in (1,3) for t in hands[p])
                    return (team13>team02)-(team13<team02)
                player=(player+1)%4
                continue

            chosen=self._rollout_choose(hands[player],moves,player,rng)
            hands[player].remove(chosen.tile)
            left,right=chosen.new_left,chosen.new_right
            consecutive_passes=0
            if not hands[player]:
                return 1 if player%2==0 else -1
            player=(player+1)%4

    def recommend_monte_carlo(self,simulations:int=500,seed:int|None=None):
        """Compara cada jugada usando repartos ocultos uniformes y partidas completas simuladas.

        La política de cada jugador solo usa su mano y la mesa; el resultado es una
        estimación dependiente de esa política base, no una prueba de juego perfecto.
        """
        if self.turn!=0:
            raise ValueError("El análisis Monte Carlo está disponible cuando te toca jugar (asiento 0).")
        if not isinstance(simulations,int) or simulations<1:
            raise ValueError("Las simulaciones deben ser un entero positivo.")
        moves=self.legal_moves()
        if not moves:
            return {"move":None,"candidates":[],"simulations":0,"reason":"No tienes jugadas legales."}
        used_seed=seed if seed is not None else random.SystemRandom().randrange(1<<63)
        deals=self.sample_hidden_deals(simulations,used_seed)
        results=[]
        for move_index,move in enumerate(moves):
            outcomes=[self._simulate_candidate(move,deal,used_seed+trial*1000003+move_index*9176)
                      for trial,deal in enumerate(deals)]
            wins=sum(value==1 for value in outcomes)
            draws=sum(value==0 for value in outcomes)
            losses=sum(value==-1 for value in outcomes)
            expected=sum(outcomes)/simulations
            p=(wins+0.5*draws)/simulations
            margin=1.96*(p*(1-p)/simulations)**0.5
            a,b=tile_from_id(move.tile)
            results.append({
                "tile":move.tile,"display":f"{a}-{b}","side":move.side,
                "win_rate":wins/simulations,"draw_rate":draws/simulations,
                "loss_rate":losses/simulations,"expected_team_value":expected,
                "score_confidence_95":[max(0.0,p-margin),min(1.0,p+margin)],
                "simulations":simulations
            })
        results.sort(key=lambda x:(x["expected_team_value"],x["win_rate"]),reverse=True)
        best=results[0]
        return {
            "move":best,
            "candidates":results,
            "simulations":simulations,
            "seed":used_seed,
            "reason":"Estimación Monte Carlo sobre repartos uniformes y partidas completas con una política base sin acceso a manos ocultas."
        }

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
