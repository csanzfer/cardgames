# Guía de Compilación Móvil con Capacitor (iOS y Android)

`apps/web` utiliza **Capacitor 7** para empaquetar la misma aplicación Angular + Ionic + Tailwind como app nativa para **iOS** y **Android**, incluyendo:

- **`@capacitor/share`**: hoja nativa de compartir para enviar enlaces de sala por WhatsApp/Telegram.
- **`@capacitor/haptics`**: vibración táctil nativa al jugar carta y al ganar una partida.
- **`@capacitor/app`**: soporte para *deep links* (`/sala/:code` y `barajaclasica://sala/:code`).
- **`@capacitor/status-bar`**: barra de estado oscura integrada con el tapete.

---

## 1. Sincronizar cambios web hacia iOS y Android

Cada vez que modifiques `packages/game-engine` o `apps/web`, ejecuta desde la raíz del monorepo:

```bash
npm run build -w @cardgames/game-engine
npm run cap:sync -w @cardgames/web
```

Esto compila `apps/web` en `apps/web/dist/web/browser` y copia los assets y plugins nativos a los proyectos de `ios/` y `android/`.

---

## 2. Compilar y probar en Android (Google Play Internal Testing)

Requisitos: **Android Studio** + **JDK 17+**.

```bash
# Abrir el proyecto nativo en Android Studio
npm run cap:open:android -w @cardgames/web
```

1. En Android Studio, espera a que termine el *Gradle Sync*.
2. Pulsa **Run** para probar en emulador o dispositivo conectado por USB.
3. Para generar el paquete de **Google Play Internal Testing**:
   - Menú **Build → Generate Signed Bundle / APK → Android App Bundle (`.aab`)**.
   - Sube el `.aab` a **Google Play Console → Pruebas internas**.

### Deep Links en Android (App Links)
Para abrir enlaces `https://<tu-dominio>/sala/XXXX` directamente en la app, añade un `intent-filter` con `android:autoVerify="true"` en `apps/web/android/app/src/main/AndroidManifest.xml` y publica `/.well-known/assetlinks.json` en tu dominio web.

---

## 3. Compilar y probar en iOS (TestFlight)

Requisitos: **macOS con Xcode** y **CocoaPods** (`brew install cocoapods`) o Swift Package Manager.

```bash
# 1. Instalar CocoaPods si no está instalado
brew install cocoapods

# 2. Generar la carpeta nativa ios/ (solo la primera vez)
cd apps/web && npx cap add ios

# 3. Abrir en Xcode
npm run cap:open:ios -w @cardgames/web
```

1. En Xcode selecciona el target **App → Signing & Capabilities** y elige tu **Team** de Apple Developer.
2. Verifica el Bundle Identifier (`com.cardgames.barajaclasica`).
3. Para subir a **TestFlight**:
   - Selecciona **Any iOS Device (arm64)**.
   - Menú **Product → Archive → Distribute App → TestFlight & App Store**.

### Deep Links en iOS (Universal Links)
Añade la capability **Associated Domains** (`applinks:<tu-dominio>`) en Xcode y publica `/.well-known/apple-app-site-association` en tu dominio web.

---

## 4. Servidor WebSocket desde la app nativa

Al ejecutarse desde la app móvil (donde `window.location.origin` es `capacitor://localhost` o `https://localhost`), configura la URL pública de tu servidor `@cardgames/server` mediante `localStorage.setItem('cardgames_server_url', 'https://tu-servidor.onrender.com')` o inyectándola en la build de producción.
