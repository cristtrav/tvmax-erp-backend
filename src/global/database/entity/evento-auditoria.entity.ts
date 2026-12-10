import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

/**
 * Guardar con EventoAuditoriaUtil.registrar: en las modificaciones (M) deja solo los campos que
 * cambiaron, más el identificador del registro, y no guarda las que no tienen cambios.
 * EventoAuditoriaSubscriber reduce también los eventos guardados con manager.save.
 * Ver AuditoriaDiffUtil.
 */
@Entity({name: 'evento_auditoria'})
export class EventoAuditoria {

    @PrimaryGeneratedColumn('identity', {generatedIdentity: "BY DEFAULT"})
    id: number;

    @Column({
        name: 'fecha_hora',
        type: 'timestamp without time zone'
    })
    fechahora: Date

    @Column()
    idusuario: number;

    @Column()
    idtabla: number;

    @Column({length: 1})
    operacion: 'R' | 'M' | 'E';
    
    @Column({
        name: 'estado_anterior',
        type: 'json'
    })
    estadoanterior: {[param: string]: any};

    @Column({
        name: 'estado_nuevo',
        type: 'json'
    })
    estadonuevo: {[param: string]: any};
}