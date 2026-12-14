import { partirRango, restarRangos } from './rangos.util';

describe('restarRangos', () => {
    it('devuelve el rango completo si no hay cubiertos', () => {
        expect(restarRangos({ desde: 24101, hasta: 24102 }, [])).toEqual([{ desde: 24101, hasta: 24102 }]);
    });

    it('devuelve vacío si un cubierto lo contiene', () => {
        expect(restarRangos({ desde: 5, hasta: 8 }, [{ desde: 1, hasta: 10 }])).toEqual([]);
    });

    it('devuelve vacío si es exactamente el mismo rango', () => {
        expect(restarRangos({ desde: 24101, hasta: 24102 }, [{ desde: 24101, hasta: 24102 }])).toEqual([]);
    });

    it('resta cubiertos parciales, intermedios y desordenados', () => {
        expect(restarRangos({ desde: 10, hasta: 20 }, [{ desde: 18, hasta: 25 }, { desde: 12, hasta: 13 }]))
            .toEqual([{ desde: 10, hasta: 11 }, { desde: 14, hasta: 17 }]);
    });

    it('ignora cubiertos que no se superponen', () => {
        expect(restarRangos({ desde: 10, hasta: 12 }, [{ desde: 1, hasta: 9 }, { desde: 13, hasta: 20 }]))
            .toEqual([{ desde: 10, hasta: 12 }]);
    });

    it('maneja cubiertos superpuestos entre sí', () => {
        expect(restarRangos({ desde: 1, hasta: 10 }, [{ desde: 2, hasta: 5 }, { desde: 4, hasta: 6 }]))
            .toEqual([{ desde: 1, hasta: 1 }, { desde: 7, hasta: 10 }]);
    });
});

describe('partirRango', () => {
    it('no parte un rango menor al máximo', () => {
        expect(partirRango({ desde: 8339, hasta: 9105 }, 1000)).toEqual([{ desde: 8339, hasta: 9105 }]);
    });

    it('parte en bloques de como máximo 1000', () => {
        expect(partirRango({ desde: 1, hasta: 2500 }, 1000)).toEqual([
            { desde: 1, hasta: 1000 },
            { desde: 1001, hasta: 2000 },
            { desde: 2001, hasta: 2500 },
        ]);
    });

    it('un rango de exactamente 1000 queda en un bloque', () => {
        expect(partirRango({ desde: 1, hasta: 1000 }, 1000)).toEqual([{ desde: 1, hasta: 1000 }]);
    });
});
