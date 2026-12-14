import { AllowedIn } from '@auth/decorators/allowed-in.decorator';
import { AllowedInGuard } from '@auth/guards/allowed-in.guard';
import { LoginGuard } from '@auth/guards/login.guard';
import { Permissions } from '@auth/permission.list';
import { DTEInutilizacion } from '@database/entity/facturacion/dte-inutilizacion.entity';
import { HttpExceptionFilter } from '@globalfilter/http-exception.filter';
import { JwtUtilsService } from '@globalutil/services/jwt-utils.service';
import { Body, Controller, Headers, HttpException, HttpStatus, Post, UseFilters, UseGuards } from '@nestjs/common';
import { EscanearSaltosService } from '../services/escanear-saltos.service';

@Controller('inutilizaciones')
@UseFilters(HttpExceptionFilter)
@UseGuards(LoginGuard, AllowedInGuard)
export class EscanearSaltosController {

    constructor(
        private jwtUtilSrv: JwtUtilsService,
        private escanearSaltosSrv: EscanearSaltosService
    ){}

    /**
     * Body opcional: { idtalonario?: number, soloActivos?: boolean }.
     * Devuelve los rangos nuevos registrados en estado DETECTADO.
     */
    @Post('escanear')
    @AllowedIn(Permissions.INUTILIZACIONES.ESCANEAR)
    escanear(
        @Headers('authorization') auth: string,
        @Body() body: { idtalonario?: number, soloActivos?: boolean }
    ): Promise<DTEInutilizacion[]>{
        const idtalonario = body?.idtalonario != null ? Number(body.idtalonario) : undefined;
        if(idtalonario !== undefined && !Number.isInteger(idtalonario)) throw new HttpException({
            message: 'El talonario indicado no es válido'
        }, HttpStatus.BAD_REQUEST);

        return this.escanearSaltosSrv.escanear(
            { idtalonario, soloActivos: body?.soloActivos === true },
            this.jwtUtilSrv.extractJwtSub(auth)
        );
    }

}
