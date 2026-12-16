import { buildMetadata } from '@/lib/seo';
import { WishlistClient } from './wishlist-client';

export const generateMetadata = () => buildMetadata({ title: 'Wishlist', path: '/wishlist', noindex: true });
export default function WishlistPage() { return <WishlistClient />; }
