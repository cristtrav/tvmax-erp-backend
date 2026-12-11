export enum CategoriaEventoSeguridad {
    AUTENTICACION = 'AUTENTICACION',
    AUTORIZACION = 'AUTORIZACION'
}

export enum SeveridadEventoSeguridad {
    INFO = 'INFO',
    ADVERTENCIA = 'ADVERTENCIA',
    CRITICO = 'CRITICO'
}

export enum TipoEventoSeguridad {
    LOGIN_USUARIO_INEXISTENTE = 'LOGIN_USUARIO_INEXISTENTE',
    LOGIN_USUARIO_SIN_ACCESO = 'LOGIN_USUARIO_SIN_ACCESO',
    LOGIN_PASSWORD_INCORRECTO = 'LOGIN_PASSWORD_INCORRECTO',
    ACCESS_TOKEN_AUSENTE = 'ACCESS_TOKEN_AUSENTE',
    ACCESS_TOKEN_EXPIRADO = 'ACCESS_TOKEN_EXPIRADO',
    ACCESS_TOKEN_INVALIDO = 'ACCESS_TOKEN_INVALIDO',
    REFRESH_TOKEN_EXPIRADO = 'REFRESH_TOKEN_EXPIRADO',
    REFRESH_TOKEN_INVALIDO = 'REFRESH_TOKEN_INVALIDO',
    REFRESH_TOKEN_REVOCADO = 'REFRESH_TOKEN_REVOCADO',
    ACCESO_DENEGADO = 'ACCESO_DENEGADO'
}

export interface DefinicionTipoEventoSeguridad {
    categoria: CategoriaEventoSeguridad;
    severidad: SeveridadEventoSeguridad;
}

const AUTN = CategoriaEventoSeguridad.AUTENTICACION;
const AUTZ = CategoriaEventoSeguridad.AUTORIZACION;
const { INFO, ADVERTENCIA, CRITICO } = SeveridadEventoSeguridad;

export const DEFINICION_TIPOS_EVENTO_SEGURIDAD: Record<TipoEventoSeguridad, DefinicionTipoEventoSeguridad> = {
    [TipoEventoSeguridad.LOGIN_USUARIO_INEXISTENTE]: { categoria: AUTN, severidad: ADVERTENCIA },
    [TipoEventoSeguridad.LOGIN_USUARIO_SIN_ACCESO]: { categoria: AUTN, severidad: ADVERTENCIA },
    [TipoEventoSeguridad.LOGIN_PASSWORD_INCORRECTO]: { categoria: AUTN, severidad: ADVERTENCIA },
    [TipoEventoSeguridad.ACCESS_TOKEN_AUSENTE]: { categoria: AUTN, severidad: ADVERTENCIA },
    [TipoEventoSeguridad.ACCESS_TOKEN_EXPIRADO]: { categoria: AUTN, severidad: INFO },
    [TipoEventoSeguridad.ACCESS_TOKEN_INVALIDO]: { categoria: AUTN, severidad: CRITICO },
    [TipoEventoSeguridad.REFRESH_TOKEN_EXPIRADO]: { categoria: AUTN, severidad: INFO },
    [TipoEventoSeguridad.REFRESH_TOKEN_INVALIDO]: { categoria: AUTN, severidad: CRITICO },
    [TipoEventoSeguridad.REFRESH_TOKEN_REVOCADO]: { categoria: AUTN, severidad: CRITICO },
    [TipoEventoSeguridad.ACCESO_DENEGADO]: { categoria: AUTZ, severidad: ADVERTENCIA },
};

/**
 * Tipos detectados por los guards sobre un recurso de la API. Para estos, el filtro de excepciones
 * responde con el mensaje "No autorizado para <acción>: «<recurso>»" (igual que antes del log).
 */
export const TIPOS_EVENTO_SOBRE_RECURSO: ReadonlySet<TipoEventoSeguridad> = new Set([
    TipoEventoSeguridad.ACCESS_TOKEN_AUSENTE,
    TipoEventoSeguridad.ACCESS_TOKEN_EXPIRADO,
    TipoEventoSeguridad.ACCESS_TOKEN_INVALIDO,
    TipoEventoSeguridad.ACCESO_DENEGADO
]);
