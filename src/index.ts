#!/usr/bin/env node

import { createProgram, parseOptions, executeCommand } from './cli/commands';
import { generateCommand, initCommand, initPlannedAdditionCommand, initPlannedModificationCommand, validateCommand } from './commands/index';

async function main(): Promise<void> {
  const program = createProgram();

  // Main action - generate schema documentation
  program.action(async () => {
    const options = parseOptions(program);

    await executeCommand(options, async (context) => {
      // Determine which command to run based on options
      if (context.options.initPlannedAddition) {
        await initPlannedAdditionCommand(context);
      } else if (context.options.initPlannedModification) {
        await initPlannedModificationCommand(context);
      } else if (context.options.init) {
        await initCommand(context);
      } else if (context.options.validateOnly) {
        await validateCommand(context);
      } else {
        await generateCommand(context);
      }
    });
  });

  await program.parseAsync();
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});