import { describe, it, expect } from 'vitest';
import { ModuleTypeDetector, ModuleType } from '@discovery/moduleTypes';

describe('ModuleTypeDetector', () => {
  describe('detectModuleType', () => {
    const testCases: Array<{
      filePath: string;
      exports: string[];
      expected: ModuleType;
      description: string;
    }> = [
      {
        filePath: 'src/accounts/AccountHomePage.tsx',
        exports: ['AccountHomePage'],
        expected: 'Page',
        description: 'should detect Page from filename ending with Page.tsx',
      },
      {
        filePath: 'src/accounts/AccountUserHook.ts',
        exports: ['useAccountUser'],
        expected: 'Organism',
        description: 'should detect Organism (Hook) from filename containing Hook',
      },
      {
        filePath: 'src/common/ButtonUI.tsx',
        exports: ['ButtonUI'],
        expected: 'Molecule',
        description: 'should detect Molecule (Component) from filename ending with UI.tsx',
      },
      {
        filePath: 'src/accounts/AccountApi.ts',
        exports: ['getAccounts', 'createAccount'],
        expected: 'Organism',
        description: 'should detect Organism (Service) from filename containing Api',
      },
      {
        filePath: 'src/layouts/MainLayout.tsx',
        exports: ['MainLayout'],
        expected: 'Template',
        description: 'should detect Template (Layout) from filename containing Layout',
      },
      {
        filePath: 'src/accounts/AccountRoutes.tsx',
        exports: ['useAccountRoutes'],
        expected: 'Organism',
        description: 'should detect Routes as Organism (Service)',
      },
      {
        filePath: 'src/utils/validation.ts',
        exports: ['validateEmail', 'validatePassword'],
        expected: 'Organism',
        description: 'should detect .ts files as Organism (Service) by default',
      },
      {
        filePath: 'src/components/CustomButton.tsx',
        exports: ['CustomButton'],
        expected: 'Molecule',
        description: 'should detect .tsx files as Molecule (Component) by default',
      },
      {
        filePath: 'src/hooks/useCustomHook.ts',
        exports: ['useCustomHook'],
        expected: 'Organism',
        description: 'should detect Organism (Hook) from export starting with use',
      },
    ];

    testCases.forEach(({ filePath, exports, expected, description }) => {
      it(description, () => {
        const result = ModuleTypeDetector.detectModuleType(filePath, exports);
        expect(result).toBe(expected);
      });
    });
  });

  describe('getFileName', () => {
    it('should extract filename without extension', () => {
      expect(ModuleTypeDetector.getFileName('src/accounts/AccountHomePage.tsx')).toBe('AccountHomePage');
      expect(ModuleTypeDetector.getFileName('AccountHomePage.tsx')).toBe('AccountHomePage');
      expect(ModuleTypeDetector.getFileName('file')).toBe('file');
    });
  });

  describe('getFileExtension', () => {
    it('should extract file extension', () => {
      expect(ModuleTypeDetector.getFileExtension('src/accounts/AccountHomePage.tsx')).toBe('.tsx');
      expect(ModuleTypeDetector.getFileExtension('AccountHomePage.ts')).toBe('.ts');
      expect(ModuleTypeDetector.getFileExtension('file')).toBe('');
    });
  });

  describe('getDomainFromPath', () => {
    const srcDir = '/project/src';

    it('should extract domain from path', () => {
      expect(ModuleTypeDetector.getDomainFromPath('/project/src/accounts/AccountPage.tsx', srcDir))
        .toBe('Accounts');
      expect(ModuleTypeDetector.getDomainFromPath('/project/src/user-profile/UserPage.tsx', srcDir))
        .toBe('User Profile');
      expect(ModuleTypeDetector.getDomainFromPath('/project/src/commonComponents/Button.tsx', srcDir))
        .toBe('Common Components');
    });

    it('should handle root level files', () => {
      expect(ModuleTypeDetector.getDomainFromPath('/project/src/App.tsx', srcDir))
        .toBe('Root');
    });
  });

  describe('isReactComponent', () => {
    it('should detect React components from exports', () => {
      expect(ModuleTypeDetector.isReactComponent(['Button', 'ButtonProps'])).toBe(true);
      expect(ModuleTypeDetector.isReactComponent(['AccountHomePage'])).toBe(true);
      expect(ModuleTypeDetector.isReactComponent(['useAccount', 'AccountModel'])).toBe(false);
      expect(ModuleTypeDetector.isReactComponent(['getAccounts', 'createAccount'])).toBe(false);
    });

    it('should detect React components from file content', () => {
      const jsxContent = `
        export function Button() {
          return (
            <button>Click me</button>
          );
        }
      `;
      expect(ModuleTypeDetector.isReactComponent([], jsxContent)).toBe(true);

      const createElementContent = `
        export function Button() {
          return React.createElement('button', null, 'Click me');
        }
      `;
      expect(ModuleTypeDetector.isReactComponent([], createElementContent)).toBe(true);

      const nonJsxContent = `
        export function createAccount() {
          return fetch('/api/accounts');
        }
      `;
      expect(ModuleTypeDetector.isReactComponent([], nonJsxContent)).toBe(false);
    });
  });

  describe('isHook', () => {
    it('should detect hooks from exports', () => {
      expect(ModuleTypeDetector.isHook(['useAccount', 'useAccountUser'])).toBe(true);
      expect(ModuleTypeDetector.isHook(['useState', 'useEffect'])).toBe(true);
      expect(ModuleTypeDetector.isHook(['Button', 'getAccounts'])).toBe(false);
    });

    it('should detect hooks from file content', () => {
      const hookContent1 = `
        export function useAccount() {
          const [account, setAccount] = useState(null);
          return { account, setAccount };
        }
      `;
      expect(ModuleTypeDetector.isHook([], hookContent1)).toBe(true);

      const hookContent2 = `
        export const useCustomHook = () => {
          return { data: null };
        };
      `;
      expect(ModuleTypeDetector.isHook([], hookContent2)).toBe(true);

      const nonHookContent = `
        export function createAccount() {
          return fetch('/api/accounts');
        }
      `;
      expect(ModuleTypeDetector.isHook([], nonHookContent)).toBe(false);
    });
  });
});