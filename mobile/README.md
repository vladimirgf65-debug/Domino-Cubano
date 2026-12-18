# Domino Cubano para Android

Aplicación nativa con React Native y Expo. Funciona localmente durante la partida; no necesita conexión a internet para calcular recomendaciones.

## Descargar el instalador correcto

Abre la sección **Releases** del repositorio:

https://github.com/vladimirgf65-debug/Domino-Cubano/releases

Se publican APK separados por arquitectura:

| Archivo | Para qué dispositivo |
|---|---|
| `app-arm64-v8a-release.apk` | Android ARM de 64 bits. **Recomendado para Samsung Galaxy Note 9** y la mayoría de teléfonos actuales. |
| `app-armeabi-v7a-release.apk` | Teléfonos ARM antiguos de 32 bits. |
| `app-x86_64-release.apk` | Emuladores o dispositivos Android x86 de 64 bits. |
| `app-x86-release.apk` | Emuladores o dispositivos Android x86 de 32 bits. |
| `app-universal-release.apk` | Incluye todas las arquitecturas. Es mucho más grande; úsalo solo si no sabes qué arquitectura necesita tu dispositivo. |

**Para el Galaxy Note 9 descarga únicamente `app-arm64-v8a-release.apk`**. En la publicación, abre ese archivo directamente y espera a que Chrome termine de guardarlo. Si la barra queda en 100 %, revisa primero `Mis archivos > Descargas` antes de volver a descargarlo. El APK ARM64 publicado es de aproximadamente 20,6 MB; el universal ronda 66,5 MB.

En Android 10, abre el APK desde Descargas y confirma la instalación. Si Android lo solicita, permite instalar aplicaciones desde el navegador o gestor de archivos utilizado.

La app usa icono propio de Domino Cubano: una ficha doble sobre fondo verde oscuro. El flujo de compilación convierte los SVG de `assets/` a PNG de 1024×1024, genera el icono adaptativo Android y verifica que los recursos estén incluidos en el proyecto nativo antes de compilar.

La aplicación se construye con Expo SDK 58. Android 10 está dentro del rango de compatibilidad. La arquitectura del APK también debe coincidir con la del dispositivo.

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

- **Análisis combinatorio exacto:** cuenta los repartos que concuerdan con las fichas conocidas y las restricciones de los pases. Para cada jugada estima exactamente quién podría ser el primer jugador que todavía tenga respuesta, considerando lo que los pases públicos permiten descartar.
- **Muestreo uniforme:** las simulaciones generan repartos ocultos compatibles con la información introducida. Cada reparto compatible tiene la misma probabilidad.
- **Estrategia de pareja:** los jugadores simulados aprovechan la mano propia y los pases públicos para valorar quién podría responder después. No consultan las manos ocultas reales de otros asientos.
- **Finales cortos:** cuando un reparto simulado llega a diez fichas sin jugar o menos, la continuación se resuelve con minimax exacto y poda alfa-beta. El valor terminal considera salida de un jugador o bloqueo por cuatro pases y suma de tantos por parejas.
- La cantidad de simulaciones se introduce en pantalla. El motor procesa las partidas por tandas, muestra el progreso y permite detener el cálculo. El tiempo y la memoria del móvil son límites físicos; empieza con 100 o 500.

## Qué significa “exacto” y qué sigue siendo una estimación

El conteo combinatorio de repartos compatibles y la solución minimax de cada final muestreado son exactos para sus respectivos datos. **La elección global durante una partida real sigue siendo una estimación**, porque no se conocen las manos ocultas: los resultados de muchas distribuciones simuladas no revelan cuál es la distribución real. Además, la política heurística usada antes del umbral de final no es perfecta.

Por eso la app no puede garantizar que nunca pierdas. Su objetivo es recomendar jugadas con mejor fundamento estadístico y resolver exactamente las continuaciones de los finales pequeños dentro de cada reparto hipotético.

## Reglas y controles de la partida

- Dominó doble-nueve: 55 fichas.
- Cuatro jugadores por parejas: asientos 0 y 2 contra 1 y 3.
- Diez fichas iniciales por jugador.
- Quince fichas quedan fuera del reparto.
- No se roba.
- Permite registrar aperturas, jugadas y pases, editar la mano antes de jugar y deshacer las últimas jugadas o pases.
- La validación detecta identificadores de fichas no válidos, duplicados, extremos incorrectos, manos que no suman diez y pases incompatibles con las fichas que aún conserva el usuario.

## Límites del análisis

- Los resultados dependen de que se registren correctamente la mano, el jugador de apertura, el orden de las jugadas, el extremo usado y los pases.
- El minimax móvil solo se activa en finales de hasta diez fichas restantes dentro de cada reparto completo muestreado. No se usa para fingir que las manos ocultas de la partida real son conocidas.
- El resultado agregado sobre repartos ocultos no es una estrategia perfecta ni una garantía de victoria.
