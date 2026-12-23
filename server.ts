import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const SUCROSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    version: { type: 'string', description: 'Always "sucrose-1"' },
    id: { type: 'string', description: 'Lowercase snake_case identifier' },
    name: { type: 'string', description: 'Short human-readable program name' },
    kind: {
      type: 'string',
      enum: ['bot', 'automation', 'iot', 'workflow'],
    },
    summary: { type: 'string', description: 'One plain sentence summarizing intent' },
    disclosed_ai: { type: 'boolean' },
    allow: {
      type: 'array',
      items: {
        type: 'string',
        enum: [
          'state.read',
          'state.write',
          'state.delete',
          'emit.reply',
          'emit.notify',
          'emit.alert',
          'log.write',
          'net.http',
          'fs.write',
          'device.unlock',
        ],
      },
    },
    deny: {
      type: 'array',
      items: {
        type: 'string',
        enum: [
          'state.read',
          'state.write',
          'state.delete',
          'emit.reply',
          'emit.notify',
          'emit.alert',
          'log.write',
          'net.http',
          'fs.write',
          'device.unlock',
        ],
      },
    },
    state: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          type: { type: 'string', enum: ['map', 'number', 'string', 'boolean', 'list'] },
          default: { type: 'string', description: 'JSON-encoded default value e.g. {}, 0, "", false, []' },
        },
        required: ['name', 'type', 'default'],
      },
    },
    limits: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          max: { type: 'number' },
          window_sec: { type: 'number' },
          scope: { type: 'string', description: '"global" or "event.<field>"' },
        },
        required: ['id', 'max', 'window_sec', 'scope'],
      },
    },
    handlers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          on: { type: 'string' },
          limit: { type: 'string' },
          when: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                left: { type: 'string' },
                op: {
                  type: 'string',
                  enum: ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'exists', 'not_exists'],
                },
                right: { type: 'string' },
              },
              required: ['left', 'op'],
            },
          },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                do: {
                  type: 'string',
                  enum: [
                    'state.set',
                    'state.add',
                    'state.append',
                    'state.delete',
                    'emit.reply',
                    'emit.notify',
                    'emit.alert',
                    'log.write',
                    'stop',
                  ],
                },
                target: { type: 'string' },
                value: { type: 'string' },
                reason: { type: 'string' },
              },
              required: ['do'],
            },
          },
        },
        required: ['id', 'on', 'steps'],
      },
    },
    tests: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          intent: { type: 'string' },
          send: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                event: { type: 'string' },
                data_json: { type: 'string', description: 'JSON object string of event fields' },
                at_sec: { type: 'number' },
              },
              required: ['event', 'data_json'],
            },
          },
          expect: {
            type: 'object',
            properties: {
              emitted_count: { type: 'number' },
              emitted_contains: { type: 'string' },
              emitted_none_contains: { type: 'string' },
              blocked_count: { type: 'number' },
              blocked_reason_contains: { type: 'string' },
              log_count: { type: 'number' },
            },
          },
        },
        required: ['id', 'intent', 'send', 'expect'],
      },
    },
  },
  required: ['version', 'id', 'name', 'kind', 'summary', 'allow', 'deny', 'state', 'limits', 'handlers', 'tests'],
};

function coercePrimitive(val: string | undefined): string | number | boolean | undefined {
  if (val === undefined) return undefined;
  if (val === 'true') return true;
  if (val === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(val.trim())) return Number(val);
  return val;
}

app.post('/api/compile', async (req: Request, res: Response) => {
  try {
    const { plainspeak } = req.body ?? {};
    if (typeof plainspeak !== 'string' || plainspeak.trim().length < 5) {
      res.status(400).json({ error: 'Please enter at least one clear sentence of Plainspeak intent.' });
      return;
    }
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in Secrets. Add it in Settings > Secrets to use AI drafting.',
      });
      return;
    }

    const systemInstruction = `You are the Sucrose1 Layer-1-to-Layer-2 compiler.
Convert plain-English intent into a minimal, valid Sucrose1 JSON program.
Rules:
1. version MUST be "sucrose-1".
2. Only grant the exact least-privilege capabilities needed in "allow". Put forbidden capabilities in "deny" (e.g., if user says "never delete" put "state.delete" in deny; if "never touch network" put "net.http" in deny).
3. If kind is "bot", set disclosed_ai to true and mention bot/AI disclosure in the greeting reply.
4. Whenever any handler emits outbound messages (emit.reply, emit.notify, emit.alert), define a rate limit in "limits" and reference its id in handler.limit.
5. Every handler "when" condition left operand must use event.<field>, state.<name>, state.<map>[event.<field>], or "state.<num> + event.<num>".
6. Step targets for state.set/state.add/state.append/state.delete must reference a declared state name (e.g. state.names[event.user] or state.spent).
7. Template placeholders inside step.value use {event.field} or {state.names[event.user]}.
8. Generate at least 2 concrete tests covering the main intent AND any negative safety/limit rule ("never spam", "never exceed budget", etc.).
9. Every test send[].data_json MUST be a valid JSON object string (e.g. "{\\"user\\":\\"u1\\",\\"name\\":\\"Sam\\"}").
10. Every state[].default MUST be a valid JSON value string (e.g. "{}", "0", "[]", "false", "\\"\\"").
Keep the program compact, unambiguous, and guaranteed to pass all generated tests.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: `Compile this Plainspeak intent into Sucrose1:\n\n${plainspeak.trim().slice(0, 4000)}`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: SUCROSE_JSON_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Model returned an empty response. Try rephrasing your Plainspeak intent.' });
      return;
    }

    const raw = JSON.parse(rawText);

    // Normalize state defaults, condition right values, step values, and test data_json into strict AST types
    const normalized = {
      version: 'sucrose-1',
      id: String(raw.id || 'draft_program').replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase(),
      name: String(raw.name || 'Draft Program'),
      kind: ['bot', 'automation', 'iot', 'workflow'].includes(raw.kind) ? raw.kind : 'automation',
      summary: String(raw.summary || ''),
      disclosed_ai: Boolean(raw.disclosed_ai),
      allow: Array.isArray(raw.allow) ? raw.allow : [],
      deny: Array.isArray(raw.deny) ? raw.deny : [],
      state: Array.isArray(raw.state)
        ? raw.state.map((s: { name: string; type: string; default: string }) => {
            let parsedDefault: unknown = s.default;
            if (typeof s.default === 'string') {
              try {
                parsedDefault = JSON.parse(s.default);
              } catch {
                parsedDefault = s.type === 'number' ? 0 : s.type === 'map' ? {} : s.type === 'list' ? [] : s.type === 'boolean' ? false : s.default;
              }
            }
            return { name: s.name, type: s.type, default: parsedDefault };
          })
        : [],
      limits: Array.isArray(raw.limits)
        ? raw.limits.map((l: { id: string; max: number; window_sec: number; scope: string }) => ({
            id: l.id,
            max: Number(l.max) || 1,
            window_sec: Number(l.window_sec) || 60,
            scope: l.scope || 'global',
          }))
        : [],
      handlers: Array.isArray(raw.handlers)
        ? raw.handlers.map((h: Record<string, unknown>) => ({
            id: String(h.id || 'rule_1'),
            on: String(h.on || 'event'),
            ...(h.limit ? { limit: String(h.limit) } : {}),
            ...(Array.isArray(h.when) && h.when.length > 0
              ? {
                  when: h.when.map((w: { left: string; op: string; right?: string }) => ({
                    left: w.left,
                    op: w.op,
                    ...(w.op === 'exists' || w.op === 'not_exists' ? {} : { right: coercePrimitive(w.right) }),
                  })),
                }
              : {}),
            steps: Array.isArray(h.steps)
              ? h.steps.map((st: { do: string; target?: string; value?: string; reason?: string }) => ({
                  do: st.do,
                  ...(st.target ? { target: st.target } : {}),
                  ...(st.value !== undefined ? { value: coercePrimitive(st.value) } : {}),
                  ...(st.reason ? { reason: st.reason } : {}),
                }))
              : [],
          }))
        : [],
      tests: Array.isArray(raw.tests)
        ? raw.tests.map((t: { id: string; intent: string; send: { event: string; data_json: string; at_sec?: number }[]; expect: Record<string, unknown> }) => ({
            id: String(t.id || 'test_1'),
            intent: String(t.intent || 'Verify behavior'),
            send: Array.isArray(t.send)
              ? t.send.map((sd) => {
                  let data: Record<string, string | number | boolean> = {};
                  try {
                    const parsed = JSON.parse(sd.data_json || '{}');
                    if (parsed && typeof parsed === 'object') data = parsed;
                  } catch {
                    data = {};
                  }
                  return {
                    event: sd.event,
                    data,
                    ...(sd.at_sec !== undefined ? { at_sec: Number(sd.at_sec) } : {}),
                  };
                })
              : [],
            expect: t.expect && typeof t.expect === 'object' ? t.expect : {},
          }))
        : [],
    };

    res.json({ program: normalized });
  } catch (err) {
    console.error('Sucrose1 compile error:', err);
    const message = err instanceof Error ? err.message : 'Unexpected server error while compiling Plainspeak.';
    res.status(500).json({ error: message });
  }
});

async function start() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sucrose1 Workbench running on http://localhost:${PORT}`);
  });
}

start();
