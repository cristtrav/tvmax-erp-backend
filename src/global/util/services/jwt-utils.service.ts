import { Usuario } from '@database/entity/usuario.entity';
import { TokenSesionDTO } from 'src/global/dto/token-sesion.dto';
import { UsuarioDTO } from 'src/global/dto/usuario.dto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class JwtUtilsService {

    constructor(
        private jwtSrv: JwtService
    ){}

    decodeIdUsuario(request: Request): number {
        const authToken: string = request.headers['authorization'].split(" ")[1];
        return Number(this.jwtSrv.decode(authToken)['sub']);
    }

    /**
     * Devuelve el `sub` de un token sin verificar la firma (puede ser falso).
     * Usar solo para identificar al usuario en los logs de seguridad.
     */
    static decodeSubSinVerificar(jwtSrv: JwtService, token: string): number | string | null {
        try {
            const payload = jwtSrv.decode(token);
            const sub = payload && typeof payload === 'object' ? payload['sub'] : null;
            return sub ?? null;
        } catch (e) {
            return null;
        }
    }

    extractJwtSub(authStr: string): number{
        return Number(this.jwtSrv.decode(authStr.split(' ')[1])['sub']);
    }

    generarToken(usr: UsuarioDTO | Usuario, crearRefresh: boolean): TokenSesionDTO {
        var sesToken: TokenSesionDTO = new TokenSesionDTO()
        sesToken.nombreUsuario = `${usr.nombres} ${usr.apellidos}`
        sesToken.accessToken = this.jwtSrv.sign({ sub: usr.id }, {
            secret: process.env.ACCESS_TOKEN_SECRET,
            expiresIn: '2m'
        })
        if (crearRefresh) {
            sesToken.refreshToken = this.jwtSrv.sign({ sub: usr.id }, {
                secret: process.env.REFRESH_TOKEN_SECRET,
                expiresIn: '12h'
            })
        }
        return sesToken;
    }
}
