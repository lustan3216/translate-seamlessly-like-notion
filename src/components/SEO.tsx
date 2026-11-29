import { Helmet } from 'react-helmet-async';
import { useLanguage } from '@/contexts/LanguageContext';
import HreflangLinks from './HreflangLinks';
import { useLocation } from 'react-router-dom';
import { SITE_URL, SITE_ROUTES, canonicalUrl as getCanonicalUrl, localeForCode, localesForPath, normalizedPath } from '@/lib/site-config.mjs';
import { getLegalCopy } from '@/data/legal-copy';
import { marketingCopy } from './marketing/MarketingShell';
import JsonLd, { PageFaqJsonLd, createBreadcrumbSchema } from './JsonLd';

type SeoCopy = { title: string; description: string };
const seoPacks = import.meta.glob<Record<string, SeoCopy>>('../translations/marketing/seo/*.json', { eager: true, import: 'default' });
const sectionLabels: Record<string, string> = {
  '/features': 'nav.features',
  '/use-cases': 'nav.useCases',
  '/blog': 'nav.blog',
};

interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string;
  image?: string;
  url?: string;
  type?: 'website' | 'article';
  noIndex?: boolean;
  publishedTime?: string;
  modifiedTime?: string;
}

const SEO = ({
  title,
  description,
  keywords,
  image,
  url,
  type = 'website',
  noIndex = false,
  publishedTime,
  modifiedTime
}: SEOProps) => {
  const { currentLanguage, t } = useLanguage();
  const { pathname } = useLocation();
  const { code, tag, ogLocale } = localeForCode(currentLanguage.code);
  const pagePath = normalizedPath(url || pathname);
  const isPublicPage = !noIndex && SITE_ROUTES.includes(pagePath);
  const seoCopy = isPublicPage ? seoPacks[`../translations/marketing/seo/${code}.json`]?.[pagePath] : undefined;

  const siteTitle = 'AnyTranslator';
  const defaultDescription = t('landing.textBody');

  const pageTitle = seoCopy?.title ?? (title ? `${title} | ${siteTitle}` : `${siteTitle} - Smart Translation App`);
  const pageDescription = seoCopy?.description ?? description ?? defaultDescription;
  const canonicalUrl = getCanonicalUrl(pagePath, code);
  const imageUrl = (image || `${SITE_URL}/app-preview/social-v2/${currentLanguage.code}.jpg`)
    .replace(/^https:\/\/(?:www\.)?anytranslator\.app/, SITE_URL);
  const needsBreadcrumbs = isPublicPage && !['/', '/terms-of-service', '/privacy-policy'].includes(pagePath);
  const section = pagePath.slice(0, pagePath.lastIndexOf('/'));
  const breadcrumbItems = needsBreadcrumbs ? [
    { name: getLegalCopy(code).home, url: getCanonicalUrl('/', code) },
    ...(sectionLabels[section] ? [{ name: marketingCopy[code][sectionLabels[section]], url: getCanonicalUrl(section, code) }] : []),
    { name: title || pageTitle, url: canonicalUrl },
  ] : [];

  return (
    <>
      <Helmet>
        {/* Basic Meta Tags */}
        <title>{pageTitle}</title>
        <meta name="description" content={pageDescription} />
        {keywords && <meta name="keywords" content={keywords} />}
        <meta name="author" content="Shiny Technology Co., Ltd." />
        <meta name="robots" content={noIndex ? 'noindex,nofollow' : 'index,follow'} />

        {/* Language and Locale */}
        <html lang={tag} />
        <meta name="language" content={currentLanguage.code} />

        {/* Canonical URL */}
        <link rel="canonical" href={canonicalUrl} />

        {/* Open Graph Tags */}
        <meta property="og:type" content={type} />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={pageDescription} />
        <meta property="og:image" content={imageUrl} />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:site_name" content={siteTitle} />
        <meta property="og:locale" content={ogLocale} />
        {isPublicPage && localesForPath(pagePath).filter((locale) => locale.code !== code).map((locale) => (
          <meta key={locale.code} property="og:locale:alternate" content={locale.ogLocale} />
        ))}

        {/* Twitter Card Tags */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={pageTitle} />
        <meta name="twitter:description" content={pageDescription} />
        <meta name="twitter:image" content={imageUrl} />
        <meta name="twitter:site" content="@anytranslator" />
        <meta name="twitter:creator" content="@anytranslator" />

        {/* Article Meta (for blog posts/articles) */}
        {type === 'article' && publishedTime && (
          <meta property="article:published_time" content={publishedTime} />
        )}
        {type === 'article' && modifiedTime && (
          <meta property="article:modified_time" content={modifiedTime} />
        )}

        {/* App Meta Tags */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content={siteTitle} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="application-name" content={siteTitle} />

        {/* iOS App Store Link */}
        <meta property="al:ios:app_store_id" content="6738693321" />
        <meta property="al:ios:app_name" content="AnyTranslator" />
        <meta property="al:ios:url" content="translator://text" />

        {/* Performance optimizations */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />

        {/* DNS Prefetch */}
        <link rel="dns-prefetch" href="https://apps.apple.com" />


        {/* Viewport meta tag for mobile optimization */}
        <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />

        {/* Theme color for mobile browsers */}
        <meta name="theme-color" content="#3B82F6" />
        <meta name="msapplication-TileColor" content="#3B82F6" />
      </Helmet>

      {/* Hreflang Links */}
      {!noIndex && <HreflangLinks path={pagePath} />}
      {isPublicPage && <PageFaqJsonLd path={pagePath} />}
      {/* The legal pages already supply their localized breadcrumbs. */}
      {needsBreadcrumbs && <JsonLd data={createBreadcrumbSchema(breadcrumbItems)} />}
    </>
  );
};

export default SEO;
