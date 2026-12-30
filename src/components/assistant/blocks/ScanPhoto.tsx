import { useSelector } from 'react-redux';
import { useGetAssistantJobPhotoQuery } from '../../../api/assistantApi';
import type { RootState } from '../../../store';
import { Spinner } from '../../ui';
import styles from './ScanReview.module.css';

export interface ScanPhotoProps {
  jobId: string;
  /** Job item key of the photo */
  photoKey: string;
  label: string;
}

/** A scanned photo, loaded with the user's token; opens full size in a new tab. */
export function ScanPhoto({ jobId, photoKey, label }: ScanPhotoProps) {
  const businessId = useSelector((s: RootState) => s.auth.currentBusinessId);
  const { data: src, isError } = useGetAssistantJobPhotoQuery(
    { businessId: businessId ?? '', jobId, key: photoKey },
    { skip: !businessId }
  );
  if (!src) {
    // Photos are kept for a day; the form still works without one
    return isError ? (
      <p className={styles.photoGone}>Photo no longer stored</p>
    ) : (
      <Spinner message="Loading photo…" />
    );
  }
  return (
    <a href={src} target="_blank" rel="noreferrer">
      <img src={src} alt={label} className={styles.photo} />
    </a>
  );
}
