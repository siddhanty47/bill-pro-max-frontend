/** @file The assistant as a figure: its spark with a face and a site helmet. Used in setup, in the assistant chat
 * and, standing still, as the assistant's icon (`Icon name="spark"`). */
import { useId } from 'react';
import m from './Guide.module.css';

export type GuideMood = 'calm' | 'wave' | 'happy' | 'eating' | 'still';

const SPARK = 'M50 6C56 28 72 44 94 50C72 56 56 72 50 94C44 72 28 56 6 50C28 44 44 28 50 6Z';

type GuideProps = {
  mood?: GuideMood;
  /** Px; else its size comes from `className` */
  size?: number;
  className?: string;
};

export function Guide({ mood = 'calm', size, className }: GuideProps) {
  const fill = `url(#${useId()})`;
  const id = fill.slice(5, -1);
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden="true"
      data-mood={mood}
      className={className ? `${m.guide} ${className}` : m.guide}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--guide-from)" />
          <stop offset=".5" stopColor="var(--guide-mid)" />
          <stop offset="1" stopColor="var(--guide-to)" />
        </linearGradient>
      </defs>
      <g className={m.body}>
        <path d={SPARK} fill={fill} stroke={fill} strokeWidth="11" strokeLinejoin="round" />
        {mood === 'wave' && (
          <g className={m.hand}>
            <path
              d="M84 46L97 27"
              stroke="var(--guide-mid)"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <circle cx="98" cy="25" r="6.5" fill="var(--pic-yel)" />
          </g>
        )}
        {mood === 'happy' ? (
          <g fill="none" stroke="var(--guide-eye)" strokeWidth="3.6" strokeLinecap="round">
            <path d="M35 53q5.5-9 11 0M54 53q5.5-9 11 0" />
            <path d="M41 61q9 11 18 0" fill="var(--guide-eye)" />
          </g>
        ) : (
          <g className={m.eyes} fill="var(--guide-eye)">
            <ellipse cx="40.5" cy="51" rx="4.6" ry="6.4" />
            <ellipse cx="59.5" cy="51" rx="4.6" ry="6.4" />
          </g>
        )}
        {mood === 'eating' && (
          <ellipse className={m.mouth} cx="50" cy="66" rx="8" ry="7" fill="var(--guide-mouth)" />
        )}
        {mood !== 'happy' && mood !== 'eating' && (
          <path
            d="M43 63q7 6.5 14 0"
            fill="none"
            stroke="var(--guide-eye)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
        )}
        <path d="M25 37Q25 8 50 3Q75 8 75 37Z" fill="var(--pic-yel)" />
        <path d="M57 5Q75 10 75 37H64Q65 16 57 5Z" fill="var(--pic-yel2)" />
        <rect x="45" y="1" width="10" height="27" rx="5" fill="var(--guide-shine)" />
        <rect x="17" y="34" width="66" height="8" rx="4" fill="var(--pic-yel)" />
        <rect x="17" y="38" width="66" height="4" rx="2" fill="var(--pic-yel2)" />
      </g>
    </svg>
  );
}
