import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applySeo, defaultSeo, type SeoData } from '@/utils/seo';

/** Sets the page title, description and share tags. Render it on a page that has its own details. */
export function Seo(props: SeoData) {
  const { title, description, path, image, type, noindex, jsonLd } = props;
  const ld = jsonLd ? JSON.stringify(jsonLd) : '';
  useEffect(() => {
    applySeo({ title, description, path, image, type, noindex, jsonLd: ld ? (JSON.parse(ld) as Record<string, unknown>) : undefined });
  }, [title, description, path, image, type, noindex, ld]);
  return null;
}

/** Gives every fixed page its tags and marks private ones noindex, so each page needs no setup. */
export function RouteSeo() {
  const { pathname } = useLocation();
  useEffect(() => {
    const data = defaultSeo(pathname);
    if (data) applySeo(data);
  }, [pathname]);
  return null;
}
