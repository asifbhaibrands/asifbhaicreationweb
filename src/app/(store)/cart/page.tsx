import { buildMetadata } from '@/lib/seo';
import { CartPageClient } from './cart-client';

export const generateMetadata = () => buildMetadata({ title: 'Shopping bag', path: '/cart', noindex: true });
export default function CartPage() { return <CartPageClient />; }
