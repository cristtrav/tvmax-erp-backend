import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { LogsSeguridadService } from '@modulos/logs-seguridad/logs-seguridad.service';
import { TipoEventoSeguridad } from '@auth/seguridad/tipo-evento-seguridad';
import { SeguridadException } from '@auth/seguridad/seguridad.exception';
import { REQ_IDUSUARIO_SESION } from './login.guard';

/**
 * Permite el acceso solo si el parámetro de ruta `:idusuario` es el usuario de la sesión.
 * Debe usarse después de LoginGuard.
 */
@Injectable()
export class PropioUsuarioGuard implements CanActivate {

  constructor(
    private logsSeguridadSrv: LogsSeguridadService
  ) { }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const idusuarioSesion: number | undefined = request[REQ_IDUSUARIO_SESION];
    const idusuarioParam = Number(request.params?.idusuario);
    if (idusuarioSesion != null && idusuarioSesion === idusuarioParam) return true;

    this.logsSeguridadSrv.registrar({
      tipo: TipoEventoSeguridad.ACCESO_DENEGADO,
      idusuario: idusuarioSesion,
      usuarioVerificado: idusuarioSesion != null,
      handler: `${context.getClass().name}#${context.getHandler().name}`,
      detalle: { error: 'Consulta de datos de sesión de otro usuario', idusuarioSolicitado: request.params?.idusuario }
    }, request);
    throw new SeguridadException(TipoEventoSeguridad.ACCESO_DENEGADO, 'No autorizado');
  }
}
