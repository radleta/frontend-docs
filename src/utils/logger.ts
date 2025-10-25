import chalk from 'chalk';

export type LogLevel = 'quiet' | 'normal' | 'verbose' | 'debug';

export class Logger {
  private level: LogLevel;
  private startTime: number;

  constructor(level: LogLevel = 'normal') {
    this.level = level;
    this.startTime = Date.now();
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  private shouldLog(messageLevel: LogLevel): boolean {
    const levels: Record<LogLevel, number> = {
      quiet: 0,
      normal: 1,
      verbose: 2,
      debug: 3,
    };
    return levels[messageLevel] <= levels[this.level];
  }

  private formatMessage(level: string, message: string, ...args: unknown[]): string {
    const timestamp = new Date().toISOString();
    const elapsed = Date.now() - this.startTime;
    const formattedArgs = args.length > 0 ? ' ' + args.map(arg =>
      typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
    ).join(' ') : '';

    return `[${timestamp}] [${level}] [+${elapsed}ms] ${message}${formattedArgs}`;
  }

  error(message: string, ...args: unknown[]): void {
    console.error(chalk.red(this.formatMessage('ERROR', message, ...args)));
  }

  warn(message: string, ...args: unknown[]): void {
    if (this.shouldLog('normal')) {
      console.warn(chalk.yellow(this.formatMessage('WARN', message, ...args)));
    }
  }

  info(message: string, ...args: unknown[]): void {
    if (this.shouldLog('normal')) {
      console.info(chalk.blue(this.formatMessage('INFO', message, ...args)));
    }
  }

  success(message: string, ...args: unknown[]): void {
    if (this.shouldLog('normal')) {
      console.log(chalk.green(this.formatMessage('SUCCESS', message, ...args)));
    }
  }

  verbose(message: string, ...args: unknown[]): void {
    if (this.shouldLog('verbose')) {
      console.log(chalk.gray(this.formatMessage('VERBOSE', message, ...args)));
    }
  }

  debug(message: string, ...args: unknown[]): void {
    if (this.shouldLog('debug')) {
      console.log(chalk.magenta(this.formatMessage('DEBUG', message, ...args)));
    }
  }

  progress(message: string): void {
    if (this.shouldLog('normal')) {
      process.stdout.write(chalk.cyan(`\r${message}...`));
    }
  }

  progressComplete(message: string): void {
    if (this.shouldLog('normal')) {
      process.stdout.write(chalk.green(`\r${message} ✓\n`));
    }
  }

  progressFailed(message: string): void {
    if (this.shouldLog('normal')) {
      process.stdout.write(chalk.red(`\r${message} ✗\n`));
    }
  }
}

// Global logger instance
let globalLogger = new Logger();

export function setGlobalLogger(logger: Logger): void {
  globalLogger = logger;
}

export function getLogger(): Logger {
  return globalLogger;
}