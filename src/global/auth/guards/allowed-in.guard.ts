import { Permiso } from '@database/entity/permiso.entity';
import { JwtUtilsService } from '@globalutil/services/jwt-utils.service';
import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Request } from 'express';
import { Repository } from 'typeorm';
import { LogsSeguridadService } from '@modulos/logs-seguridad/logs-seguridad.service';
import { TipoEventoSeguridad } from '@auth/seguridad/tipo-evento-seguridad';
import { SeguridadException } from '@auth/seguridad/seguridad.exception';
import { REQ_IDUSUARIO_SESION } from './login.guard';

@Injectable()
export class AllowedInGuard implements CanActivate {

  constructor(
    @InjectRepository(Permiso)
    private permisoRepo: Repository<Permiso>,
    private jwtUtilSrv: JwtUtilsService,
    private reflector: Reflector,
    private logsSeguridadSrv: LogsSeguridadService
  ){}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const auth = request.headers['authorization'];
    if(!auth) return false;

    // LoginGuard deja el id verificado en el request; si no corrió antes, se decodifica sin verificar.
    const idusuarioVerificado: number | undefined = request[REQ_IDUSUARIO_SESION];
    const idusuario = idusuarioVerificado ?? this.extraerIdUsuario(auth);
    const idfuncionalidadesAutorizadas = this.reflector.get<number[]>('idfuncionalidades', context.getHandler());

    if(idfuncionalidadesAutorizadas?.length && idusuario != null
      && await this.tienePermiso(idusuario, idfuncionalidadesAutorizadas)) return true;

    this.logsSeguridadSrv.registrar({
      tipo: TipoEventoSeguridad.ACCESO_DENEGADO,
      idusuario,
      usuarioVerificado: idusuarioVerificado != null,
      handler: `${context.getClass().name}#${context.getHandler().name}`,
      idfuncionalidades: idfuncionalidadesAutorizadas,
      detalle: !idfuncionalidadesAutorizadas?.length
        ? { error: 'El endpoint no declara @AllowedIn' }
        : null
    }, request);
    throw new SeguridadException(TipoEventoSeguridad.ACCESO_DENEGADO, 'No autorizado');
  }

  private extraerIdUsuario(auth: string): number | null {
    try {
      const id = this.jwtUtilSrv.extractJwtSub(auth);
      return Number.isNaN(id) ? null : id;
    } catch (e) {
      return null;
    }
  }

  async tienePermiso(idusuario: number, idfuncionalidad: number[]): Promise<boolean> {
    const nroPermisosCoincidentes = await this.permisoRepo
      .createQueryBuilder('permiso')
      .where('permiso.idusuario = :idusuario', {idusuario})
      .andWhere(`permiso.idfuncionalidad IN (:...idfuncionalidad)`, {idfuncionalidad})
      .getCount();
    return nroPermisosCoincidentes > 0;
  }
}
