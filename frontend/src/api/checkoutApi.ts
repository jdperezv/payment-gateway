import type {
  CardSecrets,
  CardSummary,
  CustomerInfo,
  Fees,
  Product,
  ShippingAddress,
  Transaction,
} from '../types';
import { request } from './client';

export interface CreateTransactionPayload {
  productId: string;
  quantity: number;
  customer: CustomerInfo;
  shippingAddress: ShippingAddress;
}

export interface PayTransactionPayload {
  card: CardSecrets & Omit<CardSummary, 'brand' | 'lastFour'>;
  installments: number;
}

export const checkoutApi = {
  getProducts: () => request<Product[]>('/products'),

  getFees: () => request<Fees>('/checkout/fees'),

  createTransaction: (payload: CreateTransactionPayload) =>
    request<Transaction>('/transactions', { method: 'POST', body: payload }),

  payTransaction: (id: string, payload: PayTransactionPayload) =>
    request<Transaction>(`/transactions/${encodeURIComponent(id)}/pay`, {
      method: 'POST',
      body: payload,
    }),

  getTransaction: (id: string) =>
    request<Transaction>(`/transactions/${encodeURIComponent(id)}`),
};
