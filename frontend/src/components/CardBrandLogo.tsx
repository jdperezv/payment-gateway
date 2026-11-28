import type { CardBrand } from '../types';

interface CardBrandLogoProps {
  brand: CardBrand;
  className?: string;
}

/** Logos simplificados dibujados en SVG (sin peticiones extra de imágenes). */
export function CardBrandLogo({ brand, className }: CardBrandLogoProps) {
  if (brand === 'VISA') {
    return (
      <svg
        className={className}
        viewBox="0 0 48 32"
        role="img"
        aria-label="Visa"
        data-testid="brand-visa"
      >
        <rect width="48" height="32" rx="5" fill="#1a1f71" />
        <text
          x="24"
          y="21"
          textAnchor="middle"
          fontFamily="Arial, Helvetica, sans-serif"
          fontSize="13"
          fontStyle="italic"
          fontWeight="700"
          fill="#ffffff"
          letterSpacing="0.5"
        >
          VISA
        </text>
      </svg>
    );
  }

  if (brand === 'MASTERCARD') {
    return (
      <svg
        className={className}
        viewBox="0 0 48 32"
        role="img"
        aria-label="MasterCard"
        data-testid="brand-mastercard"
      >
        <rect width="48" height="32" rx="5" fill="#252525" />
        <circle cx="19" cy="16" r="8" fill="#eb001b" />
        <circle cx="29" cy="16" r="8" fill="#f79e1b" />
        <path d="M24 9.6a8 8 0 0 1 0 12.8 8 8 0 0 1 0-12.8z" fill="#ff5f00" />
      </svg>
    );
  }

  return (
    <svg
      className={className}
      viewBox="0 0 48 32"
      role="img"
      aria-label="Tarjeta"
      data-testid="brand-unknown"
    >
      <rect width="48" height="32" rx="5" fill="none" stroke="currentColor" strokeOpacity="0.3" />
      <rect x="6" y="9" width="10" height="7" rx="1.5" fill="currentColor" fillOpacity="0.3" />
      <rect x="6" y="21" width="36" height="2.5" rx="1" fill="currentColor" fillOpacity="0.2" />
    </svg>
  );
}
