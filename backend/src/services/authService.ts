import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { RowDataPacket } from 'mysql2/promise';
import { pool } from '../database/connection';
import { seedUserDefaults } from '../database/seedDefaults';
import { signAuthToken } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { AuthUser } from '../types';

interface UserRow extends RowDataPacket {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'user' | 'admin';
  created_at: string;
}

export async function registerUser(name: string, email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const [existing] = await pool.execute<UserRow[]>(`SELECT id FROM users WHERE email = ? LIMIT 1`, [
    normalizedEmail,
  ]);
  if (existing.length > 0) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const userId = randomUUID();
  const passwordHash = await bcrypt.hash(password, 12);

  await pool.execute(
    `INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'user')`,
    [userId, name.trim(), normalizedEmail, passwordHash]
  );

  await seedUserDefaults(userId);

  const user: AuthUser = { id: userId, name: name.trim(), email: normalizedEmail, role: 'user' };
  const token = signAuthToken(user);
  return { user, token };
}

export async function loginUser(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const [rows] = await pool.execute<UserRow[]>(
    `SELECT id, name, email, password_hash, role FROM users WHERE email = ? LIMIT 1`,
    [normalizedEmail]
  );

  const row = rows[0];
  if (!row) {
    throw new AppError('Invalid email or password.', 401);
  }

  const valid = await bcrypt.compare(password, row.password_hash);
  if (!valid) {
    throw new AppError('Invalid email or password.', 401);
  }

  const user: AuthUser = { id: String(row.id), name: row.name, email: row.email, role: row.role };
  const token = signAuthToken(user);
  return { user, token };
}

export async function getUserProfile(userId: string) {
  const [rows] = await pool.execute<UserRow[]>(
    `SELECT id, name, email, role, created_at FROM users WHERE id = ? LIMIT 1`,
    [userId]
  );
  if (!rows[0]) {
    throw new AppError('User not found.', 404);
  }
  return rows[0];
}
