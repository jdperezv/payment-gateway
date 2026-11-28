-- =============================================================
-- Esquema del checkout: products, customers, transactions, deliveries
-- Los montos se guardan en centavos (enteros) para evitar errores de redondeo.
-- =============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------- Tipos ----------
CREATE TYPE transaction_status AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR');
CREATE TYPE delivery_status    AS ENUM ('ASSIGNED', 'SHIPPED', 'DELIVERED');

-- ---------- Products ----------
CREATE TABLE products (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            VARCHAR(120) NOT NULL,
    description     TEXT         NOT NULL,
    price_in_cents  INTEGER      NOT NULL CHECK (price_in_cents > 0),
    currency        CHAR(3)      NOT NULL DEFAULT 'COP',
    stock           INTEGER      NOT NULL CHECK (stock >= 0),
    image_url       VARCHAR(500),
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- Customers ----------
CREATE TABLE customers (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name   VARCHAR(120) NOT NULL,
    email       VARCHAR(160) NOT NULL UNIQUE,
    phone       VARCHAR(20)  NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- Transactions ----------
-- Solo se guarda la franquicia y los últimos 4 dígitos: nunca el PAN completo ni el CVC.
CREATE TABLE transactions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference               VARCHAR(64)  NOT NULL UNIQUE,
    product_id              UUID         NOT NULL REFERENCES products(id),
    customer_id             UUID         NOT NULL REFERENCES customers(id),
    quantity                INTEGER      NOT NULL DEFAULT 1 CHECK (quantity > 0),
    product_amount_in_cents INTEGER      NOT NULL CHECK (product_amount_in_cents > 0),
    base_fee_in_cents       INTEGER      NOT NULL CHECK (base_fee_in_cents >= 0),
    delivery_fee_in_cents   INTEGER      NOT NULL CHECK (delivery_fee_in_cents >= 0),
    total_in_cents          INTEGER      NOT NULL CHECK (
                                total_in_cents = product_amount_in_cents + base_fee_in_cents + delivery_fee_in_cents
                            ),
    currency                CHAR(3)      NOT NULL DEFAULT 'COP',
    status                  transaction_status NOT NULL DEFAULT 'PENDING',
    gateway_transaction_id  VARCHAR(64),
    card_brand              VARCHAR(20),
    card_last_four          CHAR(4),
    shipping_address        JSONB        NOT NULL,
    status_message          VARCHAR(255),
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_transactions_status   ON transactions(status);
CREATE INDEX idx_transactions_customer ON transactions(customer_id);

-- ---------- Deliveries ----------
-- Se crea una entrega solo cuando la transacción queda APPROVED (1 a 1).
CREATE TABLE deliveries (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id  UUID         NOT NULL UNIQUE REFERENCES transactions(id),
    product_id      UUID         NOT NULL REFERENCES products(id),
    customer_id     UUID         NOT NULL REFERENCES customers(id),
    address_line    VARCHAR(200) NOT NULL,
    city            VARCHAR(80)  NOT NULL,
    region          VARCHAR(80)  NOT NULL,
    country         CHAR(2)      NOT NULL DEFAULT 'CO',
    postal_code     VARCHAR(12),
    status          delivery_status NOT NULL DEFAULT 'ASSIGNED',
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------- updated_at automático ----------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_products_updated_at     BEFORE UPDATE ON products     FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_customers_updated_at    BEFORE UPDATE ON customers    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_transactions_updated_at BEFORE UPDATE ON transactions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_deliveries_updated_at   BEFORE UPDATE ON deliveries   FOR EACH ROW EXECUTE FUNCTION set_updated_at();
