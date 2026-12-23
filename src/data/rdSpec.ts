export interface SpecSection {
  id: string;
  number: string;
  title: string;
  verdict: string;
  body: string[];
  bullets?: { label: string; detail: string }[];
  pushback?: string;
}

export const CORE_PRIMITIVES = [
  {
    name: 'allow / deny',
    role: 'Capability boundary',
    why: 'Default is deny-all. Every side effect requires an explicit grant; deny always overrides allow.',
  },
  {
    name: 'state',
    role: 'Typed memory',
    why: 'Only 5 types day one: map, number, string, boolean, list. No classes, inheritance, or hidden globals.',
  },
  {
    name: 'limit',
    role: 'First-class quota',
    why: '"Never spam" is not a prompt wish — it is a sliding-window counter attached directly to outbound handlers.',
  },
  {
    name: 'on / when',
    role: 'Event + guard',
    why: 'Matches incoming events (chat join, expense entry, motion sensor, HTTP hook) with flat readable comparisons.',
  },
  {
    name: 'do',
    role: 'Atomic actions',
    why: 'Ordered steps where every action maps 1-to-1 to a capability. No surprise reflection or dynamic eval.',
  },
  {
    name: 'test',
    role: 'Intent assertions',
    why: 'Executable send/expect blocks live inside the program file. Compiler warns if any handler ships untested.',
  },
];

export const STEAL_VS_DROP = [
  {
    source: 'E / Pony / Deno',
    steal: 'Object capabilities & explicit deny-by-default permissions.',
    drop: 'Academic type-system notation and research-paper jargon.',
  },
  {
    source: 'Inform 7 / AppleScript',
    steal: 'Deterministic decompilation into plain English sentences.',
    drop: 'Ambiguous natural-language parsing as the primary compiler.',
  },
  {
    source: 'TLA+ / Dafny',
    steal: 'Pre-conditions, limits, and invariants declared alongside code.',
    drop: 'Manual theorem proving that locks normal builders out.',
  },
  {
    source: 'JSON Schema / GBNF',
    steal: 'Constrained decoding so a 7B local model on an RTX 4060 outputs 0 syntax errors.',
    drop: 'Verbose deeply-nested XML/YAML indentation traps.',
  },
  {
    source: 'Lua / Awk',
    steal: 'Tiny core runtime, embeddable anywhere, runs fast on cheap hardware.',
    drop: 'Global mutable metatables and implicit nil bugs.',
  },
  {
    source: 'Elm / Rust compiler UX',
    steal: 'Human-readable diagnostics pointing at the exact missing capability or test.',
    drop: 'Borrow-checker lifetime fights for simple automations.',
  },
];

export const NAME_ALTERNATIVES = [
  {
    name: 'Sucrose1',
    score: 'Keep for private R&D',
    verdict: 'Clever contrast ("sweet surface, structured crystals"), memorable internally. Weak public clue about safety/capabilities, and "1" dates it fast.',
  },
  {
    name: 'Cane',
    score: 'Strong public contender',
    verdict: 'Short, tactile, unpretentious, keeps the sugar lineage without sounding like a chemistry assignment.',
  },
  {
    name: 'Plaincap',
    score: 'Clearest positioning',
    verdict: 'Literally names the two breakthroughs: plain-English readability + capability permissions built into the language.',
  },
  {
    name: 'Vellum',
    score: 'Editorial feel',
    verdict: 'Evokes clear, auditable specs you can read back before running. Slightly crowded in dev tooling.',
  },
  {
    name: 'Latch',
    score: 'Safety-first',
    verdict: 'Good metaphor for guardrails, rate limits, and permission locks that snap shut automatically.',
  },
];

export const RISK_MATRIX = [
  {
    risk: 'Plainspeak lies about what the code does',
    severity: 'Fatal',
    fix: 'Never ask an LLM to summarize code it just wrote. Use a deterministic AST-to-Plainspeak decompiler (see Workbench Layer 1 bottom box).',
  },
  {
    risk: 'Small local models (RTX 4060) break syntax',
    severity: 'High',
    fix: 'Keep grammar flat (Line IR or strict JSON IR) and enforce llama.cpp GBNF grammar / JSON schema decoding. Test with 50 real prompts.',
  },
  {
    risk: 'Scope creep into a giant Python clone',
    severity: 'High',
    fix: 'Freeze the 6 primitives until NinaT3rr0r + 3 non-bot automations run cleanly in production. Escape hatch: transpile to Python/JS for heavy math or SDKs.',
  },
  {
    risk: 'Same LLM writes buggy code AND matching buggy test',
    severity: 'High',
    fix: 'Generate negative safety tests directly from the user’s constraint words ("never spam" → repeat event twice, assert blocked_count == 1).',
  },
  {
    risk: '"No gatekeepers" turns into unsafe scripts',
    severity: 'Medium',
    fix: 'Default deny-all permissions + hard rate limits + mandatory bot disclosure flag. Normal people stay safe without needing a CS degree.',
  },
];

export const RD_ANSWERS: SpecSection[] = [
  {
    id: 'pushback',
    number: '01',
    title: 'Direct verdict & where I push back',
    verdict: 'The 3-layer thesis is dead right — one critical tweak makes it bulletproof.',
    body: [
      'Your instinct to separate Plainspeak (intent), Sucrose (minimal verifiable IR), and Python/JS (portable execution) is the exact right architecture for AI-assisted coding. Most "vibe coding" breaks because LLMs write 400 lines of Python directly, nobody can audit it, and permissions are bolted on as afterthoughts.',
      'Here is where I push back hard: do not try to make Layer 2 (Sucrose) both "pretty prose" AND "zero-ambiguity IR" at the same time. Pick strictness for Layer 2 (flat Line IR or canonical JSON IR) and generate Layer 1 Plainspeak deterministically back out of the AST. That way the AI drafts Layer 2, the deterministic compiler explains what it *actually* does in plain English, and the human approves the truth — not a hallucinated summary.',
    ],
    pushback: 'Second pushback: skip custom bytecode, custom VMs, and package managers on Day 1. Transpile straight to standalone Python 3 and JavaScript ESM — run anywhere immediately.',
  },
  {
    id: 'primitives',
    number: '02',
    title: 'Smallest core primitives (general, not bot-only)',
    verdict: '6 primitives cover NinaT3rr0r, expense guards, IoT rules, and dev triage.',
    body: [
      'A chat bot join is just an event. Remembering a user name is just a map write. "Never spam" is just a sliding-window rate limit attached to an outbound action. Nothing in the language kernel needs to know what Discord, Twitch, or a smart doorbell is.',
      'Use the exact 6 primitives listed below — and refuse to add loops, classes, exceptions, or async/await until real apps actually demand them.',
    ],
  },
  {
    id: 'syntax',
    number: '03',
    title: 'Syntax LLMs rarely mess up',
    verdict: 'Flat Line IR beats Python indentation; JSON IR wins for constrained decoding.',
    body: [
      'Small local models (7B–14B on an RTX 4060) fail on nested braces, significant whitespace, overloaded punctuation (`:`, `;`, `=>`, `!=` vs `!==`), and implicit types. They excel at two formats: flat keyword-per-line blocks ending in `end` (Line IR) and strict JSON matching a fixed schema (JSON IR).',
      'This workbench supports both bidirectionally. Recommended workflow on local GPU: force the model to output canonical JSON IR via GBNF/schema constrained decoding (virtually 0% parse errors), then display Line IR + Plainspeak to the human.',
    ],
  },
  {
    id: 'permissions',
    number: '04',
    title: 'Permissions & safety built into the language',
    verdict: 'Compile-time rejection + runtime capability gate + first-class rate caps.',
    body: [
      'Every side-effecting step (`state.set`, `state.delete`, `emit.reply`, `emit.notify`, `emit.alert`, `log.write`) maps 1-to-1 to a capability token. If a handler tries to emit a reply without `emit.reply` in `allow`, the compiler rejects it immediately — no hidden network calls or silent deletes.',
      'At runtime, the generated Python/JS still checks `requireCap()` and `checkLimit()` before executing side effects. Even if someone edits the host environment or disables a toggle (try it in the Workbench Verification Ledger below), the action blocks loudly and records an audit entry.',
    ],
  },
  {
    id: 'tests',
    number: '05',
    title: 'Generating real tests from intent',
    verdict: 'Treat every constraint sentence as a required adversarial test.',
    body: [
      'The trap is asking one LLM call to write code and a happy-path test — it just rubber-stamps its own bug. Instead, split test generation into two deterministic passes: (1) Positive intent tests (send the event, verify output + state), and (2) Negative guardrail tests derived straight from words like "never", "only", "at most", "quiet hours", and "disclosed".',
      'In this workbench, the compiler also flags any handler with `W_UNTESTED_HANDLER` if no test block actually fires that event name.',
    ],
  },
];

export interface RoadmapDay {
  day: number;
  phase: string;
  title: string;
  deliverable: string;
  command: string;
}

export const TWO_WEEK_ROADMAP: RoadmapDay[] = [
  {
    day: 1,
    phase: 'Kernel',
    title: 'Freeze Sucrose1 JSON IR schema',
    deliverable: 'Write sucrose1.schema.json with the 6 primitives only. Hand-author NinaT3rr0r + 2 non-bot examples.',
    command: 'mkdir sucrose1 && git init && code schema/sucrose1.schema.json',
  },
  {
    day: 2,
    phase: 'Kernel',
    title: 'Build parser + capability checker',
    deliverable: 'Validate schema, enforce allow/deny, reject undeclared state writes, warn on missing rate limits or tests.',
    command: 'npm test -- parser.spec.ts',
  },
  {
    day: 3,
    phase: 'Kernel',
    title: 'Write deterministic Plainspeak decompiler',
    deliverable: 'AST → plain English sentences. Zero LLM involvement so human review always matches reality.',
    command: 'sucrose explain examples/nina.sucrose.json',
  },
  {
    day: 4,
    phase: 'Transpiler',
    title: 'Build Python 3 transpiler',
    deliverable: 'Emit standalone single-file Python class with _require(), _check_limit(), dispatch(), and unittest runner.',
    command: 'sucrose build examples/nina.sucrose.json --target py > out.py && python3 out.py',
  },
  {
    day: 5,
    phase: 'Transpiler',
    title: 'Build JavaScript ESM transpiler',
    deliverable: 'Emit standalone JS module using node:assert/strict. Verify identical test results against Python output.',
    command: 'sucrose build examples/nina.sucrose.json --target js > out.mjs && node out.mjs',
  },
  {
    day: 6,
    phase: 'Verification',
    title: 'Run cross-target parity suite',
    deliverable: 'Feed identical event logs to Python, JS, and sandbox runtime. Assert byte-equivalent state + blocks.',
    command: 'sucrose verify examples/*.sucrose.json',
  },
  {
    day: 7,
    phase: 'Rest & Audit',
    title: 'Try to break your own language',
    deliverable: 'Write 5 non-bot automations (budget guard, doorbell, triage, timer, reminder). Note missing expressiveness without bloating core.',
    command: 'git tag v0.1-kernel',
  },
  {
    day: 8,
    phase: 'Local LLM (RTX 4060)',
    title: 'Stand up local inference with constrained decoding',
    deliverable: 'Run Qwen2.5-Coder-7B-Instruct Q4_K_M or equivalent in llama.cpp / Ollama with JSON schema enforcement (~5GB VRAM on 4060).',
    command: 'llama-server -m model.gguf --json-schema schema/sucrose1.schema.json -ngl 99',
  },
  {
    day: 9,
    phase: 'Local LLM (RTX 4060)',
    title: 'Build 50-prompt Plainspeak benchmark',
    deliverable: 'Measure % valid parse, % passing capability check, % passing generated tests, and tokens/sec on your 4060.',
    command: 'node bench/run_eval.mjs --model local-7b',
  },
  {
    day: 10,
    phase: 'Local LLM (RTX 4060)',
    title: 'Add 1-step compiler repair loop',
    deliverable: 'When checker flags E_CAP_MISSING or W_NO_RATE_LIMIT, feed exact diagnostic line back to local model once.',
    command: 'sucrose draft "when X happens..." --repair 1',
  },
  {
    day: 11,
    phase: 'Negative Tests',
    title: 'Extract negative tests from constraint words',
    deliverable: 'Detect "never", "max", "quiet", "only", "block" in Plainspeak and inject adversarial test assertions.',
    command: 'node bench/check_negative_coverage.mjs',
  },
  {
    day: 12,
    phase: 'Proof App',
    title: 'Hook NinaT3rr0r to a real test channel',
    deliverable: 'Tiny host adapter passes join/message events into transpiled out.py or out.mjs. Confirm disclosure + rate limit live.',
    command: 'python3 adapters/chat_bridge.py --program out.py --dry-run',
  },
  {
    day: 13,
    phase: 'Proof App',
    title: 'Add second non-bot proof',
    deliverable: 'Run Expense Guard or Doorbell Watch on real JSONL event replays to prove zero bot-only hacks leaked into kernel.',
    command: 'node adapters/replay.mjs --program expense_guard.mjs events.jsonl',
  },
  {
    day: 14,
    phase: 'Decision Gate',
    title: 'Score MVP & decide go/no-go',
    deliverable: 'Target: >= 90% valid compile on RTX 4060 local model, 0 silent capability leaks, 2 working non-identical adapters.',
    command: 'git tag v0.2-mvp-proof',
  },
];
