import {
  ALL_CAPABILITIES,
  type ActionType,
  type Capability,
  type Diagnostic,
  type ParsedResult,
  type SucroseProgram,
} from './types';
import { parseLineIR } from './syntax';

const ACTION_CAPABILITY_MAP: Partial<Record<ActionType, Capability>> = {
  'state.set': 'state.write',
  'state.add': 'state.write',
  'state.append': 'state.write',
  'state.delete': 'state.delete',
  'emit.reply': 'emit.reply',
  'emit.notify': 'emit.notify',
  'emit.alert': 'emit.alert',
  'log.write': 'log.write',
};

const OUTBOUND_ACTIONS = new Set<ActionType>(['emit.reply', 'emit.notify', 'emit.alert']);

export function validateProgram(program: SucroseProgram): ParsedResult {
  const diagnostics: Diagnostic[] = [];
  const usedSet = new Set<Capability>();

  if (!program.id || typeof program.id !== 'string') {
    diagnostics.push({
      code: 'E_META_ID',
      severity: 'error',
      message: 'Program must declare a valid id.',
      location: 'program',
    });
  }

  const allowSet = new Set<Capability>();
  for (const cap of program.allow ?? []) {
    if (!ALL_CAPABILITIES.includes(cap)) {
      diagnostics.push({
        code: 'E_UNKNOWN_CAP',
        severity: 'error',
        message: `Unknown capability "${cap}" in allow list.`,
        location: 'allow',
      });
    } else {
      allowSet.add(cap);
    }
  }

  const denySet = new Set<Capability>();
  for (const cap of program.deny ?? []) {
    if (!ALL_CAPABILITIES.includes(cap)) {
      diagnostics.push({
        code: 'E_UNKNOWN_CAP',
        severity: 'error',
        message: `Unknown capability "${cap}" in deny list.`,
        location: 'deny',
      });
    } else {
      denySet.add(cap);
    }
  }

  // Flag capability conflicts where something is in both allow and deny
  for (const cap of allowSet) {
    if (denySet.has(cap)) {
      diagnostics.push({
        code: 'W_CAP_OVERRIDE',
        severity: 'warning',
        message: `Capability "${cap}" appears in both allow and deny. Deny always wins.`,
        location: 'deny',
      });
    }
  }

  const stateNames = new Set((program.state ?? []).map((s) => s.name));
  const limitIds = new Set((program.limits ?? []).map((l) => l.id));

  // Track which events are tested
  const testedEvents = new Set<string>();
  for (const t of program.tests ?? []) {
    for (const s of t.send ?? []) {
      testedEvents.add(s.event);
    }
  }

  // Check handlers
  for (const h of program.handlers ?? []) {
    if (h.limit && !limitIds.has(h.limit)) {
      diagnostics.push({
        code: 'E_LIMIT_REF',
        severity: 'error',
        message: `Handler "${h.id}" references undefined limit "${h.limit}".`,
        location: `on ${h.on} (${h.id})`,
      });
    }

    let emitsOutbound = false;

    // Check condition state reads
    for (const c of h.when ?? []) {
      if (c.left.includes('state.')) {
        usedSet.add('state.read');
        if (!allowSet.has('state.read')) {
          diagnostics.push({
            code: 'E_CAP_MISSING',
            severity: 'error',
            message: `Guard "${c.left}" reads memory without "state.read" in allow.`,
            location: `on ${h.on} (${h.id})`,
          });
        }
      }
    }

    for (const step of h.steps ?? []) {
      const reqCap = ACTION_CAPABILITY_MAP[step.do];
      if (reqCap) {
        usedSet.add(reqCap);
        if (denySet.has(reqCap)) {
          diagnostics.push({
            code: 'E_CAP_DENIED',
            severity: 'error',
            message: `Action "${step.do}" is explicitly forbidden by deny "${reqCap}".`,
            location: `on ${h.on} (${h.id})`,
          });
        } else if (!allowSet.has(reqCap)) {
          diagnostics.push({
            code: 'E_CAP_MISSING',
            severity: 'error',
            message: `Action "${step.do}" requires capability "${reqCap}" in allow.`,
            location: `on ${h.on} (${h.id})`,
          });
        }
      }

      if (OUTBOUND_ACTIONS.has(step.do)) {
        emitsOutbound = true;
      }

      if (
        (step.do === 'state.set' || step.do === 'state.add' || step.do === 'state.append' || step.do === 'state.delete') &&
        step.target
      ) {
        const m = step.target.match(/^state\.([a-zA-Z0-9_]+)/);
        if (m && !stateNames.has(m[1])) {
          diagnostics.push({
            code: 'E_STATE_UNDECLARED',
            severity: 'error',
            message: `Target "${step.target}" writes to undeclared state field "${m[1]}".`,
            location: `on ${h.on} (${h.id})`,
          });
        }
      }

      // Check template interpolation reads
      if (typeof step.value === 'string' && step.value.includes('{state.')) {
        usedSet.add('state.read');
        if (!allowSet.has('state.read')) {
          diagnostics.push({
            code: 'E_CAP_MISSING',
            severity: 'error',
            message: `Template "${step.value}" reads memory without "state.read" in allow.`,
            location: `on ${h.on} (${h.id})`,
          });
        }
      }
    }

    if (emitsOutbound && !h.limit) {
      diagnostics.push({
        code: 'W_NO_RATE_LIMIT',
        severity: 'warning',
        message: `Handler "${h.id}" emits outbound messages with no rate limit attached.`,
        location: `on ${h.on} (${h.id})`,
      });
    }

    if (!testedEvents.has(h.on)) {
      diagnostics.push({
        code: 'W_UNTESTED_HANDLER',
        severity: 'warning',
        message: `No test covers event "${h.on}" for handler "${h.id}".`,
        location: `on ${h.on} (${h.id})`,
      });
    }
  }

  // Bot disclosure check
  if (program.kind === 'bot' && !program.disclosed_ai) {
    diagnostics.push({
      code: 'W_NO_DISCLOSURE',
      severity: 'warning',
      message: 'Bot programs should set "disclose ai true" so humans always know they are talking to automation.',
      location: 'program',
    });
  }

  // Unused allowed capabilities
  for (const cap of allowSet) {
    if (!usedSet.has(cap) && !denySet.has(cap)) {
      diagnostics.push({
        code: 'W_CAP_UNUSED',
        severity: 'warning',
        message: `Capability "${cap}" is allowed but never used by any handler. Drop it for least privilege.`,
        location: 'allow',
      });
    }
  }

  // Require at least one test
  if (!program.tests || program.tests.length === 0) {
    diagnostics.push({
      code: 'W_NO_TESTS',
      severity: 'warning',
      message: 'Program defines zero intent tests. Sucrose1 recommends pairing every rule with a verifiable test.',
      location: 'tests',
    });
  }

  return {
    program,
    diagnostics,
    usedCapabilities: Array.from(usedSet),
  };
}

export function parseSucrose(source: string, mode: 'line' | 'json'): ParsedResult {
  if (mode === 'json') {
    try {
      const obj = JSON.parse(source) as SucroseProgram;
      if (!obj || typeof obj !== 'object') {
        return {
          program: null,
          diagnostics: [{ code: 'E_JSON_ROOT', severity: 'error', message: 'Root must be a JSON object.', location: 'line 1' }],
          usedCapabilities: [],
        };
      }
      if (!obj.version) obj.version = 'sucrose-1';
      if (!Array.isArray(obj.allow)) obj.allow = [];
      if (!Array.isArray(obj.deny)) obj.deny = [];
      if (!Array.isArray(obj.state)) obj.state = [];
      if (!Array.isArray(obj.limits)) obj.limits = [];
      if (!Array.isArray(obj.handlers)) obj.handlers = [];
      if (!Array.isArray(obj.tests)) obj.tests = [];
      return validateProgram(obj);
    } catch (err) {
      return {
        program: null,
        diagnostics: [
          {
            code: 'E_JSON_PARSE',
            severity: 'error',
            message: err instanceof Error ? err.message : 'Invalid JSON syntax.',
            location: 'json',
          },
        ],
        usedCapabilities: [],
      };
    }
  }

  const { program, errors } = parseLineIR(source);
  if (errors.length > 0 || !program) {
    return {
      program: null,
      diagnostics: errors.map((e) => ({
        code: 'E_SYNTAX',
        severity: 'error',
        message: e.message,
        location: `line ${e.line}`,
      })),
      usedCapabilities: [],
    };
  }
  return validateProgram(program);
}
