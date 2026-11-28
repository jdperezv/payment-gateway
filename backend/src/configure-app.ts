import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { EnvironmentVariables } from './infrastructure/config/environment';

/**
 * Configuración HTTP compartida por el servidor local (main.ts)
 * y el handler de AWS Lambda (lambda.ts).
 */
export function configureApp(app: INestApplication): void {
  const env = app.get(ConfigService<EnvironmentVariables, true>);

  app.setGlobalPrefix('api');

  // Detrás de CloudFront: la IP real del cliente llega en X-Forwarded-For
  // (necesaria para que el rate limiting no trate a todos como un solo cliente).
  (app as NestExpressApplication).set('trust proxy', true);

  // Cabeceras de seguridad (HSTS, X-Content-Type-Options, X-Frame-Options, CSP...).
  // La CSP permite los recursos inline que necesita la UI de Swagger.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          frameAncestors: ["'none'"],
        },
      },
      hsts: { maxAge: 31_536_000, includeSubDomains: true, preload: true },
      frameguard: { action: 'deny' },
    }),
  );

  app.enableCors({
    origin: env
      .get('CORS_ORIGINS', { infer: true })
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type'],
    maxAge: 600,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Checkout API')
    .setDescription(
      'API del checkout: productos con stock, transacciones con pago por tarjeta (sandbox), clientes y entregas.',
    )
    .setVersion('1.0.0')
    .build();
  SwaggerModule.setup(
    'api/docs',
    app,
    SwaggerModule.createDocument(app, swaggerConfig),
    { jsonDocumentUrl: 'api/docs-json' },
  );
}
