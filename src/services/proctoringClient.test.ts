import { describe, expect, it } from 'vitest';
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
