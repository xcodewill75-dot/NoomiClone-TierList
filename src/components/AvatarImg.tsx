import { useEffect, useState } from 'react';
import { DEFAULT_AVATAR_URL } from '../types';

interface AvatarImgProps {
  src?: string | null;
  alt: string;
  className?: string;
  roundedClassName?: string;
  frameClassName?: string;
}

/**
 * Always stretches the avatar image to exact 1:1 (object-fill) without cropping,
 * wrapped in an optional role/score frame.
 */
export function AvatarImg({
  src,
  alt,
  className = 'w-12 h-12',
  roundedClassName = 'rounded-lg',
  frameClassName,
}: AvatarImgProps) {
  const cleanSrc = src && src.trim().length > 0 ? src.trim() : DEFAULT_AVATAR_URL;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [cleanSrc]);

  const effectiveSrc = failed ? DEFAULT_AVATAR_URL : cleanSrc;

  const imgEl = (
    <div
      className={`aspect-square shrink-0 overflow-hidden bg-[#0c0c10] ${roundedClassName} ${className}`}
    >
      <img
        src={effectiveSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => {
          if (!failed) setFailed(true);
        }}
        className="w-full h-full object-fill block select-none"
      />
    </div>
  );

  if (!frameClassName) {
    return imgEl;
  }

  return (
    <div className={`inline-flex shrink-0 ${roundedClassName} ${frameClassName}`}>
      {imgEl}
    </div>
  );
}
