import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';
import { ApiError } from '../api/client';
import { checkoutApi } from '../api/checkoutApi';
import type {
  CardSecrets,
  CardSummary,
  CustomerInfo,
  Fees,
  ShippingAddress,
  Transaction,
} from '../types';
import { cardSecretsCleared } from './cardSecretsSlice';

/**
 * Pasos del flujo:
 * 1 Producto → 2 Tarjeta/Entrega (modal) → 3 Resumen (backdrop) → 4 Estado final → 5 vuelve al producto.
 */
export type CheckoutStep = 1 | 2 | 3 | 4;

export type PaymentStatus = 'idle' | 'processing' | 'polling' | 'done' | 'failed';

export interface CheckoutState {
  step: CheckoutStep;
  productId: string | null;
  quantity: number;
  customer: CustomerInfo | null;
  shippingAddress: ShippingAddress | null;
  card: CardSummary | null;
  installments: number;
  fees: Fees | null;
  transaction: Transaction | null;
  paymentStatus: PaymentStatus;
  error: string | null;
}

export const initialCheckoutState: CheckoutState = {
  step: 1,
  productId: null,
  quantity: 1,
  customer: null,
  shippingAddress: null,
  card: null,
  installments: 1,
  fees: null,
  transaction: null,
  paymentStatus: 'idle',
  error: null,
};

export interface CheckoutDetails {
  customer: CustomerInfo;
  shippingAddress: ShippingAddress;
  card: CardSummary;
  installments: number;
}

interface ThunkState {
  checkout: CheckoutState;
  cardSecrets: CardSecrets | null;
}

export const POLL_INTERVAL_MS = 2000;
export const MAX_POLL_ATTEMPTS = 15;

const toMessage = (error: unknown): string =>
  error instanceof Error ? error.message : 'Ocurrió un error inesperado';

export const fetchFees = createAsyncThunk('checkout/fetchFees', () =>
  checkoutApi.getFees(),
);

export interface PaymentFailure {
  message: string;
  /** true cuando el problema es la tarjeta: se vuelve al paso 2 para corregirla. */
  cardRejected: boolean;
}

/**
 * Al pulsar "Pagar": crea la transacción PENDING en el backend y luego la paga.
 * Los datos sensibles de la tarjeta se borran de memoria en cuanto se envían.
 */
export const submitPayment = createAsyncThunk<
  Transaction,
  void,
  { state: ThunkState; rejectValue: PaymentFailure }
>('checkout/submitPayment', async (_, { getState, dispatch, rejectWithValue }) => {
  const { checkout, cardSecrets } = getState();
  const { productId, customer, shippingAddress, card, quantity, installments } =
    checkout;

  if (!productId || !customer || !shippingAddress || !card || !cardSecrets) {
    return rejectWithValue({
      message: 'Vuelve a ingresar los datos de tu tarjeta para continuar.',
      cardRejected: true,
    });
  }

  try {
    const created = await checkoutApi.createTransaction({
      productId,
      quantity,
      customer,
      shippingAddress,
    });
    dispatch(transactionCreated(created));

    const paid = await checkoutApi.payTransaction(created.id, {
      card: {
        number: cardSecrets.number,
        cvc: cardSecrets.cvc,
        expMonth: card.expMonth,
        expYear: card.expYear,
        cardHolder: card.cardHolder,
      },
      installments,
    });
    return paid;
  } catch (error) {
    const cardRejected =
      error instanceof ApiError && (error.status === 422 || error.status === 400);
    return rejectWithValue({ message: toMessage(error), cardRejected });
  } finally {
    dispatch(cardSecretsCleared());
  }
});

/** Consulta la transacción mientras siga PENDING (también al recargar la página). */
export const pollTransaction = createAsyncThunk<
  Transaction,
  { wait?: (ms: number) => Promise<void> } | void,
  { state: ThunkState; rejectValue: string }
>('checkout/pollTransaction', async (options, { getState, rejectWithValue }) => {
  const wait =
    (options && options.wait) ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const transactionId = getState().checkout.transaction?.id;
  if (!transactionId) {
    return rejectWithValue('No encontramos la transacción para verificar.');
  }

  let latest: Transaction | null = null;
  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    try {
      latest = await checkoutApi.getTransaction(transactionId);
      if (latest.status !== 'PENDING') {
        return latest;
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        return rejectWithValue(error.message);
      }
    }
    await wait(POLL_INTERVAL_MS);
  }
  return latest ?? rejectWithValue('No pudimos confirmar el estado del pago.');
});

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    productSelected: (
      state,
      action: PayloadAction<{ productId: string; quantity: number }>,
    ) => {
      state.productId = action.payload.productId;
      state.quantity = action.payload.quantity;
      state.transaction = null;
      state.paymentStatus = 'idle';
      state.error = null;
      state.step = 2;
    },
    detailsSubmitted: (state, action: PayloadAction<CheckoutDetails>) => {
      state.customer = action.payload.customer;
      state.shippingAddress = action.payload.shippingAddress;
      state.card = action.payload.card;
      state.installments = action.payload.installments;
      state.error = null;
      state.step = 3;
    },
    stepChanged: (state, action: PayloadAction<CheckoutStep>) => {
      state.step = action.payload;
      state.error = null;
    },
    transactionCreated: (state, action: PayloadAction<Transaction>) => {
      state.transaction = action.payload;
    },
    /** Paso 5: volver al producto. Se conservan los datos de contacto y envío para la próxima compra. */
    checkoutReset: (state) => ({
      ...initialCheckoutState,
      customer: state.customer,
      shippingAddress: state.shippingAddress,
      fees: state.fees,
    }),
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFees.fulfilled, (state, action) => {
        state.fees = action.payload;
      })
      .addCase(submitPayment.pending, (state) => {
        state.paymentStatus = 'processing';
        state.error = null;
      })
      .addCase(submitPayment.fulfilled, (state, action) => {
        state.transaction = action.payload;
        state.paymentStatus = action.payload.status === 'PENDING' ? 'polling' : 'done';
        state.step = 4;
      })
      .addCase(submitPayment.rejected, (state, action) => {
        const failure = action.payload;
        state.error = failure?.message ?? action.error.message ?? null;
        if (failure?.cardRejected) {
          // La transacción creada queda PENDING sin cobrar; al reintentar se crea una nueva.
          state.transaction = null;
          state.paymentStatus = 'idle';
          state.step = 2;
        } else if (state.transaction) {
          // Se creó la transacción pero no sabemos si el cobro se hizo: verificar.
          state.paymentStatus = 'polling';
          state.step = 4;
        } else {
          state.paymentStatus = 'idle';
        }
      })
      .addCase(pollTransaction.pending, (state) => {
        state.paymentStatus = 'polling';
      })
      .addCase(pollTransaction.fulfilled, (state, action) => {
        state.transaction = action.payload;
        state.paymentStatus = action.payload.status === 'PENDING' ? 'failed' : 'done';
        state.error =
          action.payload.status === 'PENDING'
            ? 'Tu pago sigue en verificación. Consulta más tarde con tu referencia.'
            : null;
      })
      .addCase(pollTransaction.rejected, (state, action) => {
        state.paymentStatus = 'failed';
        state.error = action.payload ?? action.error.message ?? null;
      });
  },
});

export const {
  productSelected,
  detailsSubmitted,
  stepChanged,
  transactionCreated,
  checkoutReset,
} = checkoutSlice.actions;

export default checkoutSlice.reducer;
