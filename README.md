# Domino Cubano — motor de análisis

Motor Python para dominó cubano **doble-nueve**, cuatro jugadores por parejas, 10 fichas por jugador y 15 fichas fuera de juego. No hay robo. El asiento 0 es el usuario; su pareja es el asiento 2.

## Qué incluye esta versión

- Catálogo completo de 55 fichas.
- Registro de fichas jugadas por asiento y de los dos extremos de la mesa.
- Registro de pases: un pase restringe las fichas que ese jugador podría tener.
- Conteo exacto, mediante programación dinámica, de todos los repartos ocultos compatibles con la mano, las fichas jugadas y los pases.
- Distribución exacta de quién sería el primer jugador con una respuesta para cada jugada candidata, incluyendo la posibilidad de bloqueo.
- Muestreo uniforme de repartos ocultos: cada reparto compatible tiene la misma probabilidad; ya no se usa el DFS aleatorio sesgado.
- Recomendación que considera las parejas 0-2 contra 1-3 y compara todas las jugadas legales.
- Pruebas automáticas y ejecución en Android mediante Termux.

**Transparencia:** el conteo de repartos y las probabilidades del primer jugador que puede responder son exactos respecto a la información registrada. La clasificación final todavía usa criterios de desempate heurísticos: no equivale a resolver todas las secuencias futuras de la partida ni garantiza la mejor jugada global. No se afirma que haya ganado a todas las estrategias ni existen todavía resultados de torneos reproducibles.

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
- El conteo dinámico evita enumerar uno por uno los repartos: calcula su cantidad y la distribución de respuestas con estados combinatorios.
- El muestreo uniforme sirve para simulaciones, pero una simulación no sustituye el conteo exacto.
- La recomendación actual calcula exactamente quién respondería primero si los jugadores pasan cuando no pueden jugar; todavía no anticipa qué ficha escogerá ese primer jugador ni resuelve el árbol completo posterior.
- No hay un límite fijo de profundidad en el conteo combinatorio, pero eso no significa que el teléfono pueda analizar en tiempo real todas las partidas futuras posibles. El árbol completo crece de forma explosiva.

## Pruebas

```bash
python -m unittest discover -s tests -v
```
