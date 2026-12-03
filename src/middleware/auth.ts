import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { authorizeGoogleAdmin, getOrCreatePersistentSessionSecret } from '../db/users.ts';

let cachedSessionSecret: string | null = null;

async function getSessionSecret(): Promise<string> {
  if (process.env.SESSION_SECRET) {
    return process.env.SESSION_SECRET;
  }
  const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
  if (envAdminPass.length > 0) {
    return crypto
      .createHmac('sha256', 'megaflow-session-kdf-v1')
      .update(envAdminPass)
      .digest('hex');
  }
  if (cachedSessionSecret) {
    return cachedSessionSecret;
  }
  cachedSessionSecret = await getOrCreatePersistentSessionSecret();
  return cachedSessionSecret;
}

export interface AdminSessionPayload {
  role: 'admin';
  method: 'password' | 'google';
  email?: string;
  exp: number;
}

export interface AuthRequest extends Request {
  adminSession?: AdminSessionPayload;
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function verifyPlainPasswordConstantTime(input: string, secret: string): boolean {
  const inputDigest = crypto.createHash('sha256').update(input, 'utf8').digest();
  const secretDigest = crypto.createHash('sha256').update(secret, 'utf8').digest();
  return crypto.timingSafeEqual(inputDigest, secretDigest);
}

export async function signSessionToken(
  method: 'password' | 'google',
  email?: string,
  ttlSeconds = 60 * 60 * 24
): Promise<string> {
  const secret = await getSessionSecret();
  const payload: AdminSessionPayload = {
    role: 'admin',
    method,
    email,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export async function verifySessionToken(token: string): Promise<AdminSessionPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;

  const secret = await getSessionSecret();
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (
      parsed.role !== 'admin' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function requireAdmin(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autenticação necessária.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token inválido.' });
    return;
  }

  try {
    const sessionPayload = await verifySessionToken(token);
    if (sessionPayload) {
      req.adminSession = sessionPayload;
      next();
      return;
    }
  } catch {
    res.status(500).json({ error: 'Erro ao validar sessão.' });
    return;
  }

  try {
    const { adminAuth } = await import('../lib/firebase-admin.ts');
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email || '';
    if (!email) {
      res.status(403).json({ error: 'Conta sem endereço de e-mail válido.' });
      return;
    }
    const check = await authorizeGoogleAdmin(decoded.uid, email);
    if (!check.allowed) {
      res.status(403).json({ error: 'Esta conta não tem permissão de administrador.' });
      return;
    }
    req.adminSession = {
      role: 'admin',
      method: 'google',
      email,
      exp: decoded.exp,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Sessão expirada ou inválida. Inicie sessão novamente.' });
  }
}
