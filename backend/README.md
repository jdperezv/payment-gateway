# Checkout API (backend)

API REST en NestJS con arquitectura hexagonal (puertos y adaptadores) y Railway Oriented Programming.

## Estructura

```
src/
├── domain/                 # Núcleo puro: sin NestJS, sin TypeORM, sin HTTP
│   ├── shared/result.ts    # Result<T, E> y AsyncResult (ROP)
│   ├── entities/           # Product, Customer, Transaction, Delivery + reglas
│   ├── errors/             # Errores de dominio tipados
│   └── ports/              # Contratos que la infraestructura implementa
├── application/
│   ├── use-cases/          # Un caso de uso por operación, encadenado con ROP
│   └── services/           # Liquidación de transacciones (aprobación atómica)
└── infrastructure/
    ├── adapters/inbound/http/        # Controladores, DTOs y validaciones
    ├── adapters/outbound/persistence # TypeORM + PostgreSQL
    ├── adapters/outbound/payment     # Pasarela de pagos (sandbox)
    ├── config/                       # Validación de variables de entorno
    └── checkout.module.ts            # Composition root (puerto → adaptador)
```

## Ejecutar en local

```bash
# desde la raíz del repo
cp .env.example .env        # completar las llaves del sandbox
docker compose up -d --wait
cd backend
npm install
npm run start:dev
```

- API: http://localhost:3000/api
- Swagger: http://localhost:3000/api/docs
- Colección Postman: `../docs/postman/checkout-api.postman_collection.json`

## Endpoints

| Método | Ruta                         | Descripción                                        |
| ------ | ---------------------------- | -------------------------------------------------- |
| GET    | `/api/products`              | Lista productos con stock                          |
| GET    | `/api/products/:id`          | Producto con stock actual                          |
| POST   | `/api/transactions`          | Crea transacción `PENDING` (valida stock)          |
| POST   | `/api/transactions/:id/pay`  | Tokeniza tarjeta, cobra y liquida la transacción   |
| GET    | `/api/transactions/:id`      | Consulta y sincroniza el estado con la pasarela    |
| GET    | `/api/health`                | Health check                                       |
