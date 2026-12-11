import { Injectable } from '@nestjs/common';
import * as argon2 from "argon2";
import { InjectRepository } from '@nestjs/typeorm';
import { Usuario } from '@database/entity/usuario.entity';
import { Repository } from 'typeorm';
import { Sesion } from '@database/entity/sesion.entity';
import { TokenSesionDTO } from 'src/global/dto/token-sesion.dto';
import { JwtUtilsService } from '@globalutil/services/jwt-utils.service';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { LogsSeguridadService } from '@modulos/logs-seguridad/logs-seguridad.service';
import { TipoEventoSeguridad } from '@auth/seguridad/tipo-evento-seguridad';
import { SeguridadException } from '@auth/seguridad/seguridad.exception';

const MSG_LOGIN_FALLIDO = 'Error de nro. de documento o contraseña.';

@Injectable()
export class SesionService {

    constructor(
        @InjectRepository(Usuario)
        private usuarioRepo: Repository<Usuario>,
        @InjectRepository(Sesion)
        private sesionRepo: Repository<Sesion>,
        private jwtUtilSrv: JwtUtilsService,
        private jwtSrv: JwtService,
        private logsSeguridadSrv: LogsSeguridadService
    ){}

    async login(ci: string, password: string, request?: Request): Promise<TokenSesionDTO> {
        const handler = 'SesionController#login';
        // TypeORM ignora las condiciones con valor undefined: sin esta validación, un ci vacío
        // buscaría el primer usuario activo.
        if(typeof ci !== 'string' || !ci.trim() || typeof password !== 'string' || !password) {
            this.logsSeguridadSrv.registrar({
                tipo: TipoEventoSeguridad.LOGIN_USUARIO_INEXISTENTE,
                ciIntentado: typeof ci === 'string' ? ci : null,
                handler,
                detalle: { error: 'Documento o contraseña vacíos' }
            }, request);
            throw new SeguridadException(TipoEventoSeguridad.LOGIN_USUARIO_INEXISTENTE, MSG_LOGIN_FALLIDO);
        }
        const usuario = await this.usuarioRepo.findOneBy({ci, eliminado: false, accesoSistema: true});
        if(!usuario) {
            // Solo para clasificar el evento: la respuesta al cliente es la misma en todos los casos.
            const existente = await this.usuarioRepo.findOneBy({ci});
            const tipo = existente
                ? TipoEventoSeguridad.LOGIN_USUARIO_SIN_ACCESO
                : TipoEventoSeguridad.LOGIN_USUARIO_INEXISTENTE;
            this.logsSeguridadSrv.registrar({
                tipo,
                idusuario: existente?.id,
                usuarioVerificado: false,
                ciIntentado: ci,
                handler,
                detalle: existente ? { eliminado: existente.eliminado, accesoSistema: existente.accesoSistema } : null
            }, request);
            throw new SeguridadException(tipo, MSG_LOGIN_FALLIDO);
        }
        if(!await argon2.verify(usuario.password, password)) {
            this.logsSeguridadSrv.registrar({
                tipo: TipoEventoSeguridad.LOGIN_PASSWORD_INCORRECTO,
                idusuario: usuario.id,
                usuarioVerificado: false,
                ciIntentado: ci,
                handler
            }, request);
            throw new SeguridadException(TipoEventoSeguridad.LOGIN_PASSWORD_INCORRECTO, MSG_LOGIN_FALLIDO);
        }
        const tokenSesion: TokenSesionDTO = this.jwtUtilSrv.generarToken(usuario, true);
        this.guardarRefreshToken(usuario.id, tokenSesion.refreshToken);
        return tokenSesion;
    }

    async guardarRefreshToken(idusuario: number, token: string){
        const sesion: Sesion = new Sesion();
        sesion.token = token;
        sesion.idusuario = idusuario;
        sesion.fechaHora = new Date();
        await this.sesionRepo.save(sesion);
    }

    /**
     * Primero verifica la firma/expiración (para distinguir expirado de inválido) y después
     * que la sesión exista (si no, fue cerrada o revocada).
     * El mensaje de expiración conserva "TokenExpiredError": el frontend lo usa para detectar la sesión vencida.
     */
    async refresh(token: string, request?: Request): Promise<TokenSesionDTO>{
        const handler = 'SesionController#refresh';
        let payload: { sub: number };
        try {
            payload = this.jwtSrv.verify(token, {secret: process.env.REFRESH_TOKEN_SECRET});
        } catch (e) {
            const expirado = e?.name === 'TokenExpiredError';
            const tipo = expirado ? TipoEventoSeguridad.REFRESH_TOKEN_EXPIRADO : TipoEventoSeguridad.REFRESH_TOKEN_INVALIDO;
            this.logsSeguridadSrv.registrar({
                tipo,
                idusuario: token ? JwtUtilsService.decodeSubSinVerificar(this.jwtSrv, token) : null,
                usuarioVerificado: expirado,
                handler,
                detalle: { error: e?.name, mensaje: e?.message, expiredAt: e?.expiredAt }
            }, request);
            throw new SeguridadException(tipo, `${e?.name ?? 'Error'}: ${e?.message ?? 'token inválido'}`);
        }

        const sesion: Sesion = await this.sesionRepo.findOneBy({token});
        if(!sesion) {
            this.logsSeguridadSrv.registrar({
                tipo: TipoEventoSeguridad.REFRESH_TOKEN_REVOCADO,
                idusuario: payload.sub,
                usuarioVerificado: true,
                handler,
                detalle: { error: 'La sesión no existe o fue cerrada' }
            }, request);
            throw new SeguridadException(TipoEventoSeguridad.REFRESH_TOKEN_REVOCADO, 'La sesión no existe o fue cerrada');
        }
        const usuario: Usuario = await this.usuarioRepo.findOneByOrFail({id: sesion.idusuario});
        return this.jwtUtilSrv.generarToken(usuario, false);
    }

    async logout(token: string){
        // Sin token no se borra nada (un criterio undefined podría afectar todas las sesiones).
        if(typeof token !== 'string' || !token) return;
        await this.sesionRepo.delete({token});
    }
}
