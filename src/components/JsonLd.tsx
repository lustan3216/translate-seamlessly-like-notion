import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';
import { faqTopics } from '@/data/faq-topics';
import { featureGuideOptions } from '@/data/feature-guides';
import { currentMainFeatures } from '@/data/main-current.mjs';
import { SITE_URL, canonicalUrl, localeForCode } from '@/lib/site-config.mjs';
import { marketingCopy } from './marketing/MarketingShell';

type Schema = Record<string, unknown> & { '@type': string; inLanguage?: string; url?: string; featureList?: string[] };

const languageTaggedTypes = ['WebSite', 'MobileApplication', 'FAQPage', 'Article'];
const fullFaqPaths = new Set(['/', '/features', '/pricing', '/download', '/support']);

export const JsonLd = ({ data }: { data: Schema }) => {
  const { currentLanguage } = useLanguage();
  const { pathname } = useLocation();
  const { code, tag } = localeForCode(currentLanguage.code);
  const schema: Schema = languageTaggedTypes.includes(data['@type']) ? { ...data, inLanguage: tag } : data;
  if (schema['@type'] === 'MobileApplication') {
    schema.url = canonicalUrl('/', code);
    schema.featureList = currentMainFeatures.map(({ id }) => marketingCopy[code][`feature.${id}`]);
  }
  if (schema['@type'] === 'Article') schema.mainEntityOfPage = canonicalUrl(pathname, code);

  return (
    <Helmet>
      <script type="application/ld+json">{JSON.stringify(schema).replace(/</g, '\\u003c')}</script>
    </Helmet>
  );
};

export const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'Shiny Technology Co., Ltd.',
  url: `${SITE_URL}/`,
  logo: `${SITE_URL}/app-preview/logo.png`,
};

export const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'AnyTranslator',
  url: `${SITE_URL}/`,
};

export const mobileAppSchema = {
  '@context': 'https://schema.org',
  '@type': 'MobileApplication',
  name: 'AnyTranslator',
  url: `${SITE_URL}/`,
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'iOS, iPadOS',
  downloadUrl: 'https://apps.apple.com/app/id6738693321',
  image: `${SITE_URL}/app-preview/logo.png`,
};

export const PageFaqJsonLd = ({ path }: { path: string }) => {
  const { currentLanguage, t } = useLanguage();
  const feature = path.match(/^\/features\/([^/]+)$/)?.[1];
  const topics = fullFaqPaths.has(path) ? faqTopics : feature && featureGuideOptions[feature]?.faq;
  if (!topics?.length) return null;

  const copy = marketingCopy[currentLanguage.code];
  const faqText = (topic: string, part: 'Q' | 'A') => copy[`faq.${topic}${part}`] ?? t(`landing.faq${topic}${part}`);
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    url: canonicalUrl(path, currentLanguage.code),
    mainEntity: topics.map((topic) => ({
      '@type': 'Question',
      name: faqText(topic, 'Q'),
      acceptedAnswer: { '@type': 'Answer', text: topic === 'Platforms' ? copy['download.macNote'] : faqText(topic, 'A') },
    })),
  };
  return <JsonLd data={faqSchema} />;
};

export const createBreadcrumbSchema = (items: Array<{ name: string; url: string }>) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, index) => ({
    '@type': 'ListItem', position: index + 1, name: item.name, item: item.url,
  })),
});

export default JsonLd;
