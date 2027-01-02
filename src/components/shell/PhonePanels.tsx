/**
 * @file Renders the phone overlay named by the `?panel=` marker. Mounted only by the phone shell.
 */
import { useAccess } from '../../access/AccessContext';
import PhoneAssistant from '../assistant/PhoneAssistant';
import { BusinessSheet, NotificationsSheet } from './AccountSheets';
import { BusinessPanel } from './BusinessPanel';
import { CreateSheet } from './CreateSheet';
import { MenuPanel } from './MenuPanel';
import { SearchPanel } from './SearchPanel';
import { usePhonePanel } from './usePhonePanel';

export function PhonePanels() {
  const { panel, close } = usePhonePanel();
  const hasAssistant = useAccess().can('read', 'business');
  return (
    <>
      {hasAssistant && <PhoneAssistant open={panel === 'assistant'} onClose={close} />}
      <BusinessSheet isOpen={panel === 'business'} onClose={close} />
      <NotificationsSheet isOpen={panel === 'notifications'} onClose={close} />
      <CreateSheet isOpen={panel === 'new'} onClose={close} />
      {panel === 'menu' && <MenuPanel onClose={close} />}
      {panel === 'businesses' && <BusinessPanel onClose={close} />}
      {panel === 'search' && <SearchPanel onClose={close} />}
    </>
  );
}
