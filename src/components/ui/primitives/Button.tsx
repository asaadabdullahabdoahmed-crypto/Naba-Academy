import type { ComponentPropsWithoutRef } from 'react';

type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: 'primary' | 'secondary';
  loading?: boolean;
};

const variants = {
  primary: 'bg-[#082B50] text-white',
  secondary: 'border border-[#082B50] text-[#082B50]',
};

export function Button({
  variant = 'primary',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={[
        'rounded-xl px-4 py-3 font-bold',
        'disabled:opacity-40',
        'focus-visible:outline focus-visible:outline-2',
        'focus-visible:outline-offset-2',
        variants[variant],
        className,
      ].filter(Boolean).join(' ')}
    >
      {children}
    </button>
  );
}
