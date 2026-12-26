import 'server-only';
import { createSupabaseAdmin } from '@/lib/supabase/admin';
import { rateLimit } from '@/lib/rate-limit';
import { boutiqueLocation } from '@/lib/location';
import type { BusinessSettings } from '@/lib/types';
import type { ChatbotSettings } from '@/lib/chat/types';

const STOP = new Set(['the', 'and', 'for', 'you', 'your', 'have', 'has', 'with', 'this', 'that', 'what', 'which', 'does', 'are', 'can', 'any', 'how', 'much', 'many', 'there', 'about', 'tell', 'show', 'please', 'want', 'need', 'like', 'looking', 'size', 'sizes', 'colour', 'colours', 'color', 'colors', 'price', 'available', 'stock', 'something', 'one', 'some', 'hai', 'kya', 'mein', 'main', 'mujhe', 'aap', 'koi', 'ke', 'ki', 'ka', 'ko', 'se', 'ye', 'yeh', 'woh', 'liye']);

export function keywords(text: string): string[] {
  const out = new Set<string>();
  for (const w of text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)) {
    if (w.length >= 3 && !STOP.has(w)) out.add(w.length > 5 && w.endsWith('s') ? w.slice(0, -1) : w);
  }
  return [...out].slice(0, 6);
}

const clip = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const money = (n: number, cur: string) => `${cur} ${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

const ORDER_INTENT = /\b(order|orders|track|tracking|parcel|shipment|courier|where is my|delivered|dispatch|cancel|my purchase|status)\b/i;
export const ORDER_NO = /\bABC-\d{3,9}\b/i;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

export interface KnowledgeInput {
  question: string;
  recentCustomerText: string[];
  settings: Pick<ChatbotSettings, 'knowledge_sources'>;
  user: { id: string; isAnonymous: boolean } | null;
  ip: string;
}

interface ProductRow {
  name: string; slug: string; description: string | null; base_price: number; sale_price: number | null;
  is_new_arrival: boolean; is_best_seller: boolean;
  categories: { name: string } | { name: string }[] | null;
  product_variants: { size: string | null; color: string | null; stock_quantity: number; low_stock_threshold: number; is_active: boolean; price_override: number | null }[];
}

function describeProduct(p: ProductRow, cur: string): string {
  const vs = (p.product_variants ?? []).filter((v) => v.is_active);
  const inStock = vs.filter((v) => v.stock_quantity > 0);
  const total = inStock.reduce((n, v) => n + v.stock_quantity, 0);
  const low = inStock.length > 0 && inStock.every((v) => v.stock_quantity <= v.low_stock_threshold);
  const status = inStock.length === 0 ? 'OUT OF STOCK' : low ? `LOW STOCK (${total <= 3 ? 'very few left' : 'limited'})` : 'in stock';
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter(Boolean) as string[])];
  const price = p.sale_price != null ? `${money(p.sale_price, cur)} (sale; regular ${money(p.base_price, cur)})` : money(p.base_price, cur);
  const overrides = vs.filter((v) => v.price_override != null).length ? ' (some variants have a different price)' : '';
  const cat = Array.isArray(p.categories) ? p.categories[0]?.name : p.categories?.name;
  return `- ${clip(p.name, 120)}${cat ? ` [${clip(cat, 60)}]` : ''}: price ${price}${overrides}; ${status}; sizes available: ${uniq(inStock.map((v) => v.size)).join(', ') || 'n/a'}; colours available: ${uniq(inStock.map((v) => v.color)).join(', ') || 'n/a'}${p.description ? `; about: ${clip(p.description, 220)}` : ''}`;
}

/** LIVE retrieval for ONE question. Service role, minimal columns, only published/visible/active data. */
export async function buildKnowledge(inp: KnowledgeInput): Promise<{ text: string; orderChecked: 'none' | 'own' | 'verified' | 'failed' | 'rate_limited' | 'need_details' }> {
  const db = createSupabaseAdmin();
  const src = inp.settings.knowledge_sources;
  const parts: string[] = [];
  let orderChecked: 'none' | 'own' | 'verified' | 'failed' | 'rate_limited' | 'need_details' = 'none';

  const { data: bs } = await db.from('business_settings').select('general,address,store,policies').eq('id', true).maybeSingle();
  const general = (bs?.general ?? {}) as Record<string, string>;
  const location = boutiqueLocation((bs?.address ?? {}) as BusinessSettings['address']);
  const store = (bs?.store ?? {}) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const policies = (bs?.policies ?? {}) as Record<string, string>;
  const cur = String(store.currency || 'PKR');

  parts.push(`BUSINESS: ${clip(general.business_name || general.boutique_name || 'the boutique', 100)}${general.description ? ` - ${clip(general.description, 300)}` : ''}. Currency: ${cur}.`);
  if (src.contact) {
    const c = [general.phone && `phone ${general.phone}`, general.whatsapp && `WhatsApp ${general.whatsapp}`, general.email && `email ${general.email}`,
      location.text && `address ${location.text}`, location.mapUrl && `map ${location.mapUrl}`].filter(Boolean);
    parts.push(`CONTACT: ${c.length ? c.map((x) => clip(x, 200)).join('; ') : 'not published yet (offer a person instead)'}`);
  }
  if (src.policies) {
    const pay = [store.cod_enabled && 'Cash on delivery', store.online_payment_enabled && (store.online_payment_label || 'Online payment')].filter(Boolean);
    parts.push(`PAYMENT METHODS ENABLED: ${pay.length ? pay.join(', ') : 'none listed'}.`);
    parts.push(`SHIPPING: standard shipping fee ${money(Number(store.default_shipping ?? 0), cur)}; ${store.free_shipping_threshold != null ? `free shipping on orders of ${money(Number(store.free_shipping_threshold), cur)} or more` : 'no free-shipping threshold configured'}.`);
    for (const k of ['shipping', 'returns', 'refunds'] as const) {
      parts.push(`${k.toUpperCase()} POLICY: ${policies[k]?.trim() ? clip(policies[k], 1500) : 'not published (say it needs confirmation and offer a person)'}`);
    }
  }
  if (src.faqs) {
    const { data } = await db.from('website_content').select('content').eq('key', 'faq').maybeSingle();
    const items = ((data?.content as { items?: { question: string; answer: string }[] } | null)?.items ?? []).slice(0, 25);
    if (items.length) parts.push('FAQS:\n' + items.map((f) => `Q: ${clip(f.question, 200)}\nA: ${clip(f.answer, 500)}`).join('\n'));
  }
  if (src.custom) {
    const { data } = await db.from('chatbot_knowledge').select('title,content').eq('is_active', true).order('updated_at', { ascending: false }).limit(40);
    const kw = keywords(inp.question);
    const scored = (data ?? []).map((r) => ({ r, s: kw.filter((k) => `${r.title} ${r.content}`.toLowerCase().includes(k)).length }))
      .sort((a, b) => b.s - a.s).slice(0, 10);
    if (scored.length) parts.push('OWNER KNOWLEDGE NOTES:\n' + scored.map(({ r }) => `# ${clip(r.title, 120)}\n${clip(r.content, 1500)}`).join('\n'));
  }
  if (src.categories) {
    const { data } = await db.from('categories').select('name,description').eq('is_visible', true).order('sort_order').limit(40);
    if (data?.length) parts.push('CATEGORIES: ' + data.map((c) => clip(c.name, 60)).join(', '));
  }
  if (src.products) {
    const kw = keywords(inp.question);
    const sel = 'name,slug,description,base_price,sale_price,is_new_arrival,is_best_seller,categories(name),product_variants(size,color,stock_quantity,low_stock_threshold,is_active,price_override)';
    const found = new Map<string, ProductRow>();
    if (kw.length) {
      const ors = kw.map((k) => `name.ilike.%${k}%`).join(',');
      const { data } = await db.from('products').select(sel).eq('status', 'published').or(ors).limit(6);
      (data as unknown as ProductRow[] | null)?.forEach((p) => found.set(p.slug, p));
      const { data: cats } = await db.from('categories').select('id').eq('is_visible', true).or(kw.map((k) => `name.ilike.%${k}%`).join(','));
      if (cats?.length) {
        const { data: byCat } = await db.from('products').select(sel).eq('status', 'published').in('category_id', cats.map((c) => c.id)).limit(6);
        (byCat as unknown as ProductRow[] | null)?.forEach((p) => found.size < 8 && found.set(p.slug, p));
      }
    }
    let label = 'PRODUCTS MATCHING THE QUESTION';
    if (!found.size) {
      label = 'SOME CURRENT PRODUCTS (no direct match; say so if the customer asked for something specific)';
      const { data } = await db.from('products').select(sel).eq('status', 'published').order('is_featured', { ascending: false }).order('published_at', { ascending: false }).limit(6);
      (data as unknown as ProductRow[] | null)?.forEach((p) => found.set(p.slug, p));
    }
    parts.push(found.size ? `${label} (live from the catalogue):\n${[...found.values()].slice(0, 8).map((p) => describeProduct(p, cur)).join('\n')}` : 'PRODUCTS: the catalogue returned nothing; say it needs confirmation.');
  }

  // ---------------------------------------------------------------- orders
  const allText = [inp.question, ...inp.recentCustomerText.slice(-3)].join('\n');
  const asksOrder = ORDER_INTENT.test(inp.question) || ORDER_NO.test(inp.question);
  if (asksOrder) {
    const cols = 'order_number,status,payment_status,payment_method,total,currency,placed_at,courier,tracking_number,tracking_url,cancelled_reason,order_items(product_name,size,color,quantity)';
    const fmt = (o: Record<string, any>) => // eslint-disable-line @typescript-eslint/no-explicit-any
      `- Order ${o.order_number}: status ${o.status}; payment ${o.payment_status} (${o.payment_method}); total ${money(o.total, o.currency)}; placed ${String(o.placed_at).slice(0, 10)}; ` +
      `${o.courier ? `courier ${o.courier}; ` : ''}${o.tracking_number ? `tracking ${o.tracking_number}${o.tracking_url ? ` (${o.tracking_url})` : ''}; ` : 'no tracking number yet; '}` +
      `items: ${(o.order_items ?? []).map((i: any) => `${i.quantity} x ${clip(i.product_name, 60)}${i.size ? ` ${i.size}` : ''}${i.color ? ` ${i.color}` : ''}`).join(', ')}` + // eslint-disable-line @typescript-eslint/no-explicit-any
      `${o.cancelled_reason ? `; cancelled: ${clip(o.cancelled_reason, 100)}` : ''}`;
    if (inp.user && !inp.user.isAnonymous) {
      const { data } = await db.from('orders').select(cols).eq('user_id', inp.user.id).order('placed_at', { ascending: false }).limit(5);
      orderChecked = 'own';
      parts.push(data?.length ? `VERIFIED ORDERS OF THIS SIGNED-IN CUSTOMER (latest 5):\n${data.map(fmt).join('\n')}` : 'This signed-in customer has no orders on their account.');
    } else {
      const no = allText.match(ORDER_NO)?.[0]?.toUpperCase();
      const email = allText.match(EMAIL)?.[0]?.toLowerCase();
      if (no && email && inp.user) {
        const ok = await rateLimit(`chat:orderverify:${inp.user.id}:${inp.ip}`, 5, 900);
        if (!ok) { orderChecked = 'rate_limited'; parts.push('ORDER LOOKUP: too many verification attempts. Ask the customer to try again later or talk to a person. Do not reveal anything about any order.'); }
        else {
          const { data } = await db.from('orders').select(`email,${cols}`).eq('order_number', no).maybeSingle();
          if (data && String((data as { email: string }).email).toLowerCase() === email) {
            orderChecked = 'verified';
            parts.push(`VERIFIED ORDER (customer proved ownership with order number + email):\n${fmt(data as Record<string, any>)}`); // eslint-disable-line @typescript-eslint/no-explicit-any
          } else {
            orderChecked = 'failed';
            parts.push('ORDER LOOKUP: the details could not be verified. Say exactly that "we could not verify those details", ask them to double-check the order number and email, or offer a person. Do not say which part was wrong.');
          }
        }
      } else {
        orderChecked = 'need_details';
        parts.push('ORDER LOOKUP: this customer is a guest and nothing is verified. If they ask about an order, ask for BOTH their order number (like ABC-1234) and the email used at checkout, or suggest signing in. Share no order data.');
      }
    }
  }
  return { text: parts.join('\n\n').slice(0, 14000), orderChecked };
}
