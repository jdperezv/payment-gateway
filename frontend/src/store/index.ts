import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import cardSecretsReducer from './cardSecretsSlice';
import checkoutReducer from './checkoutSlice';
import { loadCheckoutState, persistenceMiddleware } from './persistence';
import productsReducer from './productsSlice';

export const rootReducer = combineReducers({
  products: productsReducer,
  checkout: checkoutReducer,
  cardSecrets: cardSecretsReducer,
});

export type RootState = ReturnType<typeof rootReducer>;

export const createStore = (preloadedState?: Partial<RootState>) =>
  configureStore({
    reducer: rootReducer,
    preloadedState,
    middleware: (getDefault) => getDefault().concat(persistenceMiddleware),
  });

export type AppStore = ReturnType<typeof createStore>;
export type AppDispatch = AppStore['dispatch'];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();

export const setupStore = () => {
  const checkout = loadCheckoutState();
  return createStore(checkout ? { checkout } : undefined);
};
