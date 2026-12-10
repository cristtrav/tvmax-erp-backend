# Auditoría: guardar solo los campos que cambiaron

- **Estado:** Implementado (pendiente de deploy y de ejecutar el script en producción)
- **Rama:** `refactor/eventos-auditoria`
- **Fecha:** 2026-12-10

---

## 1. Objetivo

En `public.evento_auditoria`, las columnas `estado_anterior` y `estado_nuevo` guardaban el
objeto completo en cada modificación, aunque solo cambiara un campo. Se busca:

1. Que las modificaciones (`M`) guarden solo los campos que cambiaron, más el identificador
   del registro.
2. Que no se guarden las modificaciones sin ningún cambio.
3. Procesar los eventos existentes con un script npm.

La comparación se hace **en el código** (TypeScript), no con triggers de base de datos.

---

## 2. Diagnóstico (base de datos local `tvmax-erp`)

| Dato | Valor |
|---|---|
| Filas en `evento_auditoria` | 4.535.865 |
| Tamaño de la tabla | 9.178 MB (heap 5.190 MB, TOAST 3.750 MB, índices 194 MB) |
| Eventos por operación | `M`: 3.685.514 · `R`: 847.196 · `E`: 3.155 |
| Claves por evento `M` | ~11,7 en promedio, de las que cambian ~0,9 |
| Eventos `M` sin ningún cambio | 916.837 (~25 %) |
| Tabla con más eventos `M` | DTE (38): 3.250.742, sobre todo reintentos de envío de email |
| Objetos que dependen de la tabla | solo la vista `vw_eventos_auditoria` |
| Triggers o funciones que usan las columnas | ninguno |
| Otros sistemas que escriben en la base | ninguno |

### Eventos sin `id`

En algunas tablas el estado no tiene `id`. Si se quitaran todas las claves que no cambiaron,
se perdería a qué registro corresponde el evento:

| Tabla (`idtabla`) | Eventos sin `id` | Identificador usado |
|---|---|---|
| Usuarios (8), eventos de permisos | 59 | `idusuario` |
| Talonario / Timbrados (9) | 1 | `nroTimbrado` |
| Existencias de Materiales (26) | 4.867 | `idmaterial` + `iddeposito` |
| DTE (38), eventos antiguos | 233.489 | `idventa` |

---

## 3. Reglas de reducción

Están en `AuditoriaDiffUtil.reducir` (`src/global/util/auditoria-diff.util.ts`):

- **Solo se reducen las modificaciones (`M`) que tienen los dos estados.** Los registros (`R`)
  y las eliminaciones (`E`) se guardan completos. Así, el estado inicial más la serie de
  cambios permite reconstruir la historia de un registro.
- **Se compara lo que se guarda.** Antes de comparar, los estados se normalizan con
  `JSON.stringify`, igual que hace el driver de Postgres al guardar. Una fecha igual en dos
  objetos `Date` distintos, o una propiedad `undefined`, no cuentan como cambio.
- **Objetos anidados** (por ejemplo `venta` en los DTE): se comparan de forma recursiva y se
  deja solo lo que cambió, más su `id`.
- **Arreglos:** si cambian, se guardan completos en los dos estados.
- **Claves que existen en un solo estado:** aparecen solo en ese estado.
- **Identificador:** siempre se conserva `id`. Si no hay `id`, se usan las claves de la tabla
  del punto 2 (`IDENTIFICADORES_SIN_ID`).
- **Sin cambios:** si no cambió ninguna clave, el resultado se marca `sinCambios` y el evento
  no se guarda (o se borra, en el script).
- La función es **idempotente**: aplicarla a un evento ya reducido da el mismo resultado.

Ejemplo (Cuotas):

```jsonc
// antes
"estado_anterior": {"id": 1037507, "monto": 30000, "pagado": false, "idsuscripcion": 105142, ...}
"estado_nuevo":    {"id": 1037507, "monto": 30000, "pagado": true,  "idsuscripcion": 105142, ...}
// después
"estado_anterior": {"id": 1037507, "pagado": false}
"estado_nuevo":    {"id": 1037507, "pagado": true}
```

---

## 4. Componentes

### 4.1 `AuditoriaDiffUtil` (`src/global/util/auditoria-diff.util.ts`)

Es la regla de comparación. No depende de otros módulos, para poder usarla desde la
aplicación, desde el script y desde los tests. Tests:
`src/global/util/auditoria-diff.util.spec.ts` (`npx jest global/util/auditoria-diff`).

### 4.2 `EventoAuditoriaUtil.registrar` (`src/global/util/evento-auditoria-util.ts`)

```ts
await EventoAuditoriaUtil.registrar(manager, Cuota.getEventoAuditoria(idusuario, 'M', oldCuota, cuota));
```

Reduce el evento y lo guarda con el `manager` recibido, dentro de la misma transacción. Si es
una modificación sin cambios, no guarda nada y devuelve `null`.

**Es la forma de guardar eventos de auditoría.** Las 164 llamadas que había,
`manager.save(X.getEventoAuditoria(...))` en 49 archivos, se cambiaron a `registrar`.

### 4.3 `EventoAuditoriaSubscriber` (`src/global/database/subscriber/evento-auditoria.subscriber.ts`)

Es un subscriber de TypeORM (`beforeInsert`), registrado en `src/global/config/database.config.ts`.
Garantiza que todo evento se guarde reducido, aunque alguien use `manager.save` directamente.

Un subscriber **no puede cancelar una inserción**. Si llega un evento sin cambios, se guarda
solo con el identificador y se registra un aviso en el log:

```
WARN [EventoAuditoriaSubscriber] Evento de auditoría sin cambios guardado (tabla 15).
Usar EventoAuditoriaUtil.registrar para no guardarlo.
```

Si aparece este aviso, hay que cambiar ese `manager.save` por `registrar`.

### 4.4 Script `npm run auditoria:reducir-estados` (`typeorm/scripts/reducir-estados-auditoria.ts`)

Procesa los eventos existentes con la misma `AuditoriaDiffUtil`.

```
npm run auditoria:reducir-estados -- --dry-run      # muestra lo que haría, sin escribir
npm run auditoria:reducir-estados                   # procesa todos los eventos
npm run auditoria:reducir-estados -- --desde <id>   # retoma desde un id de evento
```

- Lee los eventos `M` con los dos estados, en lotes de 5.000 por id.
- Borra los que no tienen cambios y actualiza los que se pueden reducir. Cada lote es una
  transacción propia, así que la tabla no queda bloqueada.
- Es idempotente: los eventos ya reducidos no se vuelven a escribir. Se puede interrumpir y
  volver a ejecutar.
- No toca los eventos con enteros mayores a 2^53, porque JavaScript los leería redondeados.
  Los informa como `[OMITIDO]` (en la copia local no hay ninguno).

Resultado del dry-run en la copia local (~4 minutos):

```
Eventos M revisados:                     3685030
A borrar (sin cambios):                  916837
A reducir:                               2763326
Omitidos (enteros mayores a 2^53):       0
Estados afectados (JSON sin comprimir):  10298 MB → 385 MB
```

---

## 5. Cómo guardar un evento de auditoría (código nuevo)

```ts
await this.datasource.transaction(async manager => {
    const oldCuota = { ...cuota };
    cuota.pagado = true;
    await manager.save(cuota);
    await EventoAuditoriaUtil.registrar(manager, EventoAuditoriaUtil.getEventoAuditoriaCuota(idusuario, 'M', oldCuota, cuota));
});
```

- Usar `registrar`, no `manager.save(evento)`.
- **Copiar el estado anterior antes de modificar el objeto.** `{ ...x }` es una copia
  superficial: si se modifica algo **dentro** de un objeto anidado (por ejemplo un elemento
  de `venta.detalles`), el cambio aparece en los dos estados y no se detecta. En ese caso,
  usar `structuredClone(x)`. Se revisaron las 70 copias `{ ...x }` existentes y ninguna tiene
  este problema.
- No guardar varios eventos en un solo `save([...])`. No hay casos hoy, y `registrar` recibe
  un evento por vez.
- Si se agrega una tabla de auditoría cuyo estado no tiene `id`, agregar su identificador en
  `IDENTIFICADORES_SIN_ID` (`auditoria-diff.util.ts`).

---

## 6. Por qué en el código y no con triggers

Primero se implementó y probó una versión con funciones PL/pgSQL y un trigger `BEFORE INSERT`.
Dio exactamente los mismos números que la versión final. Se descartó para mantener la lógica
en el código:

| | Trigger | Código (elegido) |
|---|---|---|
| Cobertura | Toda inserción, incluso SQL crudo | Lo que pasa por TypeORM (ningún otro sistema escribe en la base) |
| Descartar eventos sin cambios | Automático (`RETURN NULL`) | `registrar`; el subscriber no puede cancelar |
| Pruebas | Contra la base | Tests unitarios con Jest |
| Visibilidad | Lógica oculta en la base | Junto al código que crea el evento |
| Script | SQL en la base (~6 min) | Node, transfiere los JSON (~4 min el dry-run) |
| `save([...])` con eventos descartados | TypeORM asigna los ids corridos | No aplica |

---

## 7. Procedimiento en producción

1. **Respaldo** de `public.evento_auditoria`. El script borra y reduce eventos, y eso **no se
   puede deshacer**.
   ```
   pg_dump -t public.evento_auditoria -Fc -f evento_auditoria.dump <base>
   ```
2. **Deploy del código**: desde ese momento los eventos nuevos se guardan reducidos.
3. **Dry-run** y revisión del resumen:
   `npm run auditoria:reducir-estados -- --dry-run`
4. **Ejecución**: `npm run auditoria:reducir-estados`. Se puede hacer con la aplicación en uso.
   Si se interrumpe, volver a ejecutarlo, o retomarlo con `--desde <último id informado>`.
5. **Recuperar el espacio.** Los `UPDATE` y `DELETE` dejan espacio sin usar en la tabla. Se
   recupera con la migración a `jsonb` (punto 8), que reescribe la tabla, o con `pg_repack`
   o `VACUUM FULL`.

---

## 8. Pendiente: columnas a `jsonb`

Pasar `estado_anterior` y `estado_nuevo` de `json` a `jsonb` con una migración de TypeORM.
Conviene hacerlo **después** del script: el `ALTER TABLE ... TYPE jsonb` reescribe la tabla y
recupera el espacio liberado.

Lo verificado en la copia local, antes de reducir los estados:

- `ALTER TABLE` de las dos columnas en una sola sentencia: **6 min 13 s** con la tabla
  bloqueada (`ACCESS EXCLUSIVE`). Con los estados reducidos debería tardar bastante menos.
  Correrla en horario de poco uso.
- La vista `vw_eventos_auditoria` depende de las columnas: hay que borrarla y volver a crearla
  en la misma migración. Ninguna otra vista depende de ella y solo tiene los permisos del
  dueño (`toor`).
- No hay textos con `\u0000`, que `jsonb` no acepta.
- Agregar `SET LOCAL lock_timeout = '10s'` al inicio, para que la migración falle en lugar de
  quedar esperando detrás de una transacción larga y bloquear a todos los demás.
- En la entidad, cambiar `type: 'json'` por `type: 'jsonb'`.

---

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Se pierden datos de auditoría al reducir | Respaldo previo; dry-run; R y E quedan completos |
| Un evento queda sin identificador del registro | Identificadores por tabla; tests por cada tabla sin `id` |
| Un `manager.save` directo guarda un evento sin cambios | El subscriber lo reduce y avisa en el log |
| Copia superficial oculta un cambio anidado | Revisión de las 70 copias; regla del punto 5 |
| Pérdida de precisión en enteros grandes | El script omite e informa esos eventos |
| Bloqueo largo al pasar a `jsonb` | Ejecutar después del script, en horario de poco uso, con `lock_timeout` |
