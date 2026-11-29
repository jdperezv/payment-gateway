# Checkout Flow — compra de un producto con pago por tarjeta

Aplicación full stack para comprar un producto y pagarlo con tarjeta de crédito contra una pasarela de pagos en **modo sandbox**: catálogo con stock, captura de datos de tarjeta y entrega, resumen, resultado del pago y actualización de stock.

| | |
|---|---|
| **App desplegada** | https://d2pjwclqq5t2ls.cloudfront.net |
| **API** | https://d2pjwclqq5t2ls.cloudfront.net/api |
| **Swagger** | https://d2pjwclqq5t2ls.cloudfront.net/api/docs |
| **Colección Postman** | [`docs/postman/checkout-api.postman_collection.json`](docs/postman/checkout-api.postman_collection.json) |

> Tarjetas de prueba del sandbox: `4242 4242 4242 4242` (aprobada) y `4111 1111 1111 1111` (rechazada). Cualquier CVC de 3 dígitos y una fecha futura.

---

## Contenido

- [Stack](#stack)
- [Flujo de 5 pasos](#flujo-de-5-pasos)
- [Arquitectura](#arquitectura)
- [Modelo de datos](#modelo-de-datos)
- [API](#api)
- [Pruebas y cobertura](#pruebas-y-cobertura)
- [Seguridad](#seguridad)
- [Despliegue en AWS](#despliegue-en-aws)
- [Ejecutar en local](#ejecutar-en-local)

---

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | React 19 + TypeScript, Redux Toolkit, Vite, CSS propio (flexbox / grid, mobile-first) |
| Backend | NestJS 11 + TypeScript, arquitectura hexagonal, Railway Oriented Programming |
| Base de datos | PostgreSQL 16 (TypeORM, esquema y seed en SQL) |
| Pruebas | Jest (+ Testing Library en el frontend) |
| Infraestructura | AWS Lambda, RDS, S3, CloudFront — definida con Terraform |

## Flujo de 5 pasos

```
1. Producto → 2. Tarjeta y entrega → 3. Resumen → 4. Estado final → 5. Producto (stock actualizado)
```

1. **Producto**: catálogo con descripción, precio, unidades disponibles y botón *Pay with credit card*.
2. **Tarjeta y entrega (modal)**: validación con algoritmo de Luhn, detección de **Visa** (`4…`) y **MasterCard** (`51–55`, `2221–2720`) con su logo, vencimiento, CVC, datos de contacto y dirección.
3. **Resumen (Backdrop de Material Design)**: `Producto + Base fee + Delivery fee = Total` y botón de pago. Al pagar:
   1. se crea la transacción `PENDING` en el backend y se obtiene su referencia,
   2. el backend tokeniza la tarjeta y crea el pago en la pasarela,
   3. con el resultado: se actualiza la transacción, se asigna la entrega y se descuenta el stock.
4. **Estado final**: aprobado / rechazado con la referencia de la transacción.
5. **Volver a la tienda**: el catálogo se recarga con el stock actualizado.

**Resiliencia**: el progreso se guarda en `localStorage` y se recupera al recargar (F5). El número completo de la tarjeta y el CVC **nunca** se persisten: si se recarga en el resumen, solo se piden de nuevo esos dos datos. Si se recarga mientras el pago se confirma, la app retoma la consulta del estado.

---

## Arquitectura

### Vista general en AWS

```mermaid
flowchart LR
  U[Usuario<br/>navegador móvil] -->|HTTPS| CF[CloudFront<br/>cabeceras de seguridad]
  CF -->|/*| S3[(S3 privado<br/>SPA React)]
  CF -->|/api/*| L[AWS Lambda<br/>NestJS]
  L -->|TLS| RDS[(RDS<br/>PostgreSQL 16)]
  L -->|HTTPS| PG[Pasarela de pagos<br/>sandbox]
```

Un solo dominio (CloudFront) sirve el frontend y la API, así que no se necesita CORS.

### Backend: hexagonal (puertos y adaptadores)

```mermaid
flowchart TB
  subgraph Inbound[Adaptadores de entrada]
    HTTP[Controladores REST<br/>DTOs + class-validator]
  end
  subgraph App[Aplicación]
    UC[Casos de uso ROP<br/>CreateTransaction · ProcessPayment<br/>GetTransaction · GetProducts]
    SVC[TransactionSettlementService]
  end
  subgraph Domain[Dominio]
    ENT[Entidades y reglas<br/>Product · Transaction · Delivery]
    RES[Result / AsyncResult]
    PORTS[Puertos<br/>ProductRepository · CustomerRepository<br/>TransactionRepository · DeliveryRepository<br/>PaymentGateway · UnitOfWork]
  end
  subgraph Outbound[Adaptadores de salida]
    ORM[TypeORM + PostgreSQL]
    GW[Pasarela sandbox<br/>firma de integridad]
  end
  HTTP --> UC --> PORTS
  UC --> ENT
  SVC --> PORTS
  ORM -. implementa .-> PORTS
  GW -. implementa .-> PORTS
```

- **El dominio no depende de nada**: ni NestJS, ni TypeORM, ni HTTP. Define entidades, reglas y **puertos** (clases abstractas).
- **Los casos de uso** orquestan el negocio usando solo puertos. Los controladores no tienen lógica: validan, llaman al caso de uso y traducen el resultado a HTTP.
- **Los adaptadores** implementan los puertos. [`checkout.module.ts`](backend/src/infrastructure/checkout.module.ts) es el único lugar donde cada puerto se conecta con su adaptador (*composition root*).
- **`UnitOfWorkPort`** permite que la aprobación sea atómica: descontar stock + aprobar la transacción + crear la entrega ocurren en una sola transacción de base de datos, o no ocurren.

```
backend/src/
├── domain/            # entidades, reglas, errores, puertos, Result
├── application/       # casos de uso y servicios (sin framework)
└── infrastructure/
    ├── adapters/inbound/http          # controladores, DTOs, validadores
    ├── adapters/outbound/persistence  # TypeORM, repositorios, unidad de trabajo
    ├── adapters/outbound/payment      # pasarela sandbox
    └── checkout.module.ts             # composition root
```

### Railway Oriented Programming

Cada operación devuelve `Result<T, E>` (`Ok` o `Err`). Los casos de uso son una sola cadena: si un paso falla, el resto se salta y el error tipado llega hasta la capa HTTP, que lo convierte en el código adecuado. Los adaptadores nunca lanzan excepciones hacia el dominio.

```ts
// ProcessPaymentUseCase
AsyncResult.from(this.transactions.findById(input.transactionId))
  .andThen(ensurePayable)                       // ¿sigue PENDING?
  .tap((tx) => checkStock(tx))                  // ¿hay unidades?
  .andThen((tx) => tokenizeCard(tx, input.card))
  .andThen((ctx) => submitPayment(ctx))         // crear pago → esperar → liquidar
  .toPromise();
```

### Frontend: Flux con Redux Toolkit

| Slice | Contenido | Persistido |
|---|---|---|
| `products` | catálogo y stock | no |
| `checkout` | paso, producto, cliente, envío, tarjeta resumida (franquicia, últimos 4), transacción | sí (`localStorage`) |
| `cardSecrets` | número completo y CVC | **nunca** |

---

## Modelo de datos

```mermaid
erDiagram
  PRODUCTS ||--o{ TRANSACTIONS : "se compra en"
  CUSTOMERS ||--o{ TRANSACTIONS : "realiza"
  TRANSACTIONS ||--o| DELIVERIES : "genera si es APPROVED"
  PRODUCTS ||--o{ DELIVERIES : "se entrega en"
  CUSTOMERS ||--o{ DELIVERIES : "recibe"

  PRODUCTS {
    uuid id PK
    varchar name
    text description
    int price_in_cents
    char currency
    int stock "CHECK >= 0"
    varchar image_url
  }
  CUSTOMERS {
    uuid id PK
    varchar full_name
    varchar email UK
    varchar phone
  }
  TRANSACTIONS {
    uuid id PK
    varchar reference UK
    uuid product_id FK
    uuid customer_id FK
    int quantity
    int product_amount_in_cents
    int base_fee_in_cents
    int delivery_fee_in_cents
    int total_in_cents "CHECK = suma"
    enum status "PENDING APPROVED DECLINED VOIDED ERROR"
    varchar gateway_transaction_id
    varchar card_brand
    char card_last_four
    jsonb shipping_address
  }
  DELIVERIES {
    uuid id PK
    uuid transaction_id FK,UK
    uuid product_id FK
    uuid customer_id FK
    varchar address_line
    varchar city
    varchar region
    char country
    enum status "ASSIGNED SHIPPED DELIVERED"
  }
```

- Montos en **centavos** (enteros) para evitar errores de redondeo.
- La base de datos refuerza las reglas: `stock >= 0` y `total = producto + base fee + delivery fee`.
- De la tarjeta solo se guardan la franquicia y los últimos 4 dígitos.
- Esquema y seed: [`database/init`](database/init). No existe endpoint para crear productos.

---

## API

Base: `/api`. Documentación interactiva en **Swagger** (`/api/docs`).

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| `GET` | `/products` | Productos con stock | 200 |
| `GET` | `/products/:id` | Producto con stock actual | 200, 404 |
| `GET` | `/checkout/fees` | Base fee y delivery fee vigentes | 200 |
| `POST` | `/transactions` | Crea transacción `PENDING` (valida stock, registra cliente) | 201, 400, 404, 409 |
| `POST` | `/transactions/:id/pay` | Tokeniza la tarjeta, cobra y liquida | 200, 400, 404, 409, 422, 502 |
| `GET` | `/transactions/:id` | Consulta y sincroniza el estado con la pasarela | 200, 404 |
| `GET` | `/health` | Health check | 200 |

**Validaciones y casos reales**

| Situación | Respuesta |
|---|---|
| Campos inválidos o no permitidos | `400` con detalle por campo |
| Tarjeta que no pasa Luhn o vencida | `400` |
| Producto o transacción inexistente | `404` |
| Stock insuficiente / pago duplicado | `409` |
| La pasarela rechaza los datos de la tarjeta | `422` |
| La pasarela no responde | `502` |

El stock se descuenta con un `UPDATE … WHERE stock >= cantidad` atómico para evitar sobreventa con pagos simultáneos. La firma de integridad del pago es `SHA256(reference + amountInCents + currency + integritySecret)`.

---

## Pruebas y cobertura

Pruebas unitarias con **Jest** en ambos proyectos. El umbral mínimo de **80%** está configurado: `npm run test:cov` falla si alguna métrica baja.

### Backend — 135 pruebas

```
=============================== Coverage summary ===============================
Statements   : 99.06% ( 636/642 )
Branches     : 86.08% ( 167/194 )
Functions    : 97.52% ( 197/202 )
Lines        : 99.65% ( 576/578 )
================================================================================
Test Suites: 10 passed, 10 total
Tests:       135 passed, 135 total
```

Casos de uso con *mocks* en los puertos (camino feliz, stock agotado, rechazo de la pasarela, errores HTTP y de red, pago duplicado), liquidación atómica, adaptador de la pasarela, repositorios, unidad de trabajo, capa HTTP y validación de entorno.

### Frontend — 138 pruebas

```
=============================== Coverage summary ===============================
Statements   : 99.8% ( 512/513 )
Branches     : 98.01% ( 297/303 )
Functions    : 99.23% ( 130/131 )
Lines        : 100% ( 469/469 )
================================================================================
Test Suites: 6 passed, 6 total
Tests:       138 passed, 138 total
```

Validador de tarjeta (Luhn, rangos Visa/MasterCard), reducers, thunks, persistencia (se verifica que `localStorage` nunca contenga el número completo ni el CVC), componentes y una prueba del flujo completo de 5 pasos.

> Se excluyen de la medición los puntos de arranque (`main.ts`, `lambda.ts`, `main.tsx`) y los módulos de NestJS que solo conectan dependencias.

---

## Seguridad

- **Datos de tarjeta**: el número completo y el CVC solo viajan por HTTPS hacia el backend, que los tokeniza en la pasarela. No se guardan en base de datos, logs ni `localStorage`.
- **HTTPS** obligatorio: CloudFront redirige HTTP → HTTPS y envía HSTS con *preload*. Con el certificado por defecto de CloudFront la versión mínima de TLS la fija AWS (TLSv1); forzar TLS 1.2 requiere un dominio propio con certificado de ACM. TLS forzado también hacia RDS.
- **Cabeceras de seguridad** (OWASP): `Strict-Transport-Security` (preload), `Content-Security-Policy` estricta, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`. Evaluadas con [Mozilla Observatory](https://developer.mozilla.org/en-US/observatory).
- **Validación estricta** de entrada con `class-validator` (`whitelist` + `forbidNonWhitelisted`).
- **Rate limiting**: 100 solicitudes/min por IP y 10/min en el endpoint de pago.
- **Secretos** solo en variables de entorno (validadas al arrancar); nunca en el repositorio.
- **Errores internos** sin detalles hacia el cliente.
- **S3 privado**: solo CloudFront puede leer el bucket (Origin Access Control).

---

## Despliegue en AWS

Toda la infraestructura está en [`infra/`](infra) (Terraform):

| Recurso | Uso |
|---|---|
| **CloudFront** | HTTPS, caché del frontend, enrutamiento de `/api/*` a Lambda, cabeceras de seguridad |
| **S3** | build de la SPA (privado, cifrado) |
| **Lambda** (Node 22, arm64) | API NestJS vía Function URL |
| **RDS PostgreSQL 16** | `db.t4g.micro`, cifrado, TLS obligatorio |
| **CloudWatch Logs** | logs de la API (14 días) |
| **CloudWatch Dashboard + alarmas** | monitoreo de ventas e ingresos (ver abajo) |

```bash
# 1. Credenciales de AWS configuradas (aws configure) y Docker corriendo
# 2. Llaves del sandbox
cp infra/terraform.tfvars.example infra/terraform.tfvars
# 3. Desplegar todo: empaqueta Lambda, aplica Terraform, crea el esquema en RDS y publica el frontend
pwsh scripts/deploy.ps1
```

Para borrar todo: `terraform -chdir=infra destroy`.

### Monitoreo de ventas

Cada transacción que llega a su estado final (aprobada, rechazada, anulada o con error) se publica con un puerto propio, `SalesMetricsPort`. Su adaptador escribe una línea JSON en formato [CloudWatch Embedded Metric Format](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Embedded_Metric_Format.html). CloudWatch la convierte en métricas del namespace `CheckoutFlow/Sales` sin llamadas extra a la API, y la misma línea se consulta con Logs Insights.

| Métrica | Qué cuenta |
|---|---|
| `SalesApproved` | ventas aprobadas |
| `SalesDeclined` | pagos rechazados |
| `SalesFailed` | pagos con error o anulados |
| `UnitsSold` | unidades vendidas (solo aprobadas) |
| `RevenueCOP` | ingresos en COP (solo aprobadas) |

El dashboard `checkout-flow-ventas` (`terraform -chdir=infra output sales_dashboard_url`) muestra:
- el resumen del periodo;
- las ventas y los ingresos por hora;
- la tasa de aprobación;
- las ventas por producto;
- las últimas transacciones;
- la salud de la API.

Hay dos alarmas:
- más del 50% de los pagos de la última hora rechazados o fallidos (con al menos 5 intentos);
- 5 o más errores de la API en 5 minutos.

Si se define `alarm_email` en `terraform.tfvars`, las alarmas llegan por correo.

---

## Ejecutar en local

Requisitos: Node 22+, Docker.

```bash
cp .env.example .env              # completar las llaves del sandbox
docker compose up -d --wait       # PostgreSQL con esquema y seed

cd backend && npm install && npm run start:dev     # http://localhost:3000/api/docs
cd frontend && npm install && npm run dev          # http://localhost:5173
```

Pruebas:

```bash
cd backend && npm run test:cov
cd frontend && npm run test:cov
```
