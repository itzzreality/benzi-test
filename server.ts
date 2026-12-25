import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createOtpStore,
  getEmailProviderStatus,
  sendOtpEmail,
} from './server/otpService.ts';
import { OTP_CONSTANTS } from './src/utils/otp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === 'production';
const port = Number.parseInt(process.env.PORT || '3000', 10) || 3000;

const otpStore = createOtpStore({
  secret: process.env.OTP_SIGNING_SECRET,
});

function getClientIp(req: express.Request): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return ip.replace(/^::ffff:/, '');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/otp/status', (_req, res) => {
    const status = getEmailProviderStatus();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      emailConfigured: status.emailConfigured,
      provider: status.provider,
      codeLength: OTP_CONSTANTS.CODE_LENGTH,
      ttlSeconds: OTP_CONSTANTS.TTL_SECONDS,
      resendCooldownSeconds: OTP_CONSTANTS.RESEND_COOLDOWN_SECONDS,
    });
  });

  app.post('/api/otp/send', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const fullName = typeof body.fullName === 'string' ? body.fullName : '';
    const email = typeof body.email === 'string' ? body.email : '';
    const phone = typeof body.phone === 'string' ? body.phone : '';
    const website = typeof body.website === 'string' ? body.website : '';

    // Check email delivery availability before consuming a rate-limit slot
    const providerStatus = getEmailProviderStatus();
    if (providerStatus.provider === 'unconfigured') {
      res.status(503).json({
        ok: false,
        error:
          'Student email verification is not configured yet. Configure RESEND_API_KEY or SMTP settings in server secrets.',
      });
      return;
    }

    const clientIp = getClientIp(req);
    const issued = otpStore.issueChallenge({ fullName, email, phone, website }, clientIp);
    if (!issued.ok) {
      if (issued.retryAfterSeconds) {
        res.setHeader('Retry-After', String(issued.retryAfterSeconds));
      }
      res.status(issued.status).json({
        ok: false,
        error: issued.error,
        retryAfterSeconds: issued.retryAfterSeconds,
      });
      return;
    }

    const delivery = await sendOtpEmail({
      to: issued.email,
      fullName: issued.fullName,
      code: issued.code,
      expiresInSeconds: issued.expiresInSeconds,
    });

    if (!delivery.ok) {
      otpStore.rollbackIssuedChallenge(issued.challengeId, issued.email, clientIp);
      res.status(delivery.status).json({
        ok: false,
        error: delivery.error,
      });
      return;
    }

    const responsePayload: Record<string, unknown> = {
      ok: true,
      challengeId: issued.challengeId,
      email: issued.email,
      maskedEmail: issued.maskedEmail,
      expiresInSeconds: issued.expiresInSeconds,
      resendAfterSeconds: issued.resendAfterSeconds,
      deliveryMode: delivery.deliveryMode,
    };

    if (delivery.deliveryMode === 'preview' && delivery.previewCode) {
      responsePayload.previewCode = delivery.previewCode;
    }

    res.json(responsePayload);
  });

  app.post('/api/otp/verify', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body ?? {}) as Record<string, unknown>;
    const challengeId = typeof body.challengeId === 'string' ? body.challengeId : '';
    const email = typeof body.email === 'string' ? body.email : '';
    const code = typeof body.code === 'string' ? body.code : '';

    const result = otpStore.verifyChallenge({ challengeId, email, code });
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        error: result.error,
        remainingAttempts: result.remainingAttempts,
      });
      return;
    }

    res.json({
      ok: true,
      verificationToken: result.verificationToken,
      email: result.email,
      fullName: result.fullName,
      phone: result.phone,
    });
  });

  // Never fall back unknown API paths to the SPA HTML
  app.all('/api/{*splat}', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(503).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    const status = getEmailProviderStatus();
    console.log(
      `Benzil server running on http://0.0.0.0:${port} (OTP email provider: ${status.provider})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
