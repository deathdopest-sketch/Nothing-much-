export type Capability =
  | 'state.read'
  | 'state.write'
  | 'state.delete'
  | 'emit.reply'
  | 'emit.notify'
  | 'emit.alert'
  | 'log.write'
  | 'net.http'
  | 'fs.write'
  | 'device.unlock';

export const ALL_CAPABILITIES: Capability[] = [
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
];

export const CAPABILITY_LABELS: Record<Capability, string> = {
  'state.read': 'Read saved memory',
  'state.write': 'Save or update memory',
  'state.delete': 'Delete saved memory',
  'emit.reply': 'Send chat reply',
  'emit.notify': 'Send owner notification',
  'emit.alert': 'Trigger alert message',
  'log.write': 'Write audit log entry',
  'net.http': 'Call external web API',
  'fs.write': 'Write local files',
  'device.unlock': 'Unlock physical hardware',
};

export type StateType = 'map' | 'number' | 'string' | 'boolean' | 'list';

export interface StateDecl {
  name: string;
  type: StateType;
  default: Record<string, string | number | boolean> | number | string | boolean | string[];
}

export interface LimitDecl {
  id: string;
  max: number;
  window_sec: number;
  scope: string; // "global" or "event.<field>"
}

export type ConditionOp =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'exists'
  | 'not_exists';

export interface Condition {
  left: string; // e.g. "event.text", "state.seen[event.user]", "event.amount", "state.spent + event.amount"
  op: ConditionOp;
  right?: string | number | boolean;
}

export type ActionType =
  | 'state.set'
  | 'state.add'
  | 'state.append'
  | 'state.delete'
  | 'emit.reply'
  | 'emit.notify'
  | 'emit.alert'
  | 'log.write'
  | 'stop';

export interface ActionStep {
  do: ActionType;
  target?: string; // e.g. "state.seen[event.user]" or "state.spent"
  value?: string | number | boolean; // template supports {event.user}, {state.seen[event.user]}, etc.
  reason?: string;
}

export interface EventHandler {
  id: string;
  on: string;
  when?: Condition[];
  limit?: string; // references LimitDecl.id
  steps: ActionStep[];
}

export interface TestStepInput {
  event: string;
  data: Record<string, string | number | boolean>;
  at_sec?: number;
}

export interface TestExpectation {
  emitted_count?: number;
  emitted_contains?: string;
  emitted_none_contains?: string;
  blocked_count?: number;
  blocked_reason_contains?: string;
  state_equals?: Record<string, string | number | boolean | Record<string, string | number | boolean> | string[]>;
  log_count?: number;
}

export interface TestCase {
  id: string;
  intent: string;
  send: TestStepInput[];
  expect: TestExpectation;
}

export interface SucroseProgram {
  version: 'sucrose-1';
  id: string;
  name: string;
  kind: 'bot' | 'automation' | 'iot' | 'workflow';
  summary: string;
  disclosed_ai?: boolean;
  allow: Capability[];
  deny: Capability[];
  state: StateDecl[];
  limits: LimitDecl[];
  handlers: EventHandler[];
  tests: TestCase[];
}

export type DiagnosticSeverity = 'error' | 'warning';

export interface Diagnostic {
  code: string;
  severity: DiagnosticSeverity;
  message: string;
  location: string;
}

export interface ParsedResult {
  program: SucroseProgram | null;
  diagnostics: Diagnostic[];
  usedCapabilities: Capability[];
}

export interface EmittedMessage {
  channel: 'reply' | 'notify' | 'alert';
  text: string;
  handlerId: string;
  event: string;
  atSec: number;
}

export interface BlockedEvent {
  capability: Capability | 'rate_limit';
  reason: string;
  handlerId: string;
  event: string;
  atSec: number;
}

export interface TraceEntry {
  atSec: number;
  event: string;
  handlerId: string;
  outcome: 'ran' | 'skipped_guard' | 'blocked_cap' | 'blocked_limit' | 'stopped';
  detail: string;
}

export interface RuntimeState {
  state: Record<string, unknown>;
  emitted: EmittedMessage[];
  logs: { text: string; atSec: number; handlerId: string }[];
  blocked: BlockedEvent[];
  traces: TraceEntry[];
  limitBuckets: Record<string, number[]>;
  nowSec: number;
}

export interface TestResult {
  id: string;
  intent: string;
  passed: boolean;
  failures: string[];
  emitted: EmittedMessage[];
  blocked: BlockedEvent[];
  logs: { text: string; atSec: number; handlerId: string }[];
  traces: TraceEntry[];
  finalState: Record<string, unknown>;
}

export interface ExamplePreset {
  key: string;
  label: string;
  category: string;
  plainspeak: string;
  sampleEvents: {
    label: string;
    event: string;
    data: Record<string, string | number | boolean>;
  }[];
  program: SucroseProgram;
}
