import { createSelector } from '@reduxjs/toolkit';
import type { RootState } from './index';

export const selectProducts = (state: RootState) => state.products.items;
export const selectCheckout = (state: RootState) => state.checkout;
export const selectHasCardSecrets = (state: RootState) =>
  state.cardSecrets !== null;

export const selectSelectedProduct = createSelector(
  [selectProducts, (state: RootState) => state.checkout.productId],
  (products, productId) =>
    products.find((product) => product.id === productId) ?? null,
);

export interface OrderSummary {
  productAmountInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
}

/** Producto + base fee + delivery fee = total. null hasta tener producto y tarifas. */
export const selectOrderSummary = createSelector(
  [selectSelectedProduct, (state: RootState) => state.checkout],
  (product, checkout): OrderSummary | null => {
    if (!product || !checkout.fees) {
      return null;
    }
    const productAmountInCents = product.priceInCents * checkout.quantity;
    const { baseFeeInCents, deliveryFeeInCents } = checkout.fees;
    return {
      productAmountInCents,
      baseFeeInCents,
      deliveryFeeInCents,
      totalInCents: productAmountInCents + baseFeeInCents + deliveryFeeInCents,
    };
  },
);
