import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from './apiClient';
import { ProctoringClient } from './proctoringClient';
vi.mock('./apiClient',()=>({API_BASE_URL:'https://backend.example.test/api/v1',apiRequest:vi.fn()}));
afterEach(()=>vi.unstubAllGlobals());
import { createProctoringWebSocketUrl } from './proctoringClient';

describe('createProctoringWebSocketUrl', () => {
  it('connects to the configured backend origin in production', () => {
    expect(
      createProctoringWebSocketUrl(
        'https://naba-academy.onrender.com/api/v1',
        'https://naba-academy-frontend.onrender.com',
      ),
    ).toBe('wss://naba-academy.onrender.com/proctoring');
  });

  it('uses the Vite origin for relative API URLs', () => {
    expect(
      createProctoringWebSocketUrl('/api/v1', 'http://localhost:3000'),
    ).toBe('ws://localhost:3000/proctoring');
  });
});

it('does not open a socket if a ticket arrives after disconnect',async()=>{
 let resolve!:(value:unknown)=>void;vi.mocked(apiRequest).mockReturnValue(new Promise(r=>{resolve=r;}) as never);
 const socket=vi.fn();vi.stubGlobal('WebSocket',socket);const client=new ProctoringClient(vi.fn(),vi.fn());
 const pending=client.connect('attempt');client.disconnect();resolve({ticket:'t',expiresAt:'later'});await pending;
 expect(socket).not.toHaveBeenCalled();
});

it('uses STUN for an explicitly authorized direct-mode response',async()=>{
 vi.mocked(apiRequest).mockResolvedValue({ticket:'ticket',expiresAt:'later',transport:'direct'});
 const client=new ProctoringClient(vi.fn(),vi.fn());
 const servers=await client.getIceServers();
 expect(servers).toEqual([{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']}]);client.disconnect();
});
it('does not bypass an HTTP authentication failure with a local fallback',async()=>{
 vi.mocked(apiRequest).mockRejectedValue(new Error('Authentication required'));
 const client=new ProctoringClient(vi.fn(),vi.fn());
 await expect(client.getIceServers()).rejects.toThrow('Authentication required');client.disconnect();
});

it('requires the server media protocol before opening a monitored session',async()=>{
 vi.mocked(apiRequest).mockResolvedValue({ticket:'ticket',mediaTransport:'websocket-v1',transport:'server'});
 const client=new ProctoringClient(vi.fn(),vi.fn());await expect(client.checkMediaRelay()).resolves.toBeUndefined();
 vi.mocked(apiRequest).mockResolvedValue({ticket:'legacy',transport:'direct'});
 await expect(client.checkMediaRelay()).rejects.toThrow('backend must be updated');client.disconnect();
});
