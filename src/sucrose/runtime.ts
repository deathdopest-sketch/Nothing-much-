import type {
  Capability,
  Condition,
  RuntimeState,
  SucroseProgram,
  TestResult,
} from './types';

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

export function createRuntimeState(program: SucroseProgram): RuntimeState {
  const state: Record<string, unknown> = {};
  for (const s of program.state) {
    state[s.name] = deepClone(s.default);
  }
  return {
    state,
    emitted: [],
    logs: [],
    blocked: [],
    traces: [],
    limitBuckets: {},
    nowSec: 0,
  };
}

function resolveRef(
  ref: string,
  state: Record<string, unknown>,
  event: Record<string, string | number | boolean>
): unknown {
  const trimmed = ref.trim();
  const mAdd = trimmed.match(/^state\.([a-zA-Z0-9_]+)\s*\+\s*event\.([a-zA-Z0-9_]+)$/);
  if (mAdd) {
    return Number(state[mAdd[1]] ?? 0) + Number(event[mAdd[2]] ?? 0);
  }
  const mMap = trimmed.match(/^state\.([a-zA-Z0-9_]+)\[event\.([a-zA-Z0-9_]+)\]$/);
  if (mMap) {
    const obj = state[mMap[1]] as Record<string, unknown> | undefined;
    const key = String(event[mMap[2]] ?? '');
    return obj?.[key];
  }
  const mState = trimmed.match(/^state\.([a-zA-Z0-9_]+)$/);
  if (mState) {
    return state[mState[1]];
  }
  const mEvent = trimmed.match(/^event\.([a-zA-Z0-9_]+)$/);
  if (mEvent) {
    return event[mEvent[1]];
  }
  return trimmed;
}

function evaluateCondition(
  c: Condition,
  state: Record<string, unknown>,
  event: Record<string, string | number | boolean>
): boolean {
  const lhs = resolveRef(c.left, state, event);
  switch (c.op) {
    case 'exists':
      return lhs !== undefined && lhs !== null && lhs !== '';
    case 'not_exists':
      return lhs === undefined || lhs === null || lhs === '';
    case 'eq':
      return String(lhs) === String(c.right) || lhs === c.right;
    case 'neq':
      return String(lhs) !== String(c.right) && lhs !== c.right;
    case 'gt':
      return Number(lhs ?? 0) > Number(c.right ?? 0);
    case 'gte':
      return Number(lhs ?? 0) >= Number(c.right ?? 0);
    case 'lt':
      return Number(lhs ?? 0) < Number(c.right ?? 0);
    case 'lte':
      return Number(lhs ?? 0) <= Number(c.right ?? 0);
    case 'contains':
      return String(lhs ?? '').toLowerCase().includes(String(c.right ?? '').toLowerCase());
    default:
      return false;
  }
}

function renderTemplate(
  raw: string | number | boolean | undefined,
  state: Record<string, unknown>,
  event: Record<string, string | number | boolean>
): string | number | boolean {
  if (typeof raw !== 'string') return raw ?? '';
  return raw.replace(/\{([^}]+)\}/g, (match, expr) => {
    const val = resolveRef(String(expr), state, event);
    return val === undefined || val === null ? '' : String(val);
  });
}

function isCapabilityPermitted(
  cap: Capability,
  program: SucroseProgram,
  overrideDenied?: Set<Capability>
): boolean {
  if (overrideDenied?.has(cap)) return false;
  if (program.deny.includes(cap)) return false;
  return program.allow.includes(cap);
}

/**
 * Safe deterministic capability-enforced interpreter.
 * Zero eval / zero new Function. Runs completely in memory.
 */
export function dispatchEvent(
  program: SucroseProgram,
  runtime: RuntimeState,
  eventName: string,
  eventData: Record<string, string | number | boolean>,
  atSec?: number,
  overrideDenied?: Set<Capability>
): RuntimeState {
  const now = atSec !== undefined ? atSec : runtime.nowSec;
  runtime.nowSec = now;
  const limitMap = new Map(program.limits.map((l) => [l.id, l]));

  for (const h of program.handlers) {
    if (h.on !== eventName) continue;

    // Guard check
    if (h.when && h.when.length > 0) {
      // Check state.read capability if guard touches state
      if (h.when.some((w) => w.left.includes('state.'))) {
        if (!isCapabilityPermitted('state.read', program, overrideDenied)) {
          runtime.blocked.push({
            capability: 'state.read',
            reason: `Capability "state.read" denied during guard evaluation.`,
            handlerId: h.id,
            event: eventName,
            atSec: now,
          });
          runtime.traces.push({
            atSec: now,
            event: eventName,
            handlerId: h.id,
            outcome: 'blocked_cap',
            detail: `Blocked guard read on "${h.id}" (state.read denied).`,
          });
          continue;
        }
      }
      const matched = h.when.every((c) => evaluateCondition(c, runtime.state, eventData));
      if (!matched) {
        runtime.traces.push({
          atSec: now,
          event: eventName,
          handlerId: h.id,
          outcome: 'skipped_guard',
          detail: `Guard did not match for "${h.id}".`,
        });
        continue;
      }
    }

    // Rate limit check
    if (h.limit) {
      const spec = limitMap.get(h.limit);
      if (spec) {
        const scopeKey = spec.scope.startsWith('event.')
          ? String(eventData[spec.scope.slice(6)] ?? 'unknown')
          : 'global';
        const bucketKey = `${spec.id}:${scopeKey}`;
        const hits = (runtime.limitBuckets[bucketKey] ?? []).filter((t) => t > now - spec.window_sec);
        if (hits.length >= spec.max) {
          const reason = `Rate limit "${spec.id}" reached (${spec.max} per ${spec.window_sec}s for ${scopeKey}).`;
          runtime.blocked.push({
            capability: 'rate_limit',
            reason,
            handlerId: h.id,
            event: eventName,
            atSec: now,
          });
          runtime.traces.push({
            atSec: now,
            event: eventName,
            handlerId: h.id,
            outcome: 'blocked_limit',
            detail: reason,
          });
          runtime.limitBuckets[bucketKey] = hits;
          continue;
        }
        hits.push(now);
        runtime.limitBuckets[bucketKey] = hits;
      }
    }

    // Execute steps
    let halted = false;
    for (const step of h.steps) {
      if (step.do === 'stop') {
        runtime.traces.push({
          atSec: now,
          event: eventName,
          handlerId: h.id,
          outcome: 'stopped',
          detail: step.reason ?? 'Execution stopped.',
        });
        return runtime;
      }

      if (step.do === 'state.set' && step.target) {
        if (!isCapabilityPermitted('state.write', program, overrideDenied)) {
          runtime.blocked.push({
            capability: 'state.write',
            reason: `Capability "state.write" denied for ${step.target}.`,
            handlerId: h.id,
            event: eventName,
            atSec: now,
          });
          runtime.traces.push({
            atSec: now,
            event: eventName,
            handlerId: h.id,
            outcome: 'blocked_cap',
            detail: `Blocked write to ${step.target} (state.write denied).`,
          });
          halted = true;
          break;
        }
        const rendered = renderTemplate(step.value, runtime.state, eventData);
        const mMap = step.target.match(/^state\.([a-zA-Z0-9_]+)\[event\.([a-zA-Z0-9_]+)\]$/);
        const mFlat = step.target.match(/^state\.([a-zA-Z0-9_]+)$/);
        if (mMap) {
          const obj = (runtime.state[mMap[1]] as Record<string, unknown>) ?? {};
          obj[String(eventData[mMap[2]] ?? '')] = rendered;
          runtime.state[mMap[1]] = obj;
        } else if (mFlat) {
          runtime.state[mFlat[1]] = rendered;
        }
        continue;
      }

      if (step.do === 'state.add' && step.target) {
        if (!isCapabilityPermitted('state.write', program, overrideDenied)) {
          runtime.blocked.push({
            capability: 'state.write',
            reason: `Capability "state.write" denied for ${step.target}.`,
            handlerId: h.id,
            event: eventName,
            atSec: now,
          });
          halted = true;
          break;
        }
        const mFlat = step.target.match(/^state\.([a-zA-Z0-9_]+)$/);
        if (mFlat) {
          const delta = Number(renderTemplate(step.value, runtime.state, eventData));
          runtime.state[mFlat[1]] = Number(runtime.state[mFlat[1]] ?? 0) + (Number.isFinite(delta) ? delta : 0);
        }
        continue;
      }

      if (step.do === 'state.append' && step.target) {
        if (!isCapabilityPermitted('state.write', program, overrideDenied)) {
          runtime.blocked.push({
            capability: 'state.write',
            reason: `Capability "state.write" denied for ${step.target}.`,
            handlerId: h.id,
            event: eventName,
            atSec: now,
          });
          halted = true;
          break;
        }
        const mFlat = step.target.match(/^state\.([a-zA-Z0-9_]+)$/);
        if (mFlat) {
          const list = Array.isArray(runtime.state[mFlat[1]]) ? (runtime.state[mFlat[1]] as unknown[]) : [];
          list.push(renderTemplate(step.value, runtime.state, eventData));
          runtime.state[mFlat[1]] = list;
        }
        continue;
      }

      if (step.do === 'state.delete' && step.target) {
        if (!isCapabilityPermitted('state.delete', program, overrideDenied)) {
          runtime.blocked.push({
            capability: 'state.delete',
            reason: `Capability "state.delete" denied for ${step.target}.`,
            handlerId: h.id,
            event: eventName,
            atSec: now,
          });
          halted = true;
          break;
        }
        const mMap = step.target.match(/^state\.([a-zA-Z0-9_]+)\[event\.([a-zA-Z0-9_]+)\]$/);
        if (mMap) {
          const obj = (runtime.state[mMap[1]] as Record<string, unknown>) ?? {};
          delete obj[String(eventData[mMap[2]] ?? '')];
          runtime.state[mMap[1]] = obj;
        }
        continue;
      }

      if (step.do === 'emit.reply' || step.do === 'emit.notify' || step.do === 'emit.alert') {
        const cap = step.do;
        if (typeof step.value === 'string' && step.value.includes('{state.')) {
          if (!isCapabilityPermitted('state.read', program, overrideDenied)) {
            runtime.blocked.push({
              capability: 'state.read',
              reason: `Capability "state.read" denied while formatting message.`,
              handlerId: h.id,
              event: eventName,
              atSec: now,
            });
            halted = true;
            break;
          }
        }
        if (!isCapabilityPermitted(cap, program, overrideDenied)) {
          runtime.blocked.push({
            capability: cap,
            reason: `Capability "${cap}" denied.`,
            handlerId: h.id,
            event: eventName,
            atSec: now,
          });
          runtime.traces.push({
            atSec: now,
            event: eventName,
            handlerId: h.id,
            outcome: 'blocked_cap',
            detail: `Blocked ${cap} on "${h.id}" (${cap} denied).`,
          });
          halted = true;
          break;
        }
        const text = String(renderTemplate(step.value, runtime.state, eventData));
        runtime.emitted.push({
          channel: cap.split('.')[1] as 'reply' | 'notify' | 'alert',
          text,
          handlerId: h.id,
          event: eventName,
          atSec: now,
        });
        continue;
      }

      if (step.do === 'log.write') {
        if (!isCapabilityPermitted('log.write', program, overrideDenied)) {
          runtime.blocked.push({
            capability: 'log.write',
            reason: `Capability "log.write" denied.`,
            handlerId: h.id,
            event: eventName,
            atSec: now,
          });
          halted = true;
          break;
        }
        const text = String(renderTemplate(step.value, runtime.state, eventData));
        runtime.logs.push({ text, atSec: now, handlerId: h.id });
      }
    }

    if (!halted) {
      runtime.traces.push({
        atSec: now,
        event: eventName,
        handlerId: h.id,
        outcome: 'ran',
        detail: `Executed ${h.steps.length} step${h.steps.length === 1 ? '' : 's'} in "${h.id}".`,
      });
    }
  }

  return runtime;
}

export function runIntentTests(
  program: SucroseProgram,
  overrideDenied?: Set<Capability>
): TestResult[] {
  return program.tests.map((t) => {
    const rt = createRuntimeState(program);
    for (const s of t.send) {
      dispatchEvent(program, rt, s.event, s.data, s.at_sec ?? 0, overrideDenied);
    }

    const failures: string[] = [];
    if (t.expect.emitted_count !== undefined && rt.emitted.length !== t.expect.emitted_count) {
      failures.push(`Expected ${t.expect.emitted_count} emitted message(s), got ${rt.emitted.length}.`);
    }
    if (t.expect.emitted_contains !== undefined) {
      const needle = t.expect.emitted_contains.toLowerCase();
      if (!rt.emitted.some((m) => m.text.toLowerCase().includes(needle))) {
        failures.push(`Expected an emitted message containing "${t.expect.emitted_contains}".`);
      }
    }
    if (t.expect.emitted_none_contains !== undefined) {
      const needle = t.expect.emitted_none_contains.toLowerCase();
      if (rt.emitted.some((m) => m.text.toLowerCase().includes(needle))) {
        failures.push(`Forbidden text "${t.expect.emitted_none_contains}" appeared in emitted messages.`);
      }
    }
    if (t.expect.blocked_count !== undefined && rt.blocked.length !== t.expect.blocked_count) {
      failures.push(`Expected ${t.expect.blocked_count} blocked action(s), got ${rt.blocked.length}.`);
    }
    if (t.expect.blocked_reason_contains !== undefined) {
      const needle = t.expect.blocked_reason_contains.toLowerCase();
      if (!rt.blocked.some((b) => b.reason.toLowerCase().includes(needle))) {
        failures.push(`Expected a block reason containing "${t.expect.blocked_reason_contains}".`);
      }
    }
    if (t.expect.log_count !== undefined && rt.logs.length !== t.expect.log_count) {
      failures.push(`Expected ${t.expect.log_count} log entry(ies), got ${rt.logs.length}.`);
    }
    if (t.expect.state_equals !== undefined) {
      for (const [k, expectedVal] of Object.entries(t.expect.state_equals)) {
        const actual = rt.state[k];
        if (JSON.stringify(actual) !== JSON.stringify(expectedVal)) {
          failures.push(`Expected state.${k} = ${JSON.stringify(expectedVal)}, got ${JSON.stringify(actual)}.`);
        }
      }
    }

    return {
      id: t.id,
      intent: t.intent,
      passed: failures.length === 0,
      failures,
      emitted: rt.emitted,
      blocked: rt.blocked,
      logs: rt.logs,
      traces: rt.traces,
      finalState: rt.state,
    };
  });
}
