import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Permiso } from '@database/entity/permiso.entity';
import { EventoSeguridad } from '@database/entity/logs-seguridad/evento-seguridad.entity';
import { EventoSeguridadView } from '@database/view/logs-seguridad/evento-seguridad.view';
import { LogsSeguridadService } from './logs-seguridad.service';
import { LogsSeguridadController } from './logs-seguridad.controller';

/**
 * Global para que LoginGuard / AllowedInGuard (instanciados en cada módulo)
 * puedan inyectar LogsSeguridadService sin importar este módulo en todos lados.
 */
@Global()
@Module({
  imports: [
    JwtModule.register({}),
    TypeOrmModule.forFeature([EventoSeguridad, EventoSeguridadView, Permiso])
  ],
  controllers: [LogsSeguridadController],
  providers: [LogsSeguridadService],
  exports: [LogsSeguridadService]
})
export class LogsSeguridadModule { }
