// La configuración de jest no resuelve los alias de tsconfig (@modulos/...); el servicio se reemplaza por un mock
jest.mock('@modulos/facturacion/inutilizaciones/services/escanear-saltos.service', () => ({ EscanearSaltosService: class {} }), { virtual: true });

import { InutilizacionTaskService } from './inutilizacion-task.service';

describe('InutilizacionTaskService', () => {
    let escanearSrv: { escanear: jest.Mock };
    let schedule: { addCronJob: jest.Mock };
    let config: { get: jest.Mock };
    let service: InutilizacionTaskService;

    const rango = (desde: number, hasta: number) => ({
        idtalonario: 221, codEstablecimiento: 1, codPuntoEmision: 2, tipoDocumento: 'FAC', nroDesde: desde, nroHasta: hasta
    });

    beforeEach(() => {
        delete process.env.INUTILIZACION_ESCANEO_DISABLED;
        escanearSrv = { escanear: jest.fn().mockResolvedValue([]) };
        schedule = { addCronJob: jest.fn() };
        config = { get: jest.fn().mockReturnValue(undefined) };
        service = new InutilizacionTaskService(escanearSrv as any, schedule as any, config as any);
        jest.spyOn((service as any).logger, 'log').mockImplementation(() => undefined);
        jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
        jest.spyOn((service as any).logger, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        schedule.addCronJob.mock.calls.forEach(([, job]) => job.stop());
        delete process.env.INUTILIZACION_ESCANEO_DISABLED;
    });

    it('programa el job con el cron por defecto (21:00)', () => {
        service.onModuleInit();
        expect(schedule.addCronJob).toHaveBeenCalledTimes(1);
        const [nombre, job] = schedule.addCronJob.mock.calls[0];
        expect(nombre).toBe('inutilizacionTask');
        expect(job.cronTime.source).toBe('0 0 21 * * *');
    });

    it('usa INUTILIZACION_ESCANEO_CRON si está configurado', () => {
        config.get.mockReturnValue('0 30 20 * * *');
        service.onModuleInit();
        expect(schedule.addCronJob.mock.calls[0][1].cronTime.source).toBe('0 30 20 * * *');
    });

    it('no programa ni escanea si está desactivado', async () => {
        process.env.INUTILIZACION_ESCANEO_DISABLED = 'TRUE';
        service.onModuleInit();
        await service.escanear();
        expect(schedule.addCronJob).not.toHaveBeenCalled();
        expect(escanearSrv.escanear).not.toHaveBeenCalled();
    });

    it('escanea solo talonarios activos y como sistema (idusuario null)', async () => {
        escanearSrv.escanear.mockResolvedValue([rango(24101, 24102), rango(30000, 30000)]);
        await service.escanear();
        expect(escanearSrv.escanear).toHaveBeenCalledWith({ soloActivos: true }, null);
        expect((service as any).logger.warn).toHaveBeenCalledWith(expect.stringContaining('2 rango(s) nuevo(s), 3 número(s)'));
    });

    it('no ejecuta dos escaneos superpuestos', async () => {
        let terminar!: () => void;
        escanearSrv.escanear.mockReturnValue(new Promise(res => terminar = () => res([])));
        const primero = service.escanear();
        await service.escanear();
        expect(escanearSrv.escanear).toHaveBeenCalledTimes(1);
        terminar();
        await primero;
        await service.escanear();
        expect(escanearSrv.escanear).toHaveBeenCalledTimes(2);
    });

    it('registra el error sin propagarlo y permite el siguiente escaneo', async () => {
        escanearSrv.escanear.mockRejectedValueOnce(new Error('conexión perdida'));
        await expect(service.escanear()).resolves.toBeUndefined();
        expect((service as any).logger.error).toHaveBeenCalledWith(expect.stringContaining('conexión perdida'));
        await service.escanear();
        expect(escanearSrv.escanear).toHaveBeenCalledTimes(2);
    });
});
