import { Logger } from "@nestjs/common";
import { EventoAuditoria } from "@database/entity/evento-auditoria.entity";
import { EventoAuditoriaUtil } from "@globalutil/evento-auditoria-util";
import { EntitySubscriberInterface, EventSubscriber, InsertEvent } from "typeorm";

/**
 * Garantiza que todo evento de auditoría se guarde reducido a los campos que cambiaron,
 * aunque se guarde con manager.save en lugar de EventoAuditoriaUtil.registrar.
 * Un subscriber no puede cancelar la inserción: una modificación sin cambios guardada así
 * queda solo con el identificador del registro, y se avisa en el log.
 */
@EventSubscriber()
export class EventoAuditoriaSubscriber implements EntitySubscriberInterface<EventoAuditoria> {

    private readonly logger = new Logger(EventoAuditoriaSubscriber.name);

    listenTo(){
        return EventoAuditoria;
    }

    beforeInsert(event: InsertEvent<EventoAuditoria>){
        const evento = event.entity;
        if(evento == null) return;
        if(!EventoAuditoriaUtil.reducirEstados(evento))
            this.logger.warn(
                `Evento de auditoría sin cambios guardado (tabla ${evento.idtabla}). ` +
                `Usar EventoAuditoriaUtil.registrar para no guardarlo.`
            );
    }
}
