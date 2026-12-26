/** Row types mirroring supabase/migrations (hand-written; regenerate with `supabase gen types` if you prefer). */

export interface BusinessSettings {
  general: { business_name: string; boutique_name: string; description: string; email: string; phone: string; whatsapp: string };
  address: {
    country: string; province: string; city: string; address_line: string; postal_code: string;
    google_maps_url: string; latitude: number | null; longitude: number | null;
  };
  branding: {
    logo_url: string; logo_public_id: string; footer_logo_url: string; footer_logo_public_id: string;
    favicon_url: string; favicon_public_id: string; primary_color: string; accent_color: string;
  };
  social: { instagram: string; facebook: string; tiktok: string; pinterest: string; youtube: string; other: { label: string; url: string }[] };
  store: {
    currency: string; currency_locale: string; currency_display: 'symbol' | 'code' | 'narrowSymbol';
    default_shipping: number; free_shipping_threshold: number | null;
    store_available: boolean; maintenance_mode: boolean;
    cod_enabled: boolean; online_payment_enabled: boolean; online_payment_label: string;
    auto_confirm_cod: boolean; low_stock_default: number;
  };
  policies: { privacy: string; terms: string; returns: string; refunds: string; shipping: string };
  seo: { default_title: string; default_description: string; og_image_url: string; organization_name: string; organization_same_as: string[] };
}

export interface Category {
  id: string; parent_id: string | null; name: string; slug: string; description: string | null;
  image_url: string | null; image_public_id: string | null; image_alt: string | null;
  seo_title: string | null; seo_description: string | null; keywords: string[]; sort_order: number; is_visible: boolean;
}

export interface Collection {
  id: string; name: string; slug: string; description: string | null;
  banner_url: string | null; banner_public_id: string | null; banner_alt: string | null;
  seo_title: string | null; seo_description: string | null; keywords: string[];
  is_featured: boolean; is_visible: boolean; sort_order: number;
}

export interface ProductImage { id: string; product_id: string; url: string; public_id: string | null; alt_text: string | null; color: string | null; sort_order: number }

export interface ProductVariant {
  id: string; product_id: string; sku: string; size: string | null; color: string | null; color_hex: string | null;
  price_override: number | null; stock_quantity: number; low_stock_threshold: number; is_active: boolean;
}

export interface Product {
  id: string; name: string; slug: string; description: string | null; details: string | null; category_id: string | null;
  base_price: number; sale_price: number | null; sku: string | null; status: 'draft' | 'published' | 'archived';
  is_new_arrival: boolean; is_best_seller: boolean; is_featured: boolean; size_guide: string | null;
  seo_title: string | null; seo_description: string | null; keywords: string[];
  rating_avg: number; rating_count: number; published_at: string | null; created_at: string; updated_at: string;
}

export interface ProductWithRelations extends Product {
  product_images: ProductImage[];
  product_variants: ProductVariant[];
  categories?: Pick<Category, 'id' | 'name' | 'slug'> | null;
}

export interface Banner {
  id: string; placement: 'hero' | 'promo' | 'editorial' | 'category_strip'; eyebrow: string | null; title: string | null; subtitle: string | null;
  cta_label: string | null; cta_url: string | null; image_url: string | null; image_public_id: string | null;
  mobile_image_url: string | null; mobile_public_id: string | null; image_alt: string | null;
  text_theme: 'light' | 'dark'; sort_order: number; is_active: boolean; starts_at: string | null; ends_at: string | null;
}

export type OrderStatus = 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export const ORDER_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
export const PAYMENT_STATUSES: PaymentStatus[] = ['pending', 'paid', 'failed', 'refunded'];

export interface Order {
  id: string; order_number: string; user_id: string | null; customer_id: string | null; email: string; phone: string;
  shipping_name: string; shipping_address: string; shipping_city: string; shipping_province: string; shipping_postal: string | null; shipping_country: string;
  status: OrderStatus; payment_status: PaymentStatus; payment_method: 'cod' | 'online'; currency: string;
  subtotal: number; discount_total: number; shipping_total: number; total: number;
  coupon_code: string | null; customer_note: string | null; courier: string | null; tracking_number: string | null; tracking_url: string | null;
  cancelled_reason: string | null; placed_at: string; updated_at: string;
}

export interface OrderItem {
  id: string; order_id: string; product_id: string | null; variant_id: string | null; product_name: string; sku: string | null;
  size: string | null; color: string | null; image_url: string | null; unit_price: number; quantity: number; line_total: number;
}

export interface Coupon {
  id: string; code: string; description: string | null; discount_type: 'percentage' | 'fixed'; discount_value: number;
  max_discount_amount: number | null; min_order_amount: number; usage_limit: number | null; per_customer_limit: number;
  used_count: number; starts_at: string | null; expires_at: string | null; is_active: boolean;
}

export interface FaqItem { question: string; answer: string }
