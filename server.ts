import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { GoogleGenAI } from '@google/genai';
import {
  CHAT_ATTEMPT_TIMEOUT_MS,
  CHAT_MODEL_LADDER,
  GEMINI_CHAT_MODEL,
  buildChatModelCandidates,
  buildEffectiveSystemInstruction,
  buildStatelessChatInput,
  classifyServerGeminiError,
  formatSseEvent,
  shouldFallbackToNextChatModel,
  validateChatRequestBody
} from './server/gemini-chat.ts';

function readCliArg(flag: string): string {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === flag && args[i + 1]) return String(args[i + 1]).trim();
    if (arg.startsWith(`${flag}=`)) return arg.slice(flag.length + 1).trim();
  }
  return '';
}

function resolvePort(): number {
  const cliPort = Number(readCliArg('--port'));
  if (Number.isInteger(cliPort) && cliPort > 0 && cliPort <= 65535) return cliPort;
  const envPort = String(process.env.PORT || '').trim();
  const nginxPort = String(process.env.NGINX_PORT || '').trim();
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT || 3000);
  if (envPort && (!nginxPort || envPort !== nginxPort)) {
    const parsed = Number(envPort);
    if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) return parsed;
  }
  return Number.isInteger(defaultAppPort) && defaultAppPort > 0 ? defaultAppPort : 3000;
}

const PORT = resolvePort();
const isProduction = process.env.NODE_ENV === 'production';

function resolveHost(): string {
  const cliHost = readCliArg('--host');
  if (cliHost) return cliHost;
  const override = String(process.env.VITE_DEV_HOST || '').trim();
  if (override) return override;
  const isManagedSandbox = Boolean(
    process.env.K_SERVICE || process.env.APPLET_ID || process.env.GOOGLE_RUNTIME
  );
  return isManagedSandbox || isProduction ? '0.0.0.0' : '127.0.0.1';
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: CHAT_ATTEMPT_TIMEOUT_MS
    }
  });
}

function withAttemptTimeout<T>(promise: Promise<T>, timeoutMs: number, model: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`Model "${model}" timed out after ${timeoutMs}ms.`) as Error & { status?: number };
      err.status = 504;
      reject(err);
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      model: GEMINI_CHAT_MODEL,
      fallbackModels: CHAT_MODEL_LADDER.slice(1),
      configured: Boolean(getGeminiClient())
    });
  });

  app.post('/api/gemini/chat', async (req, res) => {
    const parsed = validateChatRequestBody(req.body);
    if (!parsed.ok) {
      res.status(parsed.status).json({ error: parsed.error, code: 'INVALID_REQUEST' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets.',
        code: 'API_KEY_MISSING'
      });
      return;
    }

    const wantsStream = req.body?.stream !== false && String(req.headers.accept || '').includes('text/event-stream');
    const systemInstruction = buildEffectiveSystemInstruction(
      parsed.value.systemInstruction,
      parsed.value.context
    );
    const inputSteps = buildStatelessChatInput(parsed.value.history, parsed.value.message);
    const candidates = buildChatModelCandidates(parsed.value.model);
    const primaryModel = candidates[0];

    if (!wantsStream) {
      let lastErr: unknown = null;
      let lastModel = primaryModel;
      for (let i = 0; i < candidates.length; i++) {
        const model = candidates[i];
        lastModel = model;
        try {
          const interaction = await withAttemptTimeout(
            ai.interactions.create({
              model,
              input: inputSteps,
              system_instruction: systemInstruction,
              generation_config: { thinking_level: 'low' },
              store: false
            }),
            CHAT_ATTEMPT_TIMEOUT_MS,
            model
          );
          res.json({
            model,
            ...(i > 0 ? { fallbackFrom: primaryModel } : {}),
            reply: interaction.output_text ?? ''
          });
          return;
        } catch (err) {
          lastErr = err;
          if (i < candidates.length - 1 && shouldFallbackToNextChatModel(err)) {
            continue;
          }
          break;
        }
      }
      const mapped = classifyServerGeminiError(lastErr, lastModel);
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code, model: lastModel });
      return;
    }

    // Server-Sent Events (SSE) live streaming with transient fallback ladder
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) clientClosed = true;
    });

    let lastErr: unknown = null;
    let lastModel = primaryModel;
    for (let i = 0; i < candidates.length; i++) {
      if (clientClosed) return;
      const model = candidates[i];
      lastModel = model;
      const fallbackFrom = i > 0 ? primaryModel : undefined;
      let fullText = '';

      try {
        res.write(
          formatSseEvent({
            type: 'start',
            model,
            ...(fallbackFrom ? { fallbackFrom } : {})
          })
        );
        const stream = await withAttemptTimeout(
          ai.interactions.create({
            model,
            input: inputSteps,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: 'low' },
            stream: true,
            store: false
          }),
          CHAT_ATTEMPT_TIMEOUT_MS,
          model
        );

        for await (const event of stream) {
          if (clientClosed) break;
          if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
            fullText += event.delta.text;
            res.write(formatSseEvent({ type: 'delta', text: event.delta.text, model }));
          }
        }

        if (!clientClosed) {
          res.write(
            formatSseEvent({
              type: 'done',
              model,
              ...(fallbackFrom ? { fallbackFrom } : {}),
              reply: fullText
            })
          );
          res.end();
        }
        return;
      } catch (err) {
        lastErr = err;
        // Only switch to a fallback model if no text deltas have been sent yet
        if (!clientClosed && !fullText && i < candidates.length - 1 && shouldFallbackToNextChatModel(err)) {
          continue;
        }
        break;
      }
    }

    if (!clientClosed) {
      const mapped = classifyServerGeminiError(lastErr, lastModel);
      res.write(
        formatSseEvent({
          type: 'error',
          code: mapped.code,
          error: mapped.message,
          model: lastModel
        })
      );
      res.end();
    }
  });

  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ...(disableHmr ? { watch: null } : {})
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const host = resolveHost();
  app.listen(PORT, host, () => {
    console.log(`Server listening on http://${host}:${PORT} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
