import type { ReactNode } from 'react';

export function StyleguideCard({
  title,
  span = false,
  children,
}: {
  title: string;
  span?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={`${span ? 'lg:col-span-2' : ''}`}>
      <h2 className="text-[11px] font-semibold text-ink uppercase tracking-widest">
        {title}
      </h2>
      {children}
    </section>
  );
}
