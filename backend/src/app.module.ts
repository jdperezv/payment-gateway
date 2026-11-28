import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CustomerOrmEntity } from './infrastructure/adapters/outbound/persistence/entities/customer.orm-entity';
import { DeliveryOrmEntity } from './infrastructure/adapters/outbound/persistence/entities/delivery.orm-entity';
import { ProductOrmEntity } from './infrastructure/adapters/outbound/persistence/entities/product.orm-entity';
import { TransactionOrmEntity } from './infrastructure/adapters/outbound/persistence/entities/transaction.orm-entity';
import { CheckoutModule } from './infrastructure/checkout.module';
import {
  EnvironmentVariables,
  validateEnvironment,
} from './infrastructure/config/environment';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // El .env vive en la raíz del repositorio (compartido con docker-compose).
      envFilePath: ['.env', '../.env'],
      validate: validateEnvironment,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (env: ConfigService<EnvironmentVariables, true>) => ({
        type: 'postgres',
        host: env.get('DB_HOST', { infer: true }),
        port: env.get('DB_PORT', { infer: true }),
        username: env.get('DB_USER', { infer: true }),
        password: env.get('DB_PASSWORD', { infer: true }),
        database: env.get('DB_NAME', { infer: true }),
        ssl:
          env.get('DB_SSL', { infer: true }) === 'true'
            ? { rejectUnauthorized: false }
            : false,
        entities: [
          ProductOrmEntity,
          CustomerOrmEntity,
          TransactionOrmEntity,
          DeliveryOrmEntity,
        ],
        // El esquema se gestiona con los scripts SQL de /database, nunca con synchronize.
        synchronize: false,
      }),
    }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
    CheckoutModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
