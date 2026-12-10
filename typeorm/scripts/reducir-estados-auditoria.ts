/**
 * Reduce los eventos de modificación (M) de public.evento_auditoria a los campos que cambiaron
 * y borra los que no tienen cambios. Usa AuditoriaDiffUtil, la misma regla que aplica
 * EventoAuditoriaUtil.registrar a los eventos nuevos.
 *
 * Uso:
 *   npm run auditoria:reducir-estados                     Procesa todos los eventos
 *   npm run auditoria:reducir-estados -- --dry-run        Muestra lo que haría, sin escribir
 *   npm run auditoria:reducir-estados -- --desde <id>     Retoma desde un id de evento
 *
 * Los registros (R) y las eliminaciones (E) no se modifican.
 * Es idempotente: puede ejecutarse varias veces y retomarse si se interrumpe.
 * Cada lote se confirma por separado, así que la tabla no queda bloqueada durante el proceso.
 * Los eventos con enteros mayores a 2^53 no se tocan: JavaScript los leería redondeados.
 *
 * IMPORTANTE: los cambios no se pueden deshacer. Hacer un respaldo de la tabla antes.
 * Los UPDATE y DELETE dejan espacio sin usar en la tabla: se recupera con la migración que pasa
 * las columnas a jsonb (reescribe la tabla) o con pg_repack / VACUUM FULL.
 */
import { config } from 'dotenv';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { AuditoriaDiffUtil, ValorJson } from '../../src/global/util/auditoria-diff.util';

//Ruta explícita: config() sin ruta lee el .env de la carpeta actual
config({ path: join(__dirname, '..', '..', '.env') });

const TAMANIO_LOTE = 5000;

interface FilaEvento {
    id: string;
    idtabla: number;
    operacion: string;
    estado_anterior: string;
    estado_nuevo: string;
}

const resumen = {
    procesados: 0,
    borrados: 0,
    reducidos: 0,
    omitidos: 0,
    bytesAntes: 0,
    bytesDespues: 0
};

async function main(){
    const args = process.argv.slice(2);
    const dryRun = args.includes('--dry-run');
    const indiceDesde = args.indexOf('--desde');
    const desde = indiceDesde >= 0 ? Number(args[indiceDesde + 1]) : 0;
    const opcionesValidas = args.every((a, i) => a == '--dry-run' || a == '--desde' || (i > 0 && args[i - 1] == '--desde'));
    if(!opcionesValidas || !Number.isInteger(desde) || desde < 0){
        console.error(`Opciones inválidas: ${args.join(' ')}`);
        console.error('Uso: npm run auditoria:reducir-estados -- [--dry-run] [--desde <id>]');
        process.exit(2);
    }

    console.log(`Modo: ${dryRun ? 'dry-run (no se escribe nada)' : 'procesar'}`);

    const datasource = new DataSource({
        type: 'postgres',
        host: process.env.PGHOST,
        port: Number(process.env.PGPORT),
        username: process.env.PGUSER,
        password: process.env.PGPASSWORD,
        database: process.env.PGDATABASE
    });
    await datasource.initialize();

    const inicio = Date.now();
    try{
        let ultimoId = String(Math.max(desde - 1, 0));
        while(true){
            const filas: FilaEvento[] = await datasource.query(`
                SELECT id, idtabla, operacion, estado_anterior::text AS estado_anterior, estado_nuevo::text AS estado_nuevo
                FROM public.evento_auditoria
                WHERE id > $1
                    AND operacion = 'M'
                    AND estado_anterior IS NOT NULL
                    AND estado_nuevo IS NOT NULL
                ORDER BY id
                LIMIT $2
            `, [ultimoId, TAMANIO_LOTE]);
            if(filas.length == 0) break;

            await procesarLote(datasource, filas, dryRun);
            resumen.procesados += filas.length;
            ultimoId = filas[filas.length - 1].id;
            console.log(
                `  hasta id ${ultimoId}: ${resumen.procesados} eventos M, ` +
                `${resumen.borrados} sin cambios, ${resumen.reducidos} reducidos, ${resumen.omitidos} omitidos`
            );
        }
    }finally{
        await datasource.destroy();
    }

    console.log('');
    console.log(`Resumen (${dryRun ? 'dry-run' : 'procesar'}) en ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
    const linea = (etiqueta: string, valor: string | number) => console.log(`  ${etiqueta.padEnd(40)} ${valor}`);
    linea('Eventos M revisados:', resumen.procesados);
    linea(dryRun ? 'A borrar (sin cambios):' : 'Borrados (sin cambios):', resumen.borrados);
    linea(dryRun ? 'A reducir:' : 'Reducidos:', resumen.reducidos);
    linea('Omitidos (enteros mayores a 2^53):', resumen.omitidos);
    linea('Estados afectados (JSON sin comprimir):', `${mb(resumen.bytesAntes)} → ${mb(resumen.bytesDespues)}`);
}

async function procesarLote(datasource: DataSource, filas: FilaEvento[], dryRun: boolean){
    const aBorrar: string[] = [];
    const aReducir = { ids: [] as string[], anteriores: [] as string[], nuevos: [] as string[] };

    for(const fila of filas){
        const anterior = parsear(fila.estado_anterior);
        const nuevo = parsear(fila.estado_nuevo);
        if(anterior === undefined || nuevo === undefined){
            resumen.omitidos++;
            console.warn(`  [OMITIDO] id ${fila.id}: tiene enteros mayores a 2^53`);
            continue;
        }
        const reducidos = AuditoriaDiffUtil.reducir(fila.idtabla, fila.operacion, anterior, nuevo);
        const bytesAntes = Buffer.byteLength(fila.estado_anterior) + Buffer.byteLength(fila.estado_nuevo);
        if(reducidos.sinCambios){
            aBorrar.push(fila.id);
            resumen.borrados++;
            resumen.bytesAntes += bytesAntes;
            continue;
        }
        //Ya reducido (ejecución anterior): no se vuelve a escribir
        if(AuditoriaDiffUtil.iguales(anterior, reducidos.anterior) && AuditoriaDiffUtil.iguales(nuevo, reducidos.nuevo)) continue;

        const anteriorTexto = JSON.stringify(reducidos.anterior);
        const nuevoTexto = JSON.stringify(reducidos.nuevo);
        aReducir.ids.push(fila.id);
        aReducir.anteriores.push(anteriorTexto);
        aReducir.nuevos.push(nuevoTexto);
        resumen.reducidos++;
        resumen.bytesAntes += bytesAntes;
        resumen.bytesDespues += Buffer.byteLength(anteriorTexto) + Buffer.byteLength(nuevoTexto);
    }

    if(dryRun || (aBorrar.length == 0 && aReducir.ids.length == 0)) return;

    await datasource.transaction(async manager => {
        if(aBorrar.length > 0)
            await manager.query(`DELETE FROM public.evento_auditoria WHERE id = ANY($1::bigint[])`, [aBorrar]);
        if(aReducir.ids.length > 0)
            await manager.query(`
                UPDATE public.evento_auditoria e
                SET estado_anterior = v.anterior::jsonb,
                    estado_nuevo = v.nuevo::jsonb
                FROM unnest($1::bigint[], $2::text[], $3::text[]) AS v(id, anterior, nuevo)
                WHERE e.id = v.id
            `, [aReducir.ids, aReducir.anteriores, aReducir.nuevos]);
    });
}

/**
 * Devuelve undefined si el JSON tiene enteros que JavaScript no representa con exactitud.
 */
function parsear(texto: string): ValorJson | undefined {
    let inseguro = false;
    const valor = JSON.parse(texto, (_clave, v) => {
        if(typeof v == 'number' && Number.isInteger(v) && !Number.isSafeInteger(v)) inseguro = true;
        return v;
    });
    return inseguro ? undefined : valor;
}

function mb(bytes: number): string {
    return `${(bytes / 1024 / 1024).toFixed(0)} MB`;
}

main().catch(e => {
    console.error('Error fatal:', e);
    process.exit(1);
});
