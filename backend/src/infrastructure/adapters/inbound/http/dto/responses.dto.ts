import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Product } from '../../../../../domain/entities/product';
import type {
  Transaction,
  TransactionStatus,
} from '../../../../../domain/entities/transaction';

export class ProductResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ example: 24990000 }) priceInCents!: number;
  @ApiProperty({ example: 'COP' }) currency!: string;
  @ApiProperty({ example: 15 }) stock!: number;
  @ApiPropertyOptional({ type: String, nullable: true }) imageUrl!:
    string | null;

  static from(product: Product): ProductResponseDto {
    return { ...product };
  }
}

export class ShippingAddressResponseDto {
  @ApiProperty() addressLine!: string;
  @ApiProperty() city!: string;
  @ApiProperty() region!: string;
  @ApiProperty() country!: string;
  @ApiPropertyOptional() postalCode?: string;
}

/** Respuesta pública: no expone IDs internos de la pasarela ni datos de tarjeta más allá de los últimos 4. */
export class TransactionResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'CHK-1764294000000-1A2B3C4D' }) reference!: string;
  @ApiProperty() productId!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty() productAmountInCents!: number;
  @ApiProperty() baseFeeInCents!: number;
  @ApiProperty() deliveryFeeInCents!: number;
  @ApiProperty() totalInCents!: number;
  @ApiProperty({ example: 'COP' }) currency!: string;

  @ApiProperty({ enum: ['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'] })
  status!: TransactionStatus;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'VISA' })
  cardBrand!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '4242' })
  cardLastFour!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  statusMessage!: string | null;

  @ApiProperty({ type: ShippingAddressResponseDto })
  shippingAddress!: ShippingAddressResponseDto;

  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;

  static from(transaction: Transaction): TransactionResponseDto {
    return {
      id: transaction.id,
      reference: transaction.reference,
      productId: transaction.productId,
      quantity: transaction.quantity,
      productAmountInCents: transaction.productAmountInCents,
      baseFeeInCents: transaction.baseFeeInCents,
      deliveryFeeInCents: transaction.deliveryFeeInCents,
      totalInCents: transaction.totalInCents,
      currency: transaction.currency,
      status: transaction.status,
      cardBrand: transaction.cardBrand,
      cardLastFour: transaction.cardLastFour,
      statusMessage: transaction.statusMessage,
      shippingAddress: { ...transaction.shippingAddress },
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt,
    };
  }
}

export class CheckoutFeesResponseDto {
  @ApiProperty({ example: 300000 }) baseFeeInCents!: number;
  @ApiProperty({ example: 1000000 }) deliveryFeeInCents!: number;
}

export class ErrorResponseDto {
  @ApiProperty({ example: 409 }) statusCode!: number;
  @ApiProperty({ example: 'INSUFFICIENT_STOCK' }) error!: string;
  @ApiProperty({ example: 'Not enough stock: requested 3, available 1' })
  message!: string | string[];
}
