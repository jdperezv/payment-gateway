-- =============================================================
-- Seed: productos de prueba (no existe endpoint para crearlos)
-- Precios en centavos de COP. Idempotente gracias a los IDs fijos.
-- =============================================================

INSERT INTO products (id, name, description, price_in_cents, currency, stock, image_url) VALUES
(
    '11111111-1111-4111-8111-111111111111',
    'Audífonos inalámbricos Pulse',
    'Audífonos Bluetooth 5.3 con cancelación activa de ruido, 30 horas de batería y estuche de carga rápida.',
    24990000, 'COP', 15,
    '/images/products/headphones.webp'
),
(
    '22222222-2222-4222-8222-222222222222',
    'Reloj inteligente Orbit',
    'Smartwatch con pantalla AMOLED de 1.4", GPS integrado, monitor de ritmo cardíaco y resistencia al agua 5 ATM.',
    38990000, 'COP', 8,
    '/images/products/smartwatch.webp'
),
(
    '33333333-3333-4333-8333-333333333333',
    'Parlante portátil Boom',
    'Parlante Bluetooth resistente al agua (IP67) con 20 W de potencia y 12 horas de reproducción continua.',
    15990000, 'COP', 20,
    '/images/products/speaker.webp'
),
(
    '44444444-4444-4444-8444-444444444444',
    'Teclado mecánico Nova',
    'Teclado mecánico compacto 75% con switches hot-swap, retroiluminación RGB y conexión USB-C o inalámbrica.',
    32990000, 'COP', 5,
    '/images/products/keyboard.webp'
)
ON CONFLICT (id) DO NOTHING;
