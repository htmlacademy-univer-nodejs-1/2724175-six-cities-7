import { scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;

export async function hashPassword(password: string, salt: string): Promise<string> {
  const key = await scryptAsync(password, salt, KEY_LENGTH) as Buffer;
  return key.toString('hex');
}

export async function verifyPassword(password: string, salt: string, hash?: string): Promise<boolean> {
  // Вычисляем ключ даже для отсутствующего пользователя.
  const actual = Buffer.from(await hashPassword(password, salt), 'hex');
  const expected = Buffer.from(hash ?? '', 'hex');
  return expected.length === actual.length && timingSafeEqual(actual, expected);
}
