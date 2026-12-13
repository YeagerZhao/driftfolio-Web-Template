import type { Locale } from "@/types";
import { Link } from "@/i18n/navigation";
import { siteConfig } from "@/config/site";
import { ui } from "@/ui/content/static-site-content";

export function SiteFooter({ lang }: { lang: Locale }) {
  return <footer className="site-footer coast-site-footer">
    <div className="coast-footer-profile">
      <Link href="/" className="coast-footer-brand">{siteConfig.name}</Link>
      <p>{siteConfig.intro[lang]}</p>
      <small>© {new Date().getUTCFullYear()} {siteConfig.author}</small>
    </div>
    {siteConfig.socialLinks.length > 0 && <div className="coast-footer-socials">
      <p>{ui.findMe[lang]}</p>
      <nav aria-label={ui.findMe[lang]}>{siteConfig.socialLinks.map(link => <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>)}</nav>
    </div>}
  </footer>;
}
