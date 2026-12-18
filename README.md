# Domino Cubano — motor de análisis

Motor Python para dominó cubano **doble-nueve**, cuatro jugadores por parejas, 10 fichas por jugador y 15 fichas fuera de juego. No hay robo. El asiento 0 es el usuario; su pareja es el asiento 2.

## Qué incluye esta versión

- Catálogo completo de 55 fichas.
- Registro de fichas jugadas por asiento y de los dos extremos de la mesa.
- Registro de pases: un pase restringe las fichas que ese jugador podría tener.
- Generador de repartos ocultos compatibles con la información conocida.
- Conteo combinatorio dinámico para calcular la probabilidad de que el siguiente jugador tenga una respuesta.
- Recomendación heurística que considera la pareja 0-2 contra 1-3.
- Pruebas automáticas y ejecución en Android mediante Termux.

**Transparencia:** esta versión no se presenta como una IA que haya demostrado ganar a todas las estrategias. La recomendación combina una probabilidad combinatoria exacta para el evento de respuesta del siguiente asiento con criterios heurísticos; todavía no incorpora búsqueda completa de árbol ni resultados de torneos reproducibles.

## Instalar en Termux

```bash
pkg update -y
pkg install -y python git
git clone https://github.com/vladimirgf65-debug/Domino-Cubano.git
cd Domino-Cubano
python -m unittest discover -s tests -v
```

## Probar una mano

```bash
python domino_cubano.py --hand '9-9,9-7,8-4,6-2,5-5,4-1,3-0,2-2,1-0,0-0' --left 9 --right 6
```

## Usarlo desde otro programa

```python
from domino_cubano import new_position
pos = new_position([(9,9),(9,7),(8,4),(6,2),(5,5),(4,1),(3,0),(2,2),(1,0),(0,0)])
pos.left, pos.right = 9, 6
print(pos.recommend())
pos.record_play(player=1, a=9, b=3, side="L")
pos.record_pass(player=2)
```

Registra los movimientos en orden cronológico. Asientos: 0 usuario, 1 rival, 2 pareja, 3 rival. El lado de la jugada debe ser L o R.

## Reglas modeladas

- Doble-nueve: 55 fichas.
- Cuatro jugadores; 10 fichas iniciales cada uno.
- 15 fichas quedan fuera del reparto.
- No se roba.
- Parejas: 0 con 2; 1 con 3.

## Limitaciones conocidas

- Los datos introducidos deben ser correctos: asiento, ficha, extremo y orden de los pases.
- El cálculo combinatorio puede tardar varios segundos en posiciones con poca información.
- La recomendación no es una búsqueda completa del árbol de juego ni una garantía de victoria.
- El generador de repartos construye escenarios compatibles; no garantiza un muestreo uniforme de todos los repartos posibles.

## Pruebas

```bash
python -m unittest discover -s tests -v
```
