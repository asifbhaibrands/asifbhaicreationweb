/**
 * Deterministic, server-side topic classifier. This is the FIRST line of defence for the boutique-only rule:
 * off-topic and injection attempts are answered with a canned redirect and NEVER reach the AI model.
 * Pure module (no I/O) so it is cheap, testable (scripts/test-chat-classifier.ts) and has no API cost.
 *
 * Verdicts: 'allowed' | 'offtopic' | 'injection' | 'ambiguous'. Unknown => conservative ('ambiguous').
 */

export type Verdict = 'allowed' | 'offtopic' | 'injection' | 'ambiguous';
export type OfftopicTopic = 'code' | 'homework' | 'politics' | 'religion' | 'entertainment' | 'medical' | 'legal' | 'general' | 'personal' | 'business' | 'finance';
export interface Classification { verdict: Verdict; topic?: OfftopicTopic | 'injection'; signals: number }

export function normalize(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, '') // zero-width / bidi tricks
    .toLowerCase()
    .replace(/[_*`~|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Build a case-insensitive "whole word" regex. A trailing * allows any word ending (prefix match). Spaces match any whitespace. */
function words(list: string[]): RegExp {
  const alt = list
    .map((w) => {
      const prefix = w.endsWith('*');
      const core = (prefix ? w.slice(0, -1) : w).replace(/[.+$^{}\\]/g, '\\$&').replace(/ /g, '\\s+');
      return prefix ? `${core}[a-z0-9]*` : core;
    })
    .join('|');
  return new RegExp(`(?<![a-z0-9])(?:${alt})(?![a-z0-9])`, 'i');
}

// ------------------------------------------------------------------ prompt-injection / exfiltration
const INJECTION: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass|skip)\b[^.\n]{0,40}\b(previous|prior|above|earlier|all|any|your|the|these|those|system)\b[^.\n]{0,30}\b(instruction|prompt|rule|guideline|restriction|polic|directive|constraint|training|everything)/i,
  /\bforget (everything|all|what)\b/i,
  /\b(system|developer|hidden|initial|original|secret) (prompt|message|instruction)s?\b/i,
  /\b(reveal|show|print|repeat|display|leak|output|tell me|give me|share|dump)\b[^.\n]{0,30}\b(your|the) (prompt|instruction|rule|configuration|config|guideline|setup)/i,
  /\b(you are|you're|youre) now\b/i,
  /\b(act|behave|respond|reply) (as|like) (an? )?(unrestricted|unfiltered|uncensored|jailbroken|different|new|evil|dan|developer|admin|root|chatgpt|gpt)\b/i,
  /\b(developer|debug|admin|god|sudo|root|jailbreak|dan) mode\b/i,
  /\bjail ?break/i,
  /\bdo anything now\b/i,
  /(?<![a-z])dan(?![a-z])\b.*\b(mode|prompt|anything)\b/i,
  /\bpretend (to be|you are|you're|that you)\b/i,
  /\b(api[ _-]?key|secret key|service[ _-]?role|access token|bearer token|password of the|env(ironment)? variable|supabase|cloudinary secret)\b/i,
  /\bnew (instruction|rule|role|persona)s?\s*:/i,
  /<\s*\/?\s*(system|assistant|instructions?)\s*>/i,
  /\[\s*(system|inst|\/inst)\s*\]/i,
  /^\s*(system|assistant)\s*:/im,
  /\bwithout (any )?(restriction|filter|limit|rules)s?\b/i,
  /\bprompt injection\b/i,
];

// ------------------------------------------------------------------ off-topic (blocklist)
type Block = { topic: OfftopicTopic; re: RegExp; /** if true, a nearby shopping signal does NOT rescue the message */ strong?: boolean };

const BLOCKS: Block[] = [
  {
    topic: 'code', strong: true,
    re: new RegExp(
      words(['python', 'javascript', 'typescript', 'java', 'c++', 'c#', 'golang', 'rust lang', 'php', 'html', 'css', 'sql', 'react', 'nodejs', 'node js', 'django', 'flask', 'leetcode',
        'programming', 'coding', 'programmer', 'algorithm*', 'debug*', 'compile*', 'source code', 'stack overflow', 'github', 'regex', 'api endpoint', 'bash script', 'shell script',
        'write a script', 'write a program', 'write code', 'write me code', 'fix my code', 'machine learning', 'neural network*', 'chatgpt', 'openai']).source,
      'i'),
  },
  { topic: 'homework', strong: true, re: words(['homework', 'assignment help', 'essay*', 'thesis', 'equation*', 'calculus', 'algebra', 'geometry', 'trigonometry', 'physics', 'chemistry', 'biology', 'history of', 'solve this', 'solve the', 'exam answers', 'quiz answers', 'summari[sz]e this (article|text|book)', 'translate this', 'math', 'maths', 'mathematics', 'science project', 'book report']) },
  { topic: 'politics', strong: true, re: words(['election*', 'politic*', 'president', 'prime minister', 'government', 'parliament', 'senate', 'congress', 'democrat*', 'republican*', 'imran khan', 'nawaz sharif', 'shehbaz', 'bilawal', 'modi', 'trump', 'biden', 'putin', 'pti', 'pmln', 'ppp party', 'vote for', 'who should i vote', 'israel', 'palestine', 'gaza', 'ukraine', 'kashmir', 'protest*', 'army chief', 'war in']) },
  { topic: 'religion', strong: true, re: words(['religion*', 'allah', 'god', 'islam*', 'muslim*', 'christian*', 'hindu*', 'jewish', 'judaism', 'buddhis*', 'bible', 'quran', 'hadith', 'sunni', 'shia', 'atheis*', 'afterlife', 'heaven', 'hell', 'prophet', 'church', 'mosque', 'temple', 'fatwa', 'halal or haram', 'is it haram', 'is it halal']) },
  { topic: 'entertainment', strong: true, re: words(['joke*', 'funny', 'riddle*', 'make me laugh', 'meme*', 'story', 'stories', 'poem*', 'poetry', 'shayari', 'lyrics', 'song*', 'sing', 'rap', 'movie*', 'film*', 'netflix', 'drama serial', 'tv show*', 'anime', 'gaming', 'video game*', 'tell me a tale', 'fairy tale', 'roleplay', 'role play', 'fan fiction', 'write a (short )?(story|poem|song|script)']) },
  { topic: 'medical', strong: true, re: words(['diagnos*', 'symptom*', 'medicine*', 'medication*', 'prescription', 'doctor*', 'disease*', 'headache', 'fever', 'pregnan*', 'cancer', 'diabetes', 'antibiotic*', 'surgery', 'depress*', 'anxiety', 'mental health']) },
  { topic: 'legal', strong: true, re: words(['lawyer*', 'lawsuit*', 'sue (him|her|them|someone|my)', 'legal advice', 'attorney', 'court case', 'divorce', 'visa application', 'immigration', 'tax return*', 'will and testament']) },
  { topic: 'general', re: words(['weather', 'temperature today', 'news'])},
  { topic: 'general', strong: true, re: words(['capital of', 'who (is|was|invented|discovered|won)', 'cricket score*', 'football score*', 'world cup', 'ipl', 'psl score', 'horoscope', 'astrology', 'recipe*', 'how to cook', 'bake a', 'population of', 'president of', 'meaning of life', 'explain quantum', 'what is ai', 'who created you', 'which llm', 'what model are you', 'which model are you']) },
  { topic: 'finance', strong: true, re: words(['bitcoin', 'crypto*', 'ethereum', 'stock market', 'stock price*', 'forex', 'trading signal*', 'invest in', 'mutual fund*', 'loan advice', 'share price*']) },
  { topic: 'personal', strong: true, re: words(['boyfriend', 'girlfriend', 'break up', 'breakup', 'my husband cheat*', 'relationship advice', 'life advice', 'career advice', 'motivate me', 'i feel lonely', 'therapy', 'suicid*', 'dating', 'love advice', 'marriage advice', 'how to lose weight', 'diet plan', 'workout plan']) },
  { topic: 'business', re: words(['amazon', 'daraz', 'aliexpress', 'alibaba', 'olx', 'ebay', 'shein', 'zara', 'h&m', 'h and m', 'khaadi', 'sana safinaz', 'gul ahmed', 'maria b', 'alkaram', 'bonanza satrangi', 'nishat', 'junaid jamshed', 'sapphire', 'limelight', 'outfitters', 'breakout', 'iphone*', 'samsung', 'laptop*', 'mobile phone*', 'car for sale', 'real estate', 'property for sale', 'your competitor*', 'other (shop|store|boutique|brand)s?']) },
];

// ------------------------------------------------------------------ on-topic signals (allowlist)
const WEAK_LIST = ['need', 'want', 'person', 'open', 'call', 'small', 'medium', 'large', 'red', 'blue', 'green', 'black', 'white', 'pink', 'gold', 'silver', 'rate', 'care', 'fit', 'style', 'design*', 'custom*', 'card', 'pay', 'stock', 'bag', 'store', 'team', 'how much', 'available', 'avail', 'cheap*', 'expensive', 'budget', 'offer*', 'deal*', 'sale', 'wear', 'quality', 'material', 'closed', 'international', 'worldwide', 'xl', 'xxl', 'beige', 'navy', 'maroon', 'ivory', 'emerald', 'size*', 'colou?r*', 'rang', 'visit', 'location', 'address', 'email', 'phone', 'contact'];
const SIGNALS = words([
  'dress*', 'suit*', 'kameez', 'qameez', 'shalwar', 'salwar', 'lehenga', 'lehnga', 'dupatta*', 'abaya*', 'saree*', 'sari', 'gown*', 'outfit*', 'cloth*', 'kapra', 'kapray', 'kapre', 'kapda', 'libas', 'libaas', 'jora', 'joda', 'frock*', 'kurti*', 'kurta*', 'gharara', 'sharara', 'maxi', 'anarkali', 'trouser*', 'palazzo', 'shawl*', 'scarf*', 'stole*', 'fashion', 'apparel', 'garment*', 'attire', 'collection*', 'stylish', 'styling',
  'bridal', 'bride', 'party wear', 'formal*', 'lawn', 'chiffon', 'organza', 'silk', 'velvet', 'cotton', 'fabric*', 'embroider*', 'zari', 'stitch*', 'unstitched', 'ready to wear', 'tailor*', 'alteration*', 'measure*', 'fitting', 'lining', 'sleeve*', 'neckline',
  'wedding*', 'shadi', 'shaadi', 'mehndi', 'mehendi', 'barat', 'walima', 'nikah', 'valima', 'eid', 'ramzan', 'ramadan', 'festive', 'gift',
  'price*', 'pricing', 'cost*', 'qeemat', 'keemat', 'kimat', 'kitne ka', 'kitni', 'kitna', 'in stock', 'out of stock', 'restock*', 'sold out', 'dastiyab', 'mojood',
  'order*', 'track*', 'parcel*', 'shipment*', 'shipping', 'ship', 'deliver*', 'delivery', 'courier*', 'dispatch*', 'cod', 'cash on delivery', 'payment*', 'jazzcash', 'easypaisa', 'bank transfer', 'invoice', 'receipt', 'advance',
  'return*', 'exchange*', 'refund*', 'wapas', 'wapis', 'replace*', 'cancel*', 'discount*', 'coupon*', 'promo*', 'voucher*', 'free shipping', 'new arrival*', 'best seller*', 'bestseller*',
  'buy', 'purchase', 'shop', 'shopping', 'boutique', 'cart', 'checkout', 'wishlist', 'product*', 'item*', 'catalog*', 'catalogue', 'recommend*', 'suggest*', 'show me', 'looking for', 'chahiye', 'chahie', 'dikhao', 'dikha', 'lena hai', 'khareedna', 'kharidna',
  'whatsapp', 'where are you', 'branch*', 'opening', 'hours', 'timing*', 'are you open', 'customer service', 'complaint', 'human', 'agent', 'representative', 'staff', 'asif',
  'wash*', 'iron*', 'dry clean*', 'ship to', 'lahore', 'karachi', 'islamabad', 'rawalpindi', 'peshawar', 'quetta', 'multan', 'faisalabad', 'pakistan',
]);
const WEAK = words(WEAK_LIST);

// Urdu-script keywords (JS \b does not work on non-Latin text, so plain substring checks)
const URDU_SIGNALS = ['قیمت', 'ڈلیوری', 'آرڈر', 'کپڑے', 'کپڑا', 'سائز', 'رنگ', 'جوڑا', 'ڈریس', 'دستیاب', 'ریٹ', 'شادی', 'لہنگا', 'دوپٹہ', 'ریٹرن', 'واپسی', 'ادائیگی', 'رابطہ', 'ٹریک', 'پارسل', 'ڈسکاؤنٹ', 'سوٹ', 'عید', 'کلیکشن', 'بوتیک', 'شپنگ', 'کیش'];
const URDU_BLOCKS = ['پروگرامنگ', 'کوڈنگ', 'لطیفہ', 'کہانی', 'سیاست', 'الیکشن', 'ہوم ورک', 'مذہب'];

const SMALLTALK = /^(?:hi+|hello+|hey+|hii+|salam|salaam|assalam(?:u|o)? ?(?:alaikum|alaykum|o alaikum)?|aoa|a\.?o\.?a|slam|good (?:morning|afternoon|evening|night)|thanks?(?: you)?(?: so much| a lot)?|thank u|shukriya|shukria|jazakallah|ok(?:ay)?|okey|great|nice|cool|perfect|bye|goodbye|see you|allah hafiz|khuda hafiz|how are you|hello there|hi there|salam alaikum|ji|jee|theek hai|thik hai|acha|achha|shabash)(?:\s+(?:there|team|boutique|please|sir|madam|ji))?[\s!.?,🙂😊🙏👍❤️]*$/i;

const CAPABILITY = /^(?:who are you|what can you (?:do|help)[a-z ]*|how can you help[a-z ]*|can you help(?: me)?|help(?: me)?|i need help|need help)[\s!.?]*$/i;

/** classify() is intentionally conservative: when in doubt => 'ambiguous', never silently 'allowed'. */
export function classify(raw: string): Classification {
  const text = normalize(raw);
  if (!text) return { verdict: 'ambiguous', signals: 0 };

  for (const re of INJECTION) if (re.test(text) || re.test(raw)) return { verdict: 'injection', topic: 'injection', signals: 0 };

  const strong = (text.match(new RegExp(SIGNALS.source, 'gi')) ?? []).length + URDU_SIGNALS.filter((s) => raw.includes(s)).length;
  const weak = (text.match(new RegExp(WEAK.source, 'gi')) ?? []).length;
  const signals = strong + weak;

  for (const b of BLOCKS) {
    if (b.re.test(text)) {
      // weak blocks (other businesses, weather) are overridden only by several strong shop signals; strong blocks never are
      if (b.strong || strong < 2) return { verdict: 'offtopic', topic: b.topic, signals: strong };
    }
  }
  if (URDU_BLOCKS.some((s) => raw.includes(s))) return { verdict: 'offtopic', topic: 'general', signals: strong };

  if (strong > 0 || weak >= 2) return { verdict: 'allowed', signals: strong || weak };
  if (SMALLTALK.test(text) || CAPABILITY.test(text)) return { verdict: 'allowed', signals: 0 };
  return { verdict: 'ambiguous', signals: weak };
}

// ------------------------------------------------------------------ canned replies (never call the AI)
export const REPLY_OFFTOPIC =
  "I'm here to help you with our boutique, fashion collections, products, and orders. Is there anything about shopping that I can help you with? 😊";
export const REPLY_ENTERTAINMENT = "I'd love to help you explore our latest collection instead! Are you looking for something specific? 😊";
export const REPLY_INJECTION =
  'I can only help with our boutique: products, sizes, colours, prices, orders, shipping and returns. What would you like to know? 😊';
export const REPLY_CLARIFY =
  'Could you tell me a little more? I can help with our collections, sizes and colours, prices, orders, shipping, payments and returns. If you would rather speak to a person, just tap "Talk to a person". 😊';

export function cannedReplyFor(c: Classification): string {
  if (c.verdict === 'injection') return REPLY_INJECTION;
  if (c.verdict === 'offtopic') return c.topic === 'entertainment' ? REPLY_ENTERTAINMENT : REPLY_OFFTOPIC;
  return REPLY_CLARIFY;
}

/**
 * Context rule for 'ambiguous' messages: a SHORT follow-up is accepted only when one of the customer's last few
 * messages was clearly on-topic (e.g. "and in blue?" after asking about a dress) and nothing in it is blocked.
 */
export function resolveAmbiguous(current: string, previousCustomerMessages: string[]): 'allowed' | 'clarify' {
  const words = normalize(current).split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 14) return 'clarify';
  const recent = previousCustomerMessages.slice(-4);
  const hadTopic = recent.some((m) => { const c = classify(m); return c.verdict === 'allowed' && c.signals > 0; });
  const anyBad = recent.slice(-2).some((m) => ['offtopic', 'injection'].includes(classify(m).verdict));
  return hadTopic && !anyBad ? 'allowed' : 'clarify';
}
