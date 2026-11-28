import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetCheckoutFeesUseCase } from '../../../../../application/use-cases/get-checkout-fees.use-case';
import { unwrapOrThrow } from '../domain-error.mapper';
import { CheckoutFeesResponseDto } from '../dto/responses.dto';

@ApiTags('Checkout')
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly getCheckoutFees: GetCheckoutFeesUseCase) {}

  @Get('fees')
  @ApiOperation({
    summary: 'Tarifas que se suman al producto (base fee y delivery fee)',
  })
  @ApiOkResponse({ type: CheckoutFeesResponseDto })
  fees(): CheckoutFeesResponseDto {
    return unwrapOrThrow(this.getCheckoutFees.execute(), (fees) => ({
      ...fees,
    }));
  }
}
