import { CAPABILITY_LABELS, type Condition, type ActionStep, type SucroseProgram } from './types';

function describeCondition(c: Condition): string {
  switch (c.op) {
    case 'exists':
      return `${c.left} is already saved`;
    case 'not_exists':
      return `${c.left} is not saved yet`;
    case 'eq':
      return `${c.left} equals ${JSON.stringify(c.right)}`;
    case 'neq':
      return `${c.left} does not equal ${JSON.stringify(c.right)}`;
    case 'gt':
      return `${c.left} is greater than ${c.right}`;
    case 'gte':
      return `${c.left} is at least ${c.right}`;
    case 'lt':
      return `${c.left} is less than ${c.right}`;
    case 'lte':
      return `${c.left} is at most ${c.right}`;
    case 'contains':
      return `${c.left} contains ${JSON.stringify(c.right)}`;
    default:
      return `${c.left} ${c.op} ${JSON.stringify(c.right)}`;
  }
}

function describeStep(step: ActionStep): string {
  switch (step.do) {
    case 'state.set':
      return `save ${JSON.stringify(step.value)} into ${step.target}`;
    case 'state.add':
      return `add ${JSON.stringify(step.value)} to ${step.target}`;
    case 'state.append':
      return `append ${JSON.stringify(step.value)} to ${step.target}`;
    case 'state.delete':
      return `delete ${step.target}`;
    case 'emit.reply':
      return `reply with ${JSON.stringify(step.value)}`;
    case 'emit.notify':
      return `notify the owner with ${JSON.stringify(step.value)}`;
    case 'emit.alert':
      return `send an alert saying ${JSON.stringify(step.value)}`;
    case 'log.write':
      return `write to the audit log: ${JSON.stringify(step.value)}`;
    case 'stop':
      return `stop here (${step.reason ?? 'no reason given'})`;
    default:
      return step.do;
  }
}

/**
 * Deterministic AST -> Plainspeak decompiler.
 * Never calls an LLM — guarantees zero drift between what the program actually
 * enforces and what a normal human reads back.
 */
export function decompileToPlainspeak(program: SucroseProgram): string[] {
  const sentences: string[] = [];

  const allowNames = program.allow.map((c) => CAPABILITY_LABELS[c].toLowerCase());
  const denyNames = program.deny.map((c) => CAPABILITY_LABELS[c].toLowerCase());

  if (program.disclosed_ai) {
    sentences.push(`This ${program.kind} is openly disclosed as automated software.`);
  }

  if (allowNames.length > 0) {
    sentences.push(`It is allowed to: ${allowNames.join(', ')}.`);
  } else {
    sentences.push('It has no permissions granted and cannot perform side effects.');
  }

  if (denyNames.length > 0) {
    sentences.push(`It is strictly blocked from: ${denyNames.join(', ')}.`);
  }

  for (const s of program.state) {
    sentences.push(`It keeps a ${s.type} named "${s.name}" starting at ${JSON.stringify(s.default)}.`);
  }

  const limitMap = new Map(program.limits.map((l) => [l.id, l]));

  for (const h of program.handlers) {
    const condText =
      h.when && h.when.length > 0
        ? ` only when ${h.when.map(describeCondition).join(' and ')}`
        : '';
    const lim = h.limit ? limitMap.get(h.limit) : undefined;
    const limText = lim
      ? ` (capped at ${lim.max} time${lim.max === 1 ? '' : 's'} per ${lim.window_sec}s per ${lim.scope === 'global' ? 'overall' : lim.scope})`
      : '';
    const stepsText = h.steps.map(describeStep).join(', then ');
    sentences.push(`When "${h.on}" happens${condText}${limText}: ${stepsText}.`);
  }

  if (program.tests.length > 0) {
    sentences.push(
      `It verifies ${program.tests.length} intent check${program.tests.length === 1 ? '' : 's'} before running: ${program.tests
        .map((t) => `"${t.intent}"`)
        .join('; ')}.`
    );
  }

  return sentences;
}
