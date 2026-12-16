import { buildMetadata } from '@/lib/seo';
import { TrackForm } from './track-form';

export const generateMetadata = () => buildMetadata({ title: 'Track your order', path: '/track', noindex: true });
export default function TrackPage() {
  return (
    <div className="container-page max-w-3xl py-10 sm:py-14">
      <h1 className="font-display text-4xl sm:text-5xl">Track your order</h1>
      <p className="mt-3 max-w-lg text-sm text-stone-600">Enter your order number and the email address you used at checkout. Signed-in customers can also see all orders in their account.</p>
      <TrackForm />
    </div>
  );
}
