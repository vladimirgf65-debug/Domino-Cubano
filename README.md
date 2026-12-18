# Domino Cubano — motor de análisis

Motor para dominó cubano **doble-nueve**, cuatro jugadores por parejas, diez fichas por jugador y quince fichas fuera del reparto. No hay robo. El asiento 0 es el usuario; su pareja es el asiento 2.

## Qué incluye

- Catálogo completo de 55 fichas.
- Registro de fichas jugadas por asiento, extremos de la mesa y pases.
- Restricciones públicas derivadas correctamente de cada pase: un jugador que pasa no puede conservar ninguna ficha de los dos palos que estaban abiertos en ese momento.
- Conteo exacto mediante programación dinámica de los repartos ocultos compatibles.
- Distribución exacta de quién podría ser el primer jugador con una respuesta para cada jugada candidata, incluyendo la posibilidad de bloqueo.
- Muestreo uniforme de repartos ocultos compatibles con los pases.
- Simulación Monte Carlo de partidas completas desde cada jugada, con política que usa la mano propia y la información pública de los pases.
- **Minimax exacto con poda alfa-beta para finales de diez fichas restantes o menos en cada reparto completo simulado.**
- Solucionador Python de finales donde se conocen las cuatro manos.
- Aplicación Android fuente en `mobile/` (Expo SDK 58 / React Native 0.88), con mesa, registro de movimientos, análisis, simulación y deshacer.

## Transparencia sobre la precisión

El conteo combinatorio de repartos compatibles es exacto respecto a la información introducida. La detección de respuestas posibles también es exacta respecto a esos repartos y a las restricciones de pases.

En cada reparto hipotético, el minimax final resuelve exactamente las continuaciones de hasta diez fichas restantes. La estrategia utilizada antes de ese umbral sigue siendo heurística. **La recomendación para la partida real sigue siendo probabilística**, porque las cuatro manos no se conocen. Una búsqueda exacta por cada reparto hipotético no convierte la información oculta en conocida ni garantiza la victoria.

## Aplicación Android

La aplicación Android fuente está en `mobile/` (Expo SDK 58 / React Native 0.88). La versión mantenida es **1.1.1**.

La publicación final deja una sola GitHub Release activa, `v1.1.1`, con instaladores RELEASE firmados y el archivo de sumas SHA-256:

- `app-arm64-v8a-release.apk`: recomendado para Samsung Galaxy Note 9 y otros Android ARM64.
- `app-armeabi-v7a-release.apk`: Android ARM de 32 bits.
- `app-x86_64-release.apk` y `app-x86-release.apk`: dispositivos/emuladores x86.
- `app-universal-release.apk`: todas las arquitecturas.

Descargas: https://github.com/vladimirgf65-debug/Domino-Cubano/releases/latest

La publicación automatizada comprueba la firma APK, el identificador de paquete, el bundle JavaScript integrado y los recursos del icono antes de publicar. Las versiones anteriores se retiran únicamente después de que la nueva Release se haya publicado correctamente. La prueba final en un teléfono físico sigue siendo manual.

## Probar la aplicación

```bash
cd mobile
npm install
npx expo start
```

## Probar el motor Python

```bash
python -m unittest discover -s tests -v
```

Ejemplo:

```python
from domino_cubano import new_position

hand = [(9,9),(9,7),(8,4),(6,2),(5,5),(4,1),(3,0),(2,2),(1,0),(0,0)]
pos = new_position(hand)
pos.left, pos.right = 9, 6
print(pos.recommend())
print(pos.recommend_monte_carlo(simulations=1000, seed=42))
```

## Pruebas de Android

```bash
cd mobile
npm run typecheck
npm run test:analysis
```

Las pruebas móviles comprueban el catálogo, las jugadas legales, la validez de estados, el conteo combinatorio, la inferencia correcta de pases y los finales minimax pequeños.

## Reglas modeladas

- Doble-nueve: 55 fichas.
- Cuatro jugadores; diez fichas iniciales cada uno.
- 15 fichas fuera del reparto.
- No se roba.
- Parejas: 0 con 2; 1 con 3.

## Limitaciones

- Los datos introducidos deben reflejar fielmente la partida.
- El minimax móvil solo se activa en finales pequeños dentro de cada reparto simulado.
- El motor no puede conocer las manos ocultas reales ni prometer que una partida no se perderá.
