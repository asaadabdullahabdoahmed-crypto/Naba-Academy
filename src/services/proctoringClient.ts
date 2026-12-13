import { API_BASE_URL, apiRequest } from './apiClient';

export type ProctoringMessage = Record<string, unknown>;

export function createProctoringWebSocketUrl(
  apiBaseUrl = API_BASE_URL,
  pageOrigin = window.location.origin,
): string {
  const backendUrl = new URL(apiBaseUrl, pageOrigin);
  backendUrl.protocol = backendUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  backendUrl.pathname = '/proctoring';
  backendUrl.search = '';
  backendUrl.hash = '';
  return backendUrl.toString();
}

export class ProctoringClient {
  private socket: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private closed = false;
  private joinTicket: string | null = null;

  constructor(
    private readonly onMessage: (message: ProctoringMessage) => void,
    private readonly onConnectionChange: (connected: boolean) => void,
  ) {}

  async connect(attemptId: string, examinationId?: string): Promise<void> {
    this.closed = false;
    let ticket: string;
    try {
      const issued = await apiRequest<{ ticket: string; expiresAt: string }>('/assessments/proctoring-ticket', {
        method: 'POST',
        body: '{}',
      });
      ticket = issued.ticket;
      this.joinTicket = issued.ticket;
    } catch {
      this.onConnectionChange(false);
      this.scheduleReconnect(attemptId, examinationId);
      return;
    }
    this.socket = new WebSocket(createProctoringWebSocketUrl());
    this.socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.onConnectionChange(true);
      this.send({
        type: 'join',
        attemptId,
        ticket: this.joinTicket,
        ...(examinationId ? { examinationId } : {}),
      });
    };
    this.socket.onmessage = (event) => {
      try {
        this.onMessage(JSON.parse(String(event.data)) as ProctoringMessage);
      } catch {
        // Ignore malformed relay messages.
      }
    };
    this.socket.onclose = () => {
      this.onConnectionChange(false);
      if (!this.closed) this.scheduleReconnect(attemptId, examinationId);
    };
    this.socket.onerror = () => this.onConnectionChange(false);
  }

  send(message: ProctoringMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ event: message.type, data: message }));
    }
  }

  disconnect(): void {
    this.closed = true;
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.socket?.close();
    this.socket = null;
  }

  async getIceServers(): Promise<RTCIceServer[]> {
    try {
      const issued = await apiRequest<{
        ticket: string;
        expiresAt: string;
        turn?: { username: string; credential: string; urls: string[] };
      }>('/assessments/proctoring-ticket', { method: 'POST', body: '{}' });
      const stun: RTCIceServer = { urls: ['stun:stun.l.google.com:19302'] };
      if (!issued.turn) return [stun];
      const turn: RTCIceServer = {
        urls: issued.turn.urls,
        username: issued.turn.username,
        credential: issued.turn.credential,
      };
      return [stun, turn];
    } catch {
      return [{ urls: ['stun:stun.l.google.com:19302'] }];
    }
  }

  private scheduleReconnect(attemptId: string, examinationId?: string): void {
    const delay = Math.min(30000, 1000 * (2 ** this.reconnectAttempt));
    this.reconnectAttempt += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect(attemptId, examinationId);
    }, delay);
  }
}
