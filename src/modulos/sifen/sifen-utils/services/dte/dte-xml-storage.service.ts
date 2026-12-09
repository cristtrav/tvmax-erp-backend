import { DTE } from '@database/entity/facturacion/dte.entity';
import { HttpException, HttpStatus, Injectable, Logger, LoggerService, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'fs/promises';
import { dirname } from 'path';
import { DteXmlRutaUtil } from './dte-xml-ruta.util';
import { DteXmlUtilsService } from './dte-xml-utils.service';

/**
 * Almacenamiento en disco de los XML de DTE.
 * Ruta: {DTE_XML_FOLDER}/{AAAA}/{MM}/{CDC}.xml (ver docs/plan-transicion-xml-dte.md)
 * Los archivos son inmutables: un CDC identifica a un único documento firmado.
 */
@Injectable()
export class DteXmlStorageService implements OnModuleInit {

    private readonly logger: LoggerService = new Logger(DteXmlStorageService.name);

    constructor(
        private dteXmlUtilsSrv: DteXmlUtilsService
    ){}

    onModuleInit() {
        //Falla al iniciar la aplicación si la carpeta no es usable
        DteXmlRutaUtil.validarCarpetaBase(this.getCarpetaBase());
        this.logger.log(`Almacenamiento de XML de DTE en: ${this.getCarpetaBase()}`);
    }

    public getRuta(cdc: string): string {
        return DteXmlRutaUtil.getRuta(this.getCarpetaBase(), cdc);
    }

    /**
     * Guarda el XML en disco y retorna su CDC.
     * Si el archivo ya existe con el mismo contenido no hace nada.
     * Nunca sobrescribe un archivo existente con contenido distinto.
     */
    public async guardar(xml: string): Promise<string> {
        const cdc = this.dteXmlUtilsSrv.getCDC(xml);
        if(!DteXmlRutaUtil.esCdcValido(cdc)) throw new HttpException({
            message: `No se puede guardar el XML del DTE: CDC inválido «${cdc}»`
        }, HttpStatus.INTERNAL_SERVER_ERROR);

        const ruta = this.getRuta(cdc);
        const contenido = Buffer.from(xml, 'utf-8');
        const existente = await this.leerArchivo(ruta);
        if(existente != null){
            if(existente.equals(contenido)) return cdc;
            throw new HttpException({
                message: `Ya existe un XML distinto almacenado para el CDC «${cdc}»`
            }, HttpStatus.INTERNAL_SERVER_ERROR);
        }

        //Escritura atómica: archivo temporal en la misma carpeta + rename
        await mkdir(dirname(ruta), { recursive: true, mode: 0o750 });
        const rutaTmp = `${ruta}.${randomUUID()}.tmp`;
        await writeFile(rutaTmp, contenido, { mode: 0o640, flag: 'wx' });
        try{
            await rename(rutaTmp, ruta);
        }catch(e){
            await unlink(rutaTmp).catch(() => null);
            throw e;
        }
        return cdc;
    }

    public async leer(dte: DTE): Promise<string> {
        const contenido = await this.leerArchivo(this.getRuta(dte.cdc));
        if(contenido == null) throw this.errorArchivoNoEncontrado(dte);
        return contenido.toString('utf-8');
    }

    /**
     * Ruta del archivo XML del DTE, verificando que exista en disco.
     */
    public async getRutaArchivo(dte: DTE): Promise<string> {
        const ruta = this.getRuta(dte.cdc);
        if(!await this.existeArchivo(ruta)) throw this.errorArchivoNoEncontrado(dte);
        return ruta;
    }

    private errorArchivoNoEncontrado(dte: DTE): HttpException {
        return new HttpException({
            message: `No se encontró el XML del DTE «${dte.id}» (CDC: ${dte.cdc})`
        }, HttpStatus.INTERNAL_SERVER_ERROR);
    }

    private getCarpetaBase(): string {
        return process.env.DTE_XML_FOLDER;
    }

    private async existeArchivo(ruta: string): Promise<boolean> {
        try{
            return (await stat(ruta)).isFile();
        }catch(e){
            if(e.code == 'ENOENT') return false;
            throw e;
        }
    }

    private async leerArchivo(ruta: string): Promise<Buffer | null> {
        try{
            return await readFile(ruta);
        }catch(e){
            if(e.code == 'ENOENT') return null;
            throw e;
        }
    }

}
