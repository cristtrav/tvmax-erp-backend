import { AuditoriaDiffUtil } from './auditoria-diff.util';

describe('AuditoriaDiffUtil.reducir', () => {

    it('deja solo los campos que cambiaron, más el id', () => {
        const r = AuditoriaDiffUtil.reducir(15, 'M',
            { id: 1, monto: 100, pagado: false, observacion: null },
            { id: 1, monto: 100, pagado: true, observacion: null }
        );
        expect(r).toEqual({ anterior: { id: 1, pagado: false }, nuevo: { id: 1, pagado: true }, sinCambios: false });
    });

    it('marca sin cambios cuando los estados son iguales, sin importar el orden de las claves', () => {
        const r = AuditoriaDiffUtil.reducir(15, 'M', { id: 1, a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1, id: 1 });
        expect(r).toEqual({ anterior: { id: 1 }, nuevo: { id: 1 }, sinCambios: true });
    });

    it('compara los valores tal como se guardan: fechas iguales y propiedades undefined no son cambios', () => {
        const r = AuditoriaDiffUtil.reducir(15, 'M',
            { id: 1, fecha: new Date('2026-01-01T00:00:00Z'), extra: undefined },
            { id: 1, fecha: new Date('2026-01-01T00:00:00Z') }
        );
        expect(r.sinCambios).toBe(true);
    });

    it('serializa las fechas que cambiaron como texto ISO', () => {
        const r = AuditoriaDiffUtil.reducir(15, 'M',
            { id: 1, fecha: new Date('2026-01-01T00:00:00Z') },
            { id: 1, fecha: new Date('2026-01-02T00:00:00Z') }
        );
        expect(r.anterior).toEqual({ id: 1, fecha: '2026-01-01T00:00:00.000Z' });
        expect(r.nuevo).toEqual({ id: 1, fecha: '2026-01-02T00:00:00.000Z' });
    });

    it('compara de forma recursiva los objetos anidados y conserva su id', () => {
        const r = AuditoriaDiffUtil.reducir(38, 'M',
            { id: 5, venta: { id: 9, total: '10', cliente: { id: 3, ci: '1', nombres: 'A' } } },
            { id: 5, venta: { id: 9, total: '10', cliente: { id: 3, ci: '2', nombres: 'A' } } }
        );
        expect(r.anterior).toEqual({ id: 5, venta: { id: 9, cliente: { id: 3, ci: '1' } } });
        expect(r.nuevo).toEqual({ id: 5, venta: { id: 9, cliente: { id: 3, ci: '2' } } });
    });

    it('guarda completos los arreglos que cambian', () => {
        const r = AuditoriaDiffUtil.reducir(10, 'M', { id: 1, detalles: [{ id: 1 }, { id: 2 }] }, { id: 1, detalles: [{ id: 1 }] });
        expect(r.anterior).toEqual({ id: 1, detalles: [{ id: 1 }, { id: 2 }] });
        expect(r.nuevo).toEqual({ id: 1, detalles: [{ id: 1 }] });
    });

    it('incluye las claves que existen en un solo estado solo en ese estado', () => {
        const r = AuditoriaDiffUtil.reducir(15, 'M', { id: 1, vieja: 1 }, { id: 1, nueva: 2 });
        expect(r.anterior).toEqual({ id: 1, vieja: 1 });
        expect(r.nuevo).toEqual({ id: 1, nueva: 2 });
    });

    it('distingue null de un objeto', () => {
        const r = AuditoriaDiffUtil.reducir(12, 'M', { id: 1, x: { a: 1 } }, { id: 1, x: null });
        expect(r.anterior).toEqual({ id: 1, x: { a: 1 } });
        expect(r.nuevo).toEqual({ id: 1, x: null });
    });

    it.each([
        [8, { idusuario: 2, permisos: 'a' }, { idusuario: 2, permisos: 'b' }, { idusuario: 2 }],
        [9, { nroTimbrado: 17494114, activo: true }, { nroTimbrado: 17494114, activo: false }, { nroTimbrado: 17494114 }],
        [26, { idmaterial: 5, iddeposito: 2, cantidad: 3 }, { idmaterial: 5, iddeposito: 2, cantidad: 4 }, { idmaterial: 5, iddeposito: 2 }],
        [38, { idventa: 7, firmado: false }, { idventa: 7, firmado: true }, { idventa: 7 }]
    ])('conserva el identificador de la tabla %i cuando no hay id', (idtabla, anterior, nuevo, identificador) => {
        const r = AuditoriaDiffUtil.reducir(idtabla, 'M', anterior, nuevo);
        expect(r.anterior).toMatchObject(identificador);
        expect(r.nuevo).toMatchObject(identificador);
        expect(Object.keys(r.nuevo)).toHaveLength(Object.keys(identificador).length + 1);
    });

    it.each([
        ['R', null, { id: 1, a: 1 }],
        ['E', { id: 1, eliminado: false, a: 1 }, { id: 1, eliminado: true, a: 1 }],
        ['M', null, { id: 1, a: 1 }]
    ])('no modifica la operación %s ni los eventos sin uno de los estados', (operacion, anterior, nuevo) => {
        const r = AuditoriaDiffUtil.reducir(15, operacion, anterior, nuevo);
        expect(r).toEqual({ anterior, nuevo, sinCambios: false });
    });

    it('es idempotente', () => {
        const r1 = AuditoriaDiffUtil.reducir(38, 'M',
            { id: 5, a: 1, venta: { id: 9, b: 1, c: 1 }, d: [1] },
            { id: 5, a: 2, venta: { id: 9, b: 2, c: 1 }, d: [1] }
        );
        const r2 = AuditoriaDiffUtil.reducir(38, 'M', r1.anterior, r1.nuevo);
        expect(r2).toEqual(r1);
    });

    it('no modifica los objetos recibidos', () => {
        const anterior = { id: 1, a: 1, b: { id: 2, c: 1 } };
        const nuevo = { id: 1, a: 2, b: { id: 2, c: 2 } };
        AuditoriaDiffUtil.reducir(15, 'M', anterior, nuevo);
        expect(anterior).toEqual({ id: 1, a: 1, b: { id: 2, c: 1 } });
        expect(nuevo).toEqual({ id: 1, a: 2, b: { id: 2, c: 2 } });
    });
});
