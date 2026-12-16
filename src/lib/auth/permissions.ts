/** Permission keys. MUST match public.staff_permissions in supabase/migrations/0002_auth_rbac.sql */
export const PERMISSIONS = [
  'view_dashboard', 'view_analytics', 'view_reports',
  'manage_products', 'manage_categories', 'manage_inventory',
  'view_orders', 'manage_orders', 'manage_customers', 'manage_coupons',
  'manage_content', 'manage_banners',
  'manage_chats', 'reply_to_chats', 'assign_conversations', 'resolve_conversations',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_LABELS: Record<Permission, { label: string; group: string }> = {
  view_dashboard: { label: 'View dashboard', group: 'General' },
  view_analytics: { label: 'View analytics', group: 'General' },
  view_reports: { label: 'View reports', group: 'General' },
  manage_products: { label: 'Manage products', group: 'Catalogue' },
  manage_categories: { label: 'Manage categories & collections', group: 'Catalogue' },
  manage_inventory: { label: 'Manage inventory', group: 'Catalogue' },
  view_orders: { label: 'View orders', group: 'Sales' },
  manage_orders: { label: 'Manage orders', group: 'Sales' },
  manage_customers: { label: 'Manage customers', group: 'Sales' },
  manage_coupons: { label: 'Manage coupons', group: 'Sales' },
  manage_content: { label: 'Manage website content', group: 'Content' },
  manage_banners: { label: 'Manage banners', group: 'Content' },
  manage_chats: { label: 'See all chats', group: 'Support' },
  reply_to_chats: { label: 'Reply to customer chats', group: 'Support' },
  assign_conversations: { label: 'Assign conversations', group: 'Support' },
  resolve_conversations: { label: 'Resolve conversations', group: 'Support' },
};

export function isPermission(v: string): v is Permission {
  return (PERMISSIONS as readonly string[]).includes(v);
}

/** Capabilities reserved for the owner. These are NOT assignable to staff. */
export const OWNER_ONLY = [
  'business_settings', 'payment_settings', 'security_settings', 'owner_account',
  'staff_management', 'ai_settings', 'system_settings', 'audit_log',
] as const;
export type OwnerCapability = (typeof OWNER_ONLY)[number];

export type NavItem = {
  href: string;
  label: string;
  icon: string; // key into components/admin/icons.tsx
  /** user needs ANY of these permissions */
  anyOf?: Permission[];
  ownerOnly?: boolean;
  section: 'Overview' | 'Sales' | 'Catalogue' | 'Content' | 'Support' | 'Settings';
};

export const ADMIN_NAV: NavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: 'home', anyOf: ['view_dashboard'], section: 'Overview' },
  { href: '/admin/analytics', label: 'Analytics', icon: 'chart', anyOf: ['view_analytics'], section: 'Overview' },
  { href: '/admin/orders', label: 'Orders', icon: 'bag', anyOf: ['view_orders', 'manage_orders'], section: 'Sales' },
  { href: '/admin/customers', label: 'Customers', icon: 'users', anyOf: ['manage_customers'], section: 'Sales' },
  { href: '/admin/coupons', label: 'Coupons', icon: 'tag', anyOf: ['manage_coupons'], section: 'Sales' },
  { href: '/admin/products', label: 'Products', icon: 'shirt', anyOf: ['manage_products'], section: 'Catalogue' },
  { href: '/admin/categories', label: 'Categories', icon: 'folder', anyOf: ['manage_categories'], section: 'Catalogue' },
  { href: '/admin/collections', label: 'Collections', icon: 'layers', anyOf: ['manage_categories'], section: 'Catalogue' },
  { href: '/admin/inventory', label: 'Inventory', icon: 'box', anyOf: ['manage_inventory'], section: 'Catalogue' },
  { href: '/admin/reviews', label: 'Reviews', icon: 'star', anyOf: ['manage_products'], section: 'Catalogue' },
  { href: '/admin/banners', label: 'Banners', icon: 'image', anyOf: ['manage_banners'], section: 'Content' },
  { href: '/admin/content', label: 'Website content', icon: 'doc', anyOf: ['manage_content'], section: 'Content' },
  { href: '/admin/chats', label: 'Live chats', icon: 'chat', anyOf: ['manage_chats', 'reply_to_chats', 'assign_conversations', 'resolve_conversations'], section: 'Support' },
  { href: '/admin/chatbot', label: 'Chatbot settings', icon: 'bot', ownerOnly: true, section: 'Support' },
  { href: '/admin/settings', label: 'Business settings', icon: 'cog', ownerOnly: true, section: 'Settings' },
  { href: '/admin/staff', label: 'Staff & roles', icon: 'shield', ownerOnly: true, section: 'Settings' },
  { href: '/admin/audit', label: 'Audit log', icon: 'list', ownerOnly: true, section: 'Settings' },
];
