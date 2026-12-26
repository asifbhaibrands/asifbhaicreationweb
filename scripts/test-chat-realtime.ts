/** npm run test:realtime - rendering data guards for the chat inbox and notification bell */
import assert from 'node:assert/strict';
import { statusView } from '../src/lib/chat/status';
import { mergeConversation, messageFrom, notificationFrom } from '../src/lib/chat/realtime';
import type { ChatConversation } from '../src/lib/chat/types';

console.error = () => {};
const denied = { errors: ['Error 401: Unauthorized'], new: {} };
const empty: ChatConversation[] = [];

assert.equal(mergeConversation(empty, denied), empty, 'denied event must not add a row');
assert.equal(mergeConversation(empty, { new: {} }), empty, 'empty record must not add a row');
assert.equal(notificationFrom(denied), null);
assert.equal(messageFrom(denied), null);

for (const bad of [undefined, null, '', 'archived', 'toString']) assert.deepEqual(statusView(bad), { label: 'Unknown', tone: 'neutral' });
assert.equal(statusView('waiting_human').tone, 'warning');

const one = mergeConversation(empty, { new: { id: 'a', status: 'ai', last_message_at: '2026-01-01' } });
const two = mergeConversation(one, { new: { id: 'b', status: 'human', last_message_at: '2026-01-02' } });
assert.deepEqual(two.map((c) => c.id), ['b', 'a']);
const updated = mergeConversation(two, { new: { id: 'a', status: 'resolved', last_message_at: '2026-01-03' } });
assert.deepEqual(updated.map((c) => [c.id, c.status]), [['a', 'resolved'], ['b', 'human']]);
console.log('realtime guards: all passed');
