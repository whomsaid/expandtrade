import { Link } from 'react-router-dom';
import { Mail, MapPin, Phone } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePlatformConfig } from '../context/PlatformConfigContext.jsx';
import BrandLogo from './BrandLogo.jsx';
import WhatsAppContactButton from './WhatsAppContactButton.jsx';
import { formatPhoneDisplay } from '../utils/phone.js';

import { prefetchRoute } from '../utils/routePrefetch.js';

export default function PublicFooter() {
  const { t } = useTranslation();
  const { config } = usePlatformConfig();

  const socialLinks = [
    { label: 'LinkedIn', url: config.social_linkedin_url },
    { label: 'X', url: config.social_x_url },
    { label: 'Instagram', url: config.social_instagram_url },
    { label: 'Facebook', url: config.social_facebook_url },
  ].filter((item) => Boolean(item.url && item.url.trim()));

  const whatsappEnabled =
    String(config.support_phone_on_whatsapp) === '1' ||
    config.support_phone_on_whatsapp === true;

  return (
    <footer className="bg-[#0B192C] text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 sm:gap-10">
        <div className="lg:col-span-4 space-y-3.5">
          <Link to="/" onMouseEnter={() => prefetchRoute('/')} className="inline-block text-lg font-bold text-white tracking-tight">
            <BrandLogo
              textClassName="text-lg font-bold text-white tracking-tight"
              imgClassName="h-8 w-auto max-w-[140px] object-contain shrink-0"
            />
          </Link>
          <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
            {t('footer.tagline')}
          </p>
          <div className="space-y-1.5 text-xs text-slate-400 pt-1">
            {config.platform_location && (
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>{config.platform_location}</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <a href={`mailto:${config.support_email || 'allofme140@gmail.com'}`} className="hover:text-white transition-colors">
                {config.support_email || 'allofme140@gmail.com'}
              </a>
            </div>
            {config.support_phone && (
              <div className="flex flex-wrap items-center gap-2">
                <Phone className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <a
                  href={`tel:${String(config.support_phone).replace(/\s+/g, '')}`}
                  className="tabular-nums hover:text-white transition-colors"
                >
                  {formatPhoneDisplay(config.support_phone)}
                </a>
                {whatsappEnabled && (
                  <WhatsAppContactButton
                    phone={config.support_phone}
                    available
                    prefillText={`Hello ${config.platform_name || 'BizTrade Africa'}, I would like to learn more.`}
                    label={t('whatsapp.chatOnWhatsApp')}
                    className="!bg-emerald-950/70 !text-emerald-300 !border-emerald-700/70 hover:!bg-emerald-900/70 !py-1 !px-2 !text-[11px]"
                  />
                )}
              </div>
            )}
          </div>
          {socialLinks.length > 0 && (
            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs">
              {socialLinks.map((s) => (
                <a
                  key={s.label}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-400 hover:text-white transition-colors underline underline-offset-4"
                >
                  {s.label}
                </a>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-3">
          <div className="text-xs font-semibold text-white">{t('footer.navigation')}</div>
          <ul className="space-y-2 text-sm text-slate-400">
            <li><Link to="/" onMouseEnter={() => prefetchRoute('/')} className="hover:text-white transition-colors">{t('nav.home')}</Link></li>
            <li><Link to="/about" onMouseEnter={() => prefetchRoute('/about')} className="hover:text-white transition-colors">{t('nav.about')}</Link></li>
            <li><Link to="/#features" onMouseEnter={() => prefetchRoute('/')} className="hover:text-white transition-colors">{t('nav.features')}</Link></li>
            <li><Link to="/#how-it-works" onMouseEnter={() => prefetchRoute('/')} className="hover:text-white transition-colors">{t('footer.howItWorks')}</Link></li>
            <li><Link to="/#contact" onMouseEnter={() => prefetchRoute('/')} className="hover:text-white transition-colors">{t('nav.contact')}</Link></li>
          </ul>
        </div>

        <div className="lg:col-span-3 space-y-3">
          <div className="text-xs font-semibold text-white">{t('footer.platformModules')}</div>
          <ul className="space-y-2 text-sm text-slate-400">
            <li><Link to="/businesses" onMouseEnter={() => prefetchRoute('/businesses')} className="hover:text-white transition-colors">{t('footer.businessesDirectory')}</Link></li>
            <li><Link to="/jobs" onMouseEnter={() => prefetchRoute('/jobs')} className="hover:text-white transition-colors">{t('footer.jobsCareers')}</Link></li>
            <li><Link to="/features" onMouseEnter={() => prefetchRoute('/features')} className="hover:text-white transition-colors">{t('footer.posInventory')}</Link></li>
            <li><Link to="/pricing" onMouseEnter={() => prefetchRoute('/pricing')} className="hover:text-white transition-colors">{t('footer.subscriptionPlans')}</Link></li>
            <li><Link to="/track-order" onMouseEnter={() => prefetchRoute('/track-order')} className="hover:text-white transition-colors">{t('footer.orderTracking')}</Link></li>
            <li><Link to="/register" onMouseEnter={() => prefetchRoute('/register')} className="hover:text-white transition-colors">{t('footer.customerRegistration')}</Link></li>
          </ul>
        </div>

        <div className="lg:col-span-3 space-y-3">
          <div className="text-xs font-semibold text-white">{t('footer.governanceLegal')}</div>
          <ul className="space-y-2 text-sm text-slate-400">
            <li><Link to="/about" onMouseEnter={() => prefetchRoute('/about')} className="hover:text-white transition-colors">{t('footer.aboutPlatform')}</Link></li>
            <li><Link to="/contact" onMouseEnter={() => prefetchRoute('/contact')} className="hover:text-white transition-colors">{t('footer.onboardingInquiry')}</Link></li>
            <li><Link to="/login" onMouseEnter={() => prefetchRoute('/login')} className="hover:text-white transition-colors">{t('footer.signInAccount')}</Link></li>
            <li><Link to="/privacy" onMouseEnter={() => prefetchRoute('/privacy')} className="hover:text-white transition-colors">{t('footer.privacyPolicy')}</Link></li>
            <li><Link to="/terms" onMouseEnter={() => prefetchRoute('/terms')} className="hover:text-white transition-colors">{t('footer.termsOfService')}</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] grid grid-cols-1 md:grid-cols-3 items-center gap-3 text-xs text-slate-500">
          <span className="text-center md:text-left">
            © {new Date().getFullYear()} {config.platform_name || 'BizTrade Africa'}. {t('common.allRightsReserved')}
          </span>
          <span className="text-center text-slate-400">
            {t('common.developedBy')} <span className="font-semibold tracking-wide text-white">SOFTWORLD</span>
          </span>
          <span className="text-center md:text-right">
            {t('footer.bottomRight')}
          </span>
        </div>
      </div>
    </footer>
  );
}
