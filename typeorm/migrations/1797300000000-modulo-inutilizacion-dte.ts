import { MigrationInterface, QueryRunner } from "typeorm";

export class ModuloInutilizacionDte1797300000000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            INSERT INTO public.modulo(id, descripcion, eliminado)
            VALUES(48, 'Inutilización de numeración DTE', false);
        `);
        await queryRunner.query(`
            INSERT INTO public.funcionalidad(id, idmodulo, nombre, descripcion, eliminado)
            VALUES
                (1510, 48, 'Acceso al Módulo', 'Permite acceder a la pantalla de inutilización de numeración', false),
                (1511, 48, 'Escanear saltos', 'Permite escanear los talonarios en busca de saltos de numeración', false),
                (1512, 48, 'Comunicar a SIFEN', 'Permite editar el motivo y enviar el evento de inutilización a SIFEN', false),
                (1513, 48, 'Descartar', 'Permite descartar un rango detectado para que no se comunique', false);
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM public.permiso WHERE idfuncionalidad IN (1510, 1511, 1512, 1513);`);
        await queryRunner.query(`DELETE FROM public.funcionalidad WHERE id IN (1510, 1511, 1512, 1513);`);
        await queryRunner.query(`DELETE FROM public.modulo WHERE id = 48;`);
    }

}
