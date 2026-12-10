/**
 * Reduce los estados de un evento de auditoría a los campos que cambiaron.
 *
 * - Solo actúa sobre las modificaciones (M) con ambos estados. Los registros (R) y las
 *   eliminaciones (E) se guardan completos: el estado inicial más la serie de cambios permite
 *   reconstruir la historia de un registro.
 * - Compara los estados tal como se guardan (serializados a JSON), así una fecha o un decimal
 *   iguales no cuentan como cambio aunque sean objetos distintos.
 * - En los objetos anidados deja solo lo que cambió, más su 'id'. Los arreglos que cambian
 *   se guardan completos.
 * - Siempre conserva las claves que identifican el registro (ver getClavesIdentificador).
 *
 * La usan EventoAuditoriaUtil.registrar, EventoAuditoriaSubscriber y el script
 * typeorm/scripts/reducir-estados-auditoria.ts. No depende de otros módulos para poder
 * usarse desde el script y desde los tests.
 */

export type ValorJson = null | boolean | number | string | ValorJson[] | ObjetoJson;
export interface ObjetoJson { [clave: string]: ValorJson }

export interface EstadosReducidos {
    anterior: any;
    nuevo: any;
    /** Modificación sin ningún campo cambiado. anterior y nuevo quedan solo con el identificador. */
    sinCambios: boolean;
}

/**
 * Claves que identifican el registro cuando el estado no tiene 'id', por id de tabla_auditoria.
 */
const IDENTIFICADORES_SIN_ID: Record<number, string[]> = {
    8: ['idusuario'],                  // Usuarios (eventos de permisos)
    9: ['nroTimbrado'],                // Talonario / Timbrados
    26: ['idmaterial', 'iddeposito'],  // Existencias de Materiales
    38: ['idventa']                    // Documento Tributario Electrónico (DTE)
};

export class AuditoriaDiffUtil {

    static reducir(idtabla: number, operacion: string, anterior: any, nuevo: any): EstadosReducidos {
        if(operacion != 'M' || anterior == null || nuevo == null) return { anterior, nuevo, sinCambios: false };
        const estadoAnterior = this.normalizar(anterior);
        const estadoNuevo = this.normalizar(nuevo);
        if(!this.esObjeto(estadoAnterior) || !this.esObjeto(estadoNuevo)) return { anterior, nuevo, sinCambios: false };

        const { difAnterior, difNuevo } = this.diferencias(estadoAnterior, estadoNuevo);
        return {
            anterior: { ...this.getIdentificador(idtabla, estadoAnterior), ...difAnterior },
            nuevo: { ...this.getIdentificador(idtabla, estadoNuevo), ...difNuevo },
            sinCambios: Object.keys(difAnterior).length == 0 && Object.keys(difNuevo).length == 0
        };
    }

    /**
     * Compara dos objetos y devuelve, de cada lado, solo las claves cuyo valor cambió.
     * Una clave que existe en un solo lado aparece solo en ese lado.
     */
    static diferencias(anterior: ObjetoJson, nuevo: ObjetoJson): { difAnterior: ObjetoJson, difNuevo: ObjetoJson } {
        const difAnterior: ObjetoJson = {};
        const difNuevo: ObjetoJson = {};
        const claves = new Set([...Object.keys(anterior), ...Object.keys(nuevo)]);
        for(const clave of claves){
            const enAnterior = Object.prototype.hasOwnProperty.call(anterior, clave);
            const enNuevo = Object.prototype.hasOwnProperty.call(nuevo, clave);
            const valorAnterior = anterior[clave];
            const valorNuevo = nuevo[clave];
            if(enAnterior && enNuevo && this.iguales(valorAnterior, valorNuevo)) continue;

            if(enAnterior && enNuevo && this.esObjeto(valorAnterior) && this.esObjeto(valorNuevo)){
                const sub = this.diferencias(valorAnterior, valorNuevo);
                difAnterior[clave] = 'id' in valorAnterior ? { id: valorAnterior.id, ...sub.difAnterior } : sub.difAnterior;
                difNuevo[clave] = 'id' in valorNuevo ? { id: valorNuevo.id, ...sub.difNuevo } : sub.difNuevo;
            }else{
                if(enAnterior) difAnterior[clave] = valorAnterior;
                if(enNuevo) difNuevo[clave] = valorNuevo;
            }
        }
        return { difAnterior, difNuevo };
    }

    static iguales(a: ValorJson, b: ValorJson): boolean {
        if(a === b) return true;
        if(Array.isArray(a) || Array.isArray(b)){
            if(!Array.isArray(a) || !Array.isArray(b) || a.length != b.length) return false;
            return a.every((valor, i) => this.iguales(valor, b[i]));
        }
        if(!this.esObjeto(a) || !this.esObjeto(b)) return false;
        const clavesA = Object.keys(a);
        if(clavesA.length != Object.keys(b).length) return false;
        return clavesA.every(clave => Object.prototype.hasOwnProperty.call(b, clave) && this.iguales(a[clave], b[clave]));
    }

    static getIdentificador(idtabla: number, estado: ObjetoJson): ObjetoJson {
        const identificador: ObjetoJson = {};
        for(const clave of this.getClavesIdentificador(idtabla, estado))
            if(Object.prototype.hasOwnProperty.call(estado, clave)) identificador[clave] = estado[clave];
        return identificador;
    }

    static getClavesIdentificador(idtabla: number, estado: ObjetoJson): string[] {
        if('id' in estado) return ['id'];
        return IDENTIFICADORES_SIN_ID[idtabla] ?? [];
    }

    /**
     * Convierte el valor a lo que se guarda en la columna: el driver de Postgres usa JSON.stringify
     * (fechas a texto ISO, se omiten las propiedades undefined y las funciones).
     */
    static normalizar(valor: any): ValorJson {
        const json = JSON.stringify(valor);
        return json === undefined ? null : JSON.parse(json);
    }

    static esObjeto(valor: ValorJson): valor is ObjetoJson {
        return valor != null && typeof valor == 'object' && !Array.isArray(valor);
    }
}
