/**
 * @file Renders the phone overlay named by the `?panel=` marker. Mounted only by the phone shell.
 */
import AssistantPanel from '../assistant/AssistantPanel';
import { BusinessSheet, NotificationsSheet, ProfileSheet } from './AccountSheets';
import { CreateSheet } from './CreateSheet';
import { MenuPanel } from './MenuPanel';
import { SearchPanel } from './SearchPanel';
import { usePhonePanel } from './usePhonePanel';

export function PhonePanels() {
  const { panel, close } = usePhonePanel();
  return (
    <>
      <AssistantPanel open={panel === 'assistant'} onClose={close} />
      <BusinessSheet isOpen={panel === 'business'} onClose={close} />
      <ProfileSheet isOpen={panel === 'profile'} onClose={close} />
      <NotificationsSheet isOpen={panel === 'notifications'} onClose={close} />
      <CreateSheet isOpen={panel === 'new'} onClose={close} />
      {panel === 'menu' && <MenuPanel onClose={close} />}
      {panel === 'search' && <SearchPanel onClose={close} />}
    </>
  );
}
