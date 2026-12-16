export type Sort = 'newest' | 'price_asc' | 'price_desc' | 'popular' | 'name';
export const SORT_LABELS: Record<Sort, string> = {
  newest: 'Newest', popular: 'Most popular', price_asc: 'Price: low to high', price_desc: 'Price: high to low', name: 'Name A–Z',
};
