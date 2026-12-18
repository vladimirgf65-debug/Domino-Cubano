# Domino Cubano para Android

Interfaz nativa con React Native y Expo. La pantalla permite editar la mano inicial, mostrar los extremos de la mesa, registrar jugadas y pases, ejecutar el análisis combinatorio exacto de respuestas y simular partidas completas con una cantidad de escenarios que introduce el usuario.

## Requisitos

- Node.js compatible con Expo SDK 58.
- Android con Expo Go compatible o un build Android propio.

## Ejecutar para probar

```bash
cd mobile
npm install
npx expo start
```

Abre Expo Go en Android y escanea el QR que muestra Expo CLI.

## Crear un APK de prueba

El archivo `eas.json` ya define el perfil `preview` para generar un APK instalable. Se necesita una cuenta Expo y conexión a internet para compilar en EAS Build:

```bash
npm install -g eas-cli
eas login
npm run build:android:apk
```

EAS compila el APK en la nube y entrega un enlace de descarga cuando finaliza. El repositorio contiene el proyecto fuente y la configuración; todavía no contiene un APK compilado.

## Qué calcula

- **Análisis combinatorio exacto:** cuenta repartos compatibles con las fichas conocidas y restricciones de pases; calcula quién podría responder primero y los casos de bloqueo para cada jugada.
- **Simulación de partidas:** muestrea repartos compatibles y juega cada escenario hasta que alguien se queda sin fichas o se bloquea la mesa. La política base de cada asiento solo usa su mano y la mesa.
- La cantidad de simulaciones se introduce en pantalla. No hay un máximo artificial; el motor procesa las partidas por tandas, muestra el progreso y permite detener el cálculo. El tiempo y la memoria del móvil siguen siendo límites físicos. Para empezar, prueba con 100 o 500.
- El resultado Monte Carlo es una estimación contra la política base incorporada; no constituye una garantía de victoria ni equivale a una solución perfecta de información imperfecta.

## Nota sobre el motor

La interfaz incluye el cálculo exacto local del número/distribución de repartos compatibles para estimar quién puede responder primero. La búsqueda minimax perfecta está implementada aparte en `../search.py` y se reserva para posiciones donde se conocen las cuatro manos completas. No se debe presentar una recomendación probabilística como una solución exacta del árbol oculto completo.
