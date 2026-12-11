import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { UbicacionesSifenController } from './ubicaciones-sifen.controller';
import { UbicacionesSifenService } from './ubicaciones-sifen.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [UbicacionesSifenController],
  providers: [UbicacionesSifenService]
})
export class UbicacionesSifenModule {}
