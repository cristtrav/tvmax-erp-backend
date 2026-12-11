import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, LessThan, Repository, SelectQueryBuilder } from 'typeorm';
import { Request } from 'express';
import { EventoSeguridad } from '@database/entity/logs-seguridad/evento-seguridad.entity';
import { EventoSeguridadView } from '@database/view/logs-seguridad/evento-seguridad.view';
import { DEFINICION_TIPOS_EVENTO_SEGURIDAD, TipoEventoSeguridad } from '@auth/seguridad/tipo-evento-seguridad';

export interface RegistroEventoSeguridad {
    tipo: TipoEventoSeguridad;
    /** Puede venir de un token no verificado: se normaliza antes de guardar. */
    idusuario?: number | string | null;
    usuarioVerificado?: boolean;
    ciIntentado?: string | null;
    handler?: string | null;
    idfuncionalidades?: number[] | null;
    statusCode?: number | null;
    detalle?: { [name: string]: any } | null;
}

export interface ResumenEventosSeguridad {
    porTipo: { tipo: string, categoria: string, severidad: string, cantidad: number }[];
    topUsuarios: { idusuario: number, nombresusuario: string | null, apellidosusuario: string | null, ciusuario: string | null, cantidad: number }[];
    topIps: { ip: string, cantidad: number }[];
}

const MAX_INT4 = 2147483647;
const COLUMNAS_ORDENABLES = new Set([
    'id', 'fechahora', 'categoria', 'tipo', 'severidad', 'nombresusuario', 'ciintentado', 'metodo', 'ruta', 'ip', 'statuscode'
]);

@Injectable()
export class LogsSeguridadService {

    private readonly logger = new Logger(LogsSeguridadService.name);

    constructor(
        @InjectRepository(EventoSeguridad)
        private eventoRepo: Repository<EventoSeguridad>,
        @InjectRepository(EventoSeguridadView)
        private eventoViewRepo: Repository<EventoSeguridadView>
    ) { }

    /**
     * Registra el evento sin bloquear ni afectar al request: no se espera el insert
     * y cualquier error al guardar solo se escribe en el log del servidor.
     */
    registrar(registro: RegistroEventoSeguridad, request?: Request): void {
        try {
            const def = DEFINICION_TIPOS_EVENTO_SEGURIDAD[registro.tipo];
            const evento = new EventoSeguridad();
            evento.fechaHora = new Date();
            evento.categoria = def.categoria;
            evento.tipo = registro.tipo;
            evento.severidad = def.severidad;
            evento.idusuario = this.normalizarIdUsuario(registro.idusuario);
            evento.usuarioVerificado = evento.idusuario != null && (registro.usuarioVerificado ?? false);
            evento.ciIntentado = this.truncar(registro.ciIntentado, 20);
            evento.handler = this.truncar(registro.handler, 150);
            evento.idfuncionalidades = registro.idfuncionalidades?.length ? registro.idfuncionalidades : null;
            evento.statusCode = registro.statusCode ?? 403;
            evento.detalle = registro.detalle ?? null;
            if (registro.idusuario != null && evento.idusuario == null) {
                evento.detalle = { ...(evento.detalle ?? {}), subDeclarado: String(registro.idusuario).substring(0, 50) };
            }
            if (request) {
                evento.metodo = this.truncar(request.method, 10);
                evento.ruta = this.truncar(request.originalUrl ?? request.url, 500);
                evento.rutaPatron = this.truncar(request.route?.path, 255);
                evento.ip = this.truncar(request.ip ?? request.socket?.remoteAddress, 45);
                evento.userAgent = this.truncar(request.headers?.['user-agent'], 300);
            }
            this.eventoRepo.insert(evento).catch(e =>
                this.logger.error(`No se pudo registrar el evento de seguridad ${registro.tipo}: ${e?.message ?? e}`)
            );
        } catch (e) {
            this.logger.error(`Error al preparar el evento de seguridad ${registro?.tipo}: ${e?.message ?? e}`);
        }
    }

    /** Borra los eventos anteriores a la cantidad de días indicada. Devuelve la cantidad borrada. */
    async purgar(diasRetencion: number): Promise<number> {
        const limite = new Date();
        limite.setDate(limite.getDate() - diasRetencion);
        const result = await this.eventoRepo.delete({ fechaHora: LessThan(limite) });
        return result.affected ?? 0;
    }

    findAll(queries: { [name: string]: any }): Promise<EventoSeguridadView[]> {
        return this.getSelectQuery(queries, true).getMany();
    }

    count(queries: { [name: string]: any }): Promise<number> {
        return this.getSelectQuery(queries, false).getCount();
    }

    async resumen(queries: { [name: string]: any }): Promise<ResumenEventosSeguridad> {
        const alias = 'evento';
        const base = () => this.aplicarFiltros(this.eventoViewRepo.createQueryBuilder(alias), alias, queries);

        const porTipo = await base()
            .select(`${alias}.tipo`, 'tipo')
            .addSelect(`${alias}.categoria`, 'categoria')
            .addSelect(`${alias}.severidad`, 'severidad')
            .addSelect('COUNT(*)::int', 'cantidad')
            .groupBy(`${alias}.tipo`)
            .addGroupBy(`${alias}.categoria`)
            .addGroupBy(`${alias}.severidad`)
            .orderBy('cantidad', 'DESC')
            .getRawMany();

        const topUsuarios = await base()
            .select(`${alias}.idusuario`, 'idusuario')
            .addSelect(`${alias}.nombresusuario`, 'nombresusuario')
            .addSelect(`${alias}.apellidosusuario`, 'apellidosusuario')
            .addSelect(`${alias}.ciusuario`, 'ciusuario')
            .addSelect('COUNT(*)::int', 'cantidad')
            .andWhere(`${alias}.idusuario IS NOT NULL`)
            .groupBy(`${alias}.idusuario`)
            .addGroupBy(`${alias}.nombresusuario`)
            .addGroupBy(`${alias}.apellidosusuario`)
            .addGroupBy(`${alias}.ciusuario`)
            .orderBy('cantidad', 'DESC')
            .limit(5)
            .getRawMany();

        const topIps = await base()
            .select(`${alias}.ip`, 'ip')
            .addSelect('COUNT(*)::int', 'cantidad')
            .andWhere(`${alias}.ip IS NOT NULL`)
            .groupBy(`${alias}.ip`)
            .orderBy('cantidad', 'DESC')
            .limit(5)
            .getRawMany();

        return { porTipo, topUsuarios, topIps };
    }

    private getSelectQuery(queries: { [name: string]: any }, paginar: boolean): SelectQueryBuilder<EventoSeguridadView> {
        const alias = 'evento';
        const { offset, limit, sort } = queries;
        let query = this.aplicarFiltros(this.eventoViewRepo.createQueryBuilder(alias), alias, queries);
        if (paginar) {
            if (offset) query = query.skip(offset);
            if (limit) query = query.take(limit);
            const sortColumn = typeof sort === 'string' ? sort.substring(1) : null;
            if (sortColumn && COLUMNAS_ORDENABLES.has(sortColumn)) {
                const sortOrder: 'ASC' | 'DESC' = sort.charAt(0) === '-' ? 'DESC' : 'ASC';
                query = query.orderBy(`${alias}.${sortColumn}`, sortOrder);
            } else {
                query = query.orderBy(`${alias}.fechahora`, 'DESC');
            }
        }
        return query;
    }

    private aplicarFiltros(
        query: SelectQueryBuilder<EventoSeguridadView>,
        alias: string,
        queries: { [name: string]: any }
    ): SelectQueryBuilder<EventoSeguridadView> {
        const { categoria, tipo, severidad, idusuario, ip, fechahoradesde, fechahorahasta, search } = queries;
        const filtroLista = (columna: string, valor: any) => {
            if (valor == null || valor === '') return;
            const param = `p_${columna}`;
            if (Array.isArray(valor)) query = query.andWhere(`${alias}.${columna} IN (:...${param})`, { [param]: valor });
            else query = query.andWhere(`${alias}.${columna} = :${param}`, { [param]: valor });
        };
        filtroLista('categoria', categoria);
        filtroLista('tipo', tipo);
        filtroLista('severidad', severidad);
        filtroLista('idusuario', idusuario);
        filtroLista('ip', ip);
        if (fechahoradesde) query = query.andWhere(`${alias}.fechahora >= :fechahoradesde`, { fechahoradesde });
        if (fechahorahasta) query = query.andWhere(`${alias}.fechahora <= :fechahorahasta`, { fechahorahasta });
        if (search) {
            const texto = `%${String(search).toLowerCase()}%`;
            query = query.andWhere(new Brackets(qb => {
                if (!Number.isNaN(Number(search))) qb.orWhere(`${alias}.id = :idsearch`, { idsearch: search });
                qb.orWhere(`LOWER(${alias}.nombresusuario) LIKE :texto`, { texto });
                qb.orWhere(`LOWER(${alias}.apellidosusuario) LIKE :texto`, { texto });
                qb.orWhere(`LOWER(${alias}.ciusuario) LIKE :texto`, { texto });
                qb.orWhere(`LOWER(${alias}.ciintentado) LIKE :texto`, { texto });
                qb.orWhere(`LOWER(${alias}.ruta) LIKE :texto`, { texto });
                qb.orWhere(`LOWER(${alias}.ip) LIKE :texto`, { texto });
                qb.orWhere(`LOWER(${alias}.funcionalidades) LIKE :texto`, { texto });
            }));
        }
        return query;
    }

    private normalizarIdUsuario(id: any): number | null {
        const n = Number(id);
        return Number.isInteger(n) && n > 0 && n <= MAX_INT4 ? n : null;
    }

    private truncar(valor: any, largo: number): string | null {
        if (valor == null) return null;
        return String(valor).substring(0, largo);
    }
}
