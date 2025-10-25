import { ComponentMetadata, isComponentMetadata } from '../types/atomic.js';
import { FileSystemUtils } from '../utils/fileSystem.js';
import path from 'path';

export interface MetadataManagerOptions {
  /** Use planned directory instead of current */
  planned?: boolean;
}

/**
 * Manages component metadata file operations for Atomic Design system.
 * Handles loading and saving ComponentMetadata with mirrored source structure.
 */
export class MetadataManager {
  private readonly metadataBaseDir: string;

  constructor(metadataBaseDir: string = 'src-metadata') {
    this.metadataBaseDir = metadataBaseDir;
  }

  /**
   * Transform source file path to corresponding metadata file path.
   * Maps src/ structure to src-metadata/current/ or src-metadata/planned/
   *
   * @param sourcePath - Source file path (e.g., 'src/common/Button.tsx')
   * @param options - Options for metadata path generation
   * @returns Metadata file path (e.g., 'src-metadata/current/common/Button.json')
   */
  getMetadataPath(sourcePath: string, options: MetadataManagerOptions = {}): string {
    const { planned = false } = options;

    // Normalize the path and ensure it's relative
    const normalizedPath = path.normalize(sourcePath);

    // Check if path starts with src/
    if (!normalizedPath.startsWith('src/') && !normalizedPath.startsWith('src\\')) {
      throw new Error(`Source path must start with 'src/': ${sourcePath}`);
    }

    // Remove 'src/' prefix
    const relativePath = normalizedPath.slice(4);

    // Change file extension to .json
    const pathWithoutExt = relativePath.replace(/\.(tsx?|jsx?)$/, '');
    const jsonPath = `${pathWithoutExt}.json`;

    // Build metadata path
    const subdirectory = planned ? 'planned' : 'current';
    return path.join(this.metadataBaseDir, subdirectory, jsonPath);
  }

  /**
   * Load component metadata from file.
   * Returns null if file doesn't exist (graceful handling).
   *
   * @param metadataPath - Path to metadata file
   * @returns ComponentMetadata object or null if file doesn't exist
   * @throws Error if file exists but contains invalid data
   */
  async loadMetadata(metadataPath: string): Promise<ComponentMetadata | null> {
    try {
      // Check if file exists first
      if (!(await FileSystemUtils.exists(metadataPath))) {
        return null;
      }

      // Read and parse JSON
      const data = await FileSystemUtils.readJsonFile<unknown>(metadataPath);

      // Validate data structure
      if (!isComponentMetadata(data)) {
        throw new Error(`Invalid metadata structure in file: ${metadataPath}`);
      }

      return data;
    } catch (error) {
      // Re-throw with context if it's not a "file doesn't exist" error
      if (error instanceof Error) {
        throw new Error(`Failed to load metadata from ${metadataPath}: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Save component metadata to file.
   * Creates directory structure if it doesn't exist.
   *
   * @param metadataPath - Path to save metadata file
   * @param metadata - ComponentMetadata object to save
   * @throws Error if metadata is invalid or file operation fails
   */
  async saveMetadata(metadataPath: string, metadata: ComponentMetadata): Promise<void> {
    try {
      // Validate metadata before saving
      if (!isComponentMetadata(metadata)) {
        throw new Error('Invalid metadata object provided');
      }

      // Save to file (FileSystemUtils handles directory creation)
      await FileSystemUtils.writeJsonFile(metadataPath, metadata);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to save metadata to ${metadataPath}: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Load metadata for a source file by its path.
   * Convenience method that combines getMetadataPath() and loadMetadata().
   *
   * @param sourcePath - Source file path
   * @param options - Options for metadata loading
   * @returns ComponentMetadata object or null if not found
   */
  async loadMetadataForSource(
    sourcePath: string,
    options: MetadataManagerOptions = {}
  ): Promise<ComponentMetadata | null> {
    const metadataPath = this.getMetadataPath(sourcePath, options);
    return this.loadMetadata(metadataPath);
  }

  /**
   * Save metadata for a source file by its path.
   * Convenience method that combines getMetadataPath() and saveMetadata().
   *
   * @param sourcePath - Source file path
   * @param metadata - ComponentMetadata object to save
   * @param options - Options for metadata saving
   */
  async saveMetadataForSource(
    sourcePath: string,
    metadata: ComponentMetadata,
    options: MetadataManagerOptions = {}
  ): Promise<void> {
    const metadataPath = this.getMetadataPath(sourcePath, options);
    await this.saveMetadata(metadataPath, metadata);
  }
}