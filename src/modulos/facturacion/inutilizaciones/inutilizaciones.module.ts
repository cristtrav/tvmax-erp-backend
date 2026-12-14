import { DTEInutilizacion } from '@database/entity/facturacion/dte-inutilizacion.entity';
import { Permiso } from '@database/entity/permiso.entity';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SifenUtilsModule } from '@modulos/sifen/sifen-utils/sifen-utils.module';
import { GestionInutilizacionController } from './controllers/gestion-inutilizacion.controller';
import { GestionInutilizacionService } from './services/gestion-inutilizacion.service';
import { EscanearSaltosController } from './controllers/escanear-saltos.controller';
import { FindAllInutilizacionesController } from './controllers/find-all-inutilizaciones.controller';
import { EscanearSaltosService } from './services/escanear-saltos.service';
import { FindAllInutilizacionesService } from './services/find-all-inutilizaciones.service';

@Module({
  imports: [
    JwtModule.register({}),
    TypeOrmModule.forFeature([
      DTEInutilizacion,
      Permiso
    ]),
    SifenUtilsModule
  ],
  providers: [
    EscanearSaltosService,
    FindAllInutilizacionesService,
    GestionInutilizacionService
  ],
  controllers: [
    EscanearSaltosController,
    FindAllInutilizacionesController,
    GestionInutilizacionController
  ],
  exports: [
    EscanearSaltosService
  ]
})
export class InutilizacionesModule {}
