export interface AppExceptionResponse{
    statusCode: number;
    error: string;
    message: string;
    /** Motivo del error de seguridad (ver TipoEventoSeguridad), si corresponde. */
    codigo?: string;
}