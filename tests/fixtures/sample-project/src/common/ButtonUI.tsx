import React from 'react';

export interface ButtonUIProps {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}

export function ButtonUI({
  children,
  onClick,
  variant = 'primary',
  disabled = false
}: ButtonUIProps) {
  const baseClasses = 'px-4 py-2 rounded';
  const variantClasses = variant === 'primary'
    ? 'bg-blue-500 text-white'
    : 'bg-gray-200 text-gray-800';

  return (
    <button
      className={`${baseClasses} ${variantClasses}`}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}