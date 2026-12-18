# Domino Cubano para Android

Interfaz nativa con React Native y Expo. La pantalla permite seleccionar fichas, mostrar los extremos de la mesa, registrar jugadas y pases, y ejecutar el análisis combinatorio local.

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

Para generar un APK instalable se debe configurar EAS Build con una cuenta Expo y añadir un perfil de distribución interna. El repositorio contiene el proyecto fuente; todavía no contiene un APK compilado.

## Nota sobre el motor

La interfaz incluye el cálculo exacto local del número/distribución de repartos compatibles para estimar quién puede responder primero. La búsqueda minimax perfecta está implementada aparte en `../search.py` y se reserva para posiciones donde se conocen las cuatro manos completas. No se debe presentar una recomendación probabilística como una solución exacta del árbol oculto completo.
