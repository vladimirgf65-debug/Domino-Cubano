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
- Simulación Monte Carlo de partidas completas desde cada jugada candidata, con muestreo uniforme de repartos ocultos y política base limitada a la información pública y la mano propia.
- Solucionador minimax exacto sin límite artificial de profundidad para finales con las cuatro manos conocidas.
- Aplicación Android fuente en `mobile/` (Expo SDK 58 / React Native 0.88), con registro visual de fichas, mesa, turnos, pases y análisis local.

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

## Aplicación Android

El proyecto fuente de la interfaz está en `mobile/`. Incluye:
- Pantalla principal con mesa, asientos, mano propia y turnos.
- Registro de jugadas y pases de los cuatro asientos.
- Selector de fichas para registrar las fichas que muestran los demás jugadores.
- Análisis combinatorio local de las jugadas candidatas, sin servidor ni conexión durante la partida.

Para probarla con Expo:
```bash
cd mobile
npm install
npx expo start
```

El APK Android instalable se compila automáticamente con GitHub Actions y se publica en [GitHub Releases](https://github.com/vladimirgf65-debug/Domino-Cubano/releases). Descarga el archivo `app-debug.apk` de la versión más reciente. La compilación de prueba se firma con una clave de depuración; para actualizar encima de una instalación anterior habrá que desinstalar la versión anterior hasta configurar una clave de lanzamiento estable.

## Búsqueda exacta de finales

Cuando se conocen las cuatro manos completas, `search.py` resuelve el final con minimax y poda alfa-beta, sin un límite fijo de profundidad. El valor devuelto es desde el equipo 0/2: +1 gana, 0 empate por bloqueo y -1 pierde.

Ejemplo de uso:
```python
from search import solve_complete_deal

result = solve_complete_deal(
    hands=[
        [(9, 1), (2, 2)],
        [(1, 1)],
        [(2, 4)],
        [(3, 3)],
    ],
    left=9,
    right=8,
    turn=0,
)
print(result["best_moves"])
print(result["value"], result["nodes"])
```

Este solucionador no debe aplicarse a manos ocultas como si las conociera. En la partida real, las cuatro manos completas solo pueden conocerse al final o en una simulación controlada.

## Simular desde la primera jugada

El motor también puede comparar las jugadas simulando partidas completas sobre repartos ocultos uniformes:
```python
from domino_cubano import new_position

pos = new_position([(9,9),(9,7),(8,4),(6,2),(5,5),(4,1),(3,0),(2,2),(1,0),(0,0)])
pos.left, pos.right = 9, 6
result = pos.recommend_monte_carlo(simulations=1000, seed=42)
print(result["move"])
print(result["candidates"])
```

Las simulaciones son reproducibles con la misma semilla. Cada jugador virtual elige usando su propia mano y la mesa, sin consultar las manos ocultas. Es una estimación contra esa política base, no una prueba de juego perfecto ni una garantía de victoria. El número de simulaciones lo decide el usuario; el límite real es el tiempo y la memoria disponibles.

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
