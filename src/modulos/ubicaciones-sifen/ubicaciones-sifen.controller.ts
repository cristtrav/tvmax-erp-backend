import { Controller, Get, Param, Query, UseFilters, UseGuards } from '@nestjs/common';
import { LoginGuard } from '@auth/guards/login.guard';
import { HttpExceptionFilter } from '@globalfilter/http-exception.filter';
import { UbicacionesSifenService } from './ubicaciones-sifen.service';
import { DepartamentoSifenType } from './types/departamento-sifen.type';
import { DistritoSifenType } from './types/distrito-sifen.type';
import { CiudadSifenType } from './types/ciudad-sifen.type';

@Controller('ubicacionessifen')
@UseFilters(HttpExceptionFilter)
// Datos de referencia usados en varios formularios: solo se exige sesión válida, sin permiso específico.
@UseGuards(LoginGuard)
export class UbicacionesSifenController {

    constructor(
        private ubicacionesSifenSrv: UbicacionesSifenService
    ){}

    @Get('departamentos')
    findAllDepartamentos(): DepartamentoSifenType[]{
        return this.ubicacionesSifenSrv.findAllDepartamentos();
    }

    @Get('departamentos/:codDepartamento/distritos')
    findDistritosByDepartamento(
        @Param('codDepartamento') codDepartamento: number
    ): DistritoSifenType[]{
        return this.ubicacionesSifenSrv.findDistritosByDepartamento(codDepartamento);
    }

    @Get('distritos/:codDistrito/ciudades')
    findCiudadesByDistrito(
        @Param('codDistrito') codDistrito: number
    ): CiudadSifenType[]{
        return this.ubicacionesSifenSrv.findCiudadesByDistrito(codDistrito);
    }

}
