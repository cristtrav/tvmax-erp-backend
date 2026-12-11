import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { LogsSeguridadService } from '@modulos/logs-seguridad/logs-seguridad.service';

/**
 * Borra periódicamente los eventos de logs.evento_seguridad más antiguos que la retención configurada.
 * Variables de entorno:
 *  - LOG_SEGURIDAD_RETENCION_DIAS (por defecto 180)
 *  - LOG_SEGURIDAD_PURGA_CRON (por defecto todos los días a las 03:30)
 *  - LOG_SEGURIDAD_PURGA_DISABLED=TRUE para desactivarla
 */
@Injectable()
export class PurgaLogsSeguridadTaskService implements OnModuleInit {

    private readonly logger = new Logger(PurgaLogsSeguridadTaskService.name);

    constructor(
        private logsSeguridadSrv: LogsSeguridadService,
        private schedule: SchedulerRegistry,
        private configService: ConfigService
    ) { }

    onModuleInit() {
        const cronExp = this.configService.get<string>('LOG_SEGURIDAD_PURGA_CRON') || '0 30 3 * * *';
        const job = new CronJob(cronExp, () => this.purgar());
        this.schedule.addCronJob('purgaLogsSeguridadTask', job);
        job.start();
        this.logger.log(`purgaLogsSeguridadTask programado para ejecutarse con: ${cronExp}`);
    }

    async purgar() {
        if (process.env.LOG_SEGURIDAD_PURGA_DISABLED == 'TRUE') return;
        const dias = Number(this.configService.get('LOG_SEGURIDAD_RETENCION_DIAS'));
        const diasRetencion = Number.isInteger(dias) && dias > 0 ? dias : 180;
        try {
            const borrados = await this.logsSeguridadSrv.purgar(diasRetencion);
            this.logger.log(`Eventos de seguridad borrados (más de ${diasRetencion} días): ${borrados}`);
        } catch (e) {
            this.logger.error(`Error al purgar eventos de seguridad: ${e?.message ?? e}`);
        }
    }
}
