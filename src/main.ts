import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import * as fs from 'fs';
import { join } from 'path';

async function bootstrap() {
  const certLocation = process.env.SSL_CERT_FOLDER ?? join(__dirname, '..', 'ssl');
  const app = process.env.SERVER_MODE == 'https' 
  ? await NestFactory.create<NestExpressApplication>(AppModule, { httpsOptions: {
      key: fs.readFileSync(join(certLocation, 'privkey.pem')),
      cert: fs.readFileSync(join(certLocation, 'cert.pem'))
    }
  })
  : await NestFactory.create<NestExpressApplication>(AppModule);
  configurarTrustProxy(app);
  app.setGlobalPrefix('api');
  app.enableCors();
  await app.listen(process.env.SERVER_PORT ?? 3000);
}

/**
 * Detrás de un proxy inverso (nginx, etc.), sin esto request.ip es la IP del proxy.
 * TRUST_PROXY: 'true', cantidad de saltos (ej. '1'), o lista de IPs/subredes (ej. 'loopback, 10.0.0.0/8').
 * Si no se define, no se cambia el comportamiento de Express.
 */
function configurarTrustProxy(app: NestExpressApplication) {
  const valor = process.env.TRUST_PROXY?.trim();
  if (!valor) return;
  if (valor.toLowerCase() === 'true') app.set('trust proxy', true);
  else if (/^\d+$/.test(valor)) app.set('trust proxy', Number(valor));
  else app.set('trust proxy', valor);
}

bootstrap();
