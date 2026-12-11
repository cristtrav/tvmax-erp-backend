import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";
import { Schemas } from "@database/meta/schemas";

/**
 * Evento de seguridad (autenticación / autorización fallida).
 * Registrar con LogsSeguridadService.registrar, nunca directamente.
 * La carpeta no se llama "logs" porque .gitignore ignora ese nombre.
 */
@Entity({ schema: Schemas.LOGS, name: 'evento_seguridad' })
export class EventoSeguridad {

    @PrimaryGeneratedColumn('identity', { type: 'bigint', generatedIdentity: 'BY DEFAULT' })
    id: string;

    @Column({ name: 'fecha_hora', type: 'timestamp without time zone' })
    fechaHora: Date;

    @Column({ length: 20 })
    categoria: string;

    @Column({ length: 40 })
    tipo: string;

    @Column({ length: 12 })
    severidad: string;

    @Column({ type: 'integer', nullable: true })
    idusuario: number | null;

    @Column({ name: 'usuario_verificado', default: false })
    usuarioVerificado: boolean;

    @Column({ name: 'ci_intentado', type: 'varchar', length: 20, nullable: true })
    ciIntentado: string | null;

    @Column({ type: 'varchar', length: 10, nullable: true })
    metodo: string | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    ruta: string | null;

    @Column({ name: 'ruta_patron', type: 'varchar', length: 255, nullable: true })
    rutaPatron: string | null;

    @Column({ type: 'varchar', length: 150, nullable: true })
    handler: string | null;

    @Column({ type: 'integer', array: true, nullable: true })
    idfuncionalidades: number[] | null;

    @Column({ name: 'status_code', type: 'smallint', nullable: true })
    statusCode: number | null;

    @Column({ type: 'varchar', length: 45, nullable: true })
    ip: string | null;

    @Column({ name: 'user_agent', type: 'varchar', length: 300, nullable: true })
    userAgent: string | null;

    @Column({ type: 'json', nullable: true })
    detalle: { [name: string]: any } | null;
}
