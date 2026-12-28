const CATEGORY_IMAGE_RULES = [
  {
    match: /(juice|drink|beverage|water|soda|milk|dairy|yogurt|smoothie|tea)/i,
    src: '/images/products/beverages-juice.jpg',
  },
  {
    match: /(coffee|rice|honey|oil|flour|grain|pantry|food|grocery|tea|sugar|spice|fresh mart|staple)/i,
    src: '/images/products/coffee-honey-pantry.jpg',
  },
  {
    match: /(laptop|tablet|thinkpad|galaxy|computer|pc|macbook|monitor|screen|phone|smartphone|electronics)/i,
    src: '/images/products/laptop-tablet.jpg',
  },
  {
    match: /(charger|mouse|printer|thermal|usb|cable|power|router|scanner|keyboard|hardware|accessor)/i,
    src: '/images/products/pos-accessories.jpg',
  },
  {
    match: /(vitamin|supplement|sanitizer|gel|medicine|pharmacy|pharma|wellness|cream|syrup|capsule|tablet)/i,
    src: '/images/products/pharmacy-wellness.jpg',
  },
  {
    match: /(thermometer|first aid|medical|kit|bandage|blood pressure|oximeter|glove|mask|clinic)/i,
    src: '/images/products/medical-kit.jpg',
  },
];

export const PRODUCT_PLACEHOLDER_SVG =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 300'%3E%3Crect width='400' height='300' fill='%23f1f5f9'/%3E%3Crect x='145' y='88' width='110' height='92' rx='12' fill='%23e2e8f0' stroke='%2394a3b8' stroke-width='4'/%3E%3Ccircle cx='178' cy='120' r='10' fill='%2394a3b8'/%3E%3Cpath d='M155 168l32-32 24 22 18-16 18 26z' fill='%2364748b'/%3E%3Ctext x='200' y='218' text-anchor='middle' font-family='system-ui,sans-serif' font-size='15' font-weight='600' fill='%23475569'%3EProduct Image%3C/text%3E%3C/svg%3E";

export function normalizeImageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  return `/${trimmed}`;
}

export function resolveFallbackProductImage(product = {}) {
  const haystack = [
    product.name,
    product.category_name,
    product.business_category,
    product.sku,
    product.description,
  ]
    .filter(Boolean)
    .join(' ');

  for (const rule of CATEGORY_IMAGE_RULES) {
    if (rule.match.test(haystack)) {
      return rule.src;
    }
  }

  return '/images/products/coffee-honey-pantry.jpg';
}

export function resolveProductImage(product = {}) {
  const explicit = normalizeImageUrl(product.image_url);
  if (explicit) return explicit;
  if (Array.isArray(product.images) && product.images.length > 0) {
    const firstGallery = normalizeImageUrl(product.images[0]?.image_url || product.images[0]);
    if (firstGallery) return firstGallery;
  }
  return resolveFallbackProductImage(product);
}

export function resolveProductGallery(product = {}) {
  const seen = new Set();
  const list = [];

  const pushUnique = (rawUrl) => {
    const normalized = normalizeImageUrl(rawUrl);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    list.push(normalized);
  };

  pushUnique(product.image_url);
  if (Array.isArray(product.images)) {
    product.images.forEach((img) => pushUnique(typeof img === 'string' ? img : img?.image_url));
  }

  if (list.length === 0) {
    pushUnique(resolveFallbackProductImage(product));
  }

  return list;
}
