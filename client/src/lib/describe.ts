import type { Effect, Finding, Requirement } from './types';

export function describeEffect(e: Effect, requirements: Requirement[] = [], findings: Finding[] = []): string {
  switch (e.type) {
    case 'update-requirement':
      return `Requirement ${e.requirementId?.toUpperCase() ?? '?'} updated → ${e.state}${e.note ? ` (${e.note})` : ''}`;
    case 'add-requirement':
      return `New requirement added: “${e.text ?? ''}” → ${e.state}`;
    case 'resolve-finding': {
      const f = findings.find((x) => x.id === e.findingId);
      return `Issue ${e.findingId?.toUpperCase() ?? '?'}${f ? ` (${f.topic})` : ''} → RESOLVED`;
    }
    case 'keep-unresolved': {
      const r = requirements.find((x) => x.id === e.requirementId);
      const f = findings.find((x) => x.id === e.findingId);
      return `Kept UNRESOLVED${r ? ` · requirement ${r.id.toUpperCase()}` : ''}${f ? ` · issue “${f.topic}”` : ''}${
        e.note ? ` — ${e.note}` : ''
      }`;
    }
    default:
      return 'Change recorded.';
  }
}
