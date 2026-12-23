import type { ActionStep, Condition, SucroseProgram } from './types';

function pyVal(val: unknown): string {
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  if (val === null || val === undefined) return 'None';
  if (Array.isArray(val)) return `[${val.map(pyVal).join(', ')}]`;
  if (typeof val === 'object') {
    const entries = Object.entries(val as Record<string, unknown>).map(
      ([k, v]) => `${JSON.stringify(k)}: ${pyVal(v)}`
    );
    return `{${entries.join(', ')}}`;
  }
  return JSON.stringify(val);
}

function pyRef(ref: string): string {
  const m = ref.match(/^state\.([a-zA-Z0-9_]+)\[event\.([a-zA-Z0-9_]+)\]$/);
  if (m) return `self.state[${JSON.stringify(m[1])}].get(str(event.get(${JSON.stringify(m[2])}, "")))`;
  const mState = ref.match(/^state\.([a-zA-Z0-9_]+)$/);
  if (mState) return `self.state.get(${JSON.stringify(mState[1])})`;
  const mEvent = ref.match(/^event\.([a-zA-Z0-9_]+)$/);
  if (mEvent) return `event.get(${JSON.stringify(mEvent[1])})`;
  const mAdd = ref.match(/^state\.([a-zA-Z0-9_]+)\s*\+\s*event\.([a-zA-Z0-9_]+)$/);
  if (mAdd) {
    return `(self.state.get(${JSON.stringify(mAdd[1])}, 0) + event.get(${JSON.stringify(mAdd[2])}, 0))`;
  }
  return pyVal(ref);
}

function pyCond(c: Condition): string {
  const lhs = pyRef(c.left);
  switch (c.op) {
    case 'exists':
      return `(${lhs} is not None)`;
    case 'not_exists':
      return `(${lhs} is None)`;
    case 'eq':
      return `(${lhs} == ${pyVal(c.right)})`;
    case 'neq':
      return `(${lhs} != ${pyVal(c.right)})`;
    case 'gt':
      return `((${lhs} or 0) > ${pyVal(c.right)})`;
    case 'gte':
      return `((${lhs} or 0) >= ${pyVal(c.right)})`;
    case 'lt':
      return `((${lhs} or 0) < ${pyVal(c.right)})`;
    case 'lte':
      return `((${lhs} or 0) <= ${pyVal(c.right)})`;
    case 'contains':
      return `(${pyVal(String(c.right ?? '')).toLowerCase()} in str(${lhs} or "").lower())`;
    default:
      return 'True';
  }
}

function pyStepLines(step: ActionStep, handlerId: string, eventName: string): string[] {
  const out: string[] = [];
  if (step.do === 'stop') {
    out.push(`            return {"stopped": True, "reason": ${pyVal(step.reason ?? 'stopped')}}`);
    return out;
  }
  if (step.do === 'state.set' && step.target) {
    const mMap = step.target.match(/^state\.([a-zA-Z0-9_]+)\[event\.([a-zA-Z0-9_]+)\]$/);
    const mFlat = step.target.match(/^state\.([a-zA-Z0-9_]+)$/);
    out.push(`            if not self._require("state.write", ${pyVal(handlerId)}, ${pyVal(eventName)}, now):`);
    out.push(`                return {"blocked": True}`);
    if (mMap) {
      out.push(
        `            self.state[${pyVal(mMap[1])}][str(event.get(${pyVal(mMap[2])}, ""))] = self._render(${pyVal(step.value)}, event)`
      );
    } else if (mFlat) {
      out.push(`            self.state[${pyVal(mFlat[1])}] = self._render(${pyVal(step.value)}, event)`);
    }
    return out;
  }
  if (step.do === 'state.add' && step.target) {
    const mFlat = step.target.match(/^state\.([a-zA-Z0-9_]+)$/);
    out.push(`            if not self._require("state.write", ${pyVal(handlerId)}, ${pyVal(eventName)}, now):`);
    out.push(`                return {"blocked": True}`);
    if (mFlat) {
      out.push(
        `            self.state[${pyVal(mFlat[1])}] = self.state.get(${pyVal(mFlat[1])}, 0) + float(self._render(${pyVal(step.value)}, event))`
      );
    }
    return out;
  }
  if (step.do === 'state.append' && step.target) {
    const mFlat = step.target.match(/^state\.([a-zA-Z0-9_]+)$/);
    out.push(`            if not self._require("state.write", ${pyVal(handlerId)}, ${pyVal(eventName)}, now):`);
    out.push(`                return {"blocked": True}`);
    if (mFlat) {
      out.push(`            self.state[${pyVal(mFlat[1])}].append(self._render(${pyVal(step.value)}, event))`);
    }
    return out;
  }
  if (step.do === 'state.delete' && step.target) {
    const mMap = step.target.match(/^state\.([a-zA-Z0-9_]+)\[event\.([a-zA-Z0-9_]+)\]$/);
    out.push(`            if not self._require("state.delete", ${pyVal(handlerId)}, ${pyVal(eventName)}, now):`);
    out.push(`                return {"blocked": True}`);
    if (mMap) {
      out.push(`            self.state[${pyVal(mMap[1])}].pop(str(event.get(${pyVal(mMap[2])}, "")), None)`);
    }
    return out;
  }
  if (step.do === 'emit.reply' || step.do === 'emit.notify' || step.do === 'emit.alert') {
    const channel = step.do.split('.')[1];
    out.push(`            if not self._require(${pyVal(step.do)}, ${pyVal(handlerId)}, ${pyVal(eventName)}, now):`);
    out.push(`                return {"blocked": True}`);
    out.push(`            self.emitted.append({"channel": ${pyVal(channel)}, "text": str(self._render(${pyVal(step.value)}, event)), "at": now})`);
    return out;
  }
  if (step.do === 'log.write') {
    out.push(`            if not self._require("log.write", ${pyVal(handlerId)}, ${pyVal(eventName)}, now):`);
    out.push(`                return {"blocked": True}`);
    out.push(`            self.logs.append({"text": str(self._render(${pyVal(step.value)}, event)), "at": now})`);
    return out;
  }
  return out;
}

export function transpileToPython(program: SucroseProgram): string {
  const className = program.id
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join('') || 'SucroseApp';

  const lines: string[] = [
    `# Generated by Sucrose1 transpiler (target: Python 3.10+)`,
    `# Program: ${program.name}`,
    `# Summary: ${program.summary}`,
    `import re`,
    `import time`,
    ``,
    `class ${className}:`,
    `    ALLOW = ${pyVal(program.allow)}`,
    `    DENY = ${pyVal(program.deny)}`,
    `    DISCLOSED_AI = ${pyVal(Boolean(program.disclosed_ai))}`,
    ``,
    `    def __init__(self):`,
    `        self.state = {`,
    ...program.state.map((s) => `            ${pyVal(s.name)}: ${pyVal(s.default)},`),
    `        }`,
    `        self.limits = {`,
    ...program.limits.map(
      (l) => `            ${pyVal(l.id)}: {"max": ${l.max}, "window": ${l.window_sec}, "scope": ${pyVal(l.scope)}},`
    ),
    `        }`,
    `        self.buckets = {}`,
    `        self.emitted = []`,
    `        self.logs = []`,
    `        self.blocked = []`,
    ``,
    `    def _require(self, cap, handler_id, event_name, now):`,
    `        if cap in self.DENY or cap not in self.ALLOW:`,
    `            self.blocked.append({"cap": cap, "reason": f"capability {cap} denied", "handler": handler_id, "event": event_name, "at": now})`,
    `            return False`,
    `        return True`,
    ``,
    `    def _check_limit(self, limit_id, event, handler_id, event_name, now):`,
    `        spec = self.limits.get(limit_id)`,
    `        if not spec:`,
    `            return True`,
    `        scope_val = "global"`,
    `        if spec["scope"].startswith("event."):`,
    `            key = spec["scope"].split(".", 1)[1]`,
    `            scope_val = str(event.get(key, "unknown"))`,
    `        bucket_key = f"{limit_id}:{scope_val}"`,
    `        window_start = now - spec["window"]`,
    `        hits = [t for t in self.buckets.get(bucket_key, []) if t > window_start]`,
    `        if len(hits) >= spec["max"]:`,
    `            self.blocked.append({"cap": "rate_limit", "reason": f"limit {limit_id} exceeded ({spec['max']}/{spec['window']}s)", "handler": handler_id, "event": event_name, "at": now})`,
    `            self.buckets[bucket_key] = hits`,
    `            return False`,
    `        hits.append(now)`,
    `        self.buckets[bucket_key] = hits`,
    `        return True`,
    ``,
    `    def _render(self, template, event):`,
    `        if not isinstance(template, str):`,
    `            return template`,
    `        def repl(m):`,
    `            expr = m.group(1).strip()`,
    `            if expr.startswith("event."):`,
    `                return str(event.get(expr[6:], ""))`,
    `            sm = re.match(r"^state\\.([a-zA-Z0-9_]+)\\[event\\.([a-zA-Z0-9_]+)\\]$", expr)`,
    `            if sm:`,
    `                return str(self.state.get(sm.group(1), {}).get(str(event.get(sm.group(2), "")), ""))`,
    `            if expr.startswith("state."):`,
    `                return str(self.state.get(expr[6:], ""))`,
    `            return m.group(0)`,
    `        return re.sub(r"\\{([^}]+)\\}", repl, template)`,
    ``,
    `    def dispatch(self, event_name, event, now=None):`,
    `        now = time.time() if now is None else now`,
  ];

  for (const h of program.handlers) {
    lines.push(`        if event_name == ${pyVal(h.on)}:`);
    const condExpr = h.when && h.when.length > 0 ? h.when.map(pyCond).join(' and ') : 'True';
    lines.push(`            if ${condExpr}:`);
    if (h.limit) {
      lines.push(
        `                if not self._check_limit(${pyVal(h.limit)}, event, ${pyVal(h.id)}, event_name, now):`
      );
      lines.push(`                    return {"blocked": True}`);
    }
    for (const step of h.steps) {
      const inner = pyStepLines(step, h.id, h.on).map((l) => '    ' + l);
      lines.push(...inner);
    }
  }

  lines.push(`        return {"ok": True}`);
  lines.push('');
  lines.push('# --- Intent Tests ---');
  lines.push('def run_tests():');
  for (const t of program.tests) {
    lines.push(`    # Test: ${t.intent}`);
    lines.push(`    app = ${className}()`);
    for (const s of t.send) {
      lines.push(`    app.dispatch(${pyVal(s.event)}, ${pyVal(s.data)}, now=${s.at_sec ?? 0})`);
    }
    if (t.expect.emitted_count !== undefined) {
      lines.push(`    assert len(app.emitted) == ${t.expect.emitted_count}, f"Expected ${t.expect.emitted_count} emits, got {len(app.emitted)}"`);
    }
    if (t.expect.emitted_contains !== undefined) {
      lines.push(
        `    assert any(${pyVal(t.expect.emitted_contains.toLowerCase())} in m["text"].lower() for m in app.emitted), "Missing expected text"`
      );
    }
    if (t.expect.emitted_none_contains !== undefined) {
      lines.push(
        `    assert all(${pyVal(t.expect.emitted_none_contains.toLowerCase())} not in m["text"].lower() for m in app.emitted), "Forbidden text emitted"`
      );
    }
    if (t.expect.blocked_count !== undefined) {
      lines.push(`    assert len(app.blocked) == ${t.expect.blocked_count}, f"Expected ${t.expect.blocked_count} blocks, got {len(app.blocked)}"`);
    }
    if (t.expect.log_count !== undefined) {
      lines.push(`    assert len(app.logs) == ${t.expect.log_count}, f"Expected ${t.expect.log_count} logs, got {len(app.logs)}"`);
    }
  }
  lines.push(`    print("All ${program.tests.length} Sucrose1 intent tests passed.")`);
  lines.push('');
  lines.push('if __name__ == "__main__":');
  lines.push('    run_tests()');

  return lines.join('\n') + '\n';
}

function jsRef(ref: string): string {
  const m = ref.match(/^state\.([a-zA-Z0-9_]+)\[event\.([a-zA-Z0-9_]+)\]$/);
  if (m) return `this.state[${JSON.stringify(m[1])}]?.[String(event[${JSON.stringify(m[2])}] ?? "")]`;
  const mState = ref.match(/^state\.([a-zA-Z0-9_]+)$/);
  if (mState) return `this.state[${JSON.stringify(mState[1])}]`;
  const mEvent = ref.match(/^event\.([a-zA-Z0-9_]+)$/);
  if (mEvent) return `event[${JSON.stringify(mEvent[1])}]`;
  const mAdd = ref.match(/^state\.([a-zA-Z0-9_]+)\s*\+\s*event\.([a-zA-Z0-9_]+)$/);
  if (mAdd) {
    return `(Number(this.state[${JSON.stringify(mAdd[1])}] ?? 0) + Number(event[${JSON.stringify(mAdd[2])}] ?? 0))`;
  }
  return JSON.stringify(ref);
}

function jsCond(c: Condition): string {
  const lhs = jsRef(c.left);
  switch (c.op) {
    case 'exists':
      return `(${lhs} !== undefined && ${lhs} !== null && ${lhs} !== "")`;
    case 'not_exists':
      return `(${lhs} === undefined || ${lhs} === null || ${lhs} === "")`;
    case 'eq':
      return `(${lhs} === ${JSON.stringify(c.right)})`;
    case 'neq':
      return `(${lhs} !== ${JSON.stringify(c.right)})`;
    case 'gt':
      return `(Number(${lhs} ?? 0) > ${JSON.stringify(c.right)})`;
    case 'gte':
      return `(Number(${lhs} ?? 0) >= ${JSON.stringify(c.right)})`;
    case 'lt':
      return `(Number(${lhs} ?? 0) < ${JSON.stringify(c.right)})`;
    case 'lte':
      return `(Number(${lhs} ?? 0) <= ${JSON.stringify(c.right)})`;
    case 'contains':
      return `String(${lhs} ?? "").toLowerCase().includes(${JSON.stringify(String(c.right ?? '').toLowerCase())})`;
    default:
      return 'true';
  }
}

export function transpileToJS(program: SucroseProgram): string {
  const className = program.id
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join('') || 'SucroseApp';

  const lines: string[] = [
    `// Generated by Sucrose1 transpiler (target: JavaScript ESM)`,
    `// Program: ${program.name}`,
    `// Summary: ${program.summary}`,
    `import assert from "node:assert/strict";`,
    ``,
    `export class ${className} {`,
    `  static ALLOW = ${JSON.stringify(program.allow)};`,
    `  static DENY = ${JSON.stringify(program.deny)};`,
    `  static DISCLOSED_AI = ${JSON.stringify(Boolean(program.disclosed_ai))};`,
    ``,
    `  constructor() {`,
    `    this.state = {`,
    ...program.state.map((s) => `      ${JSON.stringify(s.name)}: ${JSON.stringify(s.default)},`),
    `    };`,
    `    this.limits = {`,
    ...program.limits.map(
      (l) =>
        `      ${JSON.stringify(l.id)}: { max: ${l.max}, window: ${l.window_sec}, scope: ${JSON.stringify(l.scope)} },`
    ),
    `    };`,
    `    this.buckets = new Map();`,
    `    this.emitted = [];`,
    `    this.logs = [];`,
    `    this.blocked = [];`,
    `  }`,
    ``,
    `  requireCap(cap, handlerId, eventName, now) {`,
    `    if (${className}.DENY.includes(cap) || !${className}.ALLOW.includes(cap)) {`,
    `      this.blocked.push({ cap, reason: \`capability \${cap} denied\`, handlerId, eventName, at: now });`,
    `      return false;`,
    `    }`,
    `    return true;`,
    `  }`,
    ``,
    `  checkLimit(limitId, event, handlerId, eventName, now) {`,
    `    const spec = this.limits[limitId];`,
    `    if (!spec) return true;`,
    `    const scopeVal = spec.scope.startsWith("event.")`,
    `      ? String(event[spec.scope.slice(6)] ?? "unknown")`,
    `      : "global";`,
    `    const key = \`\${limitId}:\${scopeVal}\`;`,
    `    const hits = (this.buckets.get(key) ?? []).filter((t) => t > now - spec.window);`,
    `    if (hits.length >= spec.max) {`,
    `      this.blocked.push({ cap: "rate_limit", reason: \`limit \${limitId} exceeded (\${spec.max}/\${spec.window}s)\`, handlerId, eventName, at: now });`,
    `      this.buckets.set(key, hits);`,
    `      return false;`,
    `    }`,
    `    hits.push(now);`,
    `    this.buckets.set(key, hits);`,
    `    return true;`,
    `  }`,
    ``,
    `  render(template, event) {`,
    `    if (typeof template !== "string") return template;`,
    `    return template.replace(/\\{([^}]+)\\}/g, (match, expr) => {`,
    `      const key = expr.trim();`,
    `      if (key.startsWith("event.")) return String(event[key.slice(6)] ?? "");`,
    `      const sm = key.match(/^state\\.([a-zA-Z0-9_]+)\\[event\\.([a-zA-Z0-9_]+)\\]$/);`,
    `      if (sm) return String(this.state[sm[1]]?.[String(event[sm[2]] ?? "")] ?? "");`,
    `      if (key.startsWith("state.")) return String(this.state[key.slice(6)] ?? "");`,
    `      return match;`,
    `    });`,
    `  }`,
    ``,
    `  dispatch(eventName, event = {}, now = Date.now() / 1000) {`,
  ];

  for (const h of program.handlers) {
    lines.push(`    if (eventName === ${JSON.stringify(h.on)}) {`);
    const condExpr = h.when && h.when.length > 0 ? h.when.map(jsCond).join(' && ') : 'true';
    lines.push(`      if (${condExpr}) {`);
    if (h.limit) {
      lines.push(
        `        if (!this.checkLimit(${JSON.stringify(h.limit)}, event, ${JSON.stringify(h.id)}, eventName, now)) return { blocked: true };`
      );
    }
    for (const step of h.steps) {
      if (step.do === 'stop') {
        lines.push(`        return { stopped: true, reason: ${JSON.stringify(step.reason ?? 'stopped')} };`);
      } else if (step.do === 'state.set' && step.target) {
        const mMap = step.target.match(/^state\.([a-zA-Z0-9_]+)\[event\.([a-zA-Z0-9_]+)\]$/);
        const mFlat = step.target.match(/^state\.([a-zA-Z0-9_]+)$/);
        lines.push(
          `        if (!this.requireCap("state.write", ${JSON.stringify(h.id)}, eventName, now)) return { blocked: true };`
        );
        if (mMap) {
          lines.push(
            `        this.state[${JSON.stringify(mMap[1])}][String(event[${JSON.stringify(mMap[2])}] ?? "")] = this.render(${JSON.stringify(step.value)}, event);`
          );
        } else if (mFlat) {
          lines.push(`        this.state[${JSON.stringify(mFlat[1])}] = this.render(${JSON.stringify(step.value)}, event);`);
        }
      } else if (step.do === 'state.add' && step.target) {
        const mFlat = step.target.match(/^state\.([a-zA-Z0-9_]+)$/);
        lines.push(
          `        if (!this.requireCap("state.write", ${JSON.stringify(h.id)}, eventName, now)) return { blocked: true };`
        );
        if (mFlat) {
          lines.push(
            `        this.state[${JSON.stringify(mFlat[1])}] = Number(this.state[${JSON.stringify(mFlat[1])}] ?? 0) + Number(this.render(${JSON.stringify(step.value)}, event));`
          );
        }
      } else if (step.do === 'state.append' && step.target) {
        const mFlat = step.target.match(/^state\.([a-zA-Z0-9_]+)$/);
        lines.push(
          `        if (!this.requireCap("state.write", ${JSON.stringify(h.id)}, eventName, now)) return { blocked: true };`
        );
        if (mFlat) {
          lines.push(
            `        this.state[${JSON.stringify(mFlat[1])}].push(this.render(${JSON.stringify(step.value)}, event));`
          );
        }
      } else if (step.do === 'state.delete' && step.target) {
        const mMap = step.target.match(/^state\.([a-zA-Z0-9_]+)\[event\.([a-zA-Z0-9_]+)\]$/);
        lines.push(
          `        if (!this.requireCap("state.delete", ${JSON.stringify(h.id)}, eventName, now)) return { blocked: true };`
        );
        if (mMap) {
          lines.push(
            `        delete this.state[${JSON.stringify(mMap[1])}][String(event[${JSON.stringify(mMap[2])}] ?? "")];`
          );
        }
      } else if (step.do === 'emit.reply' || step.do === 'emit.notify' || step.do === 'emit.alert') {
        const channel = step.do.split('.')[1];
        lines.push(
          `        if (!this.requireCap(${JSON.stringify(step.do)}, ${JSON.stringify(h.id)}, eventName, now)) return { blocked: true };`
        );
        lines.push(
          `        this.emitted.push({ channel: ${JSON.stringify(channel)}, text: String(this.render(${JSON.stringify(step.value)}, event)), at: now });`
        );
      } else if (step.do === 'log.write') {
        lines.push(
          `        if (!this.requireCap("log.write", ${JSON.stringify(h.id)}, eventName, now)) return { blocked: true };`
        );
        lines.push(`        this.logs.push({ text: String(this.render(${JSON.stringify(step.value)}, event)), at: now });`);
      }
    }
    lines.push(`      }`);
    lines.push(`    }`);
  }

  lines.push(`    return { ok: true };`);
  lines.push(`  }`);
  lines.push(`}`);
  lines.push(``);
  lines.push(`// --- Intent Tests ---`);
  lines.push(`export function runTests() {`);
  for (const t of program.tests) {
    lines.push(`  {`);
    lines.push(`    // Test: ${t.intent}`);
    lines.push(`    const app = new ${className}();`);
    for (const s of t.send) {
      lines.push(`    app.dispatch(${JSON.stringify(s.event)}, ${JSON.stringify(s.data)}, ${s.at_sec ?? 0});`);
    }
    if (t.expect.emitted_count !== undefined) {
      lines.push(`    assert.equal(app.emitted.length, ${t.expect.emitted_count});`);
    }
    if (t.expect.emitted_contains !== undefined) {
      lines.push(
        `    assert.ok(app.emitted.some((m) => m.text.toLowerCase().includes(${JSON.stringify(t.expect.emitted_contains.toLowerCase())})));`
      );
    }
    if (t.expect.emitted_none_contains !== undefined) {
      lines.push(
        `    assert.ok(app.emitted.every((m) => !m.text.toLowerCase().includes(${JSON.stringify(t.expect.emitted_none_contains.toLowerCase())})));`
      );
    }
    if (t.expect.blocked_count !== undefined) {
      lines.push(`    assert.equal(app.blocked.length, ${t.expect.blocked_count});`);
    }
    if (t.expect.log_count !== undefined) {
      lines.push(`    assert.equal(app.logs.length, ${t.expect.log_count});`);
    }
    lines.push(`  }`);
  }
  lines.push(`  console.log("All ${program.tests.length} Sucrose1 intent tests passed.");`);
  lines.push(`}`);

  return lines.join('\n') + '\n';
}
