import { useEffect, useMemo, useState } from 'react';
import {
  PRODUCT_PLACEHOLDER_SVG,
  normalizeImageUrl,
  resolveFallbackProductImage,
  resolveProductGallery,
} from '../utils/productImages.js';

export default function ProductImage({
  product,
  src,
  alt,
  className = '',
  imgClassName = '',
  loading = 'lazy',
  fetchPriority,
  onClick,
  children,
}) {
  const candidates = useMemo(() => {
    const ordered = [];
    const seen = new Set();
    const push = (val) => {
      const n = normalizeImageUrl(val);
      if (n && !seen.has(n)) {
        seen.add(n);
        ordered.push(n);
      }
    };

    push(src);
    if (product) {
      resolveProductGallery(product).forEach(push);
      push(resolveFallbackProductImage(product));
    }
    ordered.push(PRODUCT_PLACEHOLDER_SVG);
    return ordered;
  }, [src, product]);

  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
  }, [candidates]);

  const activeSrc = candidates[Math.min(step, candidates.length - 1)] || PRODUCT_PLACEHOLDER_SVG;
  const resolvedAlt = alt || product?.name || 'Product image';

  return (
    <div
      onClick={onClick}
      className={`relative overflow-hidden bg-slate-100 dark:bg-slate-800 ${className}`}
    >
      <img
        src={activeSrc}
        alt={resolvedAlt}
        loading={loading}
        decoding="async"
        fetchPriority={fetchPriority}
        referrerPolicy="no-referrer"
        onError={() => {
          setStep((prev) => (prev < candidates.length - 1 ? prev + 1 : prev));
        }}
        className={`w-full h-full object-cover ${imgClassName}`}
      />
      {children}
    </div>
  );
}
