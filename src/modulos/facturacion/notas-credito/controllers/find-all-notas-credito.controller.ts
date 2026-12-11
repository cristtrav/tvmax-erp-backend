import { Controller, Get, Query, UseFilters, UseGuards } from '@nestjs/common';
import { LoginGuard } from '@auth/guards/login.guard';
import { AllowedInGuard } from '@auth/guards/allowed-in.guard';
import { AllowedIn } from '@auth/decorators/allowed-in.decorator';
import { Permissions } from '@auth/permission.list';
import { FindAllNotasCreditoService } from '../services/find-all-notas-credito.service';
import { NotaCreditoView } from '@database/view/facturacion/nota-credito.view';
import { QueriesType } from '../types/queries-type';
import { HttpExceptionFilter } from '@globalfilter/http-exception.filter';

@Controller('notascredito')
@UseFilters(HttpExceptionFilter)
@UseGuards(LoginGuard, AllowedInGuard)
export class FindAllNotasCreditoController {

    constructor(
        private findAllService: FindAllNotasCreditoService
    ){}

    @Get()
    @AllowedIn(Permissions.NOTASCREDITO.CONSULTAR)
    get(@Query() queries: QueriesType): Promise<NotaCreditoView[]>{
        return this.findAllService.findAll(queries);
    }

}
