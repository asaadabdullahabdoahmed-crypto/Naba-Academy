import React from 'react';

interface NabaLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  variant?: 'dark' | 'light';
  showText?: boolean;
  showSubtitle?: boolean;
}

export const NabaLogo: React.FC<NabaLogoProps> = ({
  className = '',
  size = 'md',
  variant = 'dark',
  showText = true,
  showSubtitle = true,
}) => {
  const isLight = variant === 'light';

  return (
    <div className={`naba-logo naba-logo--${size} naba-logo--${variant} ${className}`}>
      <span className="naba-logo__mark">
        <img
          src={isLight ? '/brand/naba-mark-light.svg' : '/brand/naba-mark.svg'}
          alt=""
          aria-hidden="true"
          draggable="false"
        />
      </span>

      {showText && (
        <span className="naba-logo__wordmark">
          <span className="naba-logo__arabic">أكاديمية نبا</span>
          {showSubtitle && (
            <span className="naba-logo__english">NABA Academy</span>
          )}
        </span>
      )}
    </div>
  );
};
