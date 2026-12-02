# PateSystem — Documento funcional

Documento de definición funcional de **PateSystem**, verificado directamente contra el código del repositorio (rama `master`, árbol de trabajo). Describe **qué hace** el producto, **cómo se comporta** para el usuario, **qué reglas de negocio** gobiernan los cálculos y **cómo se organiza** la información, sin exigir leer el código fuente. Las discrepancias y deudas conocidas se aíslan en la sección 10 para no mezclarlas con el comportamiento esperado.

> **Versión de referencia:** `package.json` = `1.11.20`. La app expone la versión de forma dinámica en `GET /version.json` (leída de `package.json`). El `CHANGELOG.md` y el changelog embebido del login llegan hasta `1.11.17`. No existe `public/version.json`.

---

## 0. Resumen ejecutivo

**PateSystem es una PWA de finanzas personales multiusuario**, autocontenida y desplegada en Fly.io. Permite registrar **gastos, ingresos, reembolsos y transferencias**, organizarlos por **categorías y subcategorías**, administrar **múltiples cuentas en distintas monedas**, proyectar **gastos recurrentes**, hacer seguimiento con **metas mensuales** y analizar la evolución financiera con **resúmenes, tendencias y alertas de saldo**.

| Aspecto | Definición |
|---|---|
| **Público objetivo** | Personas que quieren un registro manual y simple de sus finanzas, con privacidad y sin conexión bancaria. |
| **Modelo de usuario** | Una cuenta = un usuario. Los datos de cada usuario están aislados en su propia carpeta. |
| **Multi-moneda** | Cuentas en 27 monedas; conversiones con **normalización** de ingresos; resumen por moneda. |
| **Alcance** | Finanzas personales. **No** incluye banca en línea, sincronización bancaria, impuestos, roles ni cuentas compartidas. |
| **Cliente** | SPA en JavaScript vanilla, sin framework ni bundler; navegación por hash. |
| **Servidor** | Node.js + Express; persistencia en archivos JSON (`JsonDB`); toda la validación y el cálculo ocurren en el servidor. |
| **Entrega** | PWA instalable con service worker; despliegue automático a Fly.io vía GitHub Actions. |
| **Calidad** | Tests unitarios Jest + Supertest y suite E2E Cucumber + Playwright (UI y API). |

**En una frase:** un libro de finanzas personal, multiusuario y multi-moneda, con cuentas conciliables, transferencias entre cuentas, metas mensuales y avisos de saldo proyectado, servido como PWA.

---

## 1. Identificación y propósito

- **Producto:** herramienta de finanzas personales multiusuario, instalable como PWA.
- **Problema que resuelve:** llevar un registro manual de ingresos, gastos, reembolsos y movimientos entre cuentas, entender en qué se gasta y anticipar si el saldo alcanzará.
- **Público objetivo:** personas que priorizan simplicidad y control de sus propios datos.
- **Alcance funcional:** registro y análisis de finanzas personales con aislamiento total entre cuentas. No contempla banca en línea, conciliación bancaria automática, obligaciones fiscales ni multiusuario compartido.
- **Tecnología en una línea:** backend Node.js/Express con base JSON plana, frontend SPA vanilla, PWA instalable, desplegada a Fly.io con CI/CD en GitHub Actions.
- **Idioma:** la interfaz está íntegramente en español.

---

## 2. Arquitectura funcional de alto nivel

La aplicación se divide en dos partes que colaboran por HTTP:

| Capa | Qué hace | Dónde vive |
|---|---|---|
| **Cliente (SPA)** | Interfaz completa en una sola página: pantallas, formularios, gráficos, navegación por hash (`#/home`, `#/summary`…), registro del service worker. | `public/` — JavaScript vanilla, sin frameworks |
| **Servidor (API REST)** | Autenticación, validación, persistencia y **todo el cálculo** de resúmenes, tendencias, saldos, pronósticos y metas. | `src/routes/` — Express |

Reglas generales de la división:

- El **cliente** muestra datos y envía formularios; no guarda información financiera localmente (solo preferencias de interfaz en `localStorage`).
- El **servidor** valida y persiste todo; resumen, tendencias, burn rate, saldos de cuenta, pronósticos y progreso de metas se calculan **en el servidor** y se entregan como JSON.
- El usuario interactúa desde un **navegador moderno**; la app es instalable como PWA y prioriza el uso móvil (con una experiencia de escritorio opcional).
- Toda ruta de datos exige **sesión iniciada**; cada consulta se filtra por el `userId` de la sesión.

```text
┌────────────────────────┐        HTTP/JSON        ┌──────────────────────────────┐
│  Cliente SPA (public/) │  ───────────────────▶   │  Servidor Express (src/)     │
│  · router por hash     │  ◀───────────────────   │  · rutas REST (/api/*)       │
│  · páginas / componentes│                         │  · servicios (ledger, cron) │
│  · charts en canvas    │                         │  · JsonDB por usuario        │
└───────────┬────────────┘                         └──────────────┬───────────────┘
            │ service worker (cache shell)                        │ archivos JSON
            ▼                                                     ▼
     PWA instalable                                     <DATA_DIR>/<userId>/*.json
```

---

## 3. Modelo de datos funcional

La persistencia es un **conjunto de archivos JSON** dentro de un directorio de datos (`DATA_DIR`, por defecto `./data`; en producción `/data`). Cada colección se escribe de forma atómica (archivo temporal + `rename`) y `JsonDB` cachea en memoria.

```text
<DATA_DIR>/
  users.json                      # Cuentas de todos los usuarios (global)
  <userId>/
    categories.json               # Categorías y subcategorías
    transactions.json             # Movimientos y plantillas recurrentes
    goals.json                    # Metas mensuales
    accounts.json                 # Cuentas y estado de conciliación
    accountSettings.json          # Preferencias de moneda/locale/avisos
    accountAlerts.json            # Avisos de saldo persistidos
    transfers.json                # Transferencias y conversiones
    recurringOccurrences.json     # Estado por ocurrencia recurrente
    recurrenceRevisions.json      # Versiones históricas de recurrencias
    migrationBackups.json         # Copia de seguridad de la migración de cuentas
```

> Las colecciones de cuentas/avisos/transferencias se crean de forma perezosa (`ensureSetup`) en el primer acceso. Los datos de cada usuario viven en archivos separados: borrar la cuenta elimina físicamente su carpeta completa.

### 3.1 Usuarios — `users.json`

| Campo | Descripción |
|---|---|
| `id` | Identificador único (UUID) |
| `email` | Email único, normalizado a minúsculas |
| `nombre` | Nombre de usuario único; es la credencial de acceso (comparación **sensible a mayúsculas**) |
| `password` | Hash bcrypt (12 rondas) |
| `photo` | Foto de perfil como data URL `data:image/...` (máx. 500 KB) o `null` |
| `resetToken` / `resetTokenExpires` | Token y vencimiento de recuperación de contraseña (1 hora) |
| `createdAt` | Fecha de creación |

### 3.2 Categorías — `categories.json`

| Campo | Descripción |
|---|---|
| `id`, `userId` | Identificador y propietario |
| `nombre` | Nombre visible |
| `color` | Color (paleta fija de 12 colores) |
| `orden` | Posición de ordenamiento |
| `parentId` | `null` para categoría principal; id de otra para subcategoría. **Solo un nivel de jerarquía.** |

### 3.3 Transacciones — `transactions.json`

| Campo | Descripción |
|---|---|
| `id`, `userId` | Identificador y propietario |
| `tipo` | `expense` (gasto), `income` (ingreso) o `refund` (reembolso) |
| `monto`, `amountMinor` | Importe positivo redondeado; `amountMinor` lo expresa en unidades menores de la moneda de la cuenta |
| `accountId`, `currencyCode` | Cuenta asociada y su moneda |
| `titulo` | Texto libre **opcional**; si se omite, se usa el nombre de la categoría |
| `categoryId` | Categoría asociada. **Obligatoria** para gastos y reembolsos; no aplica a ingresos |
| `refundSourceId` | Para reembolsos: gasto de origen al que se imputa |
| `fecha` | Fecha del movimiento `YYYY-MM-DD`; por defecto el día actual |
| `recurrente`, `frecuencia`, `fechaFin` | Recurrencia (solo gastos): `monthly`, `bimonthly`, `quarterly`, `semiannual`, `annual`; `fechaFin` opcional ("Indeterminado") |
| `clasificacion` | Gastos: `fijo` / `variable`. Ingresos: `A` / `B` / `Mixto` |
| `montoA`, `montoB` | Desglose de ingresos `Mixto` (A + B = monto total) |
| `ivaPorcentaje` | IVA (0–100) aplicable solo a la parte A de un ingreso |
| `comments` | Comentario libre |
| `effectiveFromDate` | Fecha desde la que aplica una versión de recurrencia editada |

**Recurrencia:** las transacciones recurrentes **no generan filas duplicadas**. El servidor calcula "sobre la marcha" la instancia de cada mes; el estado por ocurrencia se guarda aparte (ver 3.9). Las instancias impactan resúmenes, estadísticas, tendencias y saldos aunque no existan físicamente.

### 3.4 Metas — `goals.json`

| Campo | Descripción |
|---|---|
| `id`, `userId` | Identificador y propietario |
| `tipo` | `ahorro_mensual`, `gasto_categoria`, `gasto_general` |
| `modo` | `monto_fijo` (€/mes), `porcentaje_salario` (% de salario estimado), `porcentaje_ingresos_dinamico` (% de ingresos reales del mes) |
| `currencyCode` | Moneda de la meta |
| `categoryId`, `categoryName` | Categoría/etiqueta asociada (solo `gasto_categoria`) |
| `montoFijo` / `porcentaje` / `salarioEstimado` | Parámetros según el modo |
| `meses` | Lista de meses (`YYYY-MM`) activos; mes único o rango |

### 3.5 Cuentas — `accounts.json`

| Campo | Descripción |
|---|---|
| `id`, `userId` | Identificador y propietario |
| `nombre` | Nombre visible (1–80 caracteres) |
| `currency` | Moneda de la cuenta (27 códigos) |
| `primary` | Cuenta principal (una sola activa) |
| `legacyPrimary` | Marca la cuenta EUR creada automáticamente para datos históricos |
| `activo`, `archivedAt` | Estado de la cuenta |
| `order` | Posición |
| `presentation` | Presentación visual de la tarjeta |
| `openingBalanceMinor`, `openingDate`, `reconciled`, `reconciledAt`, `reconciliationEvidence`, `includedMovementIds` | Datos de conciliación del saldo inicial |

### 3.6 Preferencias de cuenta — `accountSettings.json`

| Campo | Descripción |
|---|---|
| `appCurrency` | Moneda de aplicación (visualización y cálculos de resumen) |
| `locale`, `timezone` | Formato y zona horaria |
| `alertLeadDays` | Días de anticipación de avisos (0–30, por defecto 5) |
| `forecastHorizonDays` | Horizonte de pronóstico en días (1–365, por defecto 30) |
| `dailyReview` | Revisión diaria de avisos en el servidor |
| `legacyAccountId` | Cuenta asignada a movimientos sin `accountId` |
| `lastAlertReviewDate` | Última fecha de revisión (control del scheduler) |

### 3.7 Avisos — `accountAlerts.json`

| Campo | Descripción |
|---|---|
| `id` | Id compuesto `cuenta:evento` |
| `accountId`, `currency` | Cuenta y moneda |
| `date`, `title` | Fecha y descripción del evento |
| `neededMinor` | Importe faltante para cubrir el evento |
| `plannedTransfer`, `coverageTransfers` | Cobertura planificada y transferencias de cobertura |
| `itemId` | Evento asociado |
| `status` | `open`, `covered` o `resolved` |

### 3.8 Transferencias — `transfers.json`

| Campo | Descripción |
|---|---|
| `type`, `fromAccountId`, `toAccountId` | Tipo y cuentas origen/destino |
| `fromCurrency`, `toCurrency` | Monedas de cada lado |
| `sentMinor`, `receivedMinor`, `feeMinor`, `feeCategoryId` | Importe enviado, recibido, comisión y su categoría |
| `fecha`, `status`, `postedAt` | Fecha, estado (`posted`/`scheduled`) y fecha de contabilización |
| `reference` | Descripción (máx. 100) |
| `normalizationAllocations`, `pendingAllocations` | Asignaciones de ingresos a normalizar (contabilizadas y pendientes) |
| `rateNumerator`, `rateDenominator`, `rateDirection` | Datos de tasa efectiva (se guardan; no se leen) |

### 3.9 Ocurrencias y revisiones

- **`recurringOccurrences.json`** — estado por ocurrencia: `templateId`, `date`, `status` (`posted`/`scheduled`/`skipped`), `amountMinor`, `overrides`, `postedAt`.
- **`recurrenceRevisions.json`** — versiones históricas de una recurrencia: `templateId`, `effectiveFromDate`, `effectiveUntilDate`, `template`.

### 3.10 Copia de migración — `migrationBackups.json`

Id fijo `account-configuration-v1`; guarda `version`, estado, colecciones respaldadas, conteo de transacciones y `checksum` (SHA-256 del backup).

### 3.11 Sesiones

- Sesión por cookie (`connect.sid`, `httpOnly`, `SameSite=Lax`, 7 días; `Secure` en producción).
- **Estado actual verificado:** sin `store` configurado → se usa `MemoryStore`; un reinicio del servidor cierra las sesiones activas.

---

## 4. Reglas de negocio

### 4.1 Dinero y monedas

- Monedas soportadas: 27 códigos. Precisión de 0 decimales para `JPY`, `KRW`, `CLP`, `PYG` y otras; 2 para el resto.
- Conversión a unidades menores con `BigInt`, redondeo half-up y rechazo de resultados no seguros.
- Los importes son positivos por defecto; el redondeo final es a la precisión de la moneda.

### 4.2 Asociación movimiento–cuenta

- Un movimiento pertenece a `accountId`; si falta, se usa `legacyAccountId` o la cuenta `legacyPrimary`.
- Si no hay cuenta resoluble, el movimiento **no entra** en saldos, resumen ni tendencias.

### 4.3 Resumen mensual

Dado un mes (`YYYY-MM`), el resumen se calcula sobre las transacciones del mes (incluidas instancias recurrentes contabilizadas):

| Concepto | Fórmula |
|---|---|
| Ingresos | Ingresos de la moneda principal + **ingreso normalizado** de conversiones |
| Gastos | Gastos de la moneda principal + **comisiones** de transferencias contabilizadas |
| Reembolsos | Suma de reembolsos de la moneda principal |
| **Gasto neto** | `gastos − reembolsos` |
| **Ahorro** | `ingresos − gasto neto` (puede ser negativo) |
| Fijos / Variables | Gastos directos según `clasificacion` (más comisiones como variables) |
| Ingresos A / B e IVA | Solo ingresos **directos** de la moneda principal |
| Totales por moneda | Desglose original/normalizado/representado/gastos/ahorro por moneda |

**El reembolso no es un ingreso:** reduce el gasto de su categoría y el gasto total, pero nunca suma a "Ingresos".

### 4.4 Totales por categoría

- Cada categoría acumula `gastos` y `reembolsos`; su neto es `gastos − reembolsos`.
- **Las categorías padre incluyen los montos de sus subcategorías.**
- Solo aparecen categorías con movimiento, ordenadas de mayor a menor neto.

### 4.5 Ingresos A / B / Mixto e IVA

- `A`: el monto completo se imputa a A. `B`: a B. `Mixto`: se divide en `montoA + montoB`, y la suma **debe coincidir** con el total (validado en servidor).
- Los ingresos sin clasificación se reportan como **B**.
- **IVA:** `round(parteA × ivaPorcentaje / 100)`, solo para ingresos con parte A e IVA > 0.

### 4.6 Recurrencia y ocurrencias

- Solo los **gastos** pueden ser recurrentes. Frecuencias: mensual, bimensual, trimestral, semestral, anual.
- La instancia cae en el mismo día del mes original (ajustado al último día si el mes es más corto), dentro del rango `[fecha, fechaFin]` y cumpliendo el período de la frecuencia.
- La **fecha de fin** es opcional ("Indeterminado").
- Cada ocurrencia puede estar `posted` (contabilizada), `scheduled` (pendiente) o `skipped` (omitida). Una ocurrencia `posted` no se puede omitir; una `skipped` no entra en resumen/tendencias.
- Al editar una recurrencia con "Solo esta ocurrencia" se crea un `override`; al editar "esta y las siguientes" se genera una **revisión** (`effectiveFromDate`) y se preserva la versión anterior.
- Precedencia del importe efectivo: versión de plantilla → `overrides` de la ocurrencia → importe `posted`.

### 4.7 Metas

- **Tipos:** ahorro mensual, límite de gasto por categoría/subcategoría, límite de gasto general.
- **Objetivo según modo:** monto fijo; `salarioEstimado × porcentaje / 100`; `ingresos del mes × porcentaje / 100`.
- **Progreso:** ahorro = ahorro del mes (100 % y "Meta alcanzada" si ≥ objetivo); límite por categoría = neto de la categoría vs objetivo (rojo al exceder); límite general = gasto neto vs objetivo con barra de 4 zonas (verde 0–49 %, amarillo 50–75 %, naranja 76–99 %, rojo ≥ 100 %).
- Una meta aplica solo a los meses listados en `meses`. No pueden coexistir dos metas del mismo tipo (y misma categoría) con meses solapados en la misma moneda: la UI detecta el conflicto y ofrece reemplazar.
- **Editar una meta = borrar + recrear** (no existe endpoint de actualización).

### 4.8 Ritmo de gasto (burn rate)

- Compara el gasto acumulado hasta el día actual del mes solicitado contra el promedio de los N meses anteriores completos.
- `compare` admite 1, 3, 6 o 12 (la UI usa 1).
- Devuelve un indicador ("+N % vs promedio", "−N % vs promedio", "Igual al promedio") y una serie para graficar (acumulado actual, promedio histórico, línea "Hoy").
- El acumulado considera gastos positivos y reembolsos negativos, e incluye comisiones de transferencias contabilizadas.

### 4.9 Tendencias

- Serie mensual entre un mes inicial y uno final (la UI ofrece 3, 6 o 12 meses terminando en el mes actual).
- Por mes: ingresos (con A/B y porcentajes), IVA acumulado, gastos, reembolsos, gasto neto, ahorro y desglose por categoría.
- Filtro opcional por una categoría (gastos/reembolsos/neto por mes).

### 4.10 Saldo de cuenta y conciliación

Para una cuenta **conciliada**:

```text
saldo = openingBalanceMinor
      + ingresos y reembolsos con fecha en [openingDate, atDate]
      − gastos con fecha en [openingDate, atDate]
      + ocurrencias posted con fecha en [openingDate, atDate]
      − transferencias posted salientes (sentMinor + feeMinor)
      + transferencias posted entrantes (receivedMinor)
```

- Los movimientos anteriores a `openingDate` se excluyen; `includedMovementIds` registra evidencia (no altera el cálculo).
- Si la cuenta no está conciliada (`openingBalanceMinor` nulo o `reconciled` falso), el saldo es `null` y el estado es **`needs_reconciliation`** ("Por conciliar").
- Solo las cuentas conciliadas participan en pronósticos y avisos.

### 4.11 Transferencias y conversiones

- **Misma moneda:** `sentMinor === receivedMinor`; si se omite el recibido, se usa el enviado.
- **Moneda distinta (conversión):** el importe recibido es **obligatorio**.
- **Comisión:** por defecto 0; si es distinta de 0 exige categoría válida. Se contabiliza como gasto.
- Una transferencia `posted` no puede tener fecha futura; una `scheduled` sí.
- **Asignaciones (normalización):** cada ingreso asignado debe ser positivo, existir, tener moneda compatible y no superar el total enviado. El importe recibido se reparte proporcionalmente; el último tramo absorbe el resto.
- Una transferencia no se puede editar ni eliminar si otra la usa como origen de asignaciones.

### 4.12 Pronóstico y avisos

```text
eventos = gastos recurrentes próximos no posted/skipped
        + transferencias programadas (entrantes y salientes)

projected                   = saldo + ingresos de eventos − gastos de eventos
projectedWithoutTransfers   = saldo + ingresos no provenientes de transferencias
                              − todos los gastos (incluidas transferencias salientes)

alerta si: evento es gasto
          y daysAway <= alertLeadDays
          y projectedWithoutTransfers < 0

covered     = projected >= 0
neededMinor = covered ? −projectedWithoutTransfers : −projected
```

- Solo se evalúan cuentas activas y conciliadas. `forecastHorizonDays` = 30 y `alertLeadDays` = 5 por defecto.
- Las alertas se persisten en `accountAlerts`; las resueltas se conservan con `status: "resolved"`.

### 4.13 Otras reglas de validación

- Montos siempre positivos y redondeados según la moneda.
- Gastos y reembolsos exigen categoría; los ingresos no la usan.
- Importes A/B solo válidos para ingresos `Mixto`; IVA solo para ingresos.
- El título es opcional (si se omite, se copia el nombre de la categoría).
- Una categoría no se puede borrar si tiene transacciones asociadas ni si es origen de comisiones.
- Una categoría no puede ser padre de sí misma ni convertirse en subcategoría si ya tiene subcategorías.
- Cambiar la moneda de una cuenta solo se permite antes de tener movimientos/conciliación/saldo inicial.
- La cuenta principal no se puede archivar ni eliminar; archivar se bloquea si hay recurrencias activas o transferencias programadas; eliminar se bloquea si hay movimientos.

---

## 5. API REST

Todas las rutas `/api/*` exigen sesión (`requireAuth`) salvo `/api/auth`, que valida manualmente. Respuestas JSON.

### 5.1 Aplicación

| Método | Ruta | Auth | Propósito |
|---|---|---|---|
| GET | `/health` | Pública | Health check (`{ status: "ok" }`) |
| GET | `/version.json` | Pública | Versión dinámica desde `package.json` |
| GET | `*` | Pública | Fallback SPA (`index.html`) |

### 5.2 Autenticación y perfil — `/api/auth`

| Método | Ruta | Propósito |
|---|---|---|
| POST | `/register` | Registrar usuario (email válido, contraseña ≥ 6, nombre y email únicos; inicia sesión) |
| POST | `/login` | Iniciar sesión por **nombre** + contraseña |
| POST | `/logout` | Cerrar sesión |
| GET | `/me` | Usuario actual |
| POST | `/forgot-password` | Solicitar reset (respuesta genérica; token de 1 hora por email) |
| POST | `/reset-password` | Restablecer contraseña con token |
| POST | `/change-password` | Cambiar contraseña (verifica la actual) |
| POST | `/change-email` | Cambiar email (verifica contraseña; email único) |
| PUT | `/photo` | Subir foto (data URL ≤ 500 KB) |
| DELETE | `/photo` | Eliminar foto |
| DELETE | `/account` | Eliminar cuenta y todos sus datos |

### 5.3 Categorías — `/api/categories`

| Método | Ruta | Propósito |
|---|---|---|
| GET | `/` | Listar categorías (orden ascendente) |
| POST | `/` | Crear categoría (`nombre`, `color`, `orden`, `parentId`) |
| PUT | `/:id` | Editar categoría (valida jerarquía y padre) |
| DELETE | `/:id` | Eliminar (409 si tiene transacciones o comisiones) |
| PATCH | `/reorder` | Reordenar por `orderedIds` |

### 5.4 Transacciones — `/api/transactions`

| Método | Ruta | Propósito |
|---|---|---|
| GET | `/` | Listar movimientos del mes (`month?`, `accountId?`), expandiendo recurrencias y transferencias |
| GET | `/recurring-total` | Total recurrente del mes (`month`) |
| GET | `/:id` | Obtener transacción |
| POST | `/` | Crear movimiento (gasto/ingreso/reembolso) |
| PUT | `/:id` | Editar movimiento (admite `effectiveFromDate` para recurrencias) |
| DELETE | `/:id` | Eliminar (bloquea si sostiene conversiones o es origen de un reembolso) |
| POST | `/:id/occurrences/:date/post` | Contabilizar una ocurrencia recurrente |
| PUT | `/:id/occurrences/:date` | Editar una ocurrencia (crea override) |
| DELETE | `/:id/occurrences/:date` | Omitir una ocurrencia (`skipped`) |

### 5.5 Resumen y tendencias

| Método | Ruta | Propósito |
|---|---|---|
| GET | `/api/summary` | Resumen mensual (`month`): ingresos, A/B, IVA, gastos, reembolsos, ahorro, fijos/variables, categorías, metas, totales por moneda |
| GET | `/api/summary/burn-rate` | Ritmo de gasto (`month`, `compare` ∈ {1,3,6,12}) |
| GET | `/api/trends` | Tendencias mensuales (`from`, `to`, `categoryId?`) |

### 5.6 Metas — `/api/goals`

| Método | Ruta | Propósito |
|---|---|---|
| GET | `/` | Listar metas (`month?`) |
| POST | `/` | Crear meta (tipo, modo, meses, moneda, categoría) |
| DELETE | `/:id` | Eliminar meta |

### 5.7 Cuentas — `/api/accounts`

| Método | Ruta | Propósito |
|---|---|---|
| GET | `/setup` | Estado inicial (settings, cuentas, migración) |
| POST | `/migration/rollback` | Revertir la configuración de cuentas (solo si es prístina) |
| POST | `/migration/reapply` | Reaplicar la configuración desde el backup |
| GET | `/settings` | Obtener preferencias |
| PATCH | `/settings` | Actualizar preferencias (moneda, locale, zona, avisos, horizonte, revisión diaria) |
| GET | `/` | Listar cuentas con saldo y estado |
| POST | `/` | Crear cuenta (`name`, `currency`, `primary`, `order`, `presentation`) |
| PATCH | `/order` | Reordenar cuentas (debe incluir todas exactamente una vez) |
| GET | `/alerts` | Listar avisos activos (`open`/`covered`) |
| GET | `/:id/forecast` | Proyección de saldo de una cuenta |
| POST | `/:id/reconcile` | Conciliar saldo inicial (`openingBalance`, `openingDate`, `includedMovementIds`) |
| GET | `/:id/reconciliation` | Movimientos disponibles para conciliar |
| PUT | `/:id` | Editar cuenta (nombre, moneda si no hay movimientos, principal, presentación) |
| POST | `/:id/archive` | Archivar cuenta |
| DELETE | `/:id` | Eliminar cuenta (bloquea principal o con movimientos) |

### 5.8 Transferencias — `/api/transfers`

| Método | Ruta | Propósito |
|---|---|---|
| GET | `/` | Listar transferencias |
| POST | `/` | Crear transferencia/conversión (con asignaciones de normalización) |
| PUT | `/:id` | Editar transferencia |
| POST | `/:id/post` | Contabilizar una transferencia programada |
| DELETE | `/:id` | Eliminar transferencia |
| GET | `/summary/:month` | Totales por moneda del mes |

---

## 6. Módulos y pantallas

La navegación es por **hash** dentro de la SPA. La barra inferior (visible en pantallas autenticadas) ofrece: **Inicio, Resumen, Categorías, Metas, Estadísticas, Perfil y Configuración**. Los selectores de mes permiten navegar a **meses futuros** en Inicio, Resumen y Estadísticas.

| Ruta | Pantalla | Acceso |
|---|---|---|
| `/login` | Login / registro / recuperación | Pública |
| `/reset-password?token=` | Restablecer contraseña | Pública |
| `/home?month=` | Inicio | Autenticada |
| `/summary?month=` | Resumen | Autenticada |
| `/estadisticas?month=&period=&category=` | Estadísticas | Autenticada |
| `/goals` | Metas | Autenticada |
| `/categories` | Categorías | Autenticada |
| `/profile` | Perfil | Autenticada |
| `/settings?section=accounts\|alerts` | Configuración (Cuentas / Avisos) | Autenticada |

### 6.1 Login y registro

- **Iniciar sesión** por nombre de usuario y contraseña.
- **Registrarse** con nombre, email y contraseña (mínimo 6). El registro inicia sesión automáticamente y **no crea categorías por defecto**.
- **Recuperar contraseña:** modal que pide el email; envía un enlace de restablecimiento (1 hora). Respuesta neutra exista o no la cuenta.
- **Restablecer contraseña** (`#/reset-password?token=…`).
- **Selector de experiencia** Móvil/Escritorio (persistente).
- **Versión y changelog** desplegable en el pie.
- **"Limpiar caché y recargar":** borra CacheStorage, desregistra service workers, limpia `localStorage`/`sessionStorage` y recarga.

### 6.2 Inicio (Home)

**Objetivo:** visión diaria del mes seleccionado con las acciones más frecuentes. Tiene variante **móvil** y **escritorio**.

- **Selector de mes** (admite futuros).
- **Tarjetas:** Ingresos, Gastos (netos), Ahorro, con desglose por moneda.
- **Grilla de cuentas** con saldo (solo si está conciliada) y "Ver cuenta".
- **Lista de transacciones** agrupada por día (gasto, ingreso, reembolso y transferencia), con clasificación para gastos.
- **Filtros:** tipo (incluye transferencia), cuenta, categoría/subcategoría, clasificación, texto, monto mínimo/máximo y rango de fechas.
- **Click en transacción:** detalle con **Editar/Eliminar**; en ocurrencias recurrentes, **Contabilizar** u **Omitir**.
- **Botón de ojo:** oculta Ingresos y Ahorro (preferencia en `localStorage`).
- **FAB "+":** nueva transacción.
- **Modo escritorio:** workspace de dos columnas con pestañas de analítica (Resumen, Categorías, Evolución, Metas) y **favoritos** (fijar un bloque de análisis en la fila de estadísticas).

### 6.3 Resumen

**Objetivo:** análisis completo del mes elegido.

- **Selector de mes** (admite futuros).
- **Tarjetas:** Ingresos, Gastos (netos), Ahorro.
- **Totales por moneda** (original, normalizado, representado, gastos, ahorro).
- **Progreso de metas activas** del mes (ahorro, límite por categoría, límite general con zonas de color).
- **Ritmo de gasto** (burn rate): indicador vs promedio del mes anterior + gráfico de líneas.
- **Distribución de gastos** (dona por categorías padre con total en el centro).
- **Desglose por categoría** jerárquico con barras y porcentaje sobre el gasto neto.
- **Fijo vs Variable** (dona y porcentajes).
- **Ingresos A vs B** (dona). Si hubo normalización por conversiones, se muestra una nota aclaratoria.
- **IVA acumulado** (insignia).

### 6.4 Estadísticas

**Objetivo:** evolución mensual y tendencias multi-mes.

- **Selector de mes:** resumen del mes (barras Gastos/Ingresos/Reembolsos, ahorro, dona de distribución).
- **Selector de período:** 3, 6 o 12 meses (termina en el mes actual).
- **Filtro por categoría:** "Todas" + categorías.
- **Gráficos:** evolución del ahorro, evolución por categoría, evolución porcentual A vs B e IVA acumulado por mes.
- Al cambiar período o categoría conserva la posición del scroll.

### 6.5 Metas

- Lista de tarjetas con tipo, método de cálculo y rango de meses activos.
- **Editar** (borra y recrea) y **Eliminar**.
- **"Crear nueva meta":** tipo, categoría (si aplica), método de cálculo, período (mes único o rango) y detección de conflictos con confirmación para reemplazar.

### 6.6 Categorías

- Lista jerárquica (padres con subcategorías indentadas, contador de hijas y etiqueta del padre).
- **Crear/editar:** nombre, padre opcional (solo padres) y color de una paleta de 12.
- **Eliminar:** confirmación; el servidor rechaza si hay transacciones asociadas.
- No hay interfaz de reordenamiento (el endpoint `PATCH /reorder` existe pero la UI no lo usa).

### 6.7 Perfil

- **Foto de perfil:** avatar con inicial si no hay foto; "Cambiar foto" (recorte a 200×200 JPEG, límite cliente 2 MB / servidor 500 KB) y "Eliminar foto".
- **Datos de la cuenta:** nombre de usuario y email.
- **Acciones de cuenta:** cambiar email (con contraseña), cambiar contraseña (mínimo 6) y **eliminar cuenta** (escribir "ELIMINAR"; irreversible, borra todos los datos).
- **Cerrar sesión.**

### 6.8 Configuración (Cuentas y Avisos)

**Objetivo:** administrar cuentas, conciliación, transferencias y avisos de saldo. Dos secciones con cabecera común y toggle de privacidad de importes.

**Sección Cuentas**
- **Agregar cuenta:** nombre (máx. 80), moneda (listado de 27), principal (deshabilitado si ya hay una principal activa).
- **Tarjeta de cuenta:** nombre, "Principal"/"Archivada", moneda y saldo (solo si está conciliada). Acciones:
  - **Ver movimientos:** detalle de la cuenta con saldo o "Por conciliar", movimientos, mínimo proyectado y alta de movimiento en esa cuenta.
  - **Conciliar saldo / Editar conciliación:** saldo al inicio, fecha de referencia y movimientos anteriores con checkboxes "ya incluidos en el saldo".
  - **Editar:** nombre, moneda (deshabilitada si ya hay movimientos/conciliación), principal.
  - **Hacer principal**, **Archivar** y **Eliminar** (con las restricciones del backend).
- **Transferencias y conversiones:** alta de "movimiento entre cuentas" (origen/destino, importe enviado y recibido, fecha, estado, descripción, comisión y categoría), con campo opcional de **ingresos a normalizar**. Lista con estado ("Contabilizada"/"Programada"), tasa efectiva, comisión y asignaciones; acciones de editar, **confirmar/contabilizar** y eliminar.

**Sección Avisos**
- Formulario: días de anticipación (0–30), horizonte de pronóstico (1–365) y revisión diaria (checkbox). Nota: son avisos internos, sin correos ni pagos.
- **Lista de avisos:** cuenta, estado (cubierto/parcial), evento, fecha e "importe faltante".
- **Pronósticos:** por cada cuenta conciliada, mínimo del horizonte y próximo pago.

### 6.9 Formulario de transacción (transversal)

- **Tipo:** Gasto, Ingreso o Reembolso (los campos se adaptan).
- **Cuenta** (activas; no convierte importes), **categoría** (gastos y reembolsos), **título opcional**, **monto** (en la moneda de la cuenta), **fecha** (por defecto hoy).
- **Gasto:** clasificación Fijo/Variable y opción **Recurrente** con frecuencia y fecha fin/Indeterminado.
- **Ingreso:** clasificación A/B/Mixto, desglose A+B (B se autocompleta) e **IVA (%)** opcional.
- **Reembolso:** gasto de origen (fija la cuenta del gasto).
- **Edición de recurrencia:** "Solo esta ocurrencia" (override) o "esta y las siguientes" (revisión con `effectiveFromDate`).
- Validaciones: monto > 0; A + B = total en Mixto.

### 6.10 Componentes transversales

- **navbar:** ítems con SVG; marca el activo y muestra indicador de alertas en Configuración.
- **modal:** contenedor único `#modal-root` con cierre por overlay/Escape, trampa de foco y restauración de foco.
- **monthSelector:** navegación de mes con opción de permitir futuros.
- **charts:** dibujo en canvas sin librerías (dona, barras, líneas), con tooltips accesibles y redibujado por `ResizeObserver`.

---

## 7. Autenticación y seguridad funcional

| Aspecto | Comportamiento |
|---|---|
| **Registro** | Nombre y email únicos (email normalizado a minúsculas), contraseña ≥ 6, email válido; bcrypt 12 rondas; inicia sesión |
| **Login** | Por **nombre** + contraseña; respuesta genérica "Credenciales inválidas" |
| **Sesión** | Cookie `httpOnly`, `SameSite=Lax`, 7 días, `Secure` en producción; **MemoryStore** (se pierde al reiniciar) |
| **Cierre de sesión** | Destruye la sesión y limpia la cookie |
| **Recuperación** | Token de 32 bytes con validez de 1 hora, de un solo uso; respuesta neutra |
| **Cambio de contraseña** | Verifica la actual; nueva ≥ 6 |
| **Cambio de email** | Verifica la contraseña; rechaza emails de otra cuenta |
| **Foto de perfil** | Solo data URL `data:image/...`, máx. 500 KB |
| **Borrado de cuenta** | Elimina usuario y su carpeta de datos; cierra sesión |
| **Aislamiento** | Todas las rutas de datos filtran por `userId` de la sesión |

> **Nota de seguridad (verificada):** no hay CSRF, rate limiting, bloqueo por intentos ni rotación de sesión; `SESSION_SECRET` de producción está versionado en `fly.toml`. Ver sección 10.

---

## 8. PWA (instalación y uso offline)

- **Instalable:** manifiesto con `display: standalone`, orientación retrato, tema oscuro `#1a1a2e`, iconos 192×192 y 512×512.
- **Cache del service worker** (`patesystem-v13`):
  - **Precache** en instalación: HTML, CSS, JS (componentes, páginas — **excepto `pages/settings.js`**), manifiesto, iconos y `/version.json`.
  - **Entrega cache-first** para assets estáticos; relleno en runtime para respuestas 200.
  - **API:** siempre red; sin conexión responde `503 {"error":"Sin conexión"}` (el shell funciona offline; los datos requieren conexión).
- **Actualización:** `skipWaiting` + `clients.claim`; al tomar control un SW nuevo, la app recarga automáticamente.
- **Versión visible:** el pie del login hace `fetch('/version.json')` (dinámico) y muestra `v<version>`; el changelog es una lista estática embebida.

---

## 9. Requisitos no funcionales

| Ámbito | Estado |
|---|---|
| **Multiusuario** | Cuentas independientes con datos aislados por carpeta |
| **Persistencia** | Archivos JSON en volumen persistente de Fly.io (`/data`, volumen `patesystem_data`); escritura atómica |
| **HTTPS** | Forzado en producción (`force_https = true`) |
| **Seguridad base** | Helmet (CSP deshabilitada), cookies `httpOnly`/`SameSite`, bcrypt, CORS restringido |
| **Moneda y formatos** | 27 monedas con precisión propia; fechas y números según `locale`/`timezone`; interfaz en español |
| **Despliegue** | GitHub Actions: tests unitarios → tests E2E → `npm version patch` + deploy a Fly.io; health check `GET /health` cada 10 s |
| **Tests** | Unitarios Jest + Supertest (rutas, middleware, DB, utilidades, ledger) y E2E Cucumber + Playwright (UI + API) |

### 9.1 Flujo CI/CD

1. **unit-tests:** checkout, Node 22, `npm ci`, `npm test`.
2. **e2e-tests:** instala Playwright (Chromium), ejecuta `npm run test:e2e`, publica reportes como artefacto.
3. **deploy:** bump de versión (`npm version patch`), push, `flyctl deploy --remote-only` con `FLY_API_TOKEN`.

---

## 10. Fuera de alcance y deudas conocidas

Todo lo siguiente está **verificado en el código actual**. No forma parte del comportamiento esperado; se documenta para trazabilidad.

### 10.1 Fuera de alcance (intencional)

- Conexión bancaria, sincronización automática, conciliación bancaria.
- Multiusuario compartido, roles y permisos.
- Notificaciones push y apps nativas.
- Gestión fiscal o emisión de facturas (el IVA es solo informativo).

### 10.2 Código definido pero no cableado

- `startCronJobs` (backup semanal): **no se invoca**; no hay copias automáticas.
- `sendDailyReminder` (email diario): **no se invoca**.
- `seedCategories`: **no se invoca**; los usuarios nuevos empiezan sin categorías.
- Configuración muerta: `config.onesignal`, `config.isTest`, `config.smtp.secure`; dependencia `connect-loki` sin uso.
- Métodos de cliente sin llamadas: `categories.reorder`, `transactions.recurringTotal`, `accounts.rollbackMigration`, `accounts.reapplyMigration`.

### 10.3 Versiones y documentación

- `package.json` = `1.11.20`; `CHANGELOG.md` y changelog del login llegan a `1.11.17`; faltan entradas 1.11.3–1.11.16.
- **No existe `public/version.json`**; `GET /version.json` es dinámico desde `package.json`.
- `README.md` documenta `.env`, pero no hay carga de `.env` (sin `dotenv`/`--env-file`).
- `SESSION_SECRET` productivo versionado en texto plano en `fly.toml`.

### 10.4 Integridad de datos y cálculo

- `_readFile` devuelve `[]` ante JSON corrupto y la siguiente escritura lo reemplaza (sin backup automático activo).
- `includedMovementIds` no altera el saldo: los movimientos previos a `openingDate` se excluyen siempre.
- Las transferencias contabilizadas no tienen cota inferior de `openingDate`.
- Posible doble conteo de la primera ocurrencia recurrente (fila de plantilla + ocurrencia `posted`).
- Tras una conversión, `ingresos` (con normalización) puede diferir de `ingresosA + ingresosB` (solo directos).
- Categorías padre: Resumen suma hijos al padre; Tendencias no.
- `GET /accounts/migration/reapply`/`rollback` sin UI; el rollback deja la app inutilizable hasta reaplicar.
- Comisiones de transferencia negativas aceptadas; `postedAt` sin validar en creación/edición; `PUT` puede revertir `posted → scheduled`.
- `fecha` de transacción sin validar formato; `PUT` recurrente sin `frecuencia` deja la recurrencia inerte.
- `GET /accounts/:id/forecast` no aplica `forecastHorizonDays` a las transferencias programadas.

### 10.5 API, sesión y routing

- MemoryStore para sesiones: se pierden al reiniciar; sin CSRF ni rate limiting.
- `GET /api/*` desconocido cae en el fallback SPA y devuelve HTML con 200.
- Nombres de usuario sensibles a mayúsculas.
- `PATCH /accounts/order`, `GET /transfers/summary/:month` y `GET /transactions/:id` sin consumidor en la UI.
- Configuración no expone `appCurrency`, `locale`, `timezone` ni `presentation` en la UI (aunque el backend los soporta).

### 10.6 UI y accesibilidad

- El service worker **no precachea** `pages/settings.js` (primera carga de Configuración requiere red).
- `EstadisticasPage.fetchTrends()` usa el mes actual en vez del mes seleccionado (la ventana de tendencias no se desplaza).
- Archivar/eliminar cuenta y eliminar transferencia se ejecutan sin confirmación; metas usa `confirm()` nativo.
- Toggle de privacidad no equivalente entre Inicio y Configuración.
- Contraste de `--text-muted` y `white` sobre `--danger` por debajo de AA; `user-scalable=no` bloquea zoom; FAB sin `aria-label`; emoji sin `aria-hidden`.
- Código muerto y CSS duplicado (wrapper `navbar.js`, bloque inalcanzable en Home móvil, clases sin uso).
- `docs/DESIGN-SYSTEM.md` y `docs/FLUJO-IMPLEMENTACION.md` contienen versiones obsoletas (`1.11.2`/`1.11.9`).

### 10.7 OpenSpec

- El cambio `account-configuration` solo tiene `exploration.md` y `research.md` (research `blocked`), sin proposal/design/tasks, pese a que la funcionalidad ya está implementada. Su "Current State" no refleja el código actual.

---

## Fuente y método

Este documento se generó mediante **verificación directa del código del repositorio** (rama `master`, árbol de trabajo):

- **Backend:** `src/app.js`, `src/server.js`, `src/config.js`, `src/db/*`, `src/middleware/*`, `src/routes/*`, `src/services/*`, `src/utils/*`.
- **Frontend:** `public/index.html`, `public/js/*` (router, api, app, pages, components, utils), `public/manifest.json`, `public/sw.js`.
- **Evidencia y evolución:** `tests/**`, `e2e/features/**`, `openspec/changes/account-configuration/*`, `CHANGELOG.md`, `package.json`, `README.md`, `fly.toml`, `Dockerfile`, `docker-compose.yml`, `.github/workflows/*`, `docs/DESIGN-SYSTEM.md`, `docs/FLUJO-IMPLEMENTACION.md`.

Ninguna funcionalidad fue inferida: todo lo descrito se verificó en el código. Las discrepancias detectadas se aíslan en la sección 10 y no alteran la descripción funcional de las secciones 1 a 9.
