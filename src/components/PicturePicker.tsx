/**
 * @file PicturePicker
 * @description One picture (a business logo, the user's photo) with Add/Change and Remove. The
 * chosen file is made small in the browser (`preparePicture`) and saved at once: no form around it.
 */
import { useRef, useState, type ReactNode } from 'react';
import { getErrorMessage } from '../api/baseApi';
import { preparePicture, type PictureKind } from '../utils/preparePicture';
import { Button, Notice, useToast } from './ui';
import styles from './PicturePicker.module.css';

export type PicturePickerProps = {
  kind: PictureKind;
  /** The picture, or what stands in for it (a large `Avatar`) */
  preview: ReactNode;
  hasPicture: boolean;
  /** `null` = remove */
  onChange: (image: File | null) => Promise<unknown>;
  /** Beside the picture, above the buttons */
  children?: ReactNode;
};

const NOUN: Record<PictureKind, string> = { logo: 'logo', photo: 'photo' };

export function PicturePicker({
  kind,
  preview,
  hasPicture,
  onChange,
  children,
}: PicturePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const [busy, setBusy] = useState<'save' | 'remove' | null>(null);
  const [error, setError] = useState<string>();
  const noun = NOUN[kind];

  const run = async (what: 'save' | 'remove', image: () => Promise<File | null>) => {
    setBusy(what);
    setError(undefined);
    try {
      await onChange(await image());
      toast.show(what === 'save' ? `New ${noun} saved` : `Your ${noun} was removed`);
    } catch (err) {
      setError(err instanceof Error ? err.message : getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={styles.picker}>
      {preview}
      <div className={styles.side}>
        {children}
        <div className={styles.buttons}>
          <Button
            size="sm"
            loading={busy === 'save'}
            disabled={busy !== null}
            onClick={() => inputRef.current?.click()}
          >
            {hasPicture ? `Change ${noun}` : `Add ${noun}`}
          </Button>
          {hasPicture && (
            <Button
              size="sm"
              variant="ghost"
              loading={busy === 'remove'}
              disabled={busy !== null}
              onClick={() => void run('remove', () => Promise.resolve(null))}
            >
              Remove
            </Button>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        aria-label={`Choose a ${noun}`}
        onChange={e => {
          const file = e.target.files?.[0];
          // The same file can be picked again after an error
          e.target.value = '';
          if (file) void run('save', () => preparePicture(file, kind));
        }}
      />
      {error && (
        <Notice tone="danger" className={styles.error}>
          {error}
        </Notice>
      )}
    </div>
  );
}
