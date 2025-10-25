import { useState, useEffect } from 'react';

export interface User {
  id: number;
  name: string;
  email: string;
}

export function useAccountUser() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, _setError] = useState<string | null>(null);

  useEffect(() => {
    // Mock async operation
    const timer = setTimeout(() => {
      setUser({ id: 1, name: 'John Doe', email: 'john@example.com' });
      setLoading(false);
    }, 100);

    return () => clearTimeout(timer);
  }, []);

  return { user, loading, error };
}