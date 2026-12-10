import { EventoAuditoria } from "@database/entity/evento-auditoria.entity";
import { TablasAuditoriaList } from "@database/tablas-auditoria.list";
import { EntityManager } from "typeorm";
import { AuditoriaDiffUtil } from "./auditoria-diff.util";

export class EventoAuditoriaUtil{

    /**
     * Guarda el evento de auditoría. En las modificaciones (M) guarda solo los campos que
     * cambiaron, y si no cambió ninguno no guarda nada y devuelve null.
     * Usar siempre en lugar de manager.save(evento).
     */
    public static async registrar(manager: EntityManager, evento: EventoAuditoria): Promise<EventoAuditoria | null> {
        if(!this.reducirEstados(evento)) return null;
        return manager.save(evento);
    }

    /**
     * Deja en el evento solo los campos que cambiaron. Devuelve false si es una modificación sin cambios.
     */
    public static reducirEstados(evento: EventoAuditoria): boolean {
        const reducidos = AuditoriaDiffUtil.reducir(evento.idtabla, evento.operacion, evento.estadoanterior, evento.estadonuevo);
        evento.estadoanterior = reducidos.anterior;
        evento.estadonuevo = reducidos.nuevo;
        return !reducidos.sinCambios;
    }

    public static getEventoAuditoria(
        idtabla: number,
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any): EventoAuditoria {
        const evento = new EventoAuditoria();
        evento.idtabla = idtabla;
        evento.fechahora = new Date();
        evento.idusuario = idusuario;
        evento.operacion = operacion;
        evento.estadoanterior = oldValue;
        evento.estadonuevo = newValue;
        return evento;
    }

    public static getEventoAuditoriaVenta(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any): EventoAuditoria{
            return this.getEventoAuditoria(TablasAuditoriaList.VENTA.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaDetalleVenta(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any): EventoAuditoria{
            return this.getEventoAuditoria(TablasAuditoriaList.DETALLEVENTA.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaCuota(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any): EventoAuditoria{
            return this.getEventoAuditoria(TablasAuditoriaList.CUOTAS.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaCobro(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any
    ): EventoAuditoria{
        return this.getEventoAuditoria(TablasAuditoriaList.COBROS.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaUsuario(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any
    ): EventoAuditoria{
        return this.getEventoAuditoria(TablasAuditoriaList.USUARIOS.id, idusuario, operacion, oldValue, newValue);
    };

    public static getEventoAuditoriaPermisos(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any
    ): EventoAuditoria{
        return this.getEventoAuditoria(TablasAuditoriaList.PERMISOS.id, idusuario, operacion, oldValue, newValue);
    };

    public static getEventoAuditoriaFormatosFacturas(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any
    ){
        return this.getEventoAuditoria(TablasAuditoriaList.FORMATOSFACTURAS.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaTiposMateriales(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any
    ){
        return this.getEventoAuditoria(TablasAuditoriaList.TIPOMATERIAL.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaMaterial(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any
    ){
        return this.getEventoAuditoria(TablasAuditoriaList.MATERIAL.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaMovimientoMaterial(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any
    ){
        return this.getEventoAuditoria(TablasAuditoriaList.MOVIMIENTOMATERIAL.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaDetalleMovimientoMaterial(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any
    ){
        return this.getEventoAuditoria(TablasAuditoriaList.DETALLEMOVIMIENTOMATERIAL.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaExistencia(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any
    ){
        return this.getEventoAuditoria(TablasAuditoriaList.EXISTENCIA.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaUsuarioDeposito(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: any,
        newValue: any
    ){
        return this.getEventoAuditoria(TablasAuditoriaList.USUARIODEPOSITO.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaSorteos(
        idusuario: number,
        operacion: OperacionType,
        oldValue: any,
        newValue: any
    ){
        return this.getEventoAuditoria(TablasAuditoriaList.SORTEOS.id, idusuario, operacion, oldValue, newValue);
    }

    public static getEventoAuditoriaPremios(
        idusuario: number,
        operacion: OperacionType,
        oldValue: any,
        newValue: any
    ){
        return this.getEventoAuditoria(TablasAuditoriaList.PREMIOS.id, idusuario, operacion, oldValue, newValue);
    }

}

type OperacionType = 'R' | 'M' | 'E';