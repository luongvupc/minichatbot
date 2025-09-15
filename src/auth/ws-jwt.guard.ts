import { CanActivate, Injectable } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { Socket } from 'socket.io';
import * as jwt from 'jsonwebtoken';

@Injectable()
export class WsJwtGuard implements CanActivate {
  canActivate(ctx: any): boolean {
    const client: Socket = ctx.switchToWs().getClient();
    const bearer = client.handshake.auth?.token ||
      (client.handshake.headers['authorization'] as string | undefined);
    const token = bearer?.replace(/^Bearer\s+/i, '');
    if (!token) throw new WsException('Unauthorized');
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET || 'supersecret');
      (client as any).user = payload;
      return true;
    } catch {
      throw new WsException('Invalid token');
    }
  }
}
