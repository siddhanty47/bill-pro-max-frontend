/**
 * @file Renders the phone overlay named by the `?panel=` marker. Mounted only by the phone shell.
 */
import AssistantPanel from '../assistant/AssistantPanel';
import { usePhonePanel } from './usePhonePanel';

export function PhonePanels() {
  const { panel, close } = usePhonePanel();
  return <AssistantPanel open={panel === 'assistant'} onClose={close} />;
}
