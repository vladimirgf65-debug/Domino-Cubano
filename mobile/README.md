# Domino Cubano para Android

Aplicación nativa con React Native y Expo. La pantalla permite editar la mano inicial, mostrar los extremos de la mesa, registrar jugadas y pases, ejecutar el análisis combinatorio exacto de respuestas y simular partidas completas con una cantidad de escenarios que introduce el usuario.

## Descargar e instalar el APK

Cada cambio en la aplicación de la rama `main` activa GitHub Actions. Si la compilación termina correctamente, el APK y su suma SHA-256 se publican automáticamente en la sección **Releases** del repositorio:

https://github.com/vladimirgf65-debug/Domino-Cubano/releases

Descarga `app-debug.apk` desde la versión más reciente, abre el archivo en Android y autoriza la instalación desde esa fuente si el sistema lo solicita. Es un APK de instalación directa, no requiere Expo Go ni conexión a internet para analizar partidas.

La compilación inicial se puede seguir aquí:

https://github.com/vladimirgf65-debug/Domino-Cubano/actions

El APK de depuración está firmado para instalación manual. Para publicar en Google Play o distribuir actualizaciones que se instalen encima de una versión anterior se debe configurar una clave de firma de lanzamiento estable; no se debe cambiar esa clave entre versiones.

## Requisitos para desarrollar

- Node.js 22.
- Android SDK y Java 17 para compilar localmente.
- Android 8.0 o superior recomendado; la compatibilidad final depende de la versión mínima generada por Expo/React Native.

## Ejecutar para probar con Expo

```bash
cd mobile
npm install
npx expo start
```

Abre Expo Go compatible en Android y escanea el QR que muestra Expo CLI.

## Crear un APK local

El flujo de GitHub Actions realiza estos pasos automáticamente. Para hacerlo manualmente en un entorno con Android SDK:

```bash
cd mobile
npm install
npx expo prebuild --platform android
cd android
./gradlew assembleDebug
```

El APK queda en `mobile/android/app/build/outputs/apk/debug/app-debug.apk`.

## Qué calcula

- **Análisis combinatorio exacto:** cuenta repartos compatibles con las fichas conocidas y restricciones de pases; calcula quién podría responder primero y los casos de bloqueo para cada jugada.
- **Simulación de partidas:** muestrea repartos compatibles y juega cada escenario hasta que alguien se queda sin fichas o se bloquea la mesa. La política base de cada asiento solo usa su mano y la mesa.
- La cantidad de simulaciones se introduce en pantalla. No hay un máximo artificial; el motor procesa las partidas por tandas, muestra el progreso y permite detener el cálculo. El tiempo y la memoria del móvil siguen siendo límites físicos. Para empezar, prueba con 100 o 500.
- El resultado Monte Carlo es una estimación contra la política base incorporada; no constituye una garantía de victoria ni equivale a una solución perfecta de información imperfecta.

## Nota sobre el motor

La interfaz incluye el cálculo exacto local del número/distribución de repartos compatibles para estimar quién puede responder primero. La búsqueda minimax perfecta está implementada aparte en `../search.py` y se reserva para posiciones donde se conocen las cuatro manos completas. No se debe presentar una recomendación probabilística como una solución exacta del árbol oculto completo.
