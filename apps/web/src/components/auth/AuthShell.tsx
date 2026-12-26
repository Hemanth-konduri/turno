import type { ReactNode } from 'react';
import Image from 'next/image';
import { ArrowLeft } from 'lucide-react';
import './AuthShell.css';
export function AuthShell({
  business = false,
  children,
}: {
  business?: boolean;
  children: ReactNode;
}) {
  const home = business ? '/business' : '/';
  return (
    <div className={business ? 'ta ta-business' : 'ta'}>
      <header>
        <a href={home} className="ta-brand">
          <i />
          turno{business && <span>Business</span>}
        </a>
        <a href={home}>
          <ArrowLeft size={16} />
          Back to home
        </a>
      </header>
      <main>
        <section>{children}</section>
        <div className="ta-art" aria-hidden="true">
          <Image
            fill
            priority
            sizes="(max-width: 760px) 75vw, 50vw"
            src={
              business
                ? '/images/turno-owner.png'
                : '/images/turno-customer.png'
            }
            alt=""
          />
        </div>
      </main>
    </div>
  );
}
