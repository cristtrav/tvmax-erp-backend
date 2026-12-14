import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { EscanearSaltosService } from '@modulos/facturacion/inutilizaciones/services/escanear-saltos.service';

/**
 * Escanea periódicamente los talonarios electrónicos activos en busca de saltos de numeración
 * y los registra en facturacion.dte_inutilizacion en estado DETECTADO.
 * Solo detecta: la comunicación a SIFEN la hace un usuario desde la pantalla de inutilizaciones.
 * Variables de entorno:
 *  - INUTILIZACION_ESCANEO_CRON (por defecto todos los días a las 21:00)
 *  - INUTILIZACION_ESCANEO_DISABLED=TRUE para desactivarla
 */
@Injectable()
export class InutilizacionTaskService implements OnModuleInit {

    private readonly logger = new Logger(InutilizacionTaskService.name);
    private ejecutando: boolean = false;

    constructor(
        private escanearSaltosSrv: EscanearSaltosService,
        private schedule: SchedulerRegistry,
        private configService: ConfigService
    ) { }

    onModuleInit() {
        if (this.isDisabled()) {
            this.logger.log('inutilizacionTask desactivado (INUTILIZACION_ESCANEO_DISABLED)');
            return;
        }
        const cronExp = this.configService.get<string>('INUTILIZACION_ESCANEO_CRON') || '0 0 21 * * *';
        const job = new CronJob(cronExp, () => this.escanear());
        this.schedule.addCronJob('inutilizacionTask', job);
        job.start();
        this.logger.log(`inutilizacionTask programado para ejecutarse con: ${cronExp}`);
    }

    async escanear() {
        if (this.isDisabled()) return;
        if (this.ejecutando) {
            this.logger.log('El escaneo de saltos anterior todavía está ejecutándose');
            return;
        }
        this.ejecutando = true;
        try {
            const nuevos = await this.escanearSaltosSrv.escanear({ soloActivos: true }, null);
            if (nuevos.length == 0) {
                this.logger.log('Escaneo de saltos de numeración: sin saltos nuevos');
                return;
            }
            const numeros = nuevos.reduce((acc, n) => acc + n.nroHasta - n.nroDesde + 1, 0);
            this.logger.warn(`Escaneo de saltos de numeración: ${nuevos.length} rango(s) nuevo(s), ${numeros} número(s)`);
            for (const n of nuevos) {
                const serie = `${`${n.codEstablecimiento}`.padStart(3, '0')}-${`${n.codPuntoEmision}`.padStart(3, '0')}`;
                this.logger.warn(`  talonario ${n.idtalonario} (${serie} ${n.tipoDocumento}): ${n.nroDesde}-${n.nroHasta}`);
            }
        } catch (e) {
            this.logger.error(`Error al escanear saltos de numeración: ${e?.message ?? e}`);
        } finally {
            this.ejecutando = false;
        }
    }

    private isDisabled(): boolean {
        return process.env.INUTILIZACION_ESCANEO_DISABLED == 'TRUE';
    }
}
