import type { CSSProperties } from 'react';
import styles from './tenant-website.module.css';

export type WebsiteTheme = {
  headline: string;
  intro: string;
  accent: string;
  image: string;
  showPeople: boolean;
};

export function websiteTheme(value: unknown): WebsiteTheme {
  const data = (value ?? {}) as Partial<WebsiteTheme>;
  return {
    headline: typeof data.headline === 'string' ? data.headline : '',
    intro: typeof data.intro === 'string' ? data.intro : '',
    accent: typeof data.accent === 'string' && /^#[0-9a-f]{6}$/i.test(data.accent) ? data.accent : '',
    image: typeof data.image === 'string' && /^https:\/\//i.test(data.image) ? data.image : '',
    showPeople: data.showPeople !== false,
  };
}

export type WebsiteData = {
  name: string;
  category: string;
  tagline?: string | null;
  coverUrl?: string | null;
  logoUrl?: string | null;
  location: string;
  contactPhone?: string | null;
  services: string[];
  people: string[];
  plans: string[];
};

const templates = {
  hospital: { name: 'Clinic', action: 'Book a consultation', services: 'Care and services', people: 'Meet your doctors', photo: '/images/hero-doctor.jpg', color: '#dbece7' },
  salon: { name: 'Salon', action: 'Book an appointment', services: 'Treatment menu', people: 'Meet your stylists', photo: '/images/salon.webp', color: '#f2d9d2' },
  gym: { name: 'Fitness studio', action: 'View classes and memberships', services: 'Training and classes', people: 'Meet your trainers', photo: '/images/hero-gym.jpg', color: '#e0f67d' },
};

export function TenantWebsite({ data, theme, bookingUrl }: { data: WebsiteData; theme: WebsiteTheme; bookingUrl?: string }) {
  const category = data.category === 'gym' || data.category === 'salon' ? data.category : 'hospital';
  const template = templates[category];
  const image = theme.image || data.coverUrl || template.photo;
  const link = bookingUrl ? <a className={styles.cta} href={bookingUrl}>{template.action}</a> : <span className={styles.cta}>{template.action}</span>;
  const services = category === 'gym' && data.plans.length ? [...data.plans, ...data.services] : data.services;
  return (
    <article className={styles.site} data-template={category} style={{ '--website-accent': theme.accent || template.color } as CSSProperties}>
      <header className={styles.header}>
        <div>{data.logoUrl && <img src={data.logoUrl} alt="" />}<strong>{data.name}</strong></div>
        <span>{template.name}</span>
      </header>
      <div className={styles.hero}>
        <div className={styles.copy}>
          <h1>{theme.headline || data.name}</h1>
          {(theme.intro || data.tagline) && <p>{theme.intro || data.tagline}</p>}
          {link}
        </div>
        <img className={styles.image} src={image} alt="" />
      </div>
      <div className={styles.details}>
        {data.location && <div><h2>Visit us</h2><p>{data.location}</p>{data.contactPhone && <p>{data.contactPhone}</p>}</div>}
        {!!services.length && <div><h2>{category === 'gym' && data.plans.length ? 'Memberships and training' : template.services}</h2>
          <ul>{[...new Set(services)].slice(0, 8).map((service) => <li key={service}>{service}</li>)}</ul></div>}
        {theme.showPeople && !!data.people.length && <div><h2>{template.people}</h2>
          <ul>{[...new Set(data.people)].slice(0, 8).map((person) => <li key={person}>{person}</li>)}</ul></div>}
      </div>
      <footer className={styles.footer}><span>{data.name}</span><span>Bookings powered by Turno</span></footer>
    </article>
  );
}
