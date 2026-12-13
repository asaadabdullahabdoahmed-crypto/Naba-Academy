import { IncomingMessage, ServerResponse } from 'node:http';
import {
  handleStagingRestrictedRequest,
  resolveStagingStartupMode,
} from './staging-startup';

describe('staging startup modes', () => {
  it('requires an explicitly supported mode', () => {
    expect(resolveStagingStartupMode('preflight')).toBe('preflight');
    expect(resolveStagingStartupMode('application')).toBe('application');
    expect(resolveStagingStartupMode('initialize-fixtures-dry-run')).toBe(
      'initialize-fixtures-dry-run',
    );
    expect(resolveStagingStartupMode('initialize-fixtures-apply')).toBe(
      'initialize-fixtures-apply',
    );
    expect(() => resolveStagingStartupMode(undefined)).toThrow(
      'STAGING_STARTUP_MODE must be one of',
    );
    expect(() => resolveStagingStartupMode('unknown')).toThrow(
      'STAGING_STARTUP_MODE must be one of',
    );
  });

  it('serves only generic health status during restricted operations', () => {
    const response = {
      statusCode: 0,
      setHeader: jest.fn(),
      end: jest.fn(),
    } as unknown as ServerResponse;

    handleStagingRestrictedRequest(
      { method: 'GET', url: '/health' } as IncomingMessage,
      response,
    );

    expect(response.statusCode).toBe(200);
    expect(response.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(response.end).toHaveBeenCalledWith('{"status":"ok"}');
  });

  it('does not expose operational data on application routes during restricted operations', () => {
    const response = {
      statusCode: 0,
      setHeader: jest.fn(),
      end: jest.fn(),
    } as unknown as ServerResponse;

    handleStagingRestrictedRequest(
      { method: 'GET', url: '/api/v1/admin' } as IncomingMessage,
      response,
    );

    expect(response.statusCode).toBe(503);
    expect(response.end).toHaveBeenCalledWith();
  });
});
