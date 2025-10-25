import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";
import { RelationshipResolver } from "../RelationshipResolver.js";
import { ComponentMetadata } from "../../types/atomic.js";
import { MetadataManager } from "../../metadata/MetadataManager.js";
import { FileSystemUtils } from "../../utils/fileSystem.js";
import { Logger } from "../../utils/logger.js";

// Mock dependencies
vi.mock("../../metadata/MetadataManager.js");
vi.mock("../../utils/fileSystem.js");

const mockMetadataManager = vi.mocked(MetadataManager);
const mockFileSystemUtils = vi.mocked(FileSystemUtils);

// Helper function to create mock FileInfo objects
interface MockFileInfo {
  path: string;
  name: string;
  ext: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: Date;
}

const createMockFileInfo = (path: string): MockFileInfo => ({
  path,
  name: path.split("/").pop() || "",
  ext: ".json",
  isDirectory: false,
  size: 100,
  modifiedAt: new Date(),
});

describe("RelationshipResolver", () => {
  let resolver: RelationshipResolver;
  let mockLogger: Logger;

  interface MockMetadataManager {
    metadataBaseDir: string;
    loadMetadata: ReturnType<typeof vi.fn>;
    getMetadataPath: ReturnType<typeof vi.fn>;
    saveMetadata: ReturnType<typeof vi.fn>;
    loadMetadataForSource: ReturnType<typeof vi.fn>;
    saveMetadataForSource: ReturnType<typeof vi.fn>;
  }

  let mockManagerInstance: MockMetadataManager;

  // Test data
  const testComponents: ComponentMetadata[] = [
    {
      id: "button-atom",
      name: "Button",
      moduleType: "Atom",
      filePath: "src/atoms/Button.tsx",
      relationships: {
        uses: [],
      },
    },
    {
      id: "form-molecule",
      name: "Form",
      moduleType: "Molecule",
      filePath: "src/molecules/Form.tsx",
      relationships: {
        uses: ["button-atom", "input-atom"],
      },
    },
    {
      id: "input-atom",
      name: "Input",
      moduleType: "Atom",
      filePath: "src/atoms/Input.tsx",
      relationships: {
        uses: [],
      },
    },
    {
      id: "sidebar-organism",
      name: "Sidebar",
      moduleType: "Organism",
      filePath: "src/organisms/Sidebar.tsx",
      relationships: {
        uses: ["form-molecule", "button-atom"],
      },
    },
    {
      id: "home-page",
      name: "HomePage",
      moduleType: "Page",
      filePath: "src/pages/HomePage.tsx",
      navigation: {
        linksTo: ["profile-page", "settings-page"],
      },
    },
    {
      id: "profile-page",
      name: "ProfilePage",
      moduleType: "Page",
      filePath: "src/pages/ProfilePage.tsx",
      navigation: {
        linksTo: ["home-page"],
      },
    },
    {
      id: "settings-page",
      name: "SettingsPage",
      moduleType: "Page",
      filePath: "src/pages/SettingsPage.tsx",
      navigation: {
        linksTo: ["home-page"],
      },
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();

    // Create a real Logger in quiet mode to avoid console output during tests
    mockLogger = new Logger('quiet');

    // Spy on logger methods for test assertions
    vi.spyOn(mockLogger, 'debug');
    vi.spyOn(mockLogger, 'warn');
    vi.spyOn(mockLogger, 'info');
    vi.spyOn(mockLogger, 'error');

    // Mock MetadataManager instance
    mockManagerInstance = {
      metadataBaseDir: 'test-metadata',
      loadMetadata: vi.fn(),
      getMetadataPath: vi.fn(),
      saveMetadata: vi.fn(),
      loadMetadataForSource: vi.fn(),
      saveMetadataForSource: vi.fn(),
    };
    mockMetadataManager.mockImplementation(() => mockManagerInstance as unknown as MetadataManager);

    resolver = new RelationshipResolver("src-metadata", mockLogger);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("constructor", () => {
    it("should use default metadata base directory", () => {
      const defaultResolver = new RelationshipResolver(undefined, mockLogger);
      expect(defaultResolver).toBeInstanceOf(RelationshipResolver);
    });

    it("should accept custom metadata base directory", () => {
      const customResolver = new RelationshipResolver(
        "custom-metadata",
        mockLogger
      );
      expect(customResolver).toBeInstanceOf(RelationshipResolver);
    });
  });

  describe("buildComponentMap", () => {
    it("should load components from current directory and cache the result", async () => {
      // Mock file system calls
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue([
        createMockFileInfo("src-metadata/current/atoms/Button.json"),
        createMockFileInfo("src-metadata/current/molecules/Form.json"),
        createMockFileInfo("src-metadata/current/atoms/Input.json"),
      ]);

      // Mock metadata loading
      mockManagerInstance.loadMetadata
        .mockResolvedValueOnce(testComponents[0] ?? null)
        .mockResolvedValueOnce(testComponents[1] ?? null)
        .mockResolvedValueOnce(testComponents[2] ?? null);

      const componentMap = await resolver.buildComponentMap();

      expect(componentMap.size).toBe(3);
      expect(componentMap.get("button-atom")).toEqual(testComponents[0]);
      expect(componentMap.get("form-molecule")).toEqual(testComponents[1]);
      expect(componentMap.get("input-atom")).toEqual(testComponents[2]);

      // Verify cache by calling again - should not reload
      const cachedMap = await resolver.buildComponentMap();
      expect(cachedMap).toBe(componentMap);
      expect(mockFileSystemUtils.listFiles).toHaveBeenCalledTimes(1);
    });

    it("should handle missing metadata directory gracefully", async () => {
      mockFileSystemUtils.exists.mockResolvedValue(false);

      const componentMap = await resolver.buildComponentMap();

      expect(componentMap.size).toBe(0);
      expect(mockFileSystemUtils.listFiles).not.toHaveBeenCalled();
      expect(mockLogger.debug).toHaveBeenCalledWith(
        "Metadata directory does not exist: src-metadata/current"
      );
    });

    it("should handle failed metadata loading gracefully", async () => {
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue([
        createMockFileInfo("src-metadata/current/atoms/Button.json"),
        createMockFileInfo("src-metadata/current/broken/Invalid.json"),
      ]);

      mockManagerInstance.loadMetadata
        .mockResolvedValueOnce(testComponents[0] ?? null)
        .mockRejectedValueOnce(new Error("Invalid JSON"));

      const componentMap = await resolver.buildComponentMap();

      expect(componentMap.size).toBe(1);
      expect(componentMap.get("button-atom")).toEqual(testComponents[0]);
      expect(mockLogger.warn).toHaveBeenCalledWith(
        "Failed to load metadata from src-metadata/current/broken/Invalid.json: Invalid JSON"
      );
    });

    it("should skip null metadata results", async () => {
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue([
        createMockFileInfo("src-metadata/current/atoms/Button.json"),
        createMockFileInfo("src-metadata/current/missing/NotFound.json"),
      ]);

      mockManagerInstance.loadMetadata
        .mockResolvedValueOnce(testComponents[0] ?? null)
        .mockResolvedValueOnce(null);

      const componentMap = await resolver.buildComponentMap();

      expect(componentMap.size).toBe(1);
      expect(componentMap.get("button-atom")).toEqual(testComponents[0]);
    });
  });

  describe("resolveUsedBy", () => {
    beforeEach(async () => {
      // Setup component map
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue(
        testComponents
          .slice(0, 4)
          .map((comp, _i) =>
            createMockFileInfo(`src-metadata/current/test${_i}.json`)
          )
      );

      testComponents.slice(0, 4).forEach((comp, _i) => {
        mockManagerInstance.loadMetadata.mockResolvedValueOnce(comp);
      });

      await resolver.buildComponentMap();
    });

    it("should resolve which components use the specified component", async () => {
      const usedBy = await resolver.resolveUsedBy("button-atom");

      expect(usedBy).toEqual(["form-molecule", "sidebar-organism"]);
      expect(mockLogger.debug).toHaveBeenCalledWith(
        "Component 'button-atom' is used by 2 components: [form-molecule, sidebar-organism]"
      );
    });

    it("should return empty array for component not used by any others", async () => {
      const usedBy = await resolver.resolveUsedBy("sidebar-organism");

      expect(usedBy).toEqual([]);
      expect(mockLogger.debug).toHaveBeenCalledWith(
        "Component 'sidebar-organism' is used by 0 components: []"
      );
    });

    it("should handle component with no relationships", async () => {
      const usedBy = await resolver.resolveUsedBy("input-atom");

      expect(usedBy).toEqual(["form-molecule"]);
    });

    it("should handle non-existent component", async () => {
      const usedBy = await resolver.resolveUsedBy("non-existent");

      expect(usedBy).toEqual([]);
    });
  });

  describe("resolveLinkedFrom", () => {
    beforeEach(async () => {
      // Setup component map with pages
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue(
        testComponents
          .slice(4, 7)
          .map((comp, _i) =>
            createMockFileInfo(`src-metadata/current/page${_i}.json`)
          )
      );

      testComponents.slice(4, 7).forEach((comp, _i) => {
        mockManagerInstance.loadMetadata.mockResolvedValueOnce(comp);
      });

      await resolver.buildComponentMap();
    });

    it("should resolve which components link from the specified component", async () => {
      const linkedFrom = await resolver.resolveLinkedFrom("home-page");

      expect(linkedFrom).toEqual(["profile-page", "settings-page"]);
      expect(mockLogger.debug).toHaveBeenCalledWith(
        "Component 'home-page' is linked from 2 components: [profile-page, settings-page]"
      );
    });

    it("should return empty array for component not linked from any others", async () => {
      // Clear cache and add an isolated component
      resolver.clearCache();

      const isolatedPage: ComponentMetadata = {
        id: "isolated-page",
        name: "IsolatedPage",
        moduleType: "Page",
        filePath: "src/pages/IsolatedPage.tsx",
      };

      const allPages = [...testComponents.slice(4, 7), isolatedPage];

      mockFileSystemUtils.listFiles.mockResolvedValue(
        allPages.map((comp, i) =>
          createMockFileInfo(`src-metadata/current/page${i}.json`)
        )
      );

      allPages.forEach((comp) => {
        mockManagerInstance.loadMetadata.mockResolvedValueOnce(comp);
      });

      const linkedFrom = await resolver.resolveLinkedFrom("isolated-page");

      expect(linkedFrom).toEqual([]);
    });

    it("should handle component with no navigation", async () => {
      // Clear cache and load component without navigation
      resolver.clearCache();

      const componentWithoutNav: ComponentMetadata = {
        id: "simple-page",
        name: "SimplePage",
        moduleType: "Page",
        filePath: "src/pages/SimplePage.tsx",
      };

      mockFileSystemUtils.listFiles.mockResolvedValue([
        createMockFileInfo("src-metadata/current/simple.json"),
      ]);
      mockManagerInstance.loadMetadata.mockResolvedValueOnce(
        componentWithoutNav
      );

      const linkedFrom = await resolver.resolveLinkedFrom("simple-page");

      expect(linkedFrom).toEqual([]);
    });
  });

  describe("detectCircularDependencies", () => {
    it("should detect circular dependencies in uses relationships", async () => {
      // Create components with circular dependencies
      const circularComponents: ComponentMetadata[] = [
        {
          id: "comp-a",
          name: "ComponentA",
          moduleType: "Molecule",
          filePath: "src/CompA.tsx",
          relationships: { uses: ["comp-b"] },
        },
        {
          id: "comp-b",
          name: "ComponentB",
          moduleType: "Molecule",
          filePath: "src/CompB.tsx",
          relationships: { uses: ["comp-c"] },
        },
        {
          id: "comp-c",
          name: "ComponentC",
          moduleType: "Molecule",
          filePath: "src/CompC.tsx",
          relationships: { uses: ["comp-a"] },
        },
      ];

      // Setup mocks
      resolver.clearCache();
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue(
        circularComponents.map((comp, i) =>
          createMockFileInfo(`src-metadata/current/comp${i}.json`)
        )
      );

      circularComponents.forEach((comp) => {
        mockManagerInstance.loadMetadata.mockResolvedValueOnce(comp);
      });

      const cycles = await resolver.detectCircularDependencies();

      expect(cycles).toHaveLength(1);
      expect(cycles[0]!.cycle).toEqual([
        "comp-a",
        "comp-b",
        "comp-c",
        "comp-a",
      ]);
      expect(cycles[0]!.severity).toBe("warning");
    });

    it("should detect circular dependencies in linksTo relationships", async () => {
      // Create pages with circular navigation
      const circularPages: ComponentMetadata[] = [
        {
          id: "page-a",
          name: "PageA",
          moduleType: "Page",
          filePath: "src/PageA.tsx",
          navigation: { linksTo: ["page-b"] },
        },
        {
          id: "page-b",
          name: "PageB",
          moduleType: "Page",
          filePath: "src/PageB.tsx",
          navigation: { linksTo: ["page-a"] },
        },
      ];

      resolver.clearCache();
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue(
        circularPages.map((comp, i) =>
          createMockFileInfo(`src-metadata/current/page${i}.json`)
        )
      );

      circularPages.forEach((comp) => {
        mockManagerInstance.loadMetadata.mockResolvedValueOnce(comp);
      });

      const cycles = await resolver.detectCircularDependencies();

      expect(cycles).toHaveLength(1);
      expect(cycles[0]!.cycle).toEqual(["page-a", "page-b", "page-a"]);
      expect(cycles[0]!.severity).toBe("warning");
    });

    it("should handle missing component references gracefully", async () => {
      const componentWithMissingRef: ComponentMetadata = {
        id: "comp-with-missing",
        name: "ComponentWithMissing",
        moduleType: "Molecule",
        filePath: "src/CompWithMissing.tsx",
        relationships: { uses: ["non-existent"] },
      };

      resolver.clearCache();
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue([
        createMockFileInfo("src-metadata/current/comp.json"),
      ]);
      mockManagerInstance.loadMetadata.mockResolvedValueOnce(
        componentWithMissingRef
      );

      const cycles = await resolver.detectCircularDependencies();

      expect(cycles).toHaveLength(0);
      expect(mockLogger.warn).toHaveBeenCalledWith(
        "Component 'comp-with-missing' references missing component 'non-existent' in uses"
      );
    });

    it("should return empty array when no circular dependencies exist", async () => {
      // Use test components without circular dependencies
      resolver.clearCache();
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue(
        testComponents
          .slice(0, 4)
          .map((comp, i) =>
            createMockFileInfo(`src-metadata/current/test${i}.json`)
          )
      );

      testComponents.slice(0, 4).forEach((comp) => {
        mockManagerInstance.loadMetadata.mockResolvedValueOnce(comp);
      });

      const cycles = await resolver.detectCircularDependencies();

      expect(cycles).toHaveLength(0);
    });

    it("should detect multiple separate circular dependencies", async () => {
      const multipleCircularComponents: ComponentMetadata[] = [
        // First cycle: A -> B -> A
        {
          id: "cycle1-a",
          name: "Cycle1A",
          moduleType: "Molecule",
          filePath: "src/Cycle1A.tsx",
          relationships: { uses: ["cycle1-b"] },
        },
        {
          id: "cycle1-b",
          name: "Cycle1B",
          moduleType: "Molecule",
          filePath: "src/Cycle1B.tsx",
          relationships: { uses: ["cycle1-a"] },
        },
        // Second cycle: C -> D -> C (navigation)
        {
          id: "cycle2-c",
          name: "Cycle2C",
          moduleType: "Page",
          filePath: "src/Cycle2C.tsx",
          navigation: { linksTo: ["cycle2-d"] },
        },
        {
          id: "cycle2-d",
          name: "Cycle2D",
          moduleType: "Page",
          filePath: "src/Cycle2D.tsx",
          navigation: { linksTo: ["cycle2-c"] },
        },
      ];

      resolver.clearCache();
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue(
        multipleCircularComponents.map((comp, i) =>
          createMockFileInfo(`src-metadata/current/multi${i}.json`)
        )
      );

      multipleCircularComponents.forEach((comp) => {
        mockManagerInstance.loadMetadata.mockResolvedValueOnce(comp);
      });

      const cycles = await resolver.detectCircularDependencies();

      expect(cycles).toHaveLength(2);

      // Check first cycle
      const usesCycle = cycles.find((c) => c.cycle.includes("cycle1-a"));
      expect(usesCycle).toBeDefined();
      expect(usesCycle!.cycle).toEqual(["cycle1-a", "cycle1-b", "cycle1-a"]);

      // Check second cycle
      const linksCycle = cycles.find((c) => c.cycle.includes("cycle2-c"));
      expect(linksCycle).toBeDefined();
      expect(linksCycle!.cycle).toEqual(["cycle2-c", "cycle2-d", "cycle2-c"]);
    });
  });

  describe("clearCache", () => {
    it("should clear the cached component map", async () => {
      // Build initial cache
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue([
        createMockFileInfo("src-metadata/current/test.json"),
      ]);
      mockManagerInstance.loadMetadata.mockResolvedValueOnce(
        testComponents[0] ?? null
      );

      await resolver.buildComponentMap();
      expect(mockFileSystemUtils.listFiles).toHaveBeenCalledTimes(1);

      // Clear cache
      resolver.clearCache();

      // Build again - should reload
      await resolver.buildComponentMap();
      expect(mockFileSystemUtils.listFiles).toHaveBeenCalledTimes(2);
      expect(mockLogger.debug).toHaveBeenCalledWith(
        "Relationship resolver and navigation chain caches cleared"
      );
    });
  });

  describe("integration scenarios", () => {
    it("should handle complex relationship scenarios", async () => {
      const complexComponents: ComponentMetadata[] = [
        {
          id: "base-atom",
          name: "BaseAtom",
          moduleType: "Atom",
          filePath: "src/BaseAtom.tsx",
          relationships: { uses: [] },
        },
        {
          id: "compound-molecule",
          name: "CompoundMolecule",
          moduleType: "Molecule",
          filePath: "src/CompoundMolecule.tsx",
          relationships: { uses: ["base-atom"] },
        },
        {
          id: "complex-organism",
          name: "ComplexOrganism",
          moduleType: "Organism",
          filePath: "src/ComplexOrganism.tsx",
          relationships: { uses: ["compound-molecule", "base-atom"] },
        },
        {
          id: "main-template",
          name: "MainTemplate",
          moduleType: "Template",
          filePath: "src/MainTemplate.tsx",
          relationships: { uses: ["complex-organism"] },
        },
        {
          id: "main-page",
          name: "MainPage",
          moduleType: "Page",
          filePath: "src/MainPage.tsx",
          relationships: { uses: ["main-template"] },
          navigation: { linksTo: ["detail-page"] },
        },
        {
          id: "detail-page",
          name: "DetailPage",
          moduleType: "Page",
          filePath: "src/DetailPage.tsx",
          navigation: { linksTo: ["main-page"] },
        },
      ];

      resolver.clearCache();
      mockFileSystemUtils.exists.mockResolvedValue(true);
      mockFileSystemUtils.listFiles.mockResolvedValue(
        complexComponents.map((comp, i) =>
          createMockFileInfo(`src-metadata/current/complex${i}.json`)
        )
      );

      complexComponents.forEach((comp) => {
        mockManagerInstance.loadMetadata.mockResolvedValueOnce(comp);
      });

      // Test various relationship resolutions
      const baseAtomUsedBy = await resolver.resolveUsedBy("base-atom");
      expect(baseAtomUsedBy).toEqual(["compound-molecule", "complex-organism"]);

      const mainPageLinkedFrom = await resolver.resolveLinkedFrom("main-page");
      expect(mainPageLinkedFrom).toEqual(["detail-page"]);

      const cycles = await resolver.detectCircularDependencies();
      expect(cycles).toHaveLength(1); // Navigation cycle between main-page and detail-page
      expect(cycles[0]!.cycle).toEqual([
        "main-page",
        "detail-page",
        "main-page",
      ]);
    });
  });
});
