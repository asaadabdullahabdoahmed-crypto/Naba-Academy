import { AdvancedConsoleLogger, LogLevel } from 'typeorm';
import { formatSafeStartupError } from './safe-startup-error';

describe('formatSafeStartupError', () => {
  it('reports the SQLSTATE without serializing driver details or query parameters', () => {
    const error = Object.assign(
      new Error('password hash leaked in driver message'),
      {
        query: 'INSERT INTO users (password_hash) VALUES ($1)',
        parameters: ['secret-hash'],
        driverError: {
          code: '22001',
          detail: 'secret-hash and connection credentials',
        },
      },
    );

    const summary = formatSafeStartupError(error);

    expect(summary).toBe(
      'Operation failed with database error 22001; details suppressed.',
    );
    expect(summary).not.toContain('password hash');
    expect(summary).not.toContain('secret-hash');
    expect(summary).not.toContain('credentials');
    expect(summary).not.toContain('INSERT INTO');
  });

  it('suppresses arbitrary startup error messages', () => {
    expect(formatSafeStartupError(new Error('database connection credential'))).toBe(
      'Operation failed; error details suppressed.',
    );
  });

  it('does not emit SQL or sensitive parameters at staging and production log levels', () => {
    const query = 'INSERT INTO users (password_hash) VALUES ($1)';
    const parameters = ['sensitive-password-hash', 'database-credential'];
    const output = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const errorOutput = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    try {
      const logLevels: LogLevel[][] = [
        ['warn', 'migration'],
        ['warn'],
      ];
      for (const levels of logLevels) {
        const logger = new AdvancedConsoleLogger(levels);
        logger.logQuery(query, parameters);
        logger.logQueryError(
          'driver error containing sensitive-password-hash',
          query,
          parameters,
        );
      }

      expect(output).not.toHaveBeenCalled();
      expect(errorOutput).not.toHaveBeenCalled();
    } finally {
      output.mockRestore();
      errorOutput.mockRestore();
    }
  });
});
