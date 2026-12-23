import type {
  Capability,
  Condition,
  ConditionOp,
  EventHandler,
  LimitDecl,
  StateDecl,
  StateType,
  SucroseProgram,
  TestCase,
  TestStepInput,
  ActionStep,
  ActionType,
} from './types';

function formatValue(val: unknown): string {
  if (typeof val === 'string') return JSON.stringify(val);
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return JSON.stringify(val);
}

/**
 * Formats a typed Sucrose1 program into the human-and-LLM-friendly Line IR.
 * Notice: minimal punctuation, zero brace nesting ambiguity, explicit capability
 * and test blocks so local small models make fewer syntax mistakes.
 */
export function formatLineIR(program: SucroseProgram): string {
  const lines: string[] = [];
  lines.push(`program ${program.id} kind ${program.kind}`);
  lines.push(`name ${JSON.stringify(program.name)}`);
  lines.push(`summary ${JSON.stringify(program.summary)}`);
  if (program.disclosed_ai) {
    lines.push(`disclose ai true`);
  }
  lines.push('');

  lines.push(`allow ${program.allow.join(' ')}`);
  if (program.deny.length > 0) {
    lines.push(`deny ${program.deny.join(' ')}`);
  }
  lines.push('');

  for (const s of program.state) {
    lines.push(`state ${s.name} ${s.type} = ${formatValue(s.default)}`);
  }
  if (program.state.length > 0) lines.push('');

  for (const l of program.limits) {
    lines.push(`limit ${l.id} max ${l.max} per ${l.window_sec}s scope ${l.scope}`);
  }
  if (program.limits.length > 0) lines.push('');

  for (const h of program.handlers) {
    lines.push(`on ${h.on} id ${h.id}`);
    if (h.limit) {
      lines.push(`  limit ${h.limit}`);
    }
    if (h.when && h.when.length > 0) {
      for (const c of h.when) {
        if (c.op === 'exists' || c.op === 'not_exists') {
          lines.push(`  when ${c.left} ${c.op}`);
        } else {
          lines.push(`  when ${c.left} ${c.op} ${formatValue(c.right)}`);
        }
      }
    }
    for (const step of h.steps) {
      if (step.do === 'stop') {
        lines.push(`  do stop ${JSON.stringify(step.reason ?? 'stopped')}`);
      } else if (step.do === 'state.delete') {
        lines.push(`  do state.delete ${step.target ?? ''}`.trimEnd());
      } else if (step.target) {
        lines.push(`  do ${step.do} ${step.target} ${formatValue(step.value)}`);
      } else {
        lines.push(`  do ${step.do} ${formatValue(step.value)}`);
      }
    }
    lines.push('end');
    lines.push('');
  }

  for (const t of program.tests) {
    lines.push(`test ${t.id} ${JSON.stringify(t.intent)}`);
    for (const send of t.send) {
      const atPart = send.at_sec !== undefined ? ` at ${send.at_sec}s` : '';
      lines.push(`  send ${send.event} ${JSON.stringify(send.data)}${atPart}`);
    }
    if (t.expect.emitted_count !== undefined) {
      lines.push(`  expect emitted_count ${t.expect.emitted_count}`);
    }
    if (t.expect.emitted_contains !== undefined) {
      lines.push(`  expect emitted_contains ${JSON.stringify(t.expect.emitted_contains)}`);
    }
    if (t.expect.emitted_none_contains !== undefined) {
      lines.push(`  expect emitted_none_contains ${JSON.stringify(t.expect.emitted_none_contains)}`);
    }
    if (t.expect.blocked_count !== undefined) {
      lines.push(`  expect blocked_count ${t.expect.blocked_count}`);
    }
    if (t.expect.blocked_reason_contains !== undefined) {
      lines.push(`  expect blocked_reason_contains ${JSON.stringify(t.expect.blocked_reason_contains)}`);
    }
    if (t.expect.log_count !== undefined) {
      lines.push(`  expect log_count ${t.expect.log_count}`);
    }
    if (t.expect.state_equals !== undefined) {
      lines.push(`  expect state_equals ${JSON.stringify(t.expect.state_equals)}`);
    }
    lines.push('end');
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}

function unquoteOrPrimitive(raw: string): string | number | boolean {
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function splitFirstToken(str: string): [string, string] {
  const m = str.match(/^(\S+)\s*([\s\S]*)$/);
  if (!m) return [str, ''];
  return [m[1], m[2].trim()];
}

export function parseLineIR(source: string): { program: SucroseProgram | null; errors: { line: number; message: string }[] } {
  const errors: { line: number; message: string }[] = [];
  const rawLines = source.split(/\r?\n/);

  const program: SucroseProgram = {
    version: 'sucrose-1',
    id: 'untitled',
    name: 'Untitled Program',
    kind: 'automation',
    summary: '',
    allow: [],
    deny: [],
    state: [],
    limits: [],
    handlers: [],
    tests: [],
  };

  let currentHandler: EventHandler | null = null;
  let currentTest: TestCase | null = null;

  for (let i = 0; i < rawLines.length; i++) {
    const lineNum = i + 1;
    const line = rawLines[i].trim();
    if (!line || line.startsWith('#')) continue;

    if (line === 'end') {
      if (currentHandler) {
        program.handlers.push(currentHandler);
        currentHandler = null;
      } else if (currentTest) {
        program.tests.push(currentTest);
        currentTest = null;
      } else {
        errors.push({ line: lineNum, message: 'Unexpected "end" with no open handler or test block.' });
      }
      continue;
    }

    if (currentHandler) {
      if (line.startsWith('limit ')) {
        currentHandler.limit = line.slice(6).trim();
        continue;
      }
      if (line.startsWith('when ')) {
        const expr = line.slice(5).trim();
        const mNoVal = expr.match(/^(\S+)\s+(exists|not_exists)$/);
        if (mNoVal) {
          currentHandler.when = currentHandler.when ?? [];
          currentHandler.when.push({
            left: mNoVal[1],
            op: mNoVal[2] as ConditionOp,
          });
          continue;
        }
        const mOp = expr.match(/^(.+?)\s+(eq|neq|gte|lte|gt|lt|contains)\s+(.+)$/);
        if (mOp) {
          currentHandler.when = currentHandler.when ?? [];
          currentHandler.when.push({
            left: mOp[1].trim(),
            op: mOp[2] as ConditionOp,
            right: unquoteOrPrimitive(mOp[3]),
          });
          continue;
        }
        errors.push({ line: lineNum, message: `Invalid "when" guard syntax: ${expr}` });
        continue;
      }
      if (line.startsWith('do ')) {
        const rest = line.slice(3).trim();
        const [action, tail] = splitFirstToken(rest);
        const validActions: ActionType[] = [
          'state.set',
          'state.add',
          'state.append',
          'state.delete',
          'emit.reply',
          'emit.notify',
          'emit.alert',
          'log.write',
          'stop',
        ];
        if (!validActions.includes(action as ActionType)) {
          errors.push({ line: lineNum, message: `Unknown action "${action}".` });
          continue;
        }
        const act = action as ActionType;
        if (act === 'stop') {
          currentHandler.steps.push({ do: 'stop', reason: String(unquoteOrPrimitive(tail || '"stopped"')) });
        } else if (act === 'state.delete') {
          currentHandler.steps.push({ do: 'state.delete', target: tail });
        } else if (act === 'state.set' || act === 'state.add' || act === 'state.append') {
          const [target, valRaw] = splitFirstToken(tail);
          if (!target || !valRaw) {
            errors.push({ line: lineNum, message: `${act} requires a target and a value.` });
          } else {
            currentHandler.steps.push({ do: act, target, value: unquoteOrPrimitive(valRaw) });
          }
        } else {
          currentHandler.steps.push({ do: act, value: unquoteOrPrimitive(tail) } as ActionStep);
        }
        continue;
      }
      errors.push({ line: lineNum, message: `Unexpected line inside "on ${currentHandler.on}": ${line}` });
      continue;
    }

    if (currentTest) {
      if (line.startsWith('send ')) {
        const rest = line.slice(5).trim();
        const m = rest.match(/^(\S+)\s+(\{[\s\S]*?\})(?:\s+at\s+(\d+(?:\.\d+)?)s)?$/);
        if (!m) {
          errors.push({ line: lineNum, message: `Invalid "send" syntax. Expected: send <event> {...} [at 5s]` });
          continue;
        }
        try {
          const data = JSON.parse(m[2]) as Record<string, string | number | boolean>;
          const step: TestStepInput = { event: m[1], data };
          if (m[3] !== undefined) step.at_sec = Number(m[3]);
          currentTest.send.push(step);
        } catch {
          errors.push({ line: lineNum, message: `Invalid JSON payload in "send": ${m[2]}` });
        }
        continue;
      }
      if (line.startsWith('expect ')) {
        const rest = line.slice(7).trim();
        const [field, valRaw] = splitFirstToken(rest);
        if (field === 'emitted_count' || field === 'blocked_count' || field === 'log_count') {
          currentTest.expect[field] = Number(valRaw);
        } else if (
          field === 'emitted_contains' ||
          field === 'emitted_none_contains' ||
          field === 'blocked_reason_contains'
        ) {
          currentTest.expect[field] = String(unquoteOrPrimitive(valRaw));
        } else if (field === 'state_equals') {
          try {
            currentTest.expect.state_equals = JSON.parse(valRaw);
          } catch {
            errors.push({ line: lineNum, message: `Invalid JSON in "expect state_equals": ${valRaw}` });
          }
        } else {
          errors.push({ line: lineNum, message: `Unknown expect field "${field}".` });
        }
        continue;
      }
      errors.push({ line: lineNum, message: `Unexpected line inside "test ${currentTest.id}": ${line}` });
      continue;
    }

    // Top-level statements
    if (line.startsWith('program ')) {
      const m = line.match(/^program\s+(\S+)(?:\s+kind\s+(bot|automation|iot|workflow))?$/);
      if (!m) {
        errors.push({ line: lineNum, message: 'Expected: program <id> kind <bot|automation|iot|workflow>' });
      } else {
        program.id = m[1];
        if (m[2]) program.kind = m[2] as SucroseProgram['kind'];
      }
      continue;
    }
    if (line.startsWith('name ')) {
      program.name = String(unquoteOrPrimitive(line.slice(5)));
      continue;
    }
    if (line.startsWith('summary ')) {
      program.summary = String(unquoteOrPrimitive(line.slice(8)));
      continue;
    }
    if (line.startsWith('disclose ai ')) {
      program.disclosed_ai = line.slice(12).trim() === 'true';
      continue;
    }
    if (line.startsWith('allow ')) {
      const caps = line
        .slice(6)
        .trim()
        .split(/\s+/)
        .filter(Boolean) as Capability[];
      program.allow.push(...caps);
      continue;
    }
    if (line.startsWith('deny ')) {
      const caps = line
        .slice(5)
        .trim()
        .split(/\s+/)
        .filter(Boolean) as Capability[];
      program.deny.push(...caps);
      continue;
    }
    if (line.startsWith('state ')) {
      const m = line.match(/^state\s+(\S+)\s+(map|number|string|boolean|list)\s*=\s*(.+)$/);
      if (!m) {
        errors.push({ line: lineNum, message: 'Expected: state <name> <type> = <default>' });
        continue;
      }
      try {
        const parsedDefault = JSON.parse(m[3]);
        program.state.push({
          name: m[1],
          type: m[2] as StateType,
          default: parsedDefault,
        } as StateDecl);
      } catch {
        program.state.push({
          name: m[1],
          type: m[2] as StateType,
          default: unquoteOrPrimitive(m[3]),
        } as StateDecl);
      }
      continue;
    }
    if (line.startsWith('limit ')) {
      const m = line.match(/^limit\s+(\S+)\s+max\s+(\d+)\s+per\s+(\d+)s\s+scope\s+(\S+)$/);
      if (!m) {
        errors.push({ line: lineNum, message: 'Expected: limit <id> max <n> per <n>s scope <global|event.field>' });
        continue;
      }
      const decl: LimitDecl = {
        id: m[1],
        max: Number(m[2]),
        window_sec: Number(m[3]),
        scope: m[4],
      };
      program.limits.push(decl);
      continue;
    }
    if (line.startsWith('on ')) {
      const m = line.match(/^on\s+(\S+)(?:\s+id\s+(\S+))?$/);
      if (!m) {
        errors.push({ line: lineNum, message: 'Expected: on <event> id <handler_id>' });
        continue;
      }
      currentHandler = {
        id: m[2] ?? `${m[1]}_rule_${program.handlers.length + 1}`,
        on: m[1],
        steps: [],
      };
      continue;
    }
    if (line.startsWith('test ')) {
      const rest = line.slice(5).trim();
      const [id, intentRaw] = splitFirstToken(rest);
      if (!id) {
        errors.push({ line: lineNum, message: 'Expected: test <id> "<intent>"' });
        continue;
      }
      currentTest = {
        id,
        intent: String(unquoteOrPrimitive(intentRaw || `"${id}"`)),
        send: [],
        expect: {},
      };
      continue;
    }

    errors.push({ line: lineNum, message: `Unrecognized statement: ${line}` });
  }

  if (currentHandler) {
    errors.push({ line: rawLines.length, message: `Unclosed handler block "on ${currentHandler.on}". Missing "end".` });
  }
  if (currentTest) {
    errors.push({ line: rawLines.length, message: `Unclosed test block "test ${currentTest.id}". Missing "end".` });
  }

  return { program: errors.length === 0 ? program : null, errors };
}
