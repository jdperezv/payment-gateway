import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cardSecretsSet } from '../store/cardSecretsSlice';
import { detailsSubmitted, stepChanged } from '../store/checkoutSlice';
import { useAppDispatch, useAppSelector } from '../store';
import { selectSelectedProduct } from '../store/selectors';
import {
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  onlyDigits,
  parseExpiry,
  validateCard,
  type CardFormErrors,
  type CardFormValues,
} from '../utils/cardValidator';
import {
  validateDelivery,
  type DeliveryFormErrors,
  type DeliveryFormValues,
} from '../utils/formValidators';
import { formatMoney } from '../utils/money';
import { CardBrandLogo } from './CardBrandLogo';
import { TextField } from './TextField';

const INSTALLMENT_OPTIONS = [1, 2, 3, 6, 12, 24, 36];

type FormValues = CardFormValues & DeliveryFormValues & { installments: number };
type FormErrors = CardFormErrors & DeliveryFormErrors;

/** Paso 2: modal con datos de tarjeta y de entrega. */
export function CheckoutModal() {
  const dispatch = useAppDispatch();
  const checkout = useAppSelector((state) => state.checkout);
  const secrets = useAppSelector((state) => state.cardSecrets);
  const product = useAppSelector(selectSelectedProduct);
  const firstFieldRef = useRef<HTMLInputElement>(null);

  const [values, setValues] = useState<FormValues>(() => ({
    number: secrets ? formatCardNumber(secrets.number) : '',
    cvc: secrets?.cvc ?? '',
    cardHolder: checkout.card?.cardHolder ?? '',
    expiry: checkout.card ? `${checkout.card.expMonth}/${checkout.card.expYear}` : '',
    installments: checkout.installments,
    fullName: checkout.customer?.fullName ?? '',
    email: checkout.customer?.email ?? '',
    phone: checkout.customer?.phone ?? '',
    addressLine: checkout.shippingAddress?.addressLine ?? '',
    city: checkout.shippingAddress?.city ?? '',
    region: checkout.shippingAddress?.region ?? '',
    postalCode: checkout.shippingAddress?.postalCode ?? '',
  }));
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Partial<Record<keyof FormValues, boolean>>>({});

  const brand = detectCardBrand(values.number);
  const close = () => dispatch(stepChanged(1));

  useEffect(() => {
    firstFieldRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dispatch(stepChanged(1));
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [dispatch]);

  const validate = (next: FormValues): FormErrors => ({
    ...validateCard(next),
    ...validateDelivery(next),
  });

  const update = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    const next = { ...values, [key]: value };
    setValues(next);
    if (touched[key]) {
      setErrors(validate(next));
    }
  };

  const markTouched = (key: keyof FormValues) => {
    setTouched((current) => ({ ...current, [key]: true }));
    setErrors(validate(values));
  };

  const errorFor = (key: keyof FormErrors) => (touched[key] ? errors[key] : undefined);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    setTouched(
      Object.fromEntries(Object.keys(values).map((key) => [key, true])) as typeof touched,
    );
    const expiry = parseExpiry(values.expiry);
    if (Object.keys(found).length > 0 || !expiry) {
      return;
    }
    const number = onlyDigits(values.number);
    dispatch(cardSecretsSet({ number, cvc: values.cvc }));
    dispatch(
      detailsSubmitted({
        customer: {
          fullName: values.fullName.trim(),
          email: values.email.trim().toLowerCase(),
          phone: values.phone.replace(/[\s-]/g, ''),
        },
        shippingAddress: {
          addressLine: values.addressLine.trim(),
          city: values.city.trim(),
          region: values.region.trim(),
          country: 'CO',
          ...(values.postalCode.trim() ? { postalCode: values.postalCode.trim() } : {}),
        },
        card: {
          brand,
          lastFour: number.slice(-4),
          cardHolder: values.cardHolder.trim().toUpperCase(),
          expMonth: expiry.expMonth,
          expYear: expiry.expYear,
        },
        installments: values.installments,
      }),
    );
  };

  return (
    <div className="modal" role="presentation" onClick={close}>
      <div
        className="modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="modal__header">
          <div>
            <h2 id="checkout-modal-title">Datos de pago y entrega</h2>
            {product && (
              <p className="modal__subtitle">
                {product.name} × {checkout.quantity} ·{' '}
                {formatMoney(product.priceInCents * checkout.quantity, product.currency)}
              </p>
            )}
          </div>
          <button type="button" className="icon-button" onClick={close} aria-label="Cerrar">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <form className="modal__body" onSubmit={handleSubmit} noValidate>
          {checkout.error && (
            <p className="alert alert--error" role="alert">
              {checkout.error}
            </p>
          )}

          <fieldset className="form-section">
            <legend>Tarjeta de crédito</legend>

            <div className="card-preview" aria-hidden="true">
              <CardBrandLogo brand={brand} className="card-preview__brand" />
              <span className="card-preview__number">
                {formatCardNumber(values.number) || '•••• •••• •••• ••••'}
              </span>
              <span className="card-preview__row">
                <span>{values.cardHolder.toUpperCase() || 'NOMBRE APELLIDO'}</span>
                <span>{values.expiry || 'MM/AA'}</span>
              </span>
            </div>

            <TextField
              ref={firstFieldRef}
              label="Número de tarjeta"
              name="cc-number"
              autoComplete="cc-number"
              inputMode="numeric"
              placeholder="4242 4242 4242 4242"
              value={values.number}
              onChange={(e) => update('number', formatCardNumber(e.target.value))}
              onBlur={() => markTouched('number')}
              error={errorFor('number')}
              adornment={<CardBrandLogo brand={brand} className="field__brand" />}
            />
            <TextField
              label="Nombre en la tarjeta"
              name="cc-name"
              autoComplete="cc-name"
              placeholder="ANA GÓMEZ"
              value={values.cardHolder}
              onChange={(e) => update('cardHolder', e.target.value)}
              onBlur={() => markTouched('cardHolder')}
              error={errorFor('cardHolder')}
            />
            <div className="form-row">
              <TextField
                label="Vencimiento"
                name="cc-exp"
                autoComplete="cc-exp"
                inputMode="numeric"
                placeholder="MM/AA"
                value={values.expiry}
                onChange={(e) => update('expiry', formatExpiry(e.target.value))}
                onBlur={() => markTouched('expiry')}
                error={errorFor('expiry')}
              />
              <TextField
                label="CVC"
                name="cc-csc"
                autoComplete="cc-csc"
                inputMode="numeric"
                type="password"
                placeholder="123"
                maxLength={4}
                value={values.cvc}
                onChange={(e) => update('cvc', onlyDigits(e.target.value).slice(0, 4))}
                onBlur={() => markTouched('cvc')}
                error={errorFor('cvc')}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="installments">
                Cuotas
              </label>
              <select
                id="installments"
                className="field__input"
                value={values.installments}
                onChange={(e) => update('installments', Number(e.target.value))}
              >
                {INSTALLMENT_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option} {option === 1 ? 'cuota' : 'cuotas'}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend>Contacto</legend>
            <TextField
              label="Nombre completo"
              name="name"
              autoComplete="name"
              value={values.fullName}
              onChange={(e) => update('fullName', e.target.value)}
              onBlur={() => markTouched('fullName')}
              error={errorFor('fullName')}
            />
            <div className="form-row">
              <TextField
                label="Correo"
                name="email"
                type="email"
                autoComplete="email"
                value={values.email}
                onChange={(e) => update('email', e.target.value)}
                onBlur={() => markTouched('email')}
                error={errorFor('email')}
              />
              <TextField
                label="Teléfono"
                name="tel"
                type="tel"
                autoComplete="tel"
                placeholder="+57 300 123 4567"
                value={values.phone}
                onChange={(e) => update('phone', e.target.value)}
                onBlur={() => markTouched('phone')}
                error={errorFor('phone')}
              />
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend>Dirección de entrega</legend>
            <TextField
              label="Dirección"
              name="street-address"
              autoComplete="street-address"
              placeholder="Calle 123 # 45-67, Apto 801"
              value={values.addressLine}
              onChange={(e) => update('addressLine', e.target.value)}
              onBlur={() => markTouched('addressLine')}
              error={errorFor('addressLine')}
            />
            <div className="form-row">
              <TextField
                label="Ciudad"
                name="address-level2"
                autoComplete="address-level2"
                value={values.city}
                onChange={(e) => update('city', e.target.value)}
                onBlur={() => markTouched('city')}
                error={errorFor('city')}
              />
              <TextField
                label="Departamento"
                name="address-level1"
                autoComplete="address-level1"
                value={values.region}
                onChange={(e) => update('region', e.target.value)}
                onBlur={() => markTouched('region')}
                error={errorFor('region')}
              />
            </div>
            <TextField
              label="Código postal (opcional)"
              name="postal-code"
              autoComplete="postal-code"
              inputMode="numeric"
              value={values.postalCode}
              onChange={(e) => update('postalCode', onlyDigits(e.target.value).slice(0, 6))}
              onBlur={() => markTouched('postalCode')}
              error={errorFor('postalCode')}
            />
          </fieldset>

          <div className="modal__actions">
            <button type="submit" className="button button--primary button--block">
              Continuar al resumen
            </button>
            <p className="secure-note">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <rect x="5" y="10" width="14" height="10" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
              </svg>
              No guardamos el número completo de tu tarjeta ni el CVC.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
