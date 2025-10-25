import { describe, it, expect } from 'vitest';
import { filenameToKebabCase, isValidKebabCase } from '../stringUtils.js';

describe('stringUtils', () => {
  describe('filenameToKebabCase', () => {
    it('converts simple component names', () => {
      expect(filenameToKebabCase('Button.tsx')).toBe('button');
      expect(filenameToKebabCase('Icon.ts')).toBe('icon');
      expect(filenameToKebabCase('Label.jsx')).toBe('label');
    });

    it('converts PascalCase component names', () => {
      expect(filenameToKebabCase('SideBarItem.tsx')).toBe('side-bar-item');
      expect(filenameToKebabCase('AccountHomePage.tsx')).toBe('account-home-page');
      expect(filenameToKebabCase('LoginForm.tsx')).toBe('login-form');
    });

    it('handles UI suffix', () => {
      expect(filenameToKebabCase('SideBarItemUI.tsx')).toBe('side-bar-item-ui');
      expect(filenameToKebabCase('AppNavBarUI.tsx')).toBe('app-nav-bar-ui');
    });

    it('handles consecutive uppercase letters', () => {
      expect(filenameToKebabCase('HTMLElement.tsx')).toBe('html-element');
      expect(filenameToKebabCase('APIClient.tsx')).toBe('api-client');
      expect(filenameToKebabCase('XMLParser.tsx')).toBe('xml-parser');
    });

    it('removes common suffixes', () => {
      expect(filenameToKebabCase('LoginForm.component.tsx')).toBe('login-form');
      expect(filenameToKebabCase('HomePage.page.tsx')).toBe('home-page');
      expect(filenameToKebabCase('AppLayout.layout.tsx')).toBe('app-layout');
      expect(filenameToKebabCase('useAuth.hook.ts')).toBe('use-auth');
      expect(filenameToKebabCase('ApiService.service.ts')).toBe('api-service');
    });

    it('handles filenames without extensions', () => {
      expect(filenameToKebabCase('Button')).toBe('button');
      expect(filenameToKebabCase('SideBarItem')).toBe('side-bar-item');
    });

    it('handles special characters', () => {
      expect(filenameToKebabCase('Button_Old.tsx')).toBe('button-old');
      expect(filenameToKebabCase('Form$Input.tsx')).toBe('form-input');
      expect(filenameToKebabCase('Nav@Item.tsx')).toBe('nav-item');
    });

    it('collapses multiple hyphens', () => {
      expect(filenameToKebabCase('Button__Old.tsx')).toBe('button-old');
      expect(filenameToKebabCase('Form---Input.tsx')).toBe('form-input');
    });

    it('removes leading and trailing hyphens', () => {
      expect(filenameToKebabCase('_Button.tsx')).toBe('button');
      expect(filenameToKebabCase('Button_.tsx')).toBe('button');
      expect(filenameToKebabCase('_Button_.tsx')).toBe('button');
    });

    it('handles edge cases', () => {
      expect(filenameToKebabCase('A.tsx')).toBe('a');
      expect(filenameToKebabCase('AB.tsx')).toBe('ab');
      expect(filenameToKebabCase('ABC.tsx')).toBe('abc');
    });
  });

  describe('isValidKebabCase', () => {
    it('validates correct kebab-case strings', () => {
      expect(isValidKebabCase('button')).toBe(true);
      expect(isValidKebabCase('sidebar-item')).toBe(true);
      expect(isValidKebabCase('account-home-page')).toBe(true);
      expect(isValidKebabCase('nav-item-ui')).toBe(true);
      expect(isValidKebabCase('button-1')).toBe(true);
      expect(isValidKebabCase('form-input-2')).toBe(true);
    });

    it('rejects invalid kebab-case strings', () => {
      // Uppercase letters
      expect(isValidKebabCase('Button')).toBe(false);
      expect(isValidKebabCase('sideBar-item')).toBe(false);
      expect(isValidKebabCase('sidebar-Item')).toBe(false);

      // Leading/trailing hyphens
      expect(isValidKebabCase('-button')).toBe(false);
      expect(isValidKebabCase('button-')).toBe(false);
      expect(isValidKebabCase('-button-')).toBe(false);

      // Consecutive hyphens
      expect(isValidKebabCase('sidebar--item')).toBe(false);
      expect(isValidKebabCase('button---old')).toBe(false);

      // Special characters
      expect(isValidKebabCase('button_old')).toBe(false);
      expect(isValidKebabCase('button@item')).toBe(false);
      expect(isValidKebabCase('button.item')).toBe(false);

      // Empty or invalid starts
      expect(isValidKebabCase('')).toBe(false);
      expect(isValidKebabCase('1button')).toBe(false);
      expect(isValidKebabCase('-')).toBe(false);
    });
  });
});