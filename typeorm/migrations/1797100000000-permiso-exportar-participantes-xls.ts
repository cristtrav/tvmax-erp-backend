import { MigrationInterface, QueryRunner } from "typeorm";

export class PermisoExportarParticipantesXls1797100000000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            INSERT INTO public.funcionalidad(id, nombre, idmodulo, descripcion, eliminado)
            SELECT 444, 'Exportar XLS', f.idmodulo, 'Permite exportar los participantes de un sorteo a un archivo Excel', false
            FROM public.funcionalidad f
            WHERE f.id = 440;
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM public.permiso WHERE idfuncionalidad = 444`);
        await queryRunner.query(`DELETE FROM public.funcionalidad WHERE id = 444`);
    }

}
