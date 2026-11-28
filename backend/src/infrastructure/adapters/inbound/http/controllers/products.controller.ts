import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { GetProductByIdUseCase } from '../../../../../application/use-cases/get-product-by-id.use-case';
import { GetProductsUseCase } from '../../../../../application/use-cases/get-products.use-case';
import { unwrapOrThrow } from '../domain-error.mapper';
import { ErrorResponseDto, ProductResponseDto } from '../dto/responses.dto';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(
    private readonly getProducts: GetProductsUseCase,
    private readonly getProductById: GetProductByIdUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista los productos con su stock disponible' })
  @ApiOkResponse({ type: [ProductResponseDto] })
  async findAll(): Promise<ProductResponseDto[]> {
    return unwrapOrThrow(await this.getProducts.execute(), (products) =>
      products.map((product) => ProductResponseDto.from(product)),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtiene un producto con su stock actual' })
  @ApiOkResponse({ type: ProductResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  async findOne(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<ProductResponseDto> {
    return unwrapOrThrow(await this.getProductById.execute(id), (product) =>
      ProductResponseDto.from(product),
    );
  }
}
