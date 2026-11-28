import type { Middleware } from '@reduxjs/toolkit';
import { initialCheckoutState, type CheckoutState } from './checkoutSlice';

export const STORAGE_KEY = 'checkout-flow:v1';

const VALID_STEPS = [1, 2, 3, 4];

/**
 * Solo se persiste el slice `checkout`, que por diseño no contiene el número
 * completo de la tarjeta ni el CVC (esos viven en `cardSecrets`, en memoria).
 */
export const loadCheckoutState = (
  storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage,
): CheckoutState | undefined => {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) {
      return undefined;
    }
    const parsed = JSON.parse(raw) as Partial<CheckoutState>;
    if (!VALID_STEPS.includes(parsed.step as number)) {
      return undefined;
    }
    const state: CheckoutState = { ...initialCheckoutState, ...parsed };
    // Un pago que estaba en curso al recargar se retoma consultando su estado.
    if (state.paymentStatus === 'processing') {
      state.paymentStatus = state.transaction ? 'polling' : 'idle';
      if (state.transaction) {
        state.step = 4;
      }
    }
    return state;
  } catch {
    return undefined;
  }
};

export const saveCheckoutState = (
  state: CheckoutState,
  storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage,
): void => {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Modo privado o almacenamiento lleno: el flujo sigue funcionando sin persistencia.
  }
};

export const persistenceMiddleware: Middleware<object, { checkout: CheckoutState }> =
  (api) => (next) => (action) => {
    const previous = api.getState().checkout;
    const result = next(action);
    const current = api.getState().checkout;
    if (current !== previous) {
      saveCheckoutState(current);
    }
    return result;
  };
