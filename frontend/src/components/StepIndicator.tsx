import type { CheckoutStep } from '../store/checkoutSlice';

const STEPS = ['Producto', 'Datos', 'Resumen', 'Resultado'];

export function StepIndicator({ step }: { step: CheckoutStep }) {
  return (
    <ol className="steps" aria-label="Progreso de la compra">
      {STEPS.map((label, index) => {
        const number = index + 1;
        const state = number < step ? 'done' : number === step ? 'current' : 'todo';
        return (
          <li
            key={label}
            className={`steps__item steps__item--${state}`}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            <span className="steps__dot">{number}</span>
            <span className="steps__label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
