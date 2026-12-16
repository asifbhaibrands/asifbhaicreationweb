import { z } from 'zod';
import { MAX_MESSAGE_LENGTH } from '@/lib/chat/types';

const uuid = z.string().uuid();
const text = (max: number) => z.string().trim().max(max);

export const conversationInput = z.object({ create: z.boolean().optional() });
export const messageInput = z.object({
  conversationId: uuid,
  body: z.string().transform((s) => s.replace(/\u0000/g, '').trim()).pipe(z.string().min(1, 'Please type a message.').max(MAX_MESSAGE_LENGTH, `Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`)),
});
export const handoverInput = z.object({
  conversationId: uuid,
  name: text(120).optional(),
  email: z.string().trim().max(200).email().optional().or(z.literal('')),
});
export const idInput = z.object({ conversationId: uuid });
export const staffReplyInput = messageInput;
export const assignInput = z.object({ conversationId: uuid, staffId: uuid });

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const day = z.object({ open: hhmm, close: hhmm, closed: z.boolean() });
const validTz = (tz: string) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } };

export const chatbotSettingsInput = z.object({
  chatbot_enabled: z.boolean(),
  ai_enabled: z.boolean(),
  live_support_enabled: z.boolean(),
  ai_auto_response: z.boolean(),
  welcome_message: text(600).min(1),
  ai_personality: text(1000).min(1),
  ai_instructions: text(4000),
  offline_message: text(600).min(1),
  handover_message: text(600).min(1),
  support_timezone: z.string().trim().refine(validTz, 'Unknown timezone (use an IANA name such as Asia/Karachi)'),
  support_hours: z.object({ mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day }),
  ai_provider: z.enum(['openai-compatible', 'anthropic', 'gemini']),
  ai_model: text(120),
  knowledge_sources: z.object({ products: z.boolean(), categories: z.boolean(), policies: z.boolean(), faqs: z.boolean(), contact: z.boolean(), custom: z.boolean() }),
  max_ai_messages_per_conversation: z.number().int().min(5).max(500),
});

export const knowledgeInput = z.object({
  id: uuid.optional(),
  title: text(160).min(1, 'Title is required'),
  content: text(8000).min(1, 'Content is required'),
  category: text(60).default('general'),
  is_active: z.boolean(),
});
export const testAiInput = z.object({ message: z.string().trim().min(1).max(1000) });
