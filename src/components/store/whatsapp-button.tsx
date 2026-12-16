import { whatsappLink } from '@/lib/settings';

/** Floating WhatsApp contact (number comes from Business Settings). Placed bottom-right; the chat widget sits above it. */
export function WhatsAppButton({ number, brand }: { number: string; brand: string }) {
  const href = whatsappLink(number, `Hello ${brand}, I have a question.`);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label="Chat with us on WhatsApp"
      className="fixed bottom-5 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105 sm:bottom-6 sm:right-6">
      <svg viewBox="0 0 32 32" width="26" height="26" fill="currentColor" aria-hidden><path d="M16 3a13 13 0 00-11 19.8L3 29l6.4-2A13 13 0 1016 3zm0 2.4a10.6 10.6 0 11-5.4 19.7l-.4-.2-3.8 1.2 1.2-3.7-.3-.4A10.6 10.6 0 0116 5.4zm-4 5.3c-.3 0-.7.1-1 .5-.4.4-1.3 1.3-1.3 3s1.3 3.5 1.5 3.7c.2.3 2.6 4.1 6.400 5.600 3.200 1.200 3.800 1 4.500.9.700-.1 2.200-.9 2.500-1.800.3-.9.300-1.600.2-1.800-.1-.2-.3-.3-.7-.5l-2.300-1.100c-.3-.1-.5-.2-.8.200l-1 1.200c-.2.300-.4.300-.8.100-.4-.2-1.600-.6-3.100-1.900-1.100-1-1.900-2.300-2.100-2.700-.2-.4 0-.6.200-.8l.5-.6c.2-.2.200-.4.300-.6.100-.2 0-.4 0-.6l-1-2.400c-.3-.600-.5-.5-.8-.5z" /></svg>
    </a>
  );
}
