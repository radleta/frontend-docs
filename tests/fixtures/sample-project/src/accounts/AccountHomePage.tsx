import React from 'react';
import { useAccountUser } from './AccountUserHook';
import { ButtonUI } from '@common/ButtonUI';

export function AccountHomePage() {
  const { user, loading } = useAccountUser();

  if (loading) {
    return <div>Loading...</div>;
  }

  return (
    <div>
      <h1>Account Home</h1>
      <p>Welcome, {user?.name}</p>
      <ButtonUI onClick={() => console.log('clicked')}>
        Click me
      </ButtonUI>
    </div>
  );
}