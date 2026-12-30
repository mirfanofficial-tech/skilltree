/** Page titles, descriptions and share tags, kept up to date as visitors move around the site. */

export const SITE_NAME = 'SkillsTree';
export const SITE_URL = 'https://skillstree.online';
const DEFAULT_DESCRIPTION =
  'SkillsTree offers practical online courses in career-ready packages, a shop, and a simple single-level referral programme.';
const DEFAULT_IMAGE = `${SITE_URL}/images/hero-girl-laptop-money.jpg`;

export interface SeoData {
  title: string;
  description?: string;
  /** Address of the page, such as /courses/react. Defaults to the current one. */
  path?: string;
  image?: string;
  type?: 'website' | 'article' | 'product';
  /** Keep the page out of search results. */
  noindex?: boolean;
  /** Structured data for search engines. */
  jsonLd?: Record<string, unknown>;
}

/** Public pages with fixed text, by address. */
const PAGES: Record<string, { title: string; description: string }> = {
  '/': { title: `${SITE_NAME} | Learn skills that pay`, description: DEFAULT_DESCRIPTION },
  '/courses': { title: `Online courses | ${SITE_NAME}`, description: 'Browse practical, project-based online courses you can finish at your own pace.' },
  '/packages': { title: `Course packages | ${SITE_NAME}`, description: 'Career-ready bundles of courses at one price, with lifetime access.' },
  '/shop': { title: `Shop | ${SITE_NAME}`, description: 'Browse our products with delivery to your door and easy order tracking.' },
  '/about': { title: `About us | ${SITE_NAME}`, description: 'Who we are, how our learning packages work and why learners choose SkillsTree.' },
  '/blogs': { title: `Blog | ${SITE_NAME}`, description: 'Articles and learning tips from the SkillsTree team.' },
  '/reviews': { title: `Student reviews | ${SITE_NAME}`, description: 'What learners say about their SkillsTree courses and packages.' },
  '/contact': { title: `Contact us | ${SITE_NAME}`, description: 'Questions about a course, package or order? Send us a message.' },
  '/terms': { title: `Terms of use | ${SITE_NAME}`, description: 'Plain-language terms for using SkillsTree, buying a package and joining the affiliate programme.' },
  '/privacy': { title: `Privacy policy | ${SITE_NAME}`, description: 'What information SkillsTree collects, why we use it and the choices you have.' },
  '/refund-policy': { title: `Refund policy | ${SITE_NAME}`, description: 'When and how to request a refund for a SkillsTree package purchase.' },
  '/return-policy': { title: `Shop return policy | ${SITE_NAME}`, description: 'How returns and exchanges work for products bought from the SkillsTree shop.' },
};

/** Addresses that belong to a signed-in person or a single order, so search engines should skip them. */
const PRIVATE = ['/admin', '/dashboard', '/affiliate', '/checkout', '/cart', '/orders', '/track-order', '/payment', '/print', '/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/forbidden', '/community'];

/** The tags for a page that has no data of its own, or null when the page sets its own. */
export function defaultSeo(pathname: string): SeoData | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const page = PAGES[path];
  if (page) return { ...page, path };
  if (PRIVATE.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
    return { title: SITE_NAME, description: DEFAULT_DESCRIPTION, path, noindex: true };
  }
  // These set their own details once the course, package or product has loaded.
  if (/^\/(courses|packages|shop)\/[^/]+$/.test(path) && !path.endsWith('/order')) return null;
  if (/^\/shop\/[^/]+\/order$/.test(path)) return { title: SITE_NAME, description: DEFAULT_DESCRIPTION, path, noindex: true };
  // Anything else is a page that does not exist.
  return { title: `Page not found | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, path, noindex: true };
}

function tag(selector: string, create: () => HTMLElement): HTMLElement {
  let element = document.head.querySelector<HTMLElement>(selector);
  if (!element) {
    element = create();
    document.head.appendChild(element);
  }
  return element;
}

function meta(attribute: 'name' | 'property', key: string, content: string) {
  const element = tag(`meta[${attribute}="${key}"]`, () => {
    const created = document.createElement('meta');
    created.setAttribute(attribute, key);
    return created;
  });
  element.setAttribute('content', content);
}

export function applySeo(data: SeoData) {
  const path = data.path ?? window.location.pathname;
  const url = `${SITE_URL}${path === '/' ? '/' : path}`;
  const description = data.description || DEFAULT_DESCRIPTION;
  const image = data.image || DEFAULT_IMAGE;

  document.title = data.title;
  meta('name', 'description', description);
  meta('name', 'robots', data.noindex ? 'noindex, nofollow' : 'index, follow');
  tag('link[rel="canonical"]', () => {
    const link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    return link;
  }).setAttribute('href', url);

  meta('property', 'og:site_name', SITE_NAME);
  meta('property', 'og:type', data.type ?? 'website');
  meta('property', 'og:title', data.title);
  meta('property', 'og:description', description);
  meta('property', 'og:url', url);
  meta('property', 'og:image', image);
  meta('name', 'twitter:card', 'summary_large_image');
  meta('name', 'twitter:title', data.title);
  meta('name', 'twitter:description', description);
  meta('name', 'twitter:image', image);

  const existing = document.head.querySelector('script[data-seo="json-ld"]');
  if (data.jsonLd) {
    const script = existing ?? Object.assign(document.createElement('script'), { type: 'application/ld+json' });
    script.setAttribute('data-seo', 'json-ld');
    script.textContent = JSON.stringify(data.jsonLd);
    if (!existing) document.head.appendChild(script);
  } else {
    existing?.remove();
  }
}
