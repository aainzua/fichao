# Fichao

Aplicación Android en React Native con Material 3. Permite fichar desde la pantalla de jornada, consultar tramos en el calendario y solicitar una corrección. La interfaz sigue el tema del sistema.

## Instalar y entrar

La compilación `Fichao.apk` usa TiqApp. Introduce el NIF y el PIN de TiqApp. Si el PIN es de un solo uso, cámbialo antes en la web de TiqApp. Si TiqApp lo restablece con la sesión iniciada, Fichao pide acceder de nuevo, detiene la programación y conserva los horarios. Si la cuenta tiene varias empresas, elige una. La sesión y los datos de cada cuenta y empresa se guardan en el dispositivo con AES-GCM y una clave de Android Keystore.

`Fichao-demo.apk` usa un registro local independiente. Introduce cualquier valor ficticio en los dos campos. Puedes instalar ambas aplicaciones en el mismo teléfono. Para probar la cola, activa el modo avión con la conexión Wi-Fi desactivada, ficha entrada y salida, recupera la conexión y pulsa **Enviar** en orden.

## Jornada y calendario

- **Jornada** muestra la empresa, la última marca, la acción disponible y el próximo aviso o autofichaje. Cada toque guarda la hora antes de intentar el envío. Un intento pendiente se reconcilia con el histórico antes de repetirlo.
- **Calendario** muestra el mes y las marcas del día seleccionado. Suma tramos cerrados, reparte los turnos nocturnos entre los días e identifica tramos incompletos. Toca una marca para proponer otra fecha u hora. La propuesta permanece visible hasta observar el cambio en el registro.
- **Ajustes** permite añadir varias reglas por día, elegir la zona horaria del centro y pausar hasta una fecha. Selecciona los días, indica la entrada, la salida o ambas y pulsa **Añadir horario**. Repite para un turno partido. Las preferencias se guardan al terminar de editarlas. Alertas y autofichajes tienen interruptores independientes. Las excepciones de una fecha sustituyen a las semanales de ese día. Para desactivar un día entero usa una excepción **Sin acción**.

Cada regla puede avisar, autofichar o permanecer desactivada. El autofichaje y el botón del aviso eligen una hora al azar entre 150 segundos antes y 150 segundos después de la prevista. El aviso se programa a la hora configurada y el momento de la pulsación no influye en la hora registrada.

El trabajo se ejecuta en Android con una alarma, sin mantener React Native activo. Una oportunidad vencida aparece en Jornada para su revisión. En Android 12 o superior, **Permitir alarmas exactas** abre el ajuste del sistema. Las alertas y los autofichajes no se programan hasta conceder ese permiso, el de notificaciones y la exclusión de las restricciones de batería.

## Compilar

Necesitas Node 22, JDK 17 y el SDK de Android con plataforma 35 y Build Tools 35.0.0. Configura `JAVA_HOME` y `ANDROID_HOME`. La versión mínima de instalación es Android 8 (API 26).

```powershell
npm ci
npm test
cd android
.\gradlew.bat :app:assembleRelease
```

El APK se genera en `android/app/build/outputs/apk/release/app-release.apk`. Para generar la demo usa `.\gradlew.bat :app:assembleRelease -PfichaoDemo`. Copia el resultado antes de compilar la otra variante. Para instalarlo usa `adb install -r app/build/outputs/apk/release/app-release.apk` desde el directorio Android.

La compilación de prueba usa la firma de desarrollo local. Para firmar una distribución con identidad propia, configura `FICHAO_KEYSTORE`, `FICHAO_STORE_PASSWORD`, `FICHAO_KEY_ALIAS` y `FICHAO_KEY_PASSWORD` en el entorno de compilación.

## Actualizaciones con GitHub Releases

Desde **Ajustes → Actualizaciones**, la app comprueba bajo demanda la última release publicada en GitHub (`FICHAO_REPO`, por defecto `aainzua/fichao`), verifica el `SHA256SUMS.txt` si está presente y abre el instalador nativo de Android.

El workflow `.github/workflows/release.yml` compila y publica automáticamente `Fichao.apk`, `Fichao-demo.apk` y `SHA256SUMS.txt` al subir un tag `v*.*.*` (por ejemplo, `git tag v1.0.0 && git push origin v1.0.0`). Para que Android permita actualizar sin desinstalar, guarda tu keystore en los secretos del repositorio:

- `FICHAO_KEYSTORE_BASE64`: contenido del archivo `.keystore` codificado en Base64.
- `FICHAO_STORE_PASSWORD`, `FICHAO_KEY_ALIAS` y `FICHAO_KEY_PASSWORD`.

En un fork, el workflow apunta automáticamente al repositorio del fork (`github.repository`). También es compatible directamente con **Obtainium**.

## Cambiar el backend en un fork

Implementa la interfaz `Backend` de `android/app/src/main/java/app/fichao/Backend.kt` y selecciona la implementación en `backendFor(context)`. El puente de React Native, la cola y la alarma usan ese mismo adaptador. `DemoBackend.kt` es un ejemplo funcional que puedes usar para comprobar cambios con datos ficticios.

| Operación | Contrato del adaptador | Implementación TiqApp |
| --- | --- | --- |
| `employers` | Validar la cuenta y devolver empresas con ID estable y nombre | POST `VALIDARNIF` con la cabecera `X-Tiq-Device: 1` |
| `history` | Devolver las marcas de la empresa por orden cronológico | POST `REGISTRO`, `tipo=ANO` |
| `punch` | Registrar una entrada o salida y comprobar la confirmación | POST `FICHAR` |
| `correct` | Solicitar la corrección de la marca original | POST `INCIDENCIA` |

Las cuatro operaciones usan `https://www.tiqapp.es/app/tiqapp.aspx`. `VALIDARNIF` devuelve en la cabecera `X-Tiq-Token` un token de cinco minutos que las demás envían como `Authorization: Bearer`. El adaptador lo guarda solo en memoria y, si el servicio responde 401, valida de nuevo la cuenta y repite la operación una vez. Las marcas del dominio tienen las acciones `in` y `out` y una fecha y hora del centro con formato `yyyy-MM-dd HH:mm:ss`. Las operaciones de red se ejecutan en el trabajador nativo. Una excepción mantiene el intento pendiente donde corresponde.

La consulta anual observada carece de parámetros para solicitar otro año. Fichao conserva el histórico ya obtenido al cambiar de año. El contrato de correcciones confirma su recepción. La aplicación comprueba el resultado consultando de nuevo el histórico. La aceptación de fichajes enviados a posteriori y los requisitos de ubicación o fotografía dependen del servicio y deben verificarse con una cuenta de prueba de la instalación.

## Añadir un idioma

Añade un catálogo junto a `es` en `src/i18n.js` y regístralo en `catalogs`. Las fechas usan `Intl` con el idioma seleccionado. Para las notificaciones añade `strings.xml` en el directorio Android `res/values-<idioma>/`. El español es el idioma de respaldo. Los valores que exige TiqApp se traducen en el adaptador.

## Comprobar rendimiento

Usa un APK de tipo release con sesión demo iniciada. `adb shell am start -S -W -n app.fichao.demo/app.fichao.MainActivity` mide el lanzamiento en frío de la actividad. El evento Android `Fully drawn` indica el renderizado inicial de la acción de fichar. Para el calendario, reinicia los contadores con `adb shell dumpsys gfxinfo app.fichao.demo reset`, navega entre meses y consulta `adb shell dumpsys gfxinfo app.fichao.demo`. Para memoria usa `adb shell dumpsys meminfo app.fichao.demo`. Comprueba la programación con `adb shell dumpsys alarm` y deja la aplicación en segundo plano entre avisos.


### Primera medición

Emulador x86_64 con Android 11, 4 GB asignados, compilación release y cuenta demo con sesión iniciada. En tres arranques en frío, Android registró la acción principal dibujada a los 658, 1.920 y 1.080 ms (mediana de 1,08 s). Diez cambios de mes produjeron 249 fotogramas, con mediana de 9 ms y percentil 95 de 21 ms. Android clasificó 22 fotogramas como lentos. En el calendario, el proceso ocupó 64.772 KiB de PSS (63,3 MiB). La compilación de Android en el equipo anfitrión coincidió con parte de la medición. La autonomía en un teléfono físico queda pendiente de medición.

Las capturas proceden de una sesión demo en el emulador: [Jornada](dist/capturas/jornada.png), [Calendario](dist/capturas/calendario.png) y [Ajustes](dist/capturas/ajustes.png).
