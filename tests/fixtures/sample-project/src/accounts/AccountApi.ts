import { z } from 'zod';

export const AccountSchema = z.object({
  id: z.number(),
  name: z.string(),
  createdAt: z.string(),
  ownerId: z.number(),
});

export type Account = z.infer<typeof AccountSchema>;

export async function getAccounts(): Promise<Account[]> {
  const response = await fetch('/api/accounts');
  const data = await response.json();
  return AccountSchema.array().parse(data);
}

export async function getAccountById(id: number): Promise<Account> {
  const response = await fetch(`/api/accounts/${id}`);
  const data = await response.json();
  return AccountSchema.parse(data);
}

export async function createAccount(account: Omit<Account, 'id' | 'createdAt'>): Promise<Account> {
  const response = await fetch('/api/accounts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(account),
  });
  const data = await response.json();
  return AccountSchema.parse(data);
}