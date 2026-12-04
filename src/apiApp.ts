import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { checkDbHealth, isDbConfigured } from './db/index.ts';
import {
  checkAndRecordLicense,
  createOrPromoteClient,
  deleteClientRecord,
  getDashboardData,
  renewClient30Days,
  setClientBlocked,
  updateClientRecord,
} from './db/licenses.ts';
import {
  authorizeGoogleAdmin,
  claimInitialPasswordHash,
  getClaimedPasswordHash,
} from './db/users.ts';
import { addDaysToYMD, getMaputoTodayYMD, isValidYMD } from './lib/dates.ts';
import {
  hashPasswordScrypt,
  requireAdmin,
  signSessionToken,
  verifyPasswordScrypt,
  verifyPlainPasswordConstantTime,
  type AuthRequest,
} from './middleware/auth.ts';

const DEVICE_CODE_REGEX = /^[A-Za-z0-9._:-]{2,128}$/;

interface RateBucket {
  timestamps: number[];
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, RateBucket>();
  let lastCleanup = Date.now();

  return function checkLimit(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const cutoff = now - windowMs;

    if (now - lastCleanup > windowMs * 2 || buckets.size > 5000) {
      for (const [k, bucket] of buckets.entries()) {
        const active = bucket.timestamps.filter((t) => t > cutoff);
        if (active.length === 0) {
          buckets.delete(k);
        } else {
          bucket.timestamps = active;
        }
      }
      lastCleanup = now;
    }

    const bucket = buckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

    if (bucket.timestamps.length >= maxRequests) {
      const oldest = bucket.timestamps[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      buckets.set(key, bucket);
      return { allowed: false, retryAfterSec };
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    return { allowed: true, retryAfterSec: 0 };
  };
}

// 20 checks per minute per device code; 90 per minute per IP
const deviceRateLimit = createRateLimiter(20, 60_000);
const ipLicenseRateLimit = createRateLimiter(90, 60_000);
// 10 login attempts per 5 minutes per IP
const loginRateLimit = createRateLimiter(10, 5 * 60_000);

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function getEnvAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

function validateClientPayload(
  body: unknown,
  requireName = true
): {
  valid: boolean;
  error?: string;
  data?: { name: string; phone: string; deviceCode: string; expiryDate: string };
} {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Dados inválidos.' };
  }
  const raw = body as Record<string, unknown>;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  const phone = typeof raw.phone === 'string' ? raw.phone.trim() : '';
  const deviceCode = typeof raw.deviceCode === 'string' ? raw.deviceCode.trim() : '';
  let expiryDate = typeof raw.expiryDate === 'string' ? raw.expiryDate.trim() : '';

  if (requireName && (name.length < 2 || name.length > 100)) {
    return { valid: false, error: 'O nome do cliente deve ter entre 2 e 100 caracteres.' };
  }
  if (phone.length > 40) {
    return { valid: false, error: 'O telefone não pode exceder 40 caracteres.' };
  }
  if (!DEVICE_CODE_REGEX.test(deviceCode)) {
    return {
      valid: false,
      error: 'Código de dispositivo inválido (use 2 a 128 caracteres: letras, números, ".", "_", ":" ou "-").',
    };
  }
  if (!expiryDate) {
    expiryDate = addDaysToYMD(getMaputoTodayYMD(), 30);
  } else if (!isValidYMD(expiryDate)) {
    return { valid: false, error: 'Data de validade inválida. Use o formato YYYY-MM-DD.' };
  }

  return {
    valid: true,
    data: { name, phone, deviceCode, expiryDate },
  };
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    if (!isDbConfigured()) {
      if (req.path === '/licenca') {
        res.status(503).json({
          ativo: false,
          expira: '',
          diasRestantes: 0,
          mensagem: 'Base de dados não configurada no servidor.',
        });
        return;
      }
      res.status(503).json({
        error:
          'Base de dados não configurada. Adicione SQL_HOST, SQL_USER, SQL_PASSWORD e SQL_DB_NAME nas variáveis de ambiente.',
      });
      return;
    }
    next();
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    const health = await checkDbHealth();
    res.status(health.ok ? 200 : 503).json(health);
  });

  // ============================================================================
  // PUBLIC API FOR ANDROID APP
  // GET /api/licenca?device=DEVICE_CODE
  // ============================================================================
  app.get('/api/licenca', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

    const ip = getClientIp(req);
    const ipCheck = ipLicenseRateLimit(ip);
    if (!ipCheck.allowed) {
      res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
      res.status(429).json({
        ativo: false,
        expira: '',
        diasRestantes: 0,
        mensagem: 'Demasiados pedidos. Tente novamente dentro de momentos.',
      });
      return;
    }

    const rawDevice = req.query.device;
    const deviceCode = typeof rawDevice === 'string' ? rawDevice.trim() : '';

    if (!DEVICE_CODE_REGEX.test(deviceCode)) {
      res.status(400).json({
        ativo: false,
        expira: '',
        diasRestantes: 0,
        mensagem: 'Código de dispositivo inválido ou em falta.',
      });
      return;
    }

    const deviceCheck = deviceRateLimit(deviceCode.toLowerCase());
    if (!deviceCheck.allowed) {
      res.setHeader('Retry-After', String(deviceCheck.retryAfterSec));
      res.status(429).json({
        ativo: false,
        expira: '',
        diasRestantes: 0,
        mensagem: 'Limite de verificações atingido para este dispositivo. Aguarde um minuto.',
      });
      return;
    }

    try {
      const result = await checkAndRecordLicense(deviceCode);
      res.json(result);
    } catch (error) {
      console.error('Error in GET /api/licenca:', error);
      res.status(500).json({
        ativo: false,
        expira: '',
        diasRestantes: 0,
        mensagem: 'Erro temporário no servidor de licenças.',
      });
    }
  });

  // ============================================================================
  // AUTH ROUTES
  // ============================================================================
  app.get('/api/auth/mode', async (_req: Request, res: Response) => {
    try {
      const envPassword = getEnvAdminPassword();
      if (envPassword.length > 0) {
        res.json({ mode: 'env' });
        return;
      }
      const claimed = await getClaimedPasswordHash();
      res.json({ mode: claimed ? 'claimed' : 'setup_required' });
    } catch (error) {
      console.error('Error in GET /api/auth/mode:', error);
      res.status(500).json({ error: 'Erro ao verificar estado da autenticação.' });
    }
  });

  app.post('/api/auth/setup', async (req: Request, res: Response) => {
    try {
      const envPassword = getEnvAdminPassword();
      if (envPassword.length > 0) {
        res.status(403).json({
          error: 'A palavra-passe de administrador já está definida nas definições do ambiente.',
        });
        return;
      }

      const existing = await getClaimedPasswordHash();
      if (existing) {
        res.status(403).json({ error: 'A palavra-passe inicial já foi configurada.' });
        return;
      }

      const password =
        req.body && typeof req.body.password === 'string' ? req.body.password.trim() : '';
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({
          error: 'A palavra-passe deve ter entre 6 e 128 caracteres.',
        });
        return;
      }

      const passwordHash = hashPasswordScrypt(password);
      const claimed = await claimInitialPasswordHash(passwordHash);
      if (!claimed) {
        res.status(409).json({ error: 'A palavra-passe inicial já foi configurada.' });
        return;
      }

      const token = await signSessionToken('password');
      res.json({ token, method: 'password' });
    } catch (error) {
      console.error('Error in POST /api/auth/setup:', error);
      res.status(500).json({ error: 'Erro ao configurar palavra-passe.' });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const limit = loginRateLimit(ip);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: 'Demasiadas tentativas de acesso. Aguarde alguns minutos.',
      });
      return;
    }

    try {
      const password =
        req.body && typeof req.body.password === 'string' ? req.body.password : '';
      if (!password) {
        res.status(400).json({ error: 'Introduza a palavra-passe.' });
        return;
      }

      const envPassword = getEnvAdminPassword();
      if (envPassword.length > 0) {
        if (!verifyPlainPasswordConstantTime(password.trim(), envPassword)) {
          res.status(401).json({ error: 'Palavra-passe incorreta.' });
          return;
        }
        const token = await signSessionToken('password');
        res.json({ token, method: 'password' });
        return;
      }

      const claimedHash = await getClaimedPasswordHash();
      if (!claimedHash) {
        res.status(400).json({ error: 'Configure primeiro a palavra-passe de administrador.' });
        return;
      }

      if (!verifyPasswordScrypt(password.trim(), claimedHash)) {
        res.status(401).json({ error: 'Palavra-passe incorreta.' });
        return;
      }

      const token = await signSessionToken('password');
      res.json({ token, method: 'password' });
    } catch (error) {
      console.error('Error in POST /api/auth/login:', error);
      res.status(500).json({ error: 'Erro ao validar sessão.' });
    }
  });

  app.post('/api/auth/google', async (req: Request, res: Response) => {
    try {
      const idToken =
        req.body && typeof req.body.idToken === 'string' ? req.body.idToken.trim() : '';
      if (!idToken) {
        res.status(400).json({ error: 'Token Google em falta.' });
        return;
      }
      const { adminAuth } = await import('./lib/firebase-admin.ts');
      const decoded = await adminAuth.verifyIdToken(idToken);
      const email = decoded.email || '';
      if (!email) {
        res.status(403).json({ error: 'Conta Google sem e-mail válido.' });
        return;
      }
      const result = await authorizeGoogleAdmin(decoded.uid, email);
      if (!result.allowed) {
        res.status(403).json({
          error: 'Esta conta Google não está autorizada como administradora.',
        });
        return;
      }
      const token = await signSessionToken('google', email);
      res.json({ token, method: 'google', email });
    } catch (error) {
      console.error('Error in POST /api/auth/google:', error);
      res.status(401).json({ error: 'Não foi possível verificar a conta Google.' });
    }
  });

  // ============================================================================
  // PROTECTED ADMIN API
  // ============================================================================
  app.get('/api/admin/dashboard', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      const payload = await getDashboardData();
      res.json(payload);
    } catch (error) {
      console.error('Error in GET /api/admin/dashboard:', error);
      const msg = error instanceof Error ? error.message : 'Erro ao carregar dados do painel.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/admin/clients', requireAdmin, async (req: AuthRequest, res: Response) => {
    const check = validateClientPayload(req.body, true);
    if (!check.valid || !check.data) {
      res.status(400).json({ error: check.error || 'Dados inválidos.' });
      return;
    }

    try {
      const result = await createOrPromoteClient(check.data);
      if (result.conflict) {
        res.status(409).json({
          error: 'Já existe um cliente registado com este código de dispositivo.',
        });
        return;
      }
      res.status(201).json({ client: result.client });
    } catch (error) {
      console.error('Error in POST /api/admin/clients:', error);
      const msg = error instanceof Error ? error.message : 'Erro ao guardar cliente.';
      res.status(500).json({ error: msg });
    }
  });

  app.put('/api/admin/clients/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de cliente inválido.' });
      return;
    }

    const check = validateClientPayload(req.body, true);
    if (!check.valid || !check.data) {
      res.status(400).json({ error: check.error || 'Dados inválidos.' });
      return;
    }

    try {
      const result = await updateClientRecord(id, check.data);
      if (result.notFound) {
        res.status(404).json({ error: 'Cliente não encontrado.' });
        return;
      }
      if (result.conflict) {
        res.status(409).json({
          error: 'Outro cliente já utiliza este código de dispositivo.',
        });
        return;
      }
      res.json({ client: result.client });
    } catch (error) {
      console.error('Error in PUT /api/admin/clients/:id:', error);
      const msg = error instanceof Error ? error.message : 'Erro ao atualizar cliente.';
      res.status(500).json({ error: msg });
    }
  });

  app.post(
    '/api/admin/clients/:id/renew',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID de cliente inválido.' });
        return;
      }

      try {
        const result = await renewClient30Days(id);
        if (result.notFound) {
          res.status(404).json({ error: 'Cliente não encontrado.' });
          return;
        }
        res.json({ client: result.client });
      } catch (error) {
        console.error('Error in POST /api/admin/clients/:id/renew:', error);
        const msg = error instanceof Error ? error.message : 'Erro ao renovar licença.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/admin/clients/:id/block',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID de cliente inválido.' });
        return;
      }

      try {
        const result = await setClientBlocked(id, true);
        if (result.notFound) {
          res.status(404).json({ error: 'Cliente não encontrado.' });
          return;
        }
        res.json({ client: result.client });
      } catch (error) {
        console.error('Error in POST /api/admin/clients/:id/block:', error);
        const msg = error instanceof Error ? error.message : 'Erro ao bloquear cliente.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.post(
    '/api/admin/clients/:id/unblock',
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'ID de cliente inválido.' });
        return;
      }

      try {
        const result = await setClientBlocked(id, false);
        if (result.notFound) {
          res.status(404).json({ error: 'Cliente não encontrado.' });
          return;
        }
        res.json({ client: result.client });
      } catch (error) {
        console.error('Error in POST /api/admin/clients/:id/unblock:', error);
        const msg = error instanceof Error ? error.message : 'Erro ao desbloquear cliente.';
        res.status(500).json({ error: msg });
      }
    }
  );

  app.delete('/api/admin/clients/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'ID de cliente inválido.' });
      return;
    }

    try {
      const deleted = await deleteClientRecord(id);
      if (!deleted) {
        res.status(404).json({ error: 'Registo não encontrado.' });
        return;
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('Error in DELETE /api/admin/clients/:id:', error);
      const msg = error instanceof Error ? error.message : 'Erro ao apagar registo.';
      res.status(500).json({ error: msg });
    }
  });

  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Rota da API não encontrada.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled API error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Erro interno no servidor.' });
    }
  });

  return app;
}
