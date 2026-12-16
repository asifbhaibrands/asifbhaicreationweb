/** Shared (client + server safe) chat types. */
export type ConversationStatus = 'ai' | 'waiting_human' | 'human' | 'resolved';
export type SenderType = 'customer' | 'ai' | 'staff' | 'system';

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_type: SenderType;
  sender_id: string | null;
  sender_name: string | null;
  body: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ChatConversation {
  id: string;
  customer_user_id: string;
  customer_name: string | null;
  customer_email: string | null;
  status: ConversationStatus;
  assigned_to: string | null;
  human_requested_at: string | null;
  resolved_at: string | null;
  last_message_at: string;
  last_message_preview: string | null;
  unread_for_staff: number;
  unread_for_customer: number;
  ai_message_count: number;
  created_at: string;
}

export interface ChatEvent {
  id: string;
  conversation_id: string;
  event_type: string;
  actor_type: 'customer' | 'staff' | 'ai' | 'system';
  actor_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface ChatPublicConfig {
  chatbotEnabled: boolean;
  aiAvailable: boolean;
  liveSupportEnabled: boolean;
  welcomeMessage: string;
  offlineMessage: string;
  online: boolean;
  businessName: string;
}

export interface StaffNotification {
  id: string;
  recipient_id: string;
  type: 'new_conversation' | 'customer_message' | 'human_requested' | 'assigned' | 'staff_reply';
  conversation_id: string | null;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
}

export const MAX_MESSAGE_LENGTH = 4000;

export interface ChatbotSettings {
  chatbot_enabled: boolean;
  ai_enabled: boolean;
  live_support_enabled: boolean;
  ai_auto_response: boolean;
  welcome_message: string;
  ai_personality: string;
  ai_instructions: string;
  offline_message: string;
  handover_message: string;
  support_timezone: string;
  support_hours: import('./hours').SupportHours;
  ai_provider: 'openai-compatible' | 'anthropic' | 'gemini';
  ai_model: string;
  knowledge_sources: { products: boolean; categories: boolean; policies: boolean; faqs: boolean; contact: boolean; custom: boolean };
  max_ai_messages_per_conversation: number;
}

export const KNOWLEDGE_SOURCE_KEYS = ['products', 'categories', 'policies', 'faqs', 'contact', 'custom'] as const;
export const SUPPORT_PERMISSIONS = ['manage_chats', 'reply_to_chats', 'assign_conversations', 'resolve_conversations'] as const;
