import type { ComponentPropsWithoutRef } from 'react';

export function Input({
  className = '',
  ...props
}: ComponentPropsWithoutRef<'input'>) {
  return (
    <input
      {...props}
      className={[
        'block w-full rounded-xl border border-slate-300 p-3',
        'focus-visible:outline focus-visible:outline-2',
        'focus-visible:outline-[#082B50]',
        'disabled:opacity-50',
        className,
      ].filter(Boolean).join(' ')}
    />
  );
}
