import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { CardSecrets } from '../types';

/**
 * Número completo y CVC de la tarjeta. Este slice NUNCA se persiste:
 * vive solo en memoria y se borra en cuanto se envía el pago.
 */
export type CardSecretsState = CardSecrets | null;

const cardSecretsSlice = createSlice({
  name: 'cardSecrets',
  initialState: null as CardSecretsState,
  reducers: {
    cardSecretsSet: (_state, action: PayloadAction<CardSecrets>) =>
      action.payload,
    cardSecretsCleared: () => null,
  },
});

export const { cardSecretsSet, cardSecretsCleared } = cardSecretsSlice.actions;
export default cardSecretsSlice.reducer;
