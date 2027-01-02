/**
 * @file `useAccess()`: what the signed-in person may see and do here. `AccessGate` (around the
 * app shell) gives it once the role is known. Without a gate (a component on its own in a test)
 * everything is shown, as for the owner.
 */
import { createContext, useContext } from 'react';
import { accessOf, type Access } from './permissions';

export const AccessContext = createContext<Access>(accessOf('owner'));

export const useAccess = (): Access => useContext(AccessContext);
