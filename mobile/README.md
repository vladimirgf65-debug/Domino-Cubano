# Domino Cubano para Android

Aplicación nativa con React Native y Expo. Funciona localmente durante la partida; no necesita conexión a internet para calcular recomendaciones.

## Descargar el instalador correcto

Abre la sección **Releases** del repositorio:

https://github.com/vladimirgf65-debug/Domino-Cubano/releases

En cada versión se publican APK por arquitectura:

| Archivo | Para qué dispositivo |
|---|---|
| `app-arm64-v8a-debug.apk` | Android ARM de 64 bits. Recomendado para Samsung Galaxy Note 9 y la mayoría de teléfonos actuales. |
| `app-armeabi-v7a-debug.apk` | Teléfonos ARM antiguos de 32 bits. |
| `app-x86_64-debug.apk` | Emuladores o dispositivos Android x86 de 64 bits. |
| `app-x86-debug.apk` | Emuladores o dispositivos Android x86 de 32 bits. |
| `app-universal-debug.apk` | Incluye todas las arquitecturas; es el archivo más grande y la alternativa si no sabes cuál elegir. |

Para el Galaxy Note 9 usa **`app-arm64-v8a-debug.apk`**. En Android 10, abre el archivo descargado y confirma la instalación. Si Android lo solicita, permite instalar aplicaciones desde el navegador o gestor de archivos utilizado.

La aplicación está construida con Expo SDK 58, cuyo requisito de sistema operativo Android es Android 7 o posterior. Android 10 está dentro de ese rango. La arquitectura del APK también debe coincidir con la del dispositivo.

## Firma y actualizaciones

Estos APK se firman como compilaciones de depuración para instalación directa. La clave de depuración que crea GitHub Actions es temporal para cada ejecución; por tanto, una APK de una compilación nueva puede no instalarse encima de una versión anterior. En ese caso hay que desinstalar la versión anterior antes de instalar la nueva. La desinstalación elimina los datos locales de esa instalación.

Para actualizaciones normales sin desinstalar se debe configurar una clave de firma de lanzamiento permanente y guardarla de forma privada en GitHub Actions Secrets. No publiques una clave privada en el repositorio.

## Ejecutar para probar con Expo

```bash
cd mobile
npm install
npx expo start
```

Abre Expo Go compatible en Android y escanea el QR que muestra Expo CLI.

## Crear un APK local

```bash
cd mobile
npm install
npx expo prebuild --platform android
cd android
./gradlew assembleDebug
```

## Qué calcula

- **Análisis combinatorio exacto:** cuenta repartos compatibles con las fichas conocidas y restricciones de pases; calcula quién podría responder primero y los casos de bloqueo para cada jugada.
- **Simulación de partidas:** muestrea repartos compatibles y juega cada escenario hasta que alguien se queda sin fichas o se bloquea la mesa. La política base de los cuatro asientos es una heurística, no una estrategia perfecta.
- La cantidad de simulaciones se introduce en pantalla. El motor procesa las partidas por tandas, muestra el progreso y permite detener el cálculo. El tiempo y la memoria del móvil son límites físicos; empieza con 100 o 500.

El resultado Monte Carlo es una estimación contra la política de simulación incorporada. No constituye una garantía de victoria ni equivale a resolver todas las decisiones posibles con información oculta.

## Compatibilidad de reglas

- Dominó doble-nueve: 55 fichas.
- Cuatro jugadores por parejas: asientos 0 y 2 contra 1 y 3.
- Diez fichas iniciales por jugador.
- Quince fichas quedan fuera del reparto.
- No se roba.

## Limitaciones del análisis

- Los datos de la partida deben registrarse correctamente: mano, apertura, orden de jugadas, extremo usado y pases.
- El conteo de repartos y las probabilidades de primera respuesta son exactos con respecto a la información introducida.
- La clasificación de jugadas todavía usa criterios de iniciativa y simulación heurística; no es una solución perfecta del árbol de información imperfecta.
- El solucionador minimax exacto de `../search.py` solo corresponde a posiciones donde las cuatro manos son conocidas. No debe usarse como si las manos ocultas se conocieran en una partida real.
