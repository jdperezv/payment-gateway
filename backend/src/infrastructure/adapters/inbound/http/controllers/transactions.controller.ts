import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CreateTransactionUseCase } from '../../../../../application/use-cases/create-transaction.use-case';
import { GetTransactionUseCase } from '../../../../../application/use-cases/get-transaction.use-case';
import { ProcessPaymentUseCase } from '../../../../../application/use-cases/process-payment.use-case';
import { unwrapOrThrow } from '../domain-error.mapper';
import { CreateTransactionDto } from '../dto/create-transaction.dto';
import { ProcessPaymentDto } from '../dto/process-payment.dto';
import { ErrorResponseDto, TransactionResponseDto } from '../dto/responses.dto';

@ApiTags('Transactions')
@ApiBadRequestResponse({
  type: ErrorResponseDto,
  description: 'Datos inválidos',
})
@ApiTooManyRequestsResponse({ description: 'Demasiadas solicitudes' })
@Controller('transactions')
export class TransactionsController {
  constructor(
    private readonly createTransaction: CreateTransactionUseCase,
    private readonly processPayment: ProcessPaymentUseCase,
    private readonly getTransaction: GetTransactionUseCase,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Crea una transacción PENDING',
    description:
      'Valida stock, registra o actualiza al cliente y calcula producto + base fee + delivery fee.',
  })
  @ApiCreatedResponse({ type: TransactionResponseDto })
  @ApiNotFoundResponse({
    type: ErrorResponseDto,
    description: 'Producto no existe',
  })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'Stock insuficiente',
  })
  async create(
    @Body() body: CreateTransactionDto,
  ): Promise<TransactionResponseDto> {
    return unwrapOrThrow(
      await this.createTransaction.execute(body),
      (transaction) => TransactionResponseDto.from(transaction),
    );
  }

  @Post(':id/pay')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Paga una transacción PENDING con tarjeta',
    description:
      'Tokeniza la tarjeta en la pasarela, crea el pago y espera el resultado. ' +
      'Si la pasarela aún no responde, la transacción vuelve PENDING y se puede consultar con GET /transactions/:id. ' +
      'Los datos de tarjeta nunca se almacenan.',
  })
  @ApiOkResponse({ type: TransactionResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({
    type: ErrorResponseDto,
    description: 'La transacción ya fue procesada o no hay stock',
  })
  @ApiUnprocessableEntityResponse({
    type: ErrorResponseDto,
    description: 'La pasarela rechazó los datos de la tarjeta',
  })
  @ApiBadGatewayResponse({
    type: ErrorResponseDto,
    description: 'La pasarela no está disponible',
  })
  async pay(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ProcessPaymentDto,
  ): Promise<TransactionResponseDto> {
    return unwrapOrThrow(
      await this.processPayment.execute({
        transactionId: id,
        card: body.card,
        installments: body.installments,
      }),
      (transaction) => TransactionResponseDto.from(transaction),
    );
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Consulta una transacción',
    description:
      'Si sigue PENDING en la pasarela, sincroniza su estado antes de responder.',
  })
  @ApiOkResponse({ type: TransactionResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<TransactionResponseDto> {
    return unwrapOrThrow(await this.getTransaction.execute(id), (transaction) =>
      TransactionResponseDto.from(transaction),
    );
  }
}
