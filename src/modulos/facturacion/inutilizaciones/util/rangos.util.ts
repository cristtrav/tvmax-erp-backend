export type Rango = { desde: number; hasta: number };

/**
 * Devuelve las partes de `rango` que no están cubiertas por ninguno de `cubiertos`.
 * Ejemplo: [10-20] menos [12-13, 18-25] => [10-11, 14-17]
 */
export function restarRangos(rango: Rango, cubiertos: Rango[]): Rango[] {
    const ordenados = cubiertos
        .filter(c => c.hasta >= rango.desde && c.desde <= rango.hasta)
        .sort((a, b) => a.desde - b.desde);

    const resultado: Rango[] = [];
    let cursor = rango.desde;
    for (const c of ordenados) {
        if (c.desde > cursor) resultado.push({ desde: cursor, hasta: Math.min(c.desde - 1, rango.hasta) });
        cursor = Math.max(cursor, c.hasta + 1);
        if (cursor > rango.hasta) break;
    }
    if (cursor <= rango.hasta) resultado.push({ desde: cursor, hasta: rango.hasta });
    return resultado;
}

/**
 * Parte un rango en bloques de como máximo `maximo` números.
 * Ejemplo: [1-2500] con máximo 1000 => [1-1000, 1001-2000, 2001-2500]
 */
export function partirRango(rango: Rango, maximo: number): Rango[] {
    const resultado: Rango[] = [];
    for (let desde = rango.desde; desde <= rango.hasta; desde += maximo) {
        resultado.push({ desde, hasta: Math.min(desde + maximo - 1, rango.hasta) });
    }
    return resultado;
}
