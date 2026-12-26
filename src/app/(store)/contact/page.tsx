import { getContent, getSettings, whatsappLink } from '@/lib/settings';
import { buildMetadata } from '@/lib/seo';
import { boutiqueLocation } from '@/lib/location';

export const revalidate = 300;
type Contact = { headline?: string; intro?: string; hours?: string; map_embed_url?: string };

export const generateMetadata = async () => {
  const s = await getSettings();
  return buildMetadata({ title: 'Contact us', description: `Get in touch with ${s.general.business_name} by phone, WhatsApp or email.`, path: '/contact' });
};

export default async function ContactPage() {
  const [s, c] = await Promise.all([getSettings(), getContent<Contact>('contact')]);
  const wa = whatsappLink(s.general.whatsapp, `Hello ${s.general.business_name}, I have a question.`);
  const location = boutiqueLocation(s.address);
  const rows: [string, React.ReactNode][] = [];
  if (s.general.phone) rows.push(['Phone', <a key="p" className="underline" href={`tel:${s.general.phone.replace(/\s/g, '')}`}>{s.general.phone}</a>]);
  if (wa) rows.push(['WhatsApp', <a key="w" className="underline" href={wa} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a>]);
  if (s.general.email) rows.push(['Email', <a key="e" className="underline" href={`mailto:${s.general.email}`}>{s.general.email}</a>]);
  if (location.configured) {
    rows.push(['Visit', (
      <span key="v" className="block">
        {location.text && <span className="block">{location.text}</span>}
        {location.mapUrl && <a className="btn-outline btn-sm mt-3" href={location.mapUrl} target="_blank" rel="noopener noreferrer">View on Map</a>}
      </span>
    )]);
  }
  if (c?.hours) rows.push(['Hours', <span key="h" className="whitespace-pre-line">{c.hours}</span>]);
  const map = c?.map_embed_url && /^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed/.test(c.map_embed_url) ? c.map_embed_url : null;
  return (
    <div className="container-page max-w-5xl py-10 sm:py-16">
      <h1 className="font-display text-4xl sm:text-6xl">{c?.headline || 'Contact us'}</h1>
      {c?.intro && <p className="mt-4 max-w-xl text-stone-600">{c.intro}</p>}
      {rows.length === 0 ? <p className="mt-8 text-sm text-stone-500">Contact details will be published here soon.</p> : (
        <dl className="mt-10 grid gap-x-12 gap-y-6 border-t border-stone-200 pt-8 sm:grid-cols-2">
          {rows.map(([k, v]) => <div key={k}><dt className="eyebrow">{k}</dt><dd className="mt-1.5 text-sm">{v}</dd></div>)}
        </dl>
      )}
      {map && <iframe src={map} title="Map" loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="mt-12 h-80 w-full border-0 bg-stone-100" />}
    </div>
  );
}
