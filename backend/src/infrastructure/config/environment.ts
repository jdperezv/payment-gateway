import { plainToInstance, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Min,
  validateSync,
} from 'class-validator';

export class EnvironmentVariables {
  @IsOptional()
  @IsIn(['development', 'production', 'test'])
  NODE_ENV: string = 'development';

  @Type(() => Number)
  @IsInt()
  PORT: number = 3000;

  /** Orígenes permitidos para CORS, separados por coma. */
  @IsString()
  CORS_ORIGINS: string = 'http://localhost:5173';

  @IsString() @IsNotEmpty() DB_HOST!: string;
  @Type(() => Number) @IsInt() DB_PORT: number = 5432;
  @IsString() @IsNotEmpty() DB_USER!: string;
  @IsString() @IsNotEmpty() DB_PASSWORD!: string;
  @IsString() @IsNotEmpty() DB_NAME!: string;

  /** Activa TLS hacia la base de datos (necesario en RDS). */
  @IsOptional() @IsIn(['true', 'false']) DB_SSL: string = 'false';

  @IsUrl({ require_tld: false }) PAYMENT_GATEWAY_URL!: string;
  @IsString() @IsNotEmpty() PAYMENT_GATEWAY_PUBLIC_KEY!: string;
  @IsString() @IsNotEmpty() PAYMENT_GATEWAY_PRIVATE_KEY!: string;
  @IsString() @IsNotEmpty() PAYMENT_GATEWAY_INTEGRITY_SECRET!: string;
  @Type(() => Number) @IsInt() @Min(1000) PAYMENT_GATEWAY_TIMEOUT_MS: number =
    10_000;

  @Type(() => Number) @IsInt() @Min(0) BASE_FEE_IN_CENTS!: number;
  @Type(() => Number) @IsInt() @Min(0) DELIVERY_FEE_IN_CENTS!: number;

  @Type(() => Number) @IsInt() @Min(0) PAYMENT_POLL_ATTEMPTS: number = 10;
  @Type(() => Number) @IsInt() @Min(0) PAYMENT_POLL_INTERVAL_MS: number = 1500;
}

/** Falla al arrancar si falta o es inválida alguna variable de entorno. */
export const validateEnvironment = (
  config: Record<string, unknown>,
): EnvironmentVariables => {
  const validated = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: false,
  });
  const errors = validateSync(validated, { skipMissingProperties: false });
  if (errors.length > 0) {
    const details = errors
      .map((error) => Object.values(error.constraints ?? {}).join(', '))
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return validated;
};
