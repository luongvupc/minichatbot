import {
  WebSocketGateway, WebSocketServer, SubscribeMessage,
  OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect,
  ConnectedSocket, MessageBody
} from '@nestjs/websockets';
import { UseGuards, UsePipes, ValidationPipe, Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import * as jwt from 'jsonwebtoken';
import { WsJwtGuard } from '../auth/ws-jwt.guard';
import { SubscribeDmDto, SendDmDto } from './dto';

function dmRoom(a: string, b: string) {
  return `dm:${[a, b].sort().join('#')}`;
}

@UseGuards(WsJwtGuard) // áp cho @SubscribeMessage handlers
@UsePipes(new ValidationPipe({ transform: true }))
@WebSocketGateway({ namespace: '/rt', cors: { origin: '*' } })
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly log = new Logger(ChatGateway.name);

  afterInit() {
    this.log.log('ChatGateway ready');
  }

  handleConnection(socket: Socket) {
    // Decode JWT at connect so ta có userId để subscribe_user sau đó
    const bearer = socket.handshake.auth?.token ||
      (socket.handshake.headers['authorization'] as string | undefined);

    let userId: string | null = null;
    if (bearer) {
      const token = bearer.replace(/^Bearer\s+/i, '');
      try {
        const payload = jwt.verify(token, process.env.JWT_SECRET || 'supersecret') as any;
        (socket as any).user = payload;
        userId = payload?.sub || payload?.id || null;
      } catch (e) {
        this.log.warn('JWT invalid on connect');
      }
    }
    socket.emit('connected', { userId, socketId: socket.id, rooms: Array.from(socket.rooms) });
  }

  handleDisconnect(socket: Socket) {
    // cleanup nếu cần
  }

  // 1) Client must subscribe to the pair room once
  @SubscribeMessage('subscribe_dm')
  onSubscribeDm(@MessageBody() body: SubscribeDmDto, @ConnectedSocket() s: Socket) {
    const me = (s as any).user?.sub || (s as any).user?.id;
    if (!me) return { ok: false, error: 'NO_USER' };
    const room = dmRoom(me, body.peerId);
    s.join(room);
    return { ok: true, room, rooms: Array.from(s.rooms) };
  }

  // 2) Send a DM (will emit to room)
  @SubscribeMessage('send_dm')
  onSendDm(@MessageBody() body: SendDmDto, @ConnectedSocket() s: Socket) {
    const me = (s as any).user?.sub || (s as any).user?.id;
    if (!me) return { ok: false, error: 'NO_USER' };

    const room = dmRoom(me, body.to);
    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
      from: me,
      to: body.to,
      text: body.text,
      at: Date.now(),
    };

    // emit đến cả 2 phía trong phòng
    this.server.to(room).emit('dm_message', msg);

    // ack cho sender
    return { ok: true, room, delivered: true, msgId: msg.id };
  }
}
