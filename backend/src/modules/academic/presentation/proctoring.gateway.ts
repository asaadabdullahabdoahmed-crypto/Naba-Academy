import { WebSocketGateway, WebSocketServer, OnGatewayConnection, OnGatewayDisconnect, SubscribeMessage } from '@nestjs/websockets';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Server, WebSocket } from 'ws';
import { DataSource, IsNull } from 'typeorm';
import { createHmac, randomBytes } from 'crypto';
import { SessionService } from '../../identity/application/services/session.service';
import { UserRoleAssignmentEntity } from '../../identity/infrastructure/persistence/entities/user-role-assignment.entity';
import { UserEntity } from '../../identity/infrastructure/persistence/entities/user.entity';
import { AssessmentService } from '../application/assessment.service';

type ProctoringRole = 'student' | 'proctor';
interface ProctoringPeer {
  socket: WebSocket;
  role: ProctoringRole;
  userId: string;
  roomId: string;
  attemptId?: string;
}

type IncomingWebSocket = WebSocket & {
  upgradeReq?: { url?: string; headers?: Record<string, string | string[] | undefined> };
  request?: { url?: string; headers?: Record<string, string | string[] | undefined> };
  _socket?: { _httpMessage?: { url?: string; headers?: Record<string, string | string[] | undefined> } };
  url?: string;
  protocol?: string;
  _protocol?: string;
};

@Injectable()
@WebSocketGateway({ path: '/proctoring' })
export class ProctoringGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;

  private readonly logger = new Logger(ProctoringGateway.name);
  private readonly peers = new Map<WebSocket, ProctoringPeer>();
  private readonly rooms = new Map<string, Set<ProctoringPeer>>();
  private readonly tickets = new Map<string, { rawSessionToken: string; expiresAt: number }>();
  private readonly authenticated = new Map<WebSocket, UserEntity>();

  constructor(
    private readonly sessions: SessionService,
    private readonly assessments: AssessmentService,
    private readonly dataSource: DataSource,
  ) {}

  async handleConnection(client: IncomingWebSocket): Promise<void> {
    // Authentication is completed by the first join message using a short-lived ticket.
  }

  @SubscribeMessage('join')
  async onJoin(client: WebSocket, payload: Record<string, unknown>): Promise<void> {
    await this.join(client, payload);
  }

  @SubscribeMessage('signal')
  onSignal(client: WebSocket, payload: Record<string, unknown>): void {
    const peer = this.peers.get(client);
    if (!peer) return;
    const targetAttemptId = typeof payload.attemptId === 'string' ? payload.attemptId : peer.attemptId;
    this.broadcast(peer.roomId, {
      type: 'signal',
      fromRole: peer.role,
      attemptId: targetAttemptId,
      payload: payload.payload,
    }, peer.role === 'student' ? client : undefined);
  }

  @SubscribeMessage('status')
  onStatus(client: WebSocket, payload: Record<string, unknown>): void {
    const peer = this.peers.get(client);
    if (!peer) return;
    this.broadcast(peer.roomId, {
      type: 'status',
      role: peer.role,
      attemptId: peer.attemptId,
      media: payload.media,
    });
  }

  handleDisconnect(client: WebSocket): void {
    const peer = this.peers.get(client);
    if (!peer) return;
    const room = this.rooms.get(peer.roomId);
    if (room) {
      room.delete(peer);
      if (room.size === 0) this.rooms.delete(peer.roomId);
      else this.broadcast(peer.roomId, { type: 'peer_left', role: peer.role, attemptId: peer.attemptId }, client);
    }
    this.peers.delete(client);
    this.authenticated.delete(client);
  }

  issueTicket(rawSessionToken: string): {
    ticket: string;
    expiresAt: string;
    turn: { username: string; credential: string; urls: string[] };
  } {
    const secret = process.env.TURN_SHARED_SECRET;
    if (!secret) {
      throw new ServiceUnavailableException('TURN_SHARED_SECRET must be configured before issuing TURN credentials.');
    }
    const ticket = randomBytes(32).toString('hex');
    const expiresAt = Date.now() + 30_000;
    this.tickets.set(ticket, { rawSessionToken, expiresAt });
    const turnUsername = String(Math.floor(expiresAt / 1000));
    const turnCredential = createHmac('sha1', secret).update(turnUsername).digest('base64');
    const urls = (process.env.TURN_URLS || 'turn:127.0.0.1:3478').split(',').map((url) => url.trim()).filter(Boolean);
    return {
      ticket,
      expiresAt: new Date(expiresAt).toISOString(),
      turn: { username: turnUsername, credential: turnCredential, urls },
    };
  }

  private async handleMessage(client: WebSocket, rawMessage: string): Promise<void> {
    this.logger.debug(`Proctoring socket message: ${rawMessage.slice(0, 200)}`);
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(rawMessage) as Record<string, unknown>;
    } catch {
      this.send(client, { type: 'error', code: 'INVALID_MESSAGE' });
      return;
    }

    if (message.type === 'join') {
      await this.join(client, message);
      return;
    }

    const peer = this.peers.get(client);
    if (!peer) {
      this.send(client, { type: 'error', code: 'NOT_JOINED' });
      return;
    }
    if (message.type === 'signal') {
      const targetAttemptId = typeof message.attemptId === 'string' ? message.attemptId : peer.attemptId;
      this.broadcast(peer.roomId, {
        type: 'signal',
        fromRole: peer.role,
        attemptId: targetAttemptId,
        payload: message.payload,
      }, peer.role === 'student' ? client : undefined);
      return;
    }
    if (message.type === 'status') {
      this.broadcast(peer.roomId, {
        type: 'status',
        role: peer.role,
        attemptId: peer.attemptId,
        media: message.media,
      });
    }
  }

  private async join(client: WebSocket, message: Record<string, unknown>): Promise<void> {
    let user = this.authenticated.get(client);
    if (!user) {
      const ticket = typeof message.ticket === 'string' ? message.ticket : null;
      const issued = ticket ? this.tickets.get(ticket) : null;
      if (!issued || issued.expiresAt <= Date.now()) {
        if (ticket) this.tickets.delete(ticket);
        this.send(client, { type: 'error', code: 'FORBIDDEN_JOIN' });
        client.close(4401, 'Authentication required');
        return;
      }
      if (ticket) this.tickets.delete(ticket);
      try {
        user = (await this.sessions.validateSession(issued.rawSessionToken)).user;
        this.authenticated.set(client, user);
      } catch {
        this.send(client, { type: 'error', code: 'FORBIDDEN_JOIN' });
        client.close(4401, 'Authentication required');
        return;
      }
    }
    if (!user) {
      client.close(4401, 'Authentication required');
      return;
    }
    try {
      const role = await this.findRole(user.id);
      const attemptId = typeof message.attemptId === 'string' ? message.attemptId : null;
      const examinationId = typeof message.examinationId === 'string' ? message.examinationId : null;

      if (role === 'student' && attemptId) {
        await this.assessments.authorizeProctoringAttempt(attemptId, user);
        this.addPeer(client, 'student', user.id, attemptId, attemptId);
        return;
      }
      if ((role === 'instructor' || role === 'department_head' || role === 'system_admin') && attemptId && examinationId) {
        await this.assessments.authorizeProctoringExamination(examinationId, attemptId, user);
        this.addPeer(client, 'proctor', user.id, attemptId, attemptId);
        return;
      }
      this.send(client, { type: 'error', code: 'FORBIDDEN_JOIN' });
    } catch (error) {
      this.send(client, { type: 'error', code: 'FORBIDDEN_JOIN', message: error instanceof Error ? error.message : 'Forbidden' });
    }
  }

  private async findRole(userId: string): Promise<string | null> {
    const assignment = await this.dataSource.getRepository(UserRoleAssignmentEntity).findOne({
      where: { userId, revokedAt: IsNull() },
      relations: ['role'],
      order: { assignedAt: 'DESC' },
    });
    return assignment?.role?.code || null;
  }

  private addPeer(client: WebSocket, role: ProctoringRole, userId: string, roomId: string, attemptId: string): void {
    const peer: ProctoringPeer = { socket: client, role, userId, roomId, attemptId };
    const room = this.rooms.get(roomId) || new Set<ProctoringPeer>();
    room.add(peer);
    this.rooms.set(roomId, room);
    this.peers.set(client, peer);
    this.send(client, { type: 'joined', role, roomId, attemptId });
    this.broadcast(roomId, { type: 'peer_joined', role, attemptId }, client);
  }

  private broadcast(roomId: string, message: Record<string, unknown>, excluded?: WebSocket): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    for (const peer of room) {
      if (peer.socket !== excluded && peer.socket.readyState === WebSocket.OPEN) {
        peer.socket.send(JSON.stringify(message));
      }
    }
  }

  private send(client: WebSocket, message: Record<string, unknown>): void {
    if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(message));
  }

  private readTicket(url: string | undefined): string | null {
    if (!url) return null;
    try {
      const parsed = new URL(url, 'http://localhost');
      return parsed.searchParams.get('ticket');
    } catch {
      return null;
    }
  }
}
