import { HttpException, HttpStatus } from "@nestjs/common";
import { TipoEventoSeguridad } from "./tipo-evento-seguridad";

/**
 * Error de autenticación/autorización con un código que identifica el motivo.
 * Se responde con 403 (igual que antes) para no romper el manejo del frontend.
 * El cuerpo incluye `codigo` también en controllers que no usan HttpExceptionFilter.
 */
export class SeguridadException extends HttpException {

    constructor(
        public readonly codigo: TipoEventoSeguridad,
        message: string,
        status: HttpStatus = HttpStatus.FORBIDDEN
    ) {
        super({ statusCode: status, error: 'No autorizado', message, codigo }, status);
    }
}
