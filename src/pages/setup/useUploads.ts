/** Brings files in, three at a time. What goes over a limit is said at once, without sending it. */
import { useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import { useAddSetupFileMutation } from '../../api/setupTalkApi';
import type { SetupFile } from '../../types';
import { shrinkImage } from '../../utils/shrinkImage';
import { newId } from './lists';

/** As in the backend's `SETUP_LIMITS` */
export const LIMITS = { files: 50, fileMb: 10, totalMb: 100 };
export const FILE_TYPES = '.xlsx,.xls,.csv,.pdf,image/*';
/** A register page has small writing: kept larger than a challan photo */
const PAGE_SIDE = 2200;
const AT_ONCE = 3;
const MB = 1024 * 1024;

export interface Upload {
  id: string;
  name: string;
  /** Why it was not added; still on its way without one */
  error?: string;
}

export const sizeText = (bytes: number): string => `${Math.max(0.1, bytes / MB).toFixed(1)} MB`;

export function useUploads(businessId: string, files: SetupFile[]) {
  const [add] = useAddSetupFileMutation();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const queue = useRef<{ id: string; file: File }[]>([]);
  const running = useRef(0);
  const onWay = useRef({ files: 0, bytes: 0 });
  // What is there counts with what is still on its way
  const there = useRef(files);
  useEffect(() => {
    there.current = files;
  }, [files]);

  const say = (id: string, error?: string) =>
    setUploads(list =>
      error ? list.map(u => (u.id === id ? { ...u, error } : u)) : list.filter(u => u.id !== id)
    );

  const sendOne = async ({ id, file }: { id: string; file: File }) => {
    const ready = file.type.startsWith('image/') ? await shrinkImage(file, PAGE_SIDE) : file;
    if (ready.size > LIMITS.fileMb * MB) {
      say(id, `It is ${sizeText(ready.size)}. One file can be up to ${LIMITS.fileMb} MB.`);
      return;
    }
    const bytes = there.current.reduce((n, f) => n + f.size, 0) + onWay.current.bytes;
    if (bytes + ready.size > LIMITS.totalMb * MB) {
      say(id, `All files together can be up to ${LIMITS.totalMb} MB. Bring this one later.`);
      return;
    }
    onWay.current.bytes += ready.size;
    try {
      await add({ businessId, file: ready }).unwrap();
      say(id);
    } catch (err) {
      say(id, getErrorMessage(err));
    } finally {
      onWay.current.bytes -= ready.size;
    }
  };

  const work = async () => {
    if (running.current >= AT_ONCE) return;
    running.current++;
    for (let next = queue.current.shift(); next; next = queue.current.shift()) {
      await sendOne(next);
      onWay.current.files--;
    }
    running.current--;
  };

  const bring = (chosen: File[]) => {
    const room = LIMITS.files - there.current.length - onWay.current.files;
    const coming = chosen.map((file, i) => ({
      id: newId(),
      file,
      error: i < room ? undefined : `You can bring ${LIMITS.files} files. Bring this one later.`,
    }));
    setUploads(list => [
      ...list.filter(u => !u.error),
      ...coming.map(({ id, file, error }) => ({ id, name: file.name, error })),
    ]);
    const sent = coming.filter(c => !c.error);
    onWay.current.files += sent.length;
    queue.current.push(...sent);
    for (let i = 0; i < AT_ONCE; i++) void work();
  };

  return { uploads, sending: uploads.some(u => !u.error), bring, forget: (id: string) => say(id) };
}
