#!/usr/bin/env node
/**
 * Migration script for planned additions organization
 * Migrates from atomic design types (atoms/, molecules/, organisms/, pages/)
 * to source structure mirroring (components/, accounts/, etc.)
 */

const fs = require('fs').promises;
const path = require('path');

// ANSI color codes for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m'
};

class PlannedAdditionsMigrator {
  constructor(options = {}) {
    this.metadataDir = options.metadataDir || 'src-metadata';
    this.dryRun = options.dryRun || false;
    this.verbose = options.verbose || false;
    this.backup = options.backup !== false; // Default true

    this.atomicTypeFolders = ['atoms', 'molecules', 'organisms', 'templates', 'pages'];
    this.migrations = [];
    this.errors = [];
  }

  log(message, color = 'reset') {
    console.log(`${colors[color]}${message}${colors.reset}`);
  }

  error(message) {
    this.log(`❌ ${message}`, 'red');
    this.errors.push(message);
  }

  success(message) {
    this.log(`✅ ${message}`, 'green');
  }

  warn(message) {
    this.log(`⚠️  ${message}`, 'yellow');
  }

  info(message) {
    if (this.verbose) {
      this.log(`ℹ️  ${message}`, 'cyan');
    }
  }

  async run() {
    this.log('🚀 Starting planned additions migration', 'bright');
    this.log(`📁 Metadata directory: ${this.metadataDir}`, 'blue');
    this.log(`🔍 Mode: ${this.dryRun ? 'DRY RUN' : 'EXECUTE'}`, this.dryRun ? 'yellow' : 'green');

    try {
      // Step 1: Validate directory structure
      await this.validateDirectoryStructure();

      // Step 2: Scan for files to migrate
      await this.scanForMigrations();

      // Step 3: Create backup if needed
      if (!this.dryRun && this.backup && this.migrations.length > 0) {
        await this.createBackup();
      }

      // Step 4: Execute migrations
      if (this.migrations.length > 0) {
        await this.executeMigrations();
      } else {
        this.success('No files need migration - already using domain-based organization!');
      }

      // Step 5: Cleanup empty directories
      if (!this.dryRun && this.migrations.length > 0) {
        await this.cleanupEmptyDirectories();
      }

      // Step 6: Validation
      if (!this.dryRun && this.migrations.length > 0) {
        await this.validateMigration();
      }

      this.printSummary();

    } catch (error) {
      this.error(`Migration failed: ${error.message}`);
      process.exit(1);
    }
  }

  async validateDirectoryStructure() {
    const plannedDir = path.join(this.metadataDir, 'planned', 'additions');

    try {
      await fs.access(plannedDir);
      this.info(`Found planned additions directory: ${plannedDir}`);
    } catch (error) {
      this.warn(`Planned additions directory not found: ${plannedDir}`);
      this.log('This is normal if no planned additions exist yet.');
      return;
    }
  }

  async scanForMigrations() {
    this.log('🔍 Scanning for files that need migration...', 'blue');

    const plannedDir = path.join(this.metadataDir, 'planned', 'additions');

    try {
      await fs.access(plannedDir);
    } catch (error) {
      this.info('No planned additions directory found - nothing to migrate');
      return;
    }

    // Check each atomic type folder
    for (const atomicType of this.atomicTypeFolders) {
      const atomicTypeDir = path.join(plannedDir, atomicType);

      try {
        await fs.access(atomicTypeDir);
        await this.scanDirectory(atomicTypeDir, atomicType);
      } catch (error) {
        // Directory doesn't exist - this is expected for the new structure
        this.info(`No ${atomicType} directory found (expected for new structure)`);
      }
    }

    this.log(`📋 Found ${this.migrations.length} files to migrate`, this.migrations.length > 0 ? 'yellow' : 'green');
  }

  async scanDirectory(directory, atomicType) {
    const entries = await fs.readdir(directory, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        await this.scanDirectory(fullPath, atomicType);
      } else if (entry.name.endsWith('.json')) {
        await this.analyzePlannedFile(fullPath, atomicType);
      }
    }
  }

  async analyzePlannedFile(filePath, atomicType) {
    try {
      const content = await fs.readFile(filePath, 'utf8');
      const metadata = JSON.parse(content);

      if (!metadata.filePath) {
        this.error(`File ${filePath} missing filePath property - cannot determine target location`);
        return;
      }

      // Extract domain path from filePath like "src/accounts/settings/SettingsPage.tsx"
      const srcMatch = metadata.filePath.match(/^src\/(.+)\.(tsx?|jsx?)$/);

      if (!srcMatch) {
        this.error(`File ${filePath} has invalid filePath format: ${metadata.filePath}`);
        return;
      }

      const pathWithoutExt = srcMatch[1]; // "accounts/settings/SettingsPage"
      const targetPath = path.join(
        this.metadataDir,
        'planned',
        'additions',
        `${pathWithoutExt}.json`
      );

      // Only add to migrations if it's actually moving to a different location
      if (path.normalize(filePath) !== path.normalize(targetPath)) {
        this.migrations.push({
          sourcePath: filePath,
          targetPath: targetPath,
          atomicType: atomicType,
          metadata: metadata
        });

        this.info(`Will migrate: ${filePath} -> ${targetPath}`);
      } else {
        this.info(`Already in correct location: ${filePath}`);
      }

    } catch (error) {
      this.error(`Failed to read/parse file ${filePath}: ${error.message}`);
    }
  }

  async createBackup() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(this.metadataDir, `planned-additions-backup-${timestamp}`);

    this.log(`📦 Creating backup at: ${backupDir}`, 'blue');

    await fs.mkdir(backupDir, { recursive: true });

    for (const migration of this.migrations) {
      const relativePath = path.relative(path.join(this.metadataDir, 'planned', 'additions'), migration.sourcePath);
      const backupPath = path.join(backupDir, relativePath);

      // Ensure backup directory structure exists
      await fs.mkdir(path.dirname(backupPath), { recursive: true });

      // Copy file to backup
      await fs.copyFile(migration.sourcePath, backupPath);
      this.info(`Backed up: ${migration.sourcePath} -> ${backupPath}`);
    }

    this.success(`Backup created at: ${backupDir}`);
  }

  async executeMigrations() {
    this.log(`🔄 ${this.dryRun ? 'Would execute' : 'Executing'} ${this.migrations.length} migrations...`, 'blue');

    for (const migration of this.migrations) {
      if (this.dryRun) {
        this.log(`[DRY RUN] Would move: ${migration.sourcePath} -> ${migration.targetPath}`, 'yellow');
      } else {
        try {
          // Ensure target directory exists
          await fs.mkdir(path.dirname(migration.targetPath), { recursive: true });

          // Move file
          await fs.rename(migration.sourcePath, migration.targetPath);
          this.info(`Migrated: ${migration.sourcePath} -> ${migration.targetPath}`);
        } catch (error) {
          this.error(`Failed to migrate ${migration.sourcePath}: ${error.message}`);
        }
      }
    }
  }

  async cleanupEmptyDirectories() {
    this.log('🧹 Cleaning up empty atomic type directories...', 'blue');

    for (const atomicType of this.atomicTypeFolders) {
      const atomicTypeDir = path.join(this.metadataDir, 'planned', 'additions', atomicType);

      try {
        // Check if directory exists and is empty
        const entries = await fs.readdir(atomicTypeDir);
        if (entries.length === 0) {
          await fs.rmdir(atomicTypeDir);
          this.info(`Removed empty directory: ${atomicTypeDir}`);
        } else {
          this.info(`Directory not empty, keeping: ${atomicTypeDir}`);
        }
      } catch (error) {
        // Directory doesn't exist - that's fine
        this.info(`Directory already removed or doesn't exist: ${atomicTypeDir}`);
      }
    }
  }

  async validateMigration() {
    this.log('✅ Validating migration results...', 'blue');

    let validationErrors = 0;

    for (const migration of this.migrations) {
      try {
        // Check that target file exists
        await fs.access(migration.targetPath);

        // Check that source file no longer exists
        try {
          await fs.access(migration.sourcePath);
          this.error(`Source file still exists after migration: ${migration.sourcePath}`);
          validationErrors++;
        } catch (error) {
          // Source file doesn't exist - this is correct
          this.info(`✓ Source file correctly removed: ${migration.sourcePath}`);
        }

        // Validate target file content
        const content = await fs.readFile(migration.targetPath, 'utf8');
        const metadata = JSON.parse(content);

        if (JSON.stringify(metadata) !== JSON.stringify(migration.metadata)) {
          this.error(`File content mismatch after migration: ${migration.targetPath}`);
          validationErrors++;
        } else {
          this.info(`✓ File content verified: ${migration.targetPath}`);
        }

      } catch (error) {
        this.error(`Migration validation failed for ${migration.targetPath}: ${error.message}`);
        validationErrors++;
      }
    }

    if (validationErrors === 0) {
      this.success('Migration validation passed!');
    } else {
      throw new Error(`Migration validation failed with ${validationErrors} errors`);
    }
  }

  printSummary() {
    this.log('\n📊 Migration Summary', 'bright');
    this.log('='.repeat(40), 'blue');

    if (this.migrations.length === 0) {
      this.success('✅ No migration needed - files already use domain-based organization');
    } else {
      this.log(`📁 Files processed: ${this.migrations.length}`, 'cyan');

      if (this.dryRun) {
        this.log(`🔍 Mode: DRY RUN - no files were actually moved`, 'yellow');
        this.log(`💡 Run without --dry-run to execute the migration`, 'cyan');
      } else {
        this.success(`✅ Migration completed successfully`);
        if (this.backup) {
          this.log(`📦 Backup created for safety`, 'green');
        }
      }
    }

    if (this.errors.length > 0) {
      this.log(`❌ Errors encountered: ${this.errors.length}`, 'red');
      this.errors.forEach(error => this.log(`   ${error}`, 'red'));
    }

    this.log('='.repeat(40), 'blue');
  }
}

// CLI interface
async function main() {
  const args = process.argv.slice(2);
  const options = {
    dryRun: args.includes('--dry-run'),
    verbose: args.includes('--verbose') || args.includes('-v'),
    backup: !args.includes('--no-backup'),
  };

  // Extract metadata directory if provided
  const metadataDirIndex = args.indexOf('--metadata-dir');
  if (metadataDirIndex !== -1 && args[metadataDirIndex + 1]) {
    options.metadataDir = args[metadataDirIndex + 1];
  }

  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
${colors.bright}Planned Additions Migration Script${colors.reset}

Migrates planned additions from atomic design type organization
(atoms/, molecules/, organisms/, pages/) to source structure
mirroring (components/, accounts/, etc.).

${colors.bright}Usage:${colors.reset}
  node migrate-planned-additions.js [options]

${colors.bright}Options:${colors.reset}
  --metadata-dir <path>  Metadata directory (default: src-metadata)
  --dry-run             Show what would be migrated without making changes
  --verbose, -v         Verbose output with detailed logging
  --no-backup           Skip creating backup before migration
  --help, -h            Show this help message

${colors.bright}Examples:${colors.reset}
  node migrate-planned-additions.js --dry-run
  node migrate-planned-additions.js --verbose
  node migrate-planned-additions.js --metadata-dir custom-metadata
`);
    process.exit(0);
  }

  const migrator = new PlannedAdditionsMigrator(options);
  await migrator.run();
}

// Run if called directly
if (require.main === module) {
  main().catch(error => {
    console.error(`${colors.red}Migration failed: ${error.message}${colors.reset}`);
    process.exit(1);
  });
}

module.exports = { PlannedAdditionsMigrator };