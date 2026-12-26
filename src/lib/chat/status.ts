import type { Tone } from '@/components/ui/feedback';
import type { ConversationStatus } from './types';

export interface StatusView { label: string; tone: Tone }

/** `satisfies` makes the build fail if a status is added to the type without a label and tone. */
const STATUS_VIEW = {
  ai: { label: 'AI', tone: 'neutral' },
  waiting_human: { label: 'Waiting', tone: 'warning' },
  human: { label: 'Human', tone: 'info' },
  resolved: { label: 'Resolved', tone: 'success' },
} satisfies Record<ConversationStatus, StatusView>;

const UNKNOWN: StatusView = { label: 'Unknown', tone: 'neutral' };

export const isConversationStatus = (v: unknown): v is ConversationStatus =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(STATUS_VIEW, v);

/** Database values are not checked by TypeScript at runtime, e.g. a status added by a newer migration. */
export const statusView = (status: unknown): StatusView => (isConversationStatus(status) ? STATUS_VIEW[status] : UNKNOWN);
