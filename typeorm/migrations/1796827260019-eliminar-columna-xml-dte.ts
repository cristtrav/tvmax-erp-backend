import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Fase 4 de la transición del XML de DTE a archivos en disco (ver docs/plan-transicion-xml-dte.md).
 * - La columna cdc pasa a ser obligatoria.
 * - Se elimina la columna xml: los XML quedan solo en {DTE_XML_FOLDER}/AAAA/MM/{cdc}.xml
 * Después de ejecutarla, correr a mano y en horario de poco uso: VACUUM FULL facturacion.dte;
 * (no puede ir aquí porque TypeORM ejecuta las migraciones dentro de una transacción).
 */
export class EliminarColumnaXmlDte1796827260019 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        const [{ cantidad }] = await queryRunner.query(`SELECT COUNT(*)::int AS cantidad FROM facturacion.dte WHERE cdc IS NULL;`);
        if(cantidad > 0) throw new Error(
            `Hay ${cantidad} DTE sin cdc. ` +
            `Ejecutar primero: npm run dte:exportar-xml && npm run dte:exportar-xml -- --verificar`
        );
        await queryRunner.query(`ALTER TABLE facturacion.dte ALTER COLUMN cdc SET NOT NULL;`);
        await queryRunner.query(`ALTER TABLE facturacion.dte DROP COLUMN xml;`);
    }

    /**
     * Vuelve la estructura; los datos se recuperan con: npm run dte:exportar-xml -- --restaurar
     */
    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE facturacion.dte ADD COLUMN xml xml;`);
        await queryRunner.query(`ALTER TABLE facturacion.dte ALTER COLUMN cdc DROP NOT NULL;`);
    }

}
