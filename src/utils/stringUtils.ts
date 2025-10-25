/**
 * String utility functions for frontend-docs
 */

/**
 * Converts a component filename to a suggested kebab-case ID.
 *
 * Examples:
 * - "Button.tsx" -> "button"
 * - "SideBarItemUI.tsx" -> "sidebar-item-ui"
 * - "AccountHomePage.tsx" -> "account-home-page"
 * - "LoginForm.component.tsx" -> "login-form"
 *
 * @param filename - Component filename with or without extension
 * @returns Suggested kebab-case ID
 */
export function filenameToKebabCase(filename: string): string {
  // Remove file extension
  const nameWithoutExt = filename.replace(/\.(tsx?|jsx?)$/, '');

  // Remove common suffixes like .component, .page, etc.
  const nameWithoutSuffix = nameWithoutExt.replace(/\.(component|page|layout|hook|service)$/i, '');

  // Convert PascalCase/camelCase to kebab-case
  // Insert hyphens before uppercase letters (except at start)
  const kebabCase = nameWithoutSuffix
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')  // Insert hyphen before uppercase after lowercase/number
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')  // Handle sequences like "HTMLElement" -> "HTML-Element"
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')  // Replace non-alphanumeric with hyphens
    .replace(/-+/g, '-')  // Collapse multiple hyphens
    .replace(/^-|-$/g, '');  // Remove leading/trailing hyphens

  return kebabCase;
}

/**
 * Validates if a string is in valid kebab-case format.
 *
 * @param str - String to validate
 * @returns True if string is valid kebab-case
 */
export function isValidKebabCase(str: string): boolean {
  // Must contain only lowercase letters, numbers, and hyphens
  // Must not start or end with hyphen
  // Must not have consecutive hyphens
  return /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(str);
}