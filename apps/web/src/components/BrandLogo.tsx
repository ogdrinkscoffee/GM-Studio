import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
  roundedClassName?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 36,
  className = '',
  roundedClassName = 'rounded-xl'
}) => {
  return (
    <div
      className={`overflow-hidden shrink-0 select-none ${roundedClassName} ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: '#0b0e14',
        border: '1px solid rgba(245, 158, 11, 0.45)',
        boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(251, 191, 36, 0.2)'
      }}
    >
      <img
        src="/brand-logo.png"
        alt="Grandmaster Studio logo"
        width={size}
        height={size}
        className="w-full h-full object-cover"
        draggable={false}
      />
    </div>
  );
};
