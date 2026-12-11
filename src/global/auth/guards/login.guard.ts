import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { LogsSeguridadService } from '@modulos/logs-seguridad/logs-seguridad.service';
import { TipoEventoSeguridad } from '@auth/seguridad/tipo-evento-seguridad';
import { SeguridadException } from '@auth/seguridad/seguridad.exception';
import { JwtUtilsService } from '@globalutil/services/jwt-utils.service';

/** Propiedad del request donde LoginGuard deja el id del usuario con token verificado. */
export const REQ_IDUSUARIO_SESION = 'idusuarioSesion';

@Injectable()
export class LoginGuard implements CanActivate {

  constructor(
    private jwtsrv: JwtService,
    private logsSeguridadSrv: LogsSeguridadService,
    private reflector: Reflector
  ){}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const auth = request.headers['authorization'];
    const handler = `${context.getClass().name}#${context.getHandler().name}`;
    // Funcionalidades que exige el endpoint (@AllowedIn), para saber qué acción se intentó.
    const idfuncionalidades = this.reflector.get<number[]>('idfuncionalidades', context.getHandler()) ?? null;

    if (!auth) {
      this.rechazar(TipoEventoSeguridad.ACCESS_TOKEN_AUSENTE, request, handler, idfuncionalidades, null, false,
        { error: 'No se envió la cabecera Authorization' });
    }

    const token = auth.startsWith('Bearer ') ? auth.substring(7).trim() : null;
    if (!token) {
      this.rechazar(TipoEventoSeguridad.ACCESS_TOKEN_INVALIDO, request, handler, idfuncionalidades, null, false,
        { error: 'Formato de cabecera Authorization inválido' });
    }

    try {
      const payload = this.jwtsrv.verify(token, { secret: process.env.ACCESS_TOKEN_SECRET });
      request[REQ_IDUSUARIO_SESION] = Number(payload.sub);
      return true;
    } catch (e) {
      const expirado = e?.name === 'TokenExpiredError';
      this.rechazar(
        expirado ? TipoEventoSeguridad.ACCESS_TOKEN_EXPIRADO : TipoEventoSeguridad.ACCESS_TOKEN_INVALIDO,
        request,
        handler,
        idfuncionalidades,
        JwtUtilsService.decodeSubSinVerificar(this.jwtsrv, token),
        // Si solo expiró, la firma es válida y el usuario es confiable.
        expirado,
        { error: e?.name, mensaje: e?.message, expiredAt: e?.expiredAt }
      );
    }
  }

  private rechazar(
    tipo: TipoEventoSeguridad,
    request: Request,
    handler: string,
    idfuncionalidades: number[] | null,
    idusuario: number | string | null,
    usuarioVerificado: boolean,
    detalle: { [name: string]: any }
  ): never {
    this.logsSeguridadSrv.registrar({ tipo, idusuario, usuarioVerificado, handler, idfuncionalidades, detalle }, request);
    throw new SeguridadException(tipo, 'Sesión inválida o expirada');
  }
}
