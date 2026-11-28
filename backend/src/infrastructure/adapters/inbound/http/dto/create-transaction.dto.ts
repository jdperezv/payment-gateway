import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_QUANTITY_PER_TRANSACTION } from '../../../../../application/use-cases/create-transaction.use-case';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CustomerDto {
  @ApiProperty({ example: 'Ana María Gómez' })
  @Transform(trim)
  @IsString()
  @Length(3, 120)
  @Matches(/^[\p{L}][\p{L}\s.'-]*$/u, {
    message: "fullName may only contain letters, spaces and . ' -",
  })
  fullName!: string;

  @ApiProperty({ example: 'ana.gomez@example.com' })
  @Transform(trim)
  @IsEmail()
  @Length(5, 160)
  email!: string;

  @ApiProperty({ example: '+573001234567' })
  @Transform(trim)
  @Matches(/^\+?\d{7,15}$/, { message: 'phone must have 7 to 15 digits' })
  phone!: string;
}

export class ShippingAddressDto {
  @ApiProperty({ example: 'Calle 123 # 45-67, Apto 801' })
  @Transform(trim)
  @IsString()
  @Length(5, 200)
  addressLine!: string;

  @ApiProperty({ example: 'Bogotá' })
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  city!: string;

  @ApiProperty({ example: 'Cundinamarca' })
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  region!: string;

  @ApiProperty({ example: 'CO', description: 'Solo se despacha en Colombia' })
  @IsIn(['CO'])
  country!: string;

  @ApiPropertyOptional({ example: '110111' })
  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'postalCode must have 6 digits' })
  postalCode?: string;
}

export class CreateTransactionDto {
  @ApiProperty({ example: '11111111-1111-4111-8111-111111111111' })
  @IsUUID()
  productId!: string;

  @ApiProperty({
    example: 1,
    minimum: 1,
    maximum: MAX_QUANTITY_PER_TRANSACTION,
  })
  @IsInt()
  @Min(1)
  @Max(MAX_QUANTITY_PER_TRANSACTION)
  quantity!: number;

  @ApiProperty({ type: CustomerDto })
  @ValidateNested()
  @Type(() => CustomerDto)
  @IsNotEmpty()
  customer!: CustomerDto;

  @ApiProperty({ type: ShippingAddressDto })
  @ValidateNested()
  @Type(() => ShippingAddressDto)
  @IsNotEmpty()
  shippingAddress!: ShippingAddressDto;
}
