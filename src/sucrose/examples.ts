import type { ExamplePreset } from './types';

export const EXAMPLE_PRESETS: ExamplePreset[] = [
  {
    key: 'nina_bot',
    label: 'NinaT3rr0r',
    category: 'Disclosed chat bot',
    plainspeak:
      'When someone joins, remember their name and greet them as NinaT3rr0r (clearly disclosed as an AI bot). When they ask "who am i", recall their saved name. When they ask "who are you", state openly that I am an AI bot. Never spam the same user more than once every 60 seconds, and never delete memory or touch the network.',
    sampleEvents: [
      { label: 'Join: Daniel', event: 'join', data: { user: 'u_dan', name: 'Daniel' } },
      { label: 'Join again (spam test)', event: 'join', data: { user: 'u_dan', name: 'Daniel' } },
      { label: 'Ask: who am i', event: 'message', data: { user: 'u_dan', text: 'who am i' } },
      { label: 'Ask: who are you', event: 'message', data: { user: 'u_dan', text: 'who are you' } },
    ],
    program: {
      version: 'sucrose-1',
      id: 'nina_t3rr0r',
      name: 'NinaT3rr0r Greeting Bot',
      kind: 'bot',
      summary: 'Disclosed chat bot that greets new members, remembers names, and enforces anti-spam rate caps.',
      disclosed_ai: true,
      allow: ['state.read', 'state.write', 'emit.reply', 'log.write'],
      deny: ['state.delete', 'net.http', 'fs.write', 'device.unlock'],
      state: [{ name: 'names', type: 'map', default: {} }],
      limits: [{ id: 'greet_cap', max: 1, window_sec: 60, scope: 'event.user' }],
      handlers: [
        {
          id: 'greet_on_join',
          on: 'join',
          limit: 'greet_cap',
          steps: [
            { do: 'state.set', target: 'state.names[event.user]', value: '{event.name}' },
            {
              do: 'emit.reply',
              value: "Hey {event.name}! I'm NinaT3rr0r (an automated bot). I've remembered your name.",
            },
            { do: 'log.write', value: 'greeted {event.user} as {event.name}' },
          ],
        },
        {
          id: 'recall_name',
          on: 'message',
          when: [
            { left: 'event.text', op: 'contains', right: 'who am i' },
            { left: 'state.names[event.user]', op: 'exists' },
          ],
          limit: 'greet_cap',
          steps: [
            { do: 'emit.reply', value: 'You are {state.names[event.user]}.' },
          ],
        },
        {
          id: 'disclose_identity',
          on: 'message',
          when: [{ left: 'event.text', op: 'contains', right: 'who are you' }],
          limit: 'greet_cap',
          steps: [
            {
              do: 'emit.reply',
              value: 'I am NinaT3rr0r, a disclosed AI bot running under Sucrose1 permission rules.',
            },
          ],
        },
      ],
      tests: [
        {
          id: 't_greet_and_remember',
          intent: 'Greets a joiner with bot disclosure and saves their name',
          send: [{ event: 'join', data: { user: 'u1', name: 'Sam' }, at_sec: 0 }],
          expect: {
            emitted_count: 1,
            emitted_contains: 'automated bot',
            state_equals: { names: { u1: 'Sam' } },
          },
        },
        {
          id: 't_never_spam',
          intent: 'Blocks repeated joins from the same user within 60 seconds',
          send: [
            { event: 'join', data: { user: 'u1', name: 'Sam' }, at_sec: 0 },
            { event: 'join', data: { user: 'u1', name: 'Sam' }, at_sec: 12 },
          ],
          expect: {
            emitted_count: 1,
            blocked_count: 1,
            blocked_reason_contains: 'greet_cap',
          },
        },
        {
          id: 't_recall',
          intent: 'Answers "who am i" from remembered memory',
          send: [
            { event: 'join', data: { user: 'u2', name: 'Maya' }, at_sec: 0 },
            { event: 'message', data: { user: 'u2', text: 'who am i' }, at_sec: 90 },
          ],
          expect: {
            emitted_count: 2,
            emitted_contains: 'Maya',
          },
        },
      ],
    },
  },
  {
    key: 'expense_guard',
    label: 'Expense Guard',
    category: 'Finance automation',
    plainspeak:
      'Track monthly spending against a $500 cap. When an expense arrives that keeps total spend at or below $500, add it to the ledger and log it. If it would push total spend past $500, reject it and alert the owner (max 2 alerts per hour). Never delete ledger history.',
    sampleEvents: [
      { label: 'Expense: $180 GPU fan', event: 'expense', data: { item: 'GPU fan', amount: 180 } },
      { label: 'Expense: $260 SSD drive', event: 'expense', data: { item: 'SSD drive', amount: 260 } },
      { label: 'Expense: $120 monitor (over cap)', event: 'expense', data: { item: 'Monitor', amount: 120 } },
    ],
    program: {
      version: 'sucrose-1',
      id: 'expense_guard',
      name: 'Monthly Expense Guard',
      kind: 'automation',
      summary: 'Adds expenses within a $500 budget and alerts before any spend exceeds the limit.',
      allow: ['state.read', 'state.write', 'emit.alert', 'log.write'],
      deny: ['state.delete', 'net.http', 'device.unlock'],
      state: [
        { name: 'spent', type: 'number', default: 0 },
        { name: 'ledger', type: 'list', default: [] },
      ],
      limits: [{ id: 'alert_cap', max: 2, window_sec: 3600, scope: 'global' }],
      handlers: [
        {
          id: 'approve_within_budget',
          on: 'expense',
          when: [{ left: 'state.spent + event.amount', op: 'lte', right: 500 }],
          steps: [
            { do: 'state.add', target: 'state.spent', value: '{event.amount}' },
            { do: 'state.append', target: 'state.ledger', value: '{event.item}: ${event.amount}' },
            { do: 'log.write', value: 'approved {event.item} (${event.amount})' },
            { do: 'stop', reason: 'expense approved' },
          ],
        },
        {
          id: 'block_over_budget',
          on: 'expense',
          when: [{ left: 'state.spent + event.amount', op: 'gt', right: 500 }],
          limit: 'alert_cap',
          steps: [
            { do: 'emit.alert', value: 'Blocked {event.item} (${event.amount}): exceeds $500 monthly cap.' },
            { do: 'log.write', value: 'blocked {event.item} (${event.amount})' },
          ],
        },
      ],
      tests: [
        {
          id: 't_approve_under_cap',
          intent: 'Approves expense within $500 budget and updates total',
          send: [{ event: 'expense', data: { item: 'Cable', amount: 45 }, at_sec: 0 }],
          expect: {
            emitted_count: 0,
            log_count: 1,
            state_equals: { spent: 45 },
          },
        },
        {
          id: 't_block_over_cap',
          intent: 'Blocks expense that exceeds $500 and emits alert',
          send: [
            { event: 'expense', data: { item: 'Parts', amount: 420 }, at_sec: 0 },
            { event: 'expense', data: { item: 'Screen', amount: 150 }, at_sec: 10 },
          ],
          expect: {
            emitted_count: 1,
            emitted_contains: 'exceeds $500',
            state_equals: { spent: 420 },
          },
        },
      ],
    },
  },
  {
    key: 'doorbell_watch',
    label: 'Doorbell Watch',
    category: 'Home / IoT rule',
    plainspeak:
      'When motion is detected during quiet hours, only write to the audit log silently. During daytime hours, notify the owner with the camera zone (capped at 2 alerts per 300 seconds). Never unlock the door.',
    sampleEvents: [
      { label: 'Motion: Front porch (Day)', event: 'motion', data: { zone: 'front_porch', quiet: false } },
      { label: 'Motion: Side gate (Night)', event: 'motion', data: { zone: 'side_gate', quiet: true } },
    ],
    program: {
      version: 'sucrose-1',
      id: 'doorbell_watch',
      name: 'Quiet-Hours Doorbell Watch',
      kind: 'iot',
      summary: 'Logs night motion silently and rate-limits daytime notifications without lock access.',
      allow: ['emit.notify', 'log.write'],
      deny: ['device.unlock', 'net.http', 'fs.write'],
      state: [],
      limits: [{ id: 'door_cap', max: 2, window_sec: 300, scope: 'event.zone' }],
      handlers: [
        {
          id: 'silent_night_log',
          on: 'motion',
          when: [{ left: 'event.quiet', op: 'eq', right: true }],
          steps: [{ do: 'log.write', value: 'quiet motion in {event.zone}' }],
        },
        {
          id: 'daytime_notify',
          on: 'motion',
          when: [{ left: 'event.quiet', op: 'eq', right: false }],
          limit: 'door_cap',
          steps: [
            { do: 'emit.notify', value: 'Motion detected at {event.zone}.' },
            { do: 'log.write', value: 'notified motion in {event.zone}' },
          ],
        },
      ],
      tests: [
        {
          id: 't_quiet_no_ping',
          intent: 'Never wakes owner during quiet hours',
          send: [{ event: 'motion', data: { zone: 'porch', quiet: true }, at_sec: 0 }],
          expect: {
            emitted_count: 0,
            log_count: 1,
          },
        },
        {
          id: 't_day_cap',
          intent: 'Caps daytime notifications at 2 per 5 minutes per zone',
          send: [
            { event: 'motion', data: { zone: 'porch', quiet: false }, at_sec: 0 },
            { event: 'motion', data: { zone: 'porch', quiet: false }, at_sec: 30 },
            { event: 'motion', data: { zone: 'porch', quiet: false }, at_sec: 60 },
          ],
          expect: {
            emitted_count: 2,
            blocked_count: 1,
          },
        },
      ],
    },
  },
  {
    key: 'issue_triage',
    label: 'Issue Triage',
    category: 'Dev workflow',
    plainspeak:
      'When a bug report arrives containing "crash" or "security", increment the urgent queue counter and notify the maintainer (max 3 alerts per hour). Otherwise log it calmly with zero notifications.',
    sampleEvents: [
      { label: 'Issue: Typo in README', event: 'issue', data: { id: 'ISS-12', title: 'Typo in README docs' } },
      { label: 'Issue: Parser crash', event: 'issue', data: { id: 'ISS-13', title: 'Parser crash on empty file' } },
    ],
    program: {
      version: 'sucrose-1',
      id: 'issue_triage',
      name: 'Bug Issue Triage Router',
      kind: 'workflow',
      summary: 'Routes crash reports to urgent notifications while quietly logging low-risk issues.',
      allow: ['state.write', 'emit.notify', 'log.write'],
      deny: ['state.delete', 'fs.write', 'device.unlock'],
      state: [{ name: 'urgent_count', type: 'number', default: 0 }],
      limits: [{ id: 'ping_cap', max: 3, window_sec: 3600, scope: 'global' }],
      handlers: [
        {
          id: 'urgent_crash',
          on: 'issue',
          when: [{ left: 'event.title', op: 'contains', right: 'crash' }],
          limit: 'ping_cap',
          steps: [
            { do: 'state.add', target: 'state.urgent_count', value: 1 },
            { do: 'emit.notify', value: 'Urgent crash report {event.id}: {event.title}' },
            { do: 'log.write', value: 'escalated {event.id}' },
          ],
        },
        {
          id: 'log_all',
          on: 'issue',
          steps: [{ do: 'log.write', value: 'received {event.id}: {event.title}' }],
        },
      ],
      tests: [
        {
          id: 't_crash_escalates',
          intent: 'Escalates crash issues and increments urgent count',
          send: [{ event: 'issue', data: { id: 'ISS-9', title: 'Runtime crash on save' }, at_sec: 0 }],
          expect: {
            emitted_count: 1,
            emitted_contains: 'ISS-9',
            state_equals: { urgent_count: 1 },
          },
        },
        {
          id: 't_normal_silent',
          intent: 'Logs ordinary issues without pinging maintainer',
          send: [{ event: 'issue', data: { id: 'ISS-10', title: 'Update color token' }, at_sec: 0 }],
          expect: {
            emitted_count: 0,
            log_count: 1,
            state_equals: { urgent_count: 0 },
          },
        },
      ],
    },
  },
];
