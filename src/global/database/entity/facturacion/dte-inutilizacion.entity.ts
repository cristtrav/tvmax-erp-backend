import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Schemas } from "@database/meta/schemas";
import { TablaAuditoria } from "../tabla-auditoria.entity";
import { EventoAuditoria } from "../evento-auditoria.entity";
import { TIPO_DOCUMENTO, TipoDocumentoType } from "@database/types/facturacion/tipo-documento.type";
import { ESTADO_INUTILIZACION, EstadoInutilizacionType } from "@database/types/facturacion/estado-inutilizacion.type";
import { Talonario } from "./talonario.entity";

// numeric se lee como string desde pg; se convierte a number para operar con los rangos
const numericTransformer = {
    to: (value: number | null) => value,
    from: (value: string | null) => value == null ? null : Number(value),
};

/**
 * Rango de numeración de DE a inutilizar ante SIFEN (salto de numeración detectado).
 * Cada registro corresponde a un evento de inutilización: como máximo 1000 números
 * consecutivos de un mismo talonario.
 */
@Entity({schema: Schemas.FACTURACION, name: 'dte_inutilizacion'})
export class DTEInutilizacion {

    static readonly TABLA_AUDITORIA = new TablaAuditoria().initialize(45, 'Inutilización de numeración de DTE');

    /** Máximo de números por evento de inutilización admitido por SIFEN. */
    static readonly MAX_NUMEROS_POR_RANGO = 1000;

    /** Longitud máxima del motivo según el Manual Técnico de SIFEN. */
    static readonly MAX_LONGITUD_MOTIVO = 150;

    @PrimaryGeneratedColumn('identity', {generatedIdentity: 'BY DEFAULT'})
    id: number;

    @Column({nullable: false})
    idtalonario: number;

    @Column({name: 'tipo_documento', nullable: false, type: 'enum', enum: TIPO_DOCUMENTO})
    tipoDocumento: TipoDocumentoType;

    // Datos del talonario copiados al detectar, para que el evento sea reproducible
    @Column({name: 'nro_timbrado', nullable: false})
    nroTimbrado: number;

    @Column({name: 'cod_establecimiento', type: 'smallint', nullable: false})
    codEstablecimiento: number;

    @Column({name: 'cod_punto_emision', type: 'smallint', nullable: false})
    codPuntoEmision: number;

    @Column({name: 'nro_desde', type: 'numeric', precision: 7, scale: 0, nullable: false, transformer: numericTransformer})
    nroDesde: number;

    @Column({name: 'nro_hasta', type: 'numeric', precision: 7, scale: 0, nullable: false, transformer: numericTransformer})
    nroHasta: number;

    @Column({type: 'varchar', length: 150, nullable: false})
    motivo: string;

    @Column({nullable: false, type: 'enum', enum: ESTADO_INUTILIZACION, default: 'DETECTADO'})
    estado: EstadoInutilizacionType;

    @Column({name: 'fecha_hora_deteccion', type: 'timestamp with time zone', nullable: false})
    fechaHoraDeteccion: Date;

    /** null cuando lo detectó la tarea programada. */
    @Column({name: 'idusuario_deteccion', nullable: true})
    idusuarioDeteccion: number | null;

    /** Id del evento enviado a SIFEN (facturacion.seq_id_evento_sifen). */
    @Column({name: 'idevento_sifen', type: 'bigint', nullable: true})
    ideventoSifen: string | null;

    @Column({type: 'xml', nullable: true})
    xml: string | null;

    @Column({name: 'fecha_hora_envio', type: 'timestamp with time zone', nullable: true})
    fechaHoraEnvio: Date | null;

    @Column({name: 'idusuario_envio', nullable: true})
    idusuarioEnvio: number | null;

    @Column({type: 'text', nullable: true})
    observacion: string | null;

    @ManyToOne(() => Talonario)
    @JoinColumn({name: 'idtalonario'})
    talonario: Talonario;

    static getEventoAuditoria(
        idusuario: number,
        operacion: 'R' | 'M' | 'E',
        oldValue: DTEInutilizacion | null,
        newValue: DTEInutilizacion | null
    ): EventoAuditoria {
        const evento = new EventoAuditoria();
        evento.idusuario = idusuario;
        evento.operacion = operacion;
        evento.fechahora = new Date();
        evento.idtabla = DTEInutilizacion.TABLA_AUDITORIA.id;
        evento.estadoanterior = oldValue;
        evento.estadonuevo = newValue;
        return evento;
    }

}
