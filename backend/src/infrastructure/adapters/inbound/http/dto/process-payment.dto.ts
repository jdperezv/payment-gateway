import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsLuhnValid, IsNotExpiredCard } from '../validators/card.validators';

const digitsOnly = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/[\s-]/g, '') : value;

export class CardDto {
  @ApiProperty({
    example: '4242424242424242',
    description: 'Se acepta con o sin espacios. Nunca se almacena.',
  })
  @Transform(digitsOnly)
  @Matches(/^\d{13,19}$/, { message: 'card number must have 13 to 19 digits' })
  @IsLuhnValid()
  number!: string;

  @ApiProperty({ example: '123', description: 'Nunca se almacena.' })
  @Matches(/^\d{3,4}$/, { message: 'cvc must have 3 or 4 digits' })
  cvc!: string;

  @ApiProperty({ example: '08', description: 'Mes con dos dígitos (01-12)' })
  @Matches(/^(0[1-9]|1[0-2])$/, { message: 'expMonth must be MM (01-12)' })
  expMonth!: string;

  @ApiProperty({ example: '28', description: 'Año con dos dígitos (YY)' })
  @Matches(/^\d{2}$/, { message: 'expYear must be YY' })
  @IsNotExpiredCard()
  expYear!: string;

  @ApiProperty({ example: 'ANA GOMEZ' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @Length(3, 60)
  @Matches(/^[\p{L}][\p{L}\s.'-]*$/u, {
    message: 'cardHolder may only contain letters and spaces',
  })
  cardHolder!: string;
}

export class ProcessPaymentDto {
  @ApiProperty({ type: CardDto })
  @ValidateNested()
  @Type(() => CardDto)
  @IsNotEmpty()
  card!: CardDto;

  @ApiProperty({ example: 1, minimum: 1, maximum: 36 })
  @IsInt()
  @Min(1)
  @Max(36)
  installments!: number;
}
