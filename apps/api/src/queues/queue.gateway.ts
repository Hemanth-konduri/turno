import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type { QueueSocketUpdatePayload } from '@turno/shared';

@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/queues',
})
export class QueueGateway {
  private readonly logger = new Logger(QueueGateway.name);

  @WebSocketServer()
  server!: Server;

  @SubscribeMessage('joinSession')
  handleJoinSession(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { queueSessionId?: string },
  ) {
    if (payload?.queueSessionId) {
      const room = `session:${payload.queueSessionId}`;
      void client.join(room);
      return { joined: room };
    }
    return { joined: null };
  }

  emitSessionUpdate(payload: QueueSocketUpdatePayload): void {
    if (!this.server) return;
    try {
      this.server
        .to(`session:${payload.queueSessionId}`)
        .emit('queue.updated', payload);
    } catch (err) {
      this.logger.warn(`Failed to emit queue update: ${String(err)}`);
    }
  }
}
