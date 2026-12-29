import { Body, Controller, Get, HttpCode, HttpException, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Response } from 'express';
import { PrismaService } from '../prisma.service';
import { Attempts } from './attempts';
import { Public, Roles } from './decorators';
import { verifyPassword } from './password';

const cookie = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };

@Controller()
export class AuthController {
  private attempts = new Attempts();

  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  @Public()
  @Post('auth/login')
  @HttpCode(200)
  async login(@Body() body: { email?: unknown; password?: unknown }, @Res({ passthrough: true }) res: Response) {
    const { email, password } = body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') throw new UnauthorizedException();
    const key = email.trim().toLowerCase();
    if (this.attempts.blocked(key)) throw new HttpException('Too many attempts. Try again in 15 minutes.', 429);
    const user = await this.prisma.user.findUnique({ where: { email: key } });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      this.attempts.fail(key);
      throw new UnauthorizedException();
    }
    this.attempts.clear(key);
    res.cookie('session', await this.jwt.signAsync({ sub: user.id }), { ...cookie, maxAge: 8 * 3600 * 1000 });
    return { email: user.email, role: user.role };
  }

  @Public()
  @Post('auth/logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie('session', cookie);
  }

  @Get('auth/me')
  me(@Req() req: { user: unknown }) {
    return req.user;
  }

  @Roles('ADMIN')
  @Get('users')
  users(@Req() req: { user: { organizationId: string } }) {
    return this.prisma.user.findMany({
      where: { organizationId: req.user.organizationId },
      select: { id: true, email: true, role: true },
    });
  }
}
