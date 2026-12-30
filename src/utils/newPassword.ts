/** A new password typed twice (Profile page, reset link). */
import { z } from 'zod';

export const newPasswordSchema = z
  .object({
    password: z.string().min(6, 'Use at least 6 characters'),
    confirm: z.string().min(1, 'Type the password again'),
  })
  .refine(v => v.password === v.confirm, {
    message: 'The two passwords are not the same',
    path: ['confirm'],
  });
export type NewPassword = z.infer<typeof newPasswordSchema>;
