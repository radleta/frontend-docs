import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Logger, LogLevel } from '@utils/logger';

describe('Logger', () => {
  let consoleSpy: {
    log: ReturnType<typeof vi.spyOn>;
    info: ReturnType<typeof vi.spyOn>;
    warn: ReturnType<typeof vi.spyOn>;
    error: ReturnType<typeof vi.spyOn>;
  };

  beforeEach(() => {
    consoleSpy = {
      log: vi.spyOn(console, 'log').mockImplementation(() => {}),
      info: vi.spyOn(console, 'info').mockImplementation(() => {}),
      warn: vi.spyOn(console, 'warn').mockImplementation(() => {}),
      error: vi.spyOn(console, 'error').mockImplementation(() => {}),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('constructor', () => {
    it('should create logger with default level', () => {
      const logger = new Logger();
      expect(logger).toBeInstanceOf(Logger);
    });

    it('should create logger with specified level', () => {
      const logger = new Logger('debug');
      expect(logger).toBeInstanceOf(Logger);
    });
  });

  describe('setLevel', () => {
    it('should change log level', () => {
      const logger = new Logger('quiet');
      logger.info('should not log');
      expect(consoleSpy.info).not.toHaveBeenCalled();

      logger.setLevel('normal');
      logger.info('should log');
      expect(consoleSpy.info).toHaveBeenCalled();
    });
  });

  describe('log level filtering', () => {
    const testCases: Array<{
      level: LogLevel;
      shouldLog: { error: boolean; warn: boolean; info: boolean; verbose: boolean; debug: boolean };
    }> = [
      {
        level: 'quiet',
        shouldLog: { error: true, warn: false, info: false, verbose: false, debug: false },
      },
      {
        level: 'normal',
        shouldLog: { error: true, warn: true, info: true, verbose: false, debug: false },
      },
      {
        level: 'verbose',
        shouldLog: { error: true, warn: true, info: true, verbose: true, debug: false },
      },
      {
        level: 'debug',
        shouldLog: { error: true, warn: true, info: true, verbose: true, debug: true },
      },
    ];

    testCases.forEach(({ level, shouldLog }) => {
      describe(`when level is ${level}`, () => {
        let logger: Logger;

        beforeEach(() => {
          logger = new Logger(level);
        });

        it(`should ${shouldLog.error ? '' : 'not '}log error messages`, () => {
          logger.error('test error');
          if (shouldLog.error) {
            expect(consoleSpy.error).toHaveBeenCalled();
          } else {
            expect(consoleSpy.error).not.toHaveBeenCalled();
          }
        });

        it(`should ${shouldLog.warn ? '' : 'not '}log warn messages`, () => {
          logger.warn('test warn');
          if (shouldLog.warn) {
            expect(consoleSpy.warn).toHaveBeenCalled();
          } else {
            expect(consoleSpy.warn).not.toHaveBeenCalled();
          }
        });

        it(`should ${shouldLog.info ? '' : 'not '}log info messages`, () => {
          logger.info('test info');
          if (shouldLog.info) {
            expect(consoleSpy.info).toHaveBeenCalled();
          } else {
            expect(consoleSpy.info).not.toHaveBeenCalled();
          }
        });

        it(`should ${shouldLog.verbose ? '' : 'not '}log verbose messages`, () => {
          logger.verbose('test verbose');
          if (shouldLog.verbose) {
            expect(consoleSpy.log).toHaveBeenCalled();
          } else {
            expect(consoleSpy.log).not.toHaveBeenCalled();
          }
        });

        it(`should ${shouldLog.debug ? '' : 'not '}log debug messages`, () => {
          logger.debug('test debug');
          if (shouldLog.debug) {
            expect(consoleSpy.log).toHaveBeenCalled();
          } else {
            expect(consoleSpy.log).not.toHaveBeenCalled();
          }
        });
      });
    });
  });

  describe('message formatting', () => {
    it('should format messages with timestamp and level', () => {
      const logger = new Logger('debug');
      logger.info('test message');

      expect(consoleSpy.info).toHaveBeenCalledWith(
        expect.stringMatching(/\[\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z\] \[INFO\] \[\+\d+ms\] test message/)
      );
    });

    it('should format messages with additional arguments', () => {
      const logger = new Logger('debug');
      logger.info('test message', 'arg1', { key: 'value' });

      expect(consoleSpy.info).toHaveBeenCalledWith(
        expect.stringMatching(/test message arg1 {\s*"key": "value"\s*}/)
      );
    });
  });

  describe('progress methods', () => {
    let stdoutSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    });

    afterEach(() => {
      stdoutSpy.mockRestore();
    });

    it('should write progress messages', () => {
      const logger = new Logger('normal');
      logger.progress('processing');

      expect(stdoutSpy).toHaveBeenCalledWith(expect.stringContaining('processing...'));
    });

    it('should write progress complete messages', () => {
      const logger = new Logger('normal');
      logger.progressComplete('processed');

      expect(stdoutSpy).toHaveBeenCalledWith(expect.stringContaining('processed ✓'));
    });

    it('should write progress failed messages', () => {
      const logger = new Logger('normal');
      logger.progressFailed('failed to process');

      expect(stdoutSpy).toHaveBeenCalledWith(expect.stringContaining('failed to process ✗'));
    });

    it('should not write progress messages in quiet mode', () => {
      const logger = new Logger('quiet');
      logger.progress('processing');

      expect(stdoutSpy).not.toHaveBeenCalled();
    });
  });
});