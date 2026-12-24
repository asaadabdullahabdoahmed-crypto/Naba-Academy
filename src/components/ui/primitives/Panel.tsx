import type { ComponentPropsWithoutRef } from 'react';

export function Panel({
  className = '',
  children,
  ...props
}: ComponentPropsWithoutRef<'section'>) {
  return (
    <section
      {...props}
      className={[
        'rounded-2xl border border-slate-200 bg-white p-4',
        className,
      ].filter(Boolean).join(' ')}
    >
      {children}
    </section>
  );
}
