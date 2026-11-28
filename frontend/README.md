# Checkout (frontend)

SPA en React + Redux Toolkit, mobile-first, para comprar un producto y pagarlo con tarjeta.

## Flujo de 5 pasos

1. **Producto**: catálogo con descripción, precio, stock y botón *Pay with credit card*.
2. **Tarjeta y entrega** (modal): validación con Luhn, detección de Visa (`4…`) y MasterCard (`51–55`, `2221–2720`), vencimiento, CVC y dirección.
3. **Resumen** (Backdrop de Material Design): `Producto + Base fee + Delivery fee = Total` y botón de pago.
4. **Estado final**: aprobado o rechazado, con la referencia de la transacción.
5. **Volver a la tienda**: regresa al catálogo con el stock actualizado desde el backend.

## Estado (Flux con Redux Toolkit)

| Slice         | Contenido                                                     | Persistido |
| ------------- | ------------------------------------------------------------- | ---------- |
| `products`    | Catálogo y stock                                              | No         |
| `checkout`    | Paso actual, producto, cliente, envío, tarjeta resumida, transacción | Sí (`localStorage`) |
| `cardSecrets` | Número completo y CVC                                         | **Nunca**  |

- Al recargar (F5) el flujo vuelve al mismo paso. Si estaba en el resumen, solo pide reingresar número y CVC.
- Si se recarga mientras el pago se confirma, se retoma consultando `GET /transactions/:id`.
- El número completo y el CVC se borran de memoria en cuanto se envía el pago.

## Estructura

```
src/
├── api/          # Cliente HTTP y endpoints
├── store/        # Slices, thunks, selectores y persistencia
├── components/   # Modal, Backdrop, resultado, campos, logos
├── pages/        # Página de producto
└── utils/        # Validación de tarjeta, formularios y moneda
```

## Ejecutar

```bash
cp .env.example .env   # VITE_API_URL apunta a la API
npm install
npm run dev            # http://localhost:5173
npm run build          # genera dist/ para desplegar
```

Tarjetas de prueba del sandbox: `4242 4242 4242 4242` (aprobada) y `4111 1111 1111 1111` (rechazada).
