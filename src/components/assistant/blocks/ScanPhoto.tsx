import { useSelector } from 'react-redux';
import { useGetAssistantJobPhotoQuery } from '../../../api/assistantApi';
import type { RootState } from '../../../store';
import styles from './ScanReview.module.css';

export interface ScanPhotoProps {
  jobId: string;
  /** Job item key of the photo */
  photoKey: string;
  label: string;
  /** `thumb` in the list, `large` beside the edit form */
  size: 'thumb' | 'large';
}

/** A scanned photo, loaded with the user's token; opens full size in a new tab. */
export function ScanPhoto({ jobId, photoKey, label, size }: ScanPhotoProps) {
  const businessId = useSelector((s: RootState) => s.auth.currentBusinessId);
  const { data: src, isError } = useGetAssistantJobPhotoQuery(
    { businessId: businessId ?? '', jobId, key: photoKey },
    { skip: !businessId }
  );
  if (!src) {
    if (size === 'thumb') return <span className={styles.thumbEmpty} aria-hidden="true" />;
    // Photos are kept for a day; the form still works without one
    return isError ? <p className={styles.photoGone}>Photo no longer stored</p> : null;
  }
  return (
    <a href={src} target="_blank" rel="noreferrer" className={styles.photoLink}>
      <img src={src} alt={label} className={size === 'thumb' ? styles.thumb : styles.photo} />
    </a>
  );
}
