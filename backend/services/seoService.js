import { query, queryOne } from '../config/db.js';
import { getCached, setCached } from './cacheService.js';

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function truncateMeta(value, maxLen) {
  const s = String(value || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  const cut = s.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[,;:\-–—\s]+$/, '')}…`;
}

function toIsoDate(raw) {
  if (!raw) return '';
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? '' : raw.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  const isoMatch = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
}

function normalizePathname(rawPath) {
  const clean = String(rawPath || '/').split('?')[0].split('#')[0] || '/';
  if (clean.length > 1 && clean.endsWith('/')) {
    return clean.replace(/\/+$/, '') || '/';
  }
  return clean;
}

function resolveOrigin(req) {
  const configured = String(process.env.APP_URL || '').trim();
  if (configured && !configured.includes('localhost')) {
    return configured.replace(/\/$/, '');
  }
  const proto = String(req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  const host = String(req.get('x-forwarded-host') || req.get('host') || 'localhost:3000').split(',')[0].trim();
  return `${proto}://${host}`.replace(/\/$/, '');
}

function toAbsoluteUrl(origin, urlOrPath) {
  if (!urlOrPath) return `${origin}/og-share.jpg`;
  const s = String(urlOrPath).trim();
  if (s.startsWith('http://') || s.startsWith('https://')) return s;
  return `${origin}${s.startsWith('/') ? '' : '/'}${s}`;
}

const DEFAULT_FAQ_ITEMS = [
  {
    q: 'What is BizTrade Africa and who is it built for?',
    a: 'BizTrade Africa is an all-in-one multi-tenant business ERP, POS, inventory, finance, payroll, HR recruitment, and public commerce platform built for African retail shops, pharmacies, wholesalers, hardware stores, restaurants, and service enterprises.',
  },
  {
    q: 'How do multi-branch inventory and stock transfers work?',
    a: 'Each business operates separate store or warehouse branches under one unified workspace. Staff record POS sales, purchases, and inter-branch stock transfers with real-time quantity updates and low-stock alerts.',
  },
  {
    q: 'How does BizTrade Africa protect business and customer data?',
    a: 'All traffic is protected with HTTPS encryption and strict transport security headers. Every business workspace is tenant-isolated with role-based permissions, hashed passwords, Google sign-in support, and auditable activity logs.',
  },
  {
    q: 'Which languages and currencies are supported?',
    a: 'The interface switches instantaneously between English, French, and Kinyarwanda with light and dark theme support. Businesses configure default currencies such as RWF, USD, KES, or EUR alongside branch tax rates.',
  },
  {
    q: 'How do customers discover businesses and track orders?',
    a: 'Approved businesses publish verified product catalogs, promotional video showcases, and open job vacancies in the public directory. Customers can browse stores, place orders online, and follow delivery progress live via Track Order.',
  },
  {
    q: 'How can a business get onboarded and choose a subscription plan?',
    a: 'Send an inquiry through the onboarding form or register a free customer account to explore storefronts. Compare monthly and annual subscription tiers on the Pricing page with transparent employee, branch, SKU, and AI quotas.',
  },
];

function buildBreadcrumb(origin, items) {
  if (!Array.isArray(items) || !items.length) return null;
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${origin}${item.path}`,
    })),
  };
}

function buildBaseGraph(origin) {
  return [
    {
      '@type': 'Organization',
      name: 'BizTrade Africa',
      alternateName: ['BizTrade', 'BTA', 'BizFlow Africa'],
      url: origin,
      logo: `${origin}/favicon.svg`,
      description:
        'All-in-one business management platform for African retail, wholesale, and multi-branch enterprises.',
    },
    {
      '@type': 'WebSite',
      name: 'BizTrade Africa',
      alternateName: ['BizTrade', 'BTA'],
      url: origin,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/businesses?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
  ];
}

const PRIVATE_PREFIXES = [
  '/app',
  '/customer',
  '/login',
  '/register',
  '/activate-account',
  '/forgot-password',
  '/change-temporary-password',
  '/complete-profile',
];

const STATIC_ROUTE_META = [
  {
    match: (p) => p === '/',
    title: 'BizTrade Africa — Business POS, Inventory & Commerce',
    description:
      'Manage POS sales, multi-branch inventory, orders, payroll, finance, and public storefronts in one fast BizTrade Africa workspace.',
    indexable: true,
    includeAppAndFaq: true,
    breadcrumb: [{ name: 'Home', path: '/' }],
  },
  {
    match: (p) => p === '/products',
    title: 'Client Product Marketplace | BizTrade Africa',
    description:
      'Browse verified products with full photography, transparent pricing, and live stock availability across African businesses on BizTrade Africa.',
    indexable: true,
    schemaType: 'CollectionPage',
    collectionKind: 'products',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Products', path: '/products' },
    ],
  },
  {
    match: (p) => p === '/businesses',
    title: 'Verified Business Directory | BizTrade Africa',
    description:
      'Browse verified stores, wholesale suppliers, product catalogs, and video showcases across Africa on BizTrade Africa.',
    indexable: true,
    schemaType: 'CollectionPage',
    collectionKind: 'businesses',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Businesses', path: '/businesses' },
    ],
  },
  {
    match: (p) => p === '/jobs',
    title: 'Careers & Open Job Vacancies | BizTrade Africa',
    description:
      'Explore verified career openings across growing African businesses and submit your CV and application online on BizTrade Africa.',
    indexable: true,
    schemaType: 'CollectionPage',
    collectionKind: 'jobs',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Jobs', path: '/jobs' },
    ],
  },
  {
    match: (p) => p === '/features',
    title: '17 Business ERP & POS Modules | BizTrade Africa',
    description:
      'Discover POS checkout, stock transfers, supplier purchases, payroll, finance, CRM, and analytics built for African businesses.',
    indexable: true,
    includeAppAndFaq: true,
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Features', path: '/features' },
    ],
  },
  {
    match: (p) => p === '/pricing',
    title: 'Plans & Transparent Pricing | BizTrade Africa',
    description:
      'Compare monthly and annual BizTrade Africa plans built for solo shops, growing teams, and multi-branch enterprises.',
    indexable: true,
    includeAppAndFaq: true,
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Pricing', path: '/pricing' },
    ],
  },
  {
    match: (p) => p === '/about',
    title: 'Platform, Mission & About | BizTrade Africa',
    description:
      'Learn how BizTrade Africa empowers African enterprises with multi-branch operations, customer discovery, and reliable commerce.',
    indexable: true,
    schemaType: 'AboutPage',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
    ],
  },
  {
    match: (p) => p === '/contact',
    title: 'Contact & Onboarding Support | BizTrade Africa',
    description:
      'Request business onboarding, enterprise support, or partnership guidance from the BizTrade Africa team.',
    indexable: true,
    schemaType: 'ContactPage',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Contact', path: '/contact' },
    ],
  },
  {
    match: (p) => p === '/track-order',
    title: 'Track Customer Order Status | BizTrade Africa',
    description:
      'Look up real-time order confirmation, fulfillment progress, and delivery timeline updates on BizTrade Africa.',
    indexable: true,
    schemaType: 'WebPage',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Track Order', path: '/track-order' },
    ],
  },
  {
    match: (p) => p === '/terms',
    title: 'Terms of Service | BizTrade Africa',
    description:
      'Review the terms governing businesses, customers, and platform usage on BizTrade Africa.',
    indexable: true,
    schemaType: 'WebPage',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Terms of Service', path: '/terms' },
    ],
  },
  {
    match: (p) => p === '/privacy',
    title: 'Privacy Policy | BizTrade Africa',
    description:
      'Learn how BizTrade Africa protects personal data, business records, and customer transaction privacy.',
    indexable: true,
    schemaType: 'WebPage',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Privacy Policy', path: '/privacy' },
    ],
  },
];

async function buildCollectionItemList(kind, origin) {
  try {
    if (kind === 'products') {
      const rows = await query(
        `SELECT p.name, p.sku, p.selling_price, p.image_url, b.currency_code, b.slug AS business_slug
         FROM products p
         JOIN businesses b ON b.id = p.business_id
         WHERE p.status = 'active' AND b.status = 'active' AND b.is_public_listed = 1 AND b.deleted_at IS NULL
         ORDER BY p.id DESC LIMIT 12`
      );
      if (!rows.length) return null;
      return {
        '@type': 'ItemList',
        numberOfItems: rows.length,
        itemListElement: rows.map((p, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          item: {
            '@type': 'Product',
            name: p.name,
            sku: p.sku || undefined,
            image: p.image_url ? toAbsoluteUrl(origin, p.image_url) : undefined,
            url: `${origin}/businesses/${encodeURIComponent(p.business_slug)}`,
            offers: {
              '@type': 'Offer',
              priceCurrency: p.currency_code || 'RWF',
              price: String(p.selling_price || 0),
              availability: 'https://schema.org/InStock',
            },
          },
        })),
      };
    }

    if (kind === 'businesses') {
      const rows = await query(
        `SELECT name, slug, category, logo_url, district, country
         FROM businesses
         WHERE status = 'active' AND is_public_listed = 1 AND deleted_at IS NULL
         ORDER BY id DESC LIMIT 12`
      );
      if (!rows.length) return null;
      return {
        '@type': 'ItemList',
        numberOfItems: rows.length,
        itemListElement: rows.map((b, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          item: {
            '@type': 'LocalBusiness',
            name: b.name,
            url: `${origin}/businesses/${encodeURIComponent(b.slug)}`,
            image: b.logo_url ? toAbsoluteUrl(origin, b.logo_url) : `${origin}/og-share.jpg`,
            address: {
              '@type': 'PostalAddress',
              addressLocality: b.district || undefined,
              addressCountry: b.country || 'RW',
            },
          },
        })),
      };
    }

    if (kind === 'jobs') {
      const rows = await query(
        `SELECT v.id, v.title, v.location, b.name AS business_name, b.country AS business_country
         FROM job_vacancies v
         JOIN businesses b ON b.id = v.business_id
         WHERE v.status = 'published' AND b.status = 'active' AND b.is_public_listed = 1 AND b.deleted_at IS NULL
         ORDER BY v.id DESC LIMIT 12`
      );
      if (!rows.length) return null;
      return {
        '@type': 'ItemList',
        numberOfItems: rows.length,
        itemListElement: rows.map((j, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: `${origin}/jobs/${j.id}`,
          name: `${j.title} — ${j.business_name}`,
        })),
      };
    }
  } catch {
    return null;
  }
  return null;
}

async function resolveRouteSeo(req, origin) {
  const pathname = normalizePathname(req.path || '/');
  const canonical = `${origin}${pathname}`;
  const defaultImage = `${origin}/og-share.jpg`;

  const bizMatch = pathname.match(/^\/businesses\/([^/]+)$/);
  if (bizMatch) {
    const slug = decodeURIComponent(bizMatch[1]);
    const cacheKey = `seo:meta:biz:${slug}:${origin}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
      const b = await queryOne(
        `SELECT name, category, description, logo_url, country, district, physical_address, phone, email
         FROM businesses
         WHERE slug = ? AND status = 'active' AND is_public_listed = 1 AND deleted_at IS NULL`,
        [slug]
      );
      if (b) {
        const isDefaultImg = !b.logo_url;
        const image = b.logo_url ? toAbsoluteUrl(origin, b.logo_url) : defaultImage;
        const breadcrumb = buildBreadcrumb(origin, [
          { name: 'Home', path: '/' },
          { name: 'Businesses', path: '/businesses' },
          { name: b.name, path: `/businesses/${encodeURIComponent(slug)}` },
        ]);
        const meta = {
          title: truncateMeta(`${b.name} — ${b.category} | BizTrade Africa`, 60),
          description: truncateMeta(
            b.description ||
              `Shop products, explore branches, and contact ${b.name} in ${b.district || ''}, ${b.country || 'Africa'} on BizTrade Africa.`,
            160
          ),
          canonical,
          image,
          imageAlt: `${b.name} storefront on BizTrade Africa`,
          isDefaultImage: isDefaultImg,
          indexable: true,
          jsonLd: {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'LocalBusiness',
                name: b.name,
                description: b.description || `${b.name} on BizTrade Africa`,
                url: canonical,
                image,
                logo: image,
                telephone: b.phone || undefined,
                email: b.email || undefined,
                address: {
                  '@type': 'PostalAddress',
                  streetAddress: b.physical_address || undefined,
                  addressLocality: b.district || undefined,
                  addressCountry: b.country || 'RW',
                },
              },
              ...(breadcrumb ? [breadcrumb] : []),
            ],
          },
        };
        setCached(cacheKey, meta, 60_000);
        return meta;
      }
    } catch {
      // fallback below
    }
  }

  const jobMatch = pathname.match(/^\/jobs\/([^/]+)$/);
  if (jobMatch) {
    const param = decodeURIComponent(jobMatch[1]);
    const numericId = Number(param);
    const cacheKey = `seo:meta:job:${param}:${origin}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    try {
      const j = await queryOne(
        `SELECT v.id, v.title, v.summary, v.description, v.location, v.employment_type, v.work_mode,
                v.published_at, v.created_at, v.application_deadline,
                b.name AS business_name, b.slug AS business_slug, b.logo_url AS business_logo, b.country AS business_country
         FROM job_vacancies v
         JOIN businesses b ON b.id = v.business_id
         WHERE ${!Number.isNaN(numericId) && numericId > 0 ? 'v.id = ?' : 'v.slug = ?'}
           AND v.status = 'published' AND b.status = 'active' AND b.is_public_listed = 1 AND b.deleted_at IS NULL`,
        [!Number.isNaN(numericId) && numericId > 0 ? numericId : param]
      );
      if (j) {
        const empMap = {
          full_time: 'FULL_TIME',
          part_time: 'PART_TIME',
          contract: 'CONTRACTOR',
          internship: 'INTERN',
          temporary: 'TEMPORARY',
        };
        const isDefaultImg = !j.business_logo;
        const image = j.business_logo ? toAbsoluteUrl(origin, j.business_logo) : defaultImage;
        const datePosted = toIsoDate(j.published_at || j.created_at) || new Date().toISOString().slice(0, 10);
        const validThrough = toIsoDate(j.application_deadline) || undefined;
        const breadcrumb = buildBreadcrumb(origin, [
          { name: 'Home', path: '/' },
          { name: 'Jobs', path: '/jobs' },
          { name: j.title, path: `/jobs/${j.id}` },
        ]);
        const meta = {
          title: truncateMeta(`${j.title} — ${j.business_name} | BizTrade Africa`, 60),
          description: truncateMeta(
            j.summary ||
              `Apply for ${j.title} at ${j.business_name} in ${j.location || 'Africa'}. Submit your CV and application on BizTrade Africa.`,
            160
          ),
          canonical,
          image,
          imageAlt: `${j.title} at ${j.business_name}`,
          isDefaultImage: isDefaultImg,
          indexable: true,
          jsonLd: {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'JobPosting',
                title: j.title,
                description: j.summary || j.description || j.title,
                datePosted,
                validThrough,
                directApply: true,
                employmentType: empMap[j.employment_type] || 'FULL_TIME',
                ...(j.work_mode === 'remote' ? { jobLocationType: 'TELECOMMUTE' } : {}),
                hiringOrganization: {
                  '@type': 'Organization',
                  name: j.business_name,
                  sameAs: `${origin}/businesses/${encodeURIComponent(j.business_slug)}`,
                  logo: image,
                },
                jobLocation: {
                  '@type': 'Place',
                  address: {
                    '@type': 'PostalAddress',
                    addressLocality: j.location || undefined,
                    addressCountry: j.business_country || 'RW',
                  },
                },
              },
              ...(breadcrumb ? [breadcrumb] : []),
            ],
          },
        };
        setCached(cacheKey, meta, 60_000);
        return meta;
      }
    } catch {
      // fallback below
    }
  }

  const staticMatch = STATIC_ROUTE_META.find((r) => r.match(pathname));
  if (staticMatch) {
    const cacheKey = `seo:meta:static:${pathname}:${origin}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    const graph = buildBaseGraph(origin);
    if (staticMatch.includeAppAndFaq) {
      graph.push({
        '@type': 'SoftwareApplication',
        name: 'BizTrade Africa',
        alternateName: 'BizTrade',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        url: canonical,
        image: defaultImage,
        keywords:
          'BizTrade, POS, Point of Sale, Inventory Management, Multi-Branch ERP, Payroll, Accounting, Storefront, Wholesale Marketplace, Job Vacancies',
        description: staticMatch.description,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'RWF',
        },
      });
      graph.push({
        '@type': 'FAQPage',
        mainEntity: DEFAULT_FAQ_ITEMS.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      });
    } else if (staticMatch.schemaType) {
      const pageNode = {
        '@type': staticMatch.schemaType,
        name: staticMatch.title,
        description: staticMatch.description,
        url: canonical,
        isPartOf: { '@type': 'WebSite', url: origin },
      };
      if (staticMatch.collectionKind) {
        const itemList = await buildCollectionItemList(staticMatch.collectionKind, origin);
        if (itemList) pageNode.mainEntity = itemList;
      }
      graph.push(pageNode);
    }

    const breadcrumb = buildBreadcrumb(origin, staticMatch.breadcrumb);
    if (breadcrumb) graph.push(breadcrumb);

    const meta = {
      title: staticMatch.title,
      description: staticMatch.description,
      canonical,
      image: defaultImage,
      imageAlt: 'BizTrade Africa commerce and multi-branch business management platform',
      isDefaultImage: true,
      indexable: true,
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': graph,
      },
    };
    setCached(cacheKey, meta, 60_000);
    return meta;
  }

  const isPrivate =
    PRIVATE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)) ||
    /^\/jobs\/[^/]+\/apply$/.test(pathname);
  return {
    title: isPrivate ? 'Workspace | BizTrade Africa' : 'BizTrade Africa — Business POS, Inventory & Commerce',
    description:
      'Manage POS sales, multi-branch inventory, orders, payroll, finance, and public storefronts in one fast BizTrade Africa workspace.',
    canonical,
    image: defaultImage,
    imageAlt: 'BizTrade Africa commerce and multi-branch business management platform',
    isDefaultImage: true,
    indexable: !isPrivate,
    jsonLd: null,
  };
}

export async function injectServerSideSeo(req, rawHtml) {
  try {
    const origin = resolveOrigin(req);
    const meta = await resolveRouteSeo(req, origin);
    const safeTitle = escapeHtml(meta.title);
    const safeDesc = escapeHtml(meta.description);
    const safeCanon = escapeHtml(meta.canonical);
    const safeImg = escapeHtml(meta.image);
    const safeImgAlt = escapeHtml(meta.imageAlt || meta.title);
    const robots = meta.indexable
      ? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
      : 'noindex, nofollow';

    let html = rawHtml
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
      .replace(/<meta\s+name="description"[^>]*>/i, `<meta name="description" content="${safeDesc}" />`)
      .replace(/<meta\s+name="robots"[^>]*>/i, `<meta name="robots" content="${robots}" />`)
      .replace(/<meta\s+property="og:title"[^>]*>/i, `<meta property="og:title" content="${safeTitle}" />`)
      .replace(/<meta\s+property="og:description"[^>]*>/i, `<meta property="og:description" content="${safeDesc}" />`)
      .replace(/<meta\s+property="og:image"[^>]*>/i, `<meta property="og:image" content="${safeImg}" />`)
      .replace(/<meta\s+property="og:image:alt"[^>]*>/i, `<meta property="og:image:alt" content="${safeImgAlt}" />`)
      .replace(/<meta\s+name="twitter:title"[^>]*>/i, `<meta name="twitter:title" content="${safeTitle}" />`)
      .replace(/<meta\s+name="twitter:description"[^>]*>/i, `<meta name="twitter:description" content="${safeDesc}" />`)
      .replace(/<meta\s+name="twitter:image"[^>]*>/i, `<meta name="twitter:image" content="${safeImg}" />`)
      .replace(/<meta\s+name="twitter:image:alt"[^>]*>/i, `<meta name="twitter:image:alt" content="${safeImgAlt}" />`);

    if (!meta.isDefaultImage) {
      html = html
        .replace(/<meta\s+property="og:image:width"[^>]*>\s*/gi, '')
        .replace(/<meta\s+property="og:image:height"[^>]*>\s*/gi, '')
        .replace(/<meta\s+property="og:image:type"[^>]*>\s*/gi, '');
    }

    if (/<link\s+rel="canonical"[^>]*>/i.test(html)) {
      html = html.replace(/<link\s+rel="canonical"[^>]*>/i, `<link rel="canonical" href="${safeCanon}" />`);
    } else {
      html = html.replace('</head>', `    <link rel="canonical" href="${safeCanon}" />\n  </head>`);
    }

    if (/<meta\s+property="og:url"[^>]*>/i.test(html)) {
      html = html.replace(/<meta\s+property="og:url"[^>]*>/i, `<meta property="og:url" content="${safeCanon}" />`);
    } else {
      html = html.replace('</head>', `    <meta property="og:url" content="${safeCanon}" />\n  </head>`);
    }

    if (meta.jsonLd) {
      const jsonStr = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');
      html = html.replace(
        /<script\s+id="bta-seo-jsonld"\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
        `<script id="bta-seo-jsonld" type="application/ld+json">${jsonStr}</script>`
      );
    }

    return html;
  } catch {
    return rawHtml;
  }
}
