/**
 * @file The drawings of the app: items, parties, challan, agreement, bill, the ready lists, a file
 * and a page. Always beside a word that says the same, so a screen reader skips them.
 */
import { DRAWINGS } from './drawings';
import m from './Picture.module.css';

export type PictureName = keyof typeof DRAWINGS;

type PictureProps = {
  name: PictureName;
  /** Plays once when it appears. For one large drawing on a screen, never for a row of small ones */
  play?: boolean;
  className?: string;
};

export function Picture({ name, play, className }: PictureProps) {
  const { box, art } = DRAWINGS[name];
  return (
    <svg
      viewBox={box}
      aria-hidden="true"
      data-picture={name}
      className={[m.picture, play ? m.play : '', className].filter(Boolean).join(' ')}
    >
      {art}
    </svg>
  );
}
