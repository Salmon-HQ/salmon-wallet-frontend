# Arquitectura de Salmon Wallet

Este documento describe el monorepo por responsabilidades. El objetivo es que quede claro dónde vive cada tipo de código y cómo decidir ownership cuando se agrega algo nuevo. Las reglas canónicas están en el `AGENTS.md` de la raíz; acá está el porqué y la forma general.

## Idea general

Una wallet, dos aplicaciones, una lógica:

- `apps/mobile` — React Native / Expo (iOS y Android).
- `apps/extension` — extensión de navegador (WXT, MV3): el side panel es la app; el popup queda para las aprobaciones de dApps.
- `packages/shared` — todo lo que no dibuja: servicios, blockchain, hooks, contextos, contratos, storage, crypto, tokens de diseño, i18n. Corre en React Native y en el DOM.
- `packages/ui` — el kit React DOM de la extensión. Cada pieza es la gemela de una de `apps/mobile`.
- `packages/assets` — fuentes e imágenes.

La app web se retiró el 2026-09-02; la extensión es la única superficie DOM.

![Las pantallas usan la lógica de pantallas y los Powerups; estos usan el núcleo de la wallet; una pantalla nunca usa el núcleo directamente](architecture-diagram.svg)

Una flecha significa "usa". Una pantalla nunca llama al núcleo de la wallet: pasa por la lógica de pantallas, que se escribe una vez; las pantallas se dibujan dos veces, una para el teléfono y otra para el navegador. Un Powerup lee las cadenas, llama al backend y le pide a la wallet que firme; firmar y alcanzar claves se lo cierra el lint (`POWERUP_DOORS` en `eslint.config.js`).

El dibujo se genera con `pnpm generate:architecture` desde `architecture.yaml` y los imports reales; `pnpm check:architecture:diagram` falla si quedó desactualizado, y el CI lo corre en cada pull request. "Extension screens" incluye los archivos con los que arranca la extensión. Quedan fuera el resto del código de cada app que no es pantalla (sus hooks, contextos y el archivo que la arranca) y las carpetas de `packages/shared` que todos usan (tipos, tema, utilidades, textos, configuración, analítica, caché y ajustes). Las reglas completas están en `docs/ARCHITECTURE-RULES.md`.

## Gemelas: la extensión es la app móvil sobre el DOM

Cada componente del kit y cada pantalla existen dos veces — una en React Native, otra en el DOM — sobre **un solo contrato** en `packages/shared/src/types/ui` (`XPropsBase`). El `types.ts` de cada plataforma lo extiende y el componente importa sus props de ahí. Un cambio en una gemela es un cambio en las dos; un tamaño, color o espaciado que comparten es un token en `packages/shared/src/theme`, nunca un literal repetido.

Lo que difiere por plataforma se elige a propósito y queda escrito (spec 028, "DOM alternatives"): Reanimated ↔ Web Animations API sobre las mismas constantes de `packages/shared/src/motion`; gestos ↔ teclado/rueda; safe areas ↔ `spacing.panelTop`.

`scripts/check-dom-parity.mjs` hace cumplir esto en CI (estricto):

| Check      | Garantiza                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| `theme`    | el DOM lee el modo vivo por `useSemantic()` — sin tokens estáticos, sin MUI, sin hex, sin `mode ===` |
| `twins`    | cada carpeta de `apps/mobile/src/components` tiene gemela en `packages/ui` y viceversa               |
| `contract` | las dos gemelas construyen sobre el mismo `*Base` (`extends`, no sólo import)                        |
| `dead`     | cada contrato de `types/ui` tiene lector                                                             |
| `screens`  | cada ruta de `apps/mobile/app` tiene su pantalla DOM                                                 |
| `clones`   | las líneas duplicadas mobile ↔ DOM (jscpd) no superan un techo que sólo baja                         |

Los mapas dentro del script (`MAP`, `MOBILE_ONLY`, `DOM_ONLY`, `SCREENS`, `MOBILE_ONLY_SCREENS`) son el único lugar donde puede vivir una diferencia de plataforma, cada una con su motivo. `pnpm check:parity` lo corre; `check:parity:report` muestra hallazgos sin fallar; `check:parity:test` corre sus fixtures.

## `packages/shared`

Es el núcleo. Qué carpeta puede importar a cuál lo decide la regla `shared-layers` de `architecture.yaml`, y su orden de capas está en `docs/ARCHITECTURE-RULES.md`, generado de ese archivo; esta lista describe las carpetas, no ese orden:

- `api/` — el contrato con el backend (`../salmon-wallet-backend`): cliente, configuración de entorno, servicios.
- `blockchain/` — lógica por cadena (`solana` sobre `@solana/kit`, `bitcoin`, `ethereum` como andamiaje futuro). Firma en el cliente. Solana envía al RPC que el backend nombra en `/v1/networks` cuando es https y, en todo build que no sea local (staging y TestFlight incluidos), uno de los hosts compilados (Triton `*.rpcpool.com` y los clústeres públicos de Solana); si no, usa el endpoint compilado (`blockchain/network-configs.ts`). Bitcoin publica el hex firmado directamente a los relays públicos (`config/bitcoin-relays.ts`), nunca a nuestro backend.
- `crypto/`, `storage/` — material de claves, cifrado del vault, persistencia. Área sensible: no se cambia sin firma humana. En las escrituras de wallets (`hooks/useAccountsMutations.ts`) la lista de wallets es la escritura que decide: guardar una wallet escribe el vault antes que la lista, quitarla escribe la lista antes que el vault, y un cambio no escribe nada si una lectura contradice al resto.
- `theme/` — la única fuente de tokens (`createSemantic(mode)` para claro y oscuro, spacing, tipografía, sombras, geometría de la marca).
- `motion/` — las constantes de movimiento que ambas plataformas leen.
- `types/` — tipos de dominio; `types/ui/` los contratos de las gemelas.
- Qué redes ofrece la app es una sola regla en `utils/network.ts` (`visibleNetworkIds`, con `isNetworkChosen` como primer filtro), que se angosta por lo que habilita el backend, lo que tiene la wallet, Developer Networks y la elección de Bitcoin del usuario ("Solana + Bitcoin" o "Solana only", guardada en el registro de settings). Con Bitcoin oculto, cada wallet de frase sigue derivando su dirección de Bitcoin, así que volver a mostrarlo es instantáneo; las superficies fuera de la regla (clave privada, búsqueda de cuentas derivadas, la red activa de la sesión) llaman a `isNetworkChosen` directo.
- `hooks/`, `contexts/`, `utils/`, `settings/` — **la lógica de pantalla, una sola vez.** El estado de un flujo (Home, Send, NFT, Wallets, Settings, confirmación con contraseña, cambio de contraseña, derivación de redes espejo) vive acá como hook o contexto que recibe inyectados la cuenta y las acciones; las plataformas son un proveedor delgado más el render. El idioma es la excepción: la extensión lo lee de acá (`hooks/useLanguage.ts`), pero mobile mantiene el suyo en `apps/mobile/src/i18n/useLanguage.ts`. `useUserConfig` entrega cada escritura del registro de settings a las demás instancias montadas, así que una preferencia cambiada en una pantalla se ve en todas sin remontar. Las derivaciones puras (filas de actividad, cues del balance, orden de wallets, opciones de destinatario, geometría del gráfico de precio) son utilidades con test propio.
- `locales/` — EN y ES; toda cadena visible pasa por `t()`.

No contiene componentes DOM ni React Native.

## `packages/ui`

El kit DOM de la extensión: un componente por carpeta (`Component.tsx`, `types.ts`, `index.ts`), gemelo del de mobile, estilizado con emotion e inline styles sobre `useSemantic()`. El modo (sistema / claro / oscuro) lo da `SalmonThemeProvider`, que además expone los tokens como variables CSS `--sw-<grupo>-<token>`. No hay MUI ni librerías de gráficos: el `PriceChart` es SVG propio.

No contiene lógica de negocio: si un componente empieza a decidir comportamiento, eso sube a `packages/shared`.

## `apps/mobile`

Rutas de `expo-router` (`app/`), componentes React Native (`src/components`), integraciones nativas (biometría, captura de pantalla, teclado, haptics, safe areas) y el render de los contratos compartidos con `StyleSheet` y tokens. Nunca importa `packages/ui`.

## `apps/extension`

Entrypoints (`background`, `content`, `injected`, `sidepanel`, `popup`), las páginas que componen el kit, el Wallet Standard y la mensajería con el background. Las aprobaciones de dApps van sobre `surface.bedrock`: opacas, sin agua ni escamas.

Para desarrollar contra el backend local en Docker: `pnpm --filter @salmon/extension dev` y cargar `apps/extension/dist/chrome-mv3-dev` (lee `.env`); `wxt build` hornea `.env.production` y apunta a producción.

## Dónde va cada cosa

- Lógica que las dos apps necesitan → `packages/shared` (servicio, hook, contexto o utilidad según su forma).
- Componente visual → contrato en `packages/shared/src/types/ui` y una gemela por plataforma.
- Depende de una API nativa o de una API de extensión → se queda en su app, detrás de una interfaz que la otra plataforma también pueda cumplir.
- Un valor visual → token en `packages/shared/src/theme`.

Señales de mala ubicación: un componente RN o DOM en `shared`; lógica de producto dentro de `packages/ui`; un hook compartido que usa una API de plataforma; una app que reimplementa algo que `shared` ya tiene; un literal de diseño fuera de `theme`.

## Solana

El cliente Solana es [`@solana/kit`](https://github.com/anza-xyz/kit) 8.x, sobre `@solana-program/*`, en
`packages/shared/src/blockchain/solana`. `@solana/web3.js` 1.98 no es dependencia de producción de
ningún paquete: sigue como `devDependency` de `packages/shared` y `apps/extension`, usado únicamente como
oráculo cruzado en tests — los vectores dorados que fija cada test se producen con web3.js y se reproducen
con kit, así una discrepancia entre librerías aparece como test roto en vez de firma silenciosamente mal.
`tweetnacl` cumple el mismo rol para `ed25519` crudo, pero además sigue en producción por una razón sin
relación con Solana: lo usa `crypto/encryption.ts`.

`eslint.config.js` tiene una regla que corta cualquier import nuevo de `@solana/web3.js` fuera de archivos
de test (`@typescript-eslint/no-restricted-imports` + un selector `no-restricted-syntax` sobre `TSImportType`,
porque la primera no cubre imports de sólo-tipo). Es `error`, con vía de escape a propósito: un
`eslint-disable` en línea con justificación, para cuando kit todavía no cubre algo que sí cubre v1.

Off-chain message signing (OCMS v1) — firmar un mensaje que no es una transacción, sin que la firma se
pueda reinterpretar como firma de transacción — está implementado en
`packages/shared/src/blockchain/solana/offchain-message.ts`, con su capa de aprobación en
`packages/shared/src/utils/dapp-approval.ts` y la UI de aprobación en
las carpetas `DApp*ApprovalView` de `packages/ui/src/components/`.

## Verificación

Desde la raíz, lo mismo que corre CI: `pnpm format:check`, `pnpm turbo run typecheck lint test:coverage`, `pnpm check:i18n`, `pnpm check:parity`. Para un paquete: `pnpm turbo run test --filter=@salmon/<pkg>` (`shared` y `ui` con Vitest, `mobile` con Jest). E2E: `apps/extension/.playwright`, `apps/mobile/.maestro`.
