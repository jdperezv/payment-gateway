import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { ProductPage } from '../pages/ProductPage';
import {
  aProduct,
  aTransaction,
  fees,
  jsonResponse,
  productsLoaded,
  renderWithStore,
  summaryCheckout,
} from '../test-utils';
import { cardSecretsSet } from '../store/cardSecretsSlice';
import { initialCheckoutState } from '../store/checkoutSlice';
import { CardBrandLogo } from './CardBrandLogo';
import { CheckoutModal } from './CheckoutModal';
import { PaymentResult } from './PaymentResult';
import { ProductCard } from './ProductCard';
import { StepIndicator } from './StepIndicator';
import { SummaryBackdrop } from './SummaryBackdrop';

const fetchMock = jest.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
});

describe('CardBrandLogo', () => {
  it.each([
    ['VISA', 'brand-visa'],
    ['MASTERCARD', 'brand-mastercard'],
    ['UNKNOWN', 'brand-unknown'],
  ] as const)('renders the %s logo', (brand, testId) => {
    renderWithStore(<CardBrandLogo brand={brand} />);
    expect(screen.getByTestId(testId)).toBeInTheDocument();
  });
});

describe('StepIndicator', () => {
  it('marks done, current and pending steps', () => {
    renderWithStore(<StepIndicator step={3} />);
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveClass('steps__item--done');
    expect(items[2]).toHaveAttribute('aria-current', 'step');
    expect(items[3]).toHaveClass('steps__item--todo');
  });
});

describe('ProductCard', () => {
  it('shows price, stock and pays with the chosen quantity', async () => {
    const onPay = jest.fn();
    renderWithStore(<ProductCard product={aProduct({ stock: 3 })} onPay={onPay} priority />);

    expect(screen.getByText('Parlante portátil Boom')).toBeInTheDocument();
    expect(screen.getByText(/159\.900/)).toBeInTheDocument();
    expect(screen.getByText('3 unidades disponibles')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Parlante portátil Boom' })).toHaveAttribute(
      'loading',
      'eager',
    );

    const increase = screen.getByRole('button', { name: 'Aumentar cantidad' });
    const decrease = screen.getByRole('button', { name: 'Disminuir cantidad' });
    expect(decrease).toBeDisabled();
    await userEvent.click(increase);
    await userEvent.click(increase);
    expect(increase).toBeDisabled(); // tope: stock = 3
    await userEvent.click(decrease);

    await userEvent.click(screen.getByRole('button', { name: /Pay with credit card/ }));
    expect(onPay).toHaveBeenCalledWith('p-1', 2);
  });

  it('disables the purchase when out of stock', () => {
    renderWithStore(<ProductCard product={aProduct({ stock: 0, imageUrl: null })} onPay={jest.fn()} />);
    expect(screen.getByText('Agotado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pay with credit card/ })).toBeDisabled();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('uses singular wording and lazy images', () => {
    renderWithStore(<ProductCard product={aProduct({ stock: 1 })} onPay={jest.fn()} />);
    expect(screen.getByText('1 unidad disponible')).toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute('loading', 'lazy');
  });
});

describe('ProductPage', () => {
  it('shows a loader while products load', () => {
    renderWithStore(<ProductPage />, { products: { items: [], status: 'loading', error: null } });
    expect(screen.getByText('Cargando productos…')).toBeInTheDocument();
  });

  it('shows the error and retries', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, [aProduct()]));
    renderWithStore(<ProductPage />, {
      products: { items: [], status: 'failed', error: 'Sin conexión' },
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Sin conexión');
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Parlante portátil Boom')).toBeInTheDocument();
  });

  it('opens step 2 when paying a product', async () => {
    const { store } = renderWithStore(<ProductPage />, { products: productsLoaded() });
    await userEvent.click(screen.getByRole('button', { name: /Pay with credit card/ }));
    expect(store.getState().checkout).toMatchObject({ step: 2, productId: 'p-1', quantity: 1 });
  });
});

describe('CheckoutModal (step 2)', () => {
  const renderModal = (checkout = { ...initialCheckoutState, step: 2 as const, productId: 'p-1' }) =>
    renderWithStore(<CheckoutModal />, { products: productsLoaded(), checkout });

  const fillValidForm = async () => {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Número de tarjeta'), '4242424242424242');
    await user.type(screen.getByLabelText('Nombre en la tarjeta'), 'Ana Gomez');
    await user.type(screen.getByLabelText('Vencimiento'), '0899');
    await user.type(screen.getByLabelText('CVC'), '123');
    await user.selectOptions(screen.getByLabelText('Cuotas'), '3');
    await user.type(screen.getByLabelText('Nombre completo'), 'Ana Gomez');
    await user.type(screen.getByLabelText('Correo'), 'ANA@Example.com');
    await user.type(screen.getByLabelText('Teléfono'), '300 123 4567');
    await user.type(screen.getByLabelText('Dirección'), 'Calle 123 # 45-67');
    await user.type(screen.getByLabelText('Ciudad'), 'Bogota');
    await user.type(screen.getByLabelText('Departamento'), 'Cundinamarca');
    await user.type(screen.getByLabelText('Código postal (opcional)'), '110111');
    return user;
  };

  it('formats the card number and detects the brand while typing', async () => {
    renderModal();
    const number = screen.getByLabelText('Número de tarjeta');
    expect(number).toHaveFocus();

    await userEvent.type(number, '5555555555554444');
    expect(number).toHaveValue('5555 5555 5555 4444');
    expect(screen.getAllByTestId('brand-mastercard').length).toBeGreaterThan(0);

    await userEvent.clear(number);
    await userEvent.type(number, '4111');
    expect(screen.getAllByTestId('brand-visa').length).toBeGreaterThan(0);
  });

  it('shows validation errors on submit and on blur', async () => {
    const { store } = renderModal();

    await userEvent.click(screen.getByRole('button', { name: 'Continuar al resumen' }));
    expect(screen.getByText('Ingresa el número de la tarjeta')).toBeInTheDocument();
    expect(screen.getByText('Ingresa tu nombre completo')).toBeInTheDocument();
    expect(store.getState().checkout.step).toBe(2);

    // Al corregir un campo ya tocado, el error desaparece.
    await userEvent.type(screen.getByLabelText('Número de tarjeta'), '4242424242424242');
    expect(screen.queryByText('Ingresa el número de la tarjeta')).not.toBeInTheDocument();
  });

  it('validates a field when it loses focus', async () => {
    renderModal();
    await userEvent.type(screen.getByLabelText('Correo'), 'nope');
    await userEvent.tab();
    expect(screen.getByText('Ingresa un correo válido')).toBeInTheDocument();
  });

  it('submits: keeps secrets in memory only and moves to the summary', async () => {
    const { store } = renderModal();
    const user = await fillValidForm();

    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));

    const state = store.getState();
    expect(state.checkout.step).toBe(3);
    expect(state.checkout.card).toEqual({
      brand: 'VISA',
      lastFour: '4242',
      cardHolder: 'ANA GOMEZ',
      expMonth: '08',
      expYear: '99',
    });
    expect(state.checkout.customer).toEqual({
      fullName: 'Ana Gomez',
      email: 'ana@example.com',
      phone: '3001234567',
    });
    expect(state.checkout.shippingAddress).toMatchObject({ postalCode: '110111', country: 'CO' });
    expect(state.checkout.installments).toBe(3);
    expect(state.cardSecrets).toEqual({ number: '4242424242424242', cvc: '123' });
  });

  it('omits the postal code when empty', async () => {
    const { store } = renderModal();
    const user = await fillValidForm();
    await user.clear(screen.getByLabelText('Código postal (opcional)'));

    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));

    expect(store.getState().checkout.shippingAddress).not.toHaveProperty('postalCode');
  });

  it('prefills saved data and shows the previous error', () => {
    const { store } = renderWithStore(<CheckoutModal />, {
      products: productsLoaded(),
      checkout: summaryCheckout({
        step: 2,
        error: 'The card data was rejected',
        shippingAddress: { ...summaryCheckout().shippingAddress!, postalCode: '110111' },
      }),
    });
    store.dispatch(cardSecretsSet({ number: '4242424242424242', cvc: '123' }));

    expect(screen.getByRole('alert')).toHaveTextContent('The card data was rejected');
    expect(screen.getByLabelText('Nombre en la tarjeta')).toHaveValue('ANA GOMEZ');
    expect(screen.getByLabelText('Vencimiento')).toHaveValue('08/28');
    expect(screen.getByLabelText('Correo')).toHaveValue('ana@example.com');
    expect(screen.getByLabelText('Código postal (opcional)')).toHaveValue('110111');
  });

  it('prefills the card number when the secrets are still in memory', () => {
    const { store } = renderWithStore(<></>, { products: productsLoaded() });
    store.dispatch(cardSecretsSet({ number: '4242424242424242', cvc: '123' }));
    const { store: modalStore } = renderWithStore(<CheckoutModal />, {
      products: productsLoaded(),
      checkout: summaryCheckout({ step: 2 }),
      cardSecrets: { number: '4242424242424242', cvc: '123' },
    });
    expect(screen.getByLabelText('Número de tarjeta')).toHaveValue('4242 4242 4242 4242');
    expect(modalStore.getState().cardSecrets?.cvc).toBe('123');
  });

  it.each([
    ['the close button', () => userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))],
    ['Escape', () => userEvent.keyboard('{Escape}')],
    ['the overlay', () => userEvent.click(screen.getByRole('presentation'))],
  ])('closes with %s', async (_label, close) => {
    const { store } = renderModal();
    await close();
    expect(store.getState().checkout.step).toBe(1);
  });

  it('does not close when clicking inside the dialog', async () => {
    const { store } = renderModal();
    await userEvent.click(screen.getByRole('dialog'));
    expect(store.getState().checkout.step).toBe(2);
  });

  it('shows no product subtitle if the product is unknown', () => {
    renderWithStore(<CheckoutModal />, {
      checkout: { ...initialCheckoutState, step: 2, productId: 'missing' },
    });
    expect(screen.queryByText(/×/)).not.toBeInTheDocument();
  });
});

describe('SummaryBackdrop (step 3)', () => {
  it('shows product + base fee + delivery fee = total and pays', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(201, aTransaction({ status: 'PENDING' })))
      .mockResolvedValueOnce(jsonResponse(200, aTransaction({ status: 'APPROVED' })));
    const { store } = renderWithStore(<SummaryBackdrop />, {
      products: productsLoaded(),
      checkout: summaryCheckout(),
      cardSecrets: { number: '4242424242424242', cvc: '123' },
    });

    expect(screen.getByText('Base fee')).toBeInTheDocument();
    expect(screen.getByText('Delivery fee')).toBeInTheDocument();
    expect(screen.getByTestId('summary-total')).toHaveTextContent('172.900');
    expect(screen.getByText(/•••• 4242 · 1 cuota/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /Pagar/ }));

    await waitFor(() => expect(store.getState().checkout.step).toBe(4));
  });

  it('shows the processing state', () => {
    renderWithStore(<SummaryBackdrop />, {
      products: productsLoaded(),
      checkout: summaryCheckout({ paymentStatus: 'processing', installments: 3, error: 'x' }),
      cardSecrets: { number: '4242424242424242', cvc: '123' },
    });
    expect(screen.getByRole('button', { name: /Procesando pago/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Editar datos/ })).toBeDisabled();
    expect(screen.getByText(/3 cuotas/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('x');
  });

  it('asks to re-enter the card after a refresh', async () => {
    const { store } = renderWithStore(<SummaryBackdrop />, {
      products: productsLoaded(),
      checkout: summaryCheckout(),
    });

    expect(screen.getByText(/no guardamos los datos de tu tarjeta/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar tarjeta de nuevo' }));
    expect(store.getState().checkout.step).toBe(2);
  });

  it('goes back to edit the details', async () => {
    const { store } = renderWithStore(<SummaryBackdrop />, {
      products: productsLoaded(),
      checkout: summaryCheckout(),
    });
    await userEvent.click(screen.getByRole('button', { name: /Editar datos/ }));
    expect(store.getState().checkout.step).toBe(2);
  });

  it('shows a loader until the fees arrive', () => {
    renderWithStore(<SummaryBackdrop />, {
      checkout: summaryCheckout({ fees: null, card: null, shippingAddress: null }),
      cardSecrets: { number: '4242424242424242', cvc: '123' },
    });
    expect(screen.getByRole('status', { name: 'Calculando total' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pagar' })).toBeDisabled();
  });

  it('renders without a product image', () => {
    renderWithStore(<SummaryBackdrop />, {
      products: productsLoaded([aProduct({ imageUrl: null })]),
      checkout: summaryCheckout(),
    });
    expect(screen.getByText('Parlante portátil Boom')).toBeInTheDocument();
  });
});

describe('PaymentResult (step 4)', () => {
  it.each([
    ['APPROVED', '¡Pago aprobado!'],
    ['DECLINED', 'Pago rechazado'],
    ['VOIDED', 'Pago anulado'],
    ['ERROR', 'No pudimos procesar el pago'],
  ] as const)('shows %s with the reference', (status, title) => {
    renderWithStore(<PaymentResult />, {
      checkout: summaryCheckout({
        step: 4,
        paymentStatus: 'done',
        transaction: aTransaction({ status }),
      }),
    });
    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getByTestId('transaction-reference')).toHaveTextContent('CHK-123-ABCDEF12');
    expect(screen.queryByText('Entrega') !== null).toBe(status === 'APPROVED');
  });

  it('shows pending verification with the error and no card when missing', () => {
    renderWithStore(<PaymentResult />, {
      checkout: summaryCheckout({
        step: 4,
        paymentStatus: 'failed',
        error: 'Tu pago sigue en verificación.',
        transaction: aTransaction({ status: 'PENDING', cardLastFour: null }),
      }),
    });
    expect(screen.getByRole('heading', { name: 'Pago en verificación' })).toBeInTheDocument();
    expect(screen.getByText('Tu pago sigue en verificación.')).toBeInTheDocument();
    expect(screen.queryByText('Tarjeta')).not.toBeInTheDocument();
  });

  it('polls a pending payment once and then shows the result', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, aTransaction({ status: 'APPROVED' })));
    renderWithStore(<PaymentResult />, {
      checkout: summaryCheckout({
        step: 4,
        paymentStatus: 'polling',
        transaction: aTransaction({ status: 'PENDING' }),
      }),
    });

    expect(screen.getByText('Confirmando tu pago…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: '¡Pago aprobado!' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('step 5: goes back to the store and refreshes the stock', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, [aProduct({ stock: 19 })]));
    const { store } = renderWithStore(<PaymentResult />, {
      checkout: summaryCheckout({ step: 4, paymentStatus: 'done', transaction: aTransaction() }),
    });

    await userEvent.click(screen.getByRole('button', { name: 'Volver a la tienda' }));

    expect(store.getState().checkout.step).toBe(1);
    await waitFor(() => expect(store.getState().products.items[0].stock).toBe(19));
  });
});

describe('App', () => {
  const routeFetch = () =>
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith('/checkout/fees') ? jsonResponse(200, fees) : jsonResponse(200, [aProduct()]),
      ),
    );

  it('loads products and fees on start', async () => {
    routeFetch();
    const { store } = renderWithStore(<App />);

    expect(await screen.findByText('Parlante portátil Boom')).toBeInTheDocument();
    await waitFor(() => expect(store.getState().checkout.fees).toEqual(fees));
  });

  it('renders the modal on step 2 and locks the page scroll', async () => {
    routeFetch();
    renderWithStore(<App />, {
      checkout: { ...initialCheckoutState, step: 2, productId: 'p-1' },
    });

    expect(await screen.findByRole('dialog', { name: 'Datos de pago y entrega' })).toBeInTheDocument();
    expect(document.body).toHaveClass('no-scroll');
  });

  it('renders the backdrop on step 3', async () => {
    routeFetch();
    renderWithStore(<App />, { checkout: summaryCheckout() });
    expect(await screen.findByRole('dialog', { name: 'Resumen del pago' })).toBeInTheDocument();
  });

  it('renders the result on step 4 and unlocks the scroll', async () => {
    routeFetch();
    renderWithStore(<App />, {
      checkout: summaryCheckout({ step: 4, paymentStatus: 'done', transaction: aTransaction() }),
    });
    expect(await screen.findByRole('heading', { name: '¡Pago aprobado!' })).toBeInTheDocument();
    expect(document.body).not.toHaveClass('no-scroll');
  });

  it('completes the whole flow: product → details → summary → result → product', async () => {
    let stock = 20;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/checkout/fees')) return Promise.resolve(jsonResponse(200, fees));
      if (url.endsWith('/products')) return Promise.resolve(jsonResponse(200, [aProduct({ stock })]));
      if (url.endsWith('/pay')) {
        stock -= 1;
        return Promise.resolve(jsonResponse(200, aTransaction({ status: 'APPROVED' })));
      }
      if (url.endsWith('/transactions') && init?.method === 'POST') {
        return Promise.resolve(jsonResponse(201, aTransaction({ status: 'PENDING' })));
      }
      return Promise.reject(new Error(`unexpected ${url}`));
    });
    const user = userEvent.setup();
    const { store } = renderWithStore(<App />);

    await user.click(await screen.findByRole('button', { name: /Pay with credit card/ }));
    await user.type(screen.getByLabelText('Número de tarjeta'), '4242424242424242');
    await user.type(screen.getByLabelText('Nombre en la tarjeta'), 'Ana Gomez');
    await user.type(screen.getByLabelText('Vencimiento'), '0899');
    await user.type(screen.getByLabelText('CVC'), '123');
    await user.type(screen.getByLabelText('Nombre completo'), 'Ana Gomez');
    await user.type(screen.getByLabelText('Correo'), 'ana@example.com');
    await user.type(screen.getByLabelText('Teléfono'), '3001234567');
    await user.type(screen.getByLabelText('Dirección'), 'Calle 123 # 45-67');
    await user.type(screen.getByLabelText('Ciudad'), 'Bogota');
    await user.type(screen.getByLabelText('Departamento'), 'Cundinamarca');
    await user.click(screen.getByRole('button', { name: 'Continuar al resumen' }));

    await user.click(await screen.findByRole('button', { name: /Pagar/ }));
    expect(await screen.findByRole('heading', { name: '¡Pago aprobado!' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Volver a la tienda' }));
    expect(await screen.findByText('19 unidades disponibles')).toBeInTheDocument();
    expect(store.getState().checkout.step).toBe(1);
  });

  it('keeps working if a click happens during a re-render', () => {
    routeFetch();
    renderWithStore(<App />);
    act(() => {
      fireEvent.click(document.body);
    });
    expect(screen.getByRole('link', { name: /Nimbus Store/ })).toBeInTheDocument();
  });
});
