import { Download, GitFork, Mail, MessageCircle, User } from "lucide-react";
import type { Dictionary } from "@/i18n/config";
import { HoloLink } from "@/components/holo/link";
import { site } from "@/lib/site";
import { ContactForm } from "./contact-form";
import { HomeSection, Shape } from "./section";
import styles from "./home.module.css";

/** The form, and the direct channels beside it: what still works without JavaScript. */
export function Contact({ locale, dict }: { locale: string; dict: Dictionary }) {
  const t = dict.site.home.contact;
  const names = dict.links.links;
  const external = { target: "_blank", rel: "noopener noreferrer" } as const;
  const channels = [
    { key: "email", href: `mailto:${site.email}`, label: site.email, Icon: Mail, attrs: {} },
    { key: "linkedin", href: site.social.linkedin, label: names.linkedin.label, Icon: User, attrs: external },
    { key: "github", href: site.social.github, label: names.github.label, Icon: GitFork, attrs: external },
    { key: "whatsapp", href: site.social.whatsapp, label: names.whatsapp.label, Icon: MessageCircle, attrs: external },
    { key: "cv", href: site.cvPath, label: names.cv.label, Icon: Download, attrs: external },
  ];

  return (
    <HomeSection locale={locale} id="contact" name={dict.site.sections.contact} side="left" visual={<Shape name="at" />}>
      <h2>{t.title}</h2>
      <p className={styles.lead}>{t.lead}</p>
      <ContactForm
        email={site.email}
        labels={{
          form: t.form,
          name: t.name,
          email: t.email,
          company: t.company,
          message: t.message,
          send: t.send,
          sending: t.sending,
          errors: t.errors,
          sent: t.sent,
          failed: t.failed,
          retry: t.retry,
          wait: t.wait,
          dismiss: t.dismiss,
        }}
      />
      <h3 className={styles.subtitle}>{t.direct}</h3>
      <ul className={styles.channels}>
        {channels.map(({ key, href, label, Icon, attrs }) => (
          <li key={key}>
            <HoloLink size="sm" href={href} prefetch={false} {...attrs}>
              <Icon aria-hidden="true" />
              {label}
            </HoloLink>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}
