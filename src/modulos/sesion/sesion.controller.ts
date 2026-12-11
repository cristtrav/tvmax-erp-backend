import { Controller, Post, Body, UseFilters, Param, Get, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { SesionService } from './sesion.service';
import { TokenSesionDTO } from '../../global/dto/token-sesion.dto';
import { HttpExceptionFilter } from '@globalfilter/http-exception.filter';
import { PermisosService } from '@modulos/permisos/permisos.service';
import { Funcionalidad } from '@database/entity/funcionalidad.entity';
import { RolView } from '@database/view/rol.view';
import { UsuariosService } from '@modulos/usuarios/usuarios.service';
import { LoginGuard } from '@auth/guards/login.guard';
import { PropioUsuarioGuard } from '@auth/guards/propio-usuario.guard';
import { SeguridadException } from '@auth/seguridad/seguridad.exception';

@Controller('sesion')
@UseFilters(HttpExceptionFilter)
export class SesionController {

    constructor(
        private sesionSrv: SesionService,
        private permisosSrv: PermisosService,
        private usuariosSrv: UsuariosService
    ) { }

    @Get('permisos/:idusuario')
    @UseGuards(LoginGuard, PropioUsuarioGuard)
    findPermisos(
        @Param('idusuario') idusuario: number,
        @Query() queries: {[name: string]: any}
    ): Promise<Funcionalidad[]>{
        return this.permisosSrv.findPermisosByIdUsuario(idusuario, queries);
    }

    @Get('roles/:idusuario')
    @UseGuards(LoginGuard, PropioUsuarioGuard)
    findRoles(
        @Param('idusuario') idusuario: number
    ): Promise<RolView[]>{
        return this.usuariosSrv.findRolesByUsuario(idusuario);
    }

    @Post('login')
    login(
        @Body() user: { ci: string, password: string },
        @Req() request: Request
    ): Promise<TokenSesionDTO> {
        return this.sesionSrv.login(user?.ci, user?.password, request);
    }

    @Post('refresh')
    async refresh(
        @Body() body: { refreshToken: string },
        @Req() request: Request
    ): Promise<TokenSesionDTO> {
        try{
            return await this.sesionSrv.refresh(body?.refreshToken, request);
        }catch(e){
            // Solo se cierra la sesión si el token es inválido/expirado/revocado,
            // no ante errores transitorios (p.ej. la base no responde).
            if(e instanceof SeguridadException) await this.sesionSrv.logout(body?.refreshToken);
            throw e;
        }
    }

    @Post('logout')
    async logout(@Body() token: {refreshToken: string}){
        await this.sesionSrv.logout(token?.refreshToken)
    }
}
