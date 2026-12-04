import { readStored, useStoredState, writeStored } from './storage';

/**
 * PLACEHOLDER AUTH. There is no account server yet, so "signing in" creates a
 * local profile on this device. The password is validated for shape only and
 * is never stored or sent anywhere. Replace signIn/signUp with calls to the
 * real identity provider when the backend exists; the UI won't need to change.
 */

export interface User {
  name: string;
  email: string;
}

const SESSION_KEY = 'mentor.session';
const PROFILES_KEY = 'mentor.profiles';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(email: string, password: string): void {
  if (!EMAIL.test(email)) throw new Error('Enter a valid email address.');
  if (password.length < 8) throw new Error('Your password needs at least 8 characters.');
}

const delay = () => new Promise((r) => setTimeout(r, 450));

export async function signUp(name: string, email: string, password: string): Promise<User> {
  if (name.trim().length < 2) throw new Error('Tell us your name so your mentor can greet you.');
  validate(email, password);
  await delay();
  const user = { name: name.trim(), email: email.trim().toLowerCase() };
  const profiles = readStored<Record<string, User>>(PROFILES_KEY, {});
  writeStored(PROFILES_KEY, { ...profiles, [user.email]: user });
  writeStored(SESSION_KEY, user);
  return user;
}

export async function signIn(email: string, password: string): Promise<User> {
  validate(email, password);
  await delay();
  const key = email.trim().toLowerCase();
  const profile = readStored<Record<string, User>>(PROFILES_KEY, {})[key];
  if (!profile) throw new Error('No account with that email on this device yet. Create one below.');
  writeStored(SESSION_KEY, profile);
  return profile;
}

export function signOut(): void {
  writeStored(SESSION_KEY, undefined);
}

export function useSession(): User | null {
  return useStoredState<User | null>(SESSION_KEY, null)[0];
}
