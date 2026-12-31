# Reglas del proyecto

- Interfaz y documentación en español de México. Mantenedor: una persona, fuerte en Python/SQL, con poca experiencia web. Código simple y modular.
- No redibujar ni vectorizar el logotipo, el muñeco ni los íconos de La Ronda. Usar texto.
- El EXIF se lee del archivo original, antes de reducirlo. Las miniaturas nunca llevan EXIF.
- No agregar `accept="image/*"` al selector de fotos: en Android provoca que se pierda el GPS.
- Las horas se guardan como texto local, sin convertir de zona horaria.
- Todo acceso a datos pasa por `FotoStore`. Nada de `innerHTML` con datos de usuario.
- Antes de terminar un cambio: `npm test` y `npm run test:e2e`.
- Fase 2, aún no iniciada: leer título, estilo y año con visión desde una función de servidor. La clave de API nunca va en el navegador.
