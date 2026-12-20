import React, { useEffect, useState } from 'react';
import { useAppTheme } from '../context/ThemeContext';

interface AccountAvatarProps {
  photoURL?: string | null;
  name?: string | null;
  email?: string | null;
  size?: number;
}

export const AccountAvatar: React.FC<AccountAvatarProps> = ({
  photoURL,
  name,
  email,
  size = 32
}) => {
  const { theme } = useAppTheme();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoURL]);

  const initialSource = (name || email || 'G').trim();
  const initial = (initialSource.charAt(0) || 'G').toUpperCase();

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center rounded-full select-none"
      style={{ width: size, height: size }}
    >
      {photoURL && !imgFailed ? (
        <img
          src={photoURL}
          alt={name || 'Profile avatar'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full rounded-full object-cover border"
          style={{ borderColor: `${theme.accentHex}66` }}
        />
      ) : (
        <span
          className="w-full h-full rounded-full flex items-center justify-center font-display font-extrabold border"
          style={{
            backgroundColor: `${theme.accentHex}24`,
            borderColor: `${theme.accentHex}66`,
            color: theme.accentHex,
            fontSize: Math.max(11, Math.round(size * 0.44))
          }}
        >
          {initial}
        </span>
      )}
    </div>
  );
};

export const GoogleAvatar = AccountAvatar;
