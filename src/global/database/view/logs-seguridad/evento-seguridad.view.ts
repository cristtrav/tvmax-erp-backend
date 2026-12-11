import { ViewColumn, ViewEntity } from "typeorm";
import { Schemas } from "@database/meta/schemas";

@ViewEntity({
    schema: Schemas.LOGS,
    name: 'vw_evento_seguridad',
    expression: 'SELECT * FROM logs.vw_evento_seguridad'
})
export class EventoSeguridadView {

    @ViewColumn()
    id: string;

    @ViewColumn()
    fechahora: Date;

    @ViewColumn()
    categoria: string;

    @ViewColumn()
    tipo: string;

    @ViewColumn()
    severidad: string;

    @ViewColumn()
    idusuario: number | null;

    @ViewColumn()
    usuarioverificado: boolean;

    @ViewColumn()
    nombresusuario: string | null;

    @ViewColumn()
    apellidosusuario: string | null;

    @ViewColumn()
    ciusuario: string | null;

    @ViewColumn()
    ciintentado: string | null;

    @ViewColumn()
    metodo: string | null;

    @ViewColumn()
    ruta: string | null;

    @ViewColumn()
    rutapatron: string | null;

    @ViewColumn()
    handler: string | null;

    @ViewColumn()
    idfuncionalidades: number[] | null;

    @ViewColumn()
    funcionalidades: string | null;

    @ViewColumn()
    statuscode: number | null;

    @ViewColumn()
    ip: string | null;

    @ViewColumn()
    useragent: string | null;

    @ViewColumn()
    detalle: { [name: string]: any } | null;
}
