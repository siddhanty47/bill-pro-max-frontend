/**
 * @file A challan for a site without an agreement: asks to make one, then opens it filled in
 * (site, start day, every item at its usual rate). Outside the challan's own form.
 */
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { getErrorMessage } from '../../api/baseApi';
import { useCreateAgreementMutation } from '../../api/partyApi';
import { useChangeGate } from '../../hooks/useChangeGate';
import { useMyMembership } from '../../hooks/useMyMembership';
import type { CreateAgreementInput, Inventory, Party, Site } from '../../types';
import { Button, FormDialog, Modal } from '../ui';
import { AgreementForm } from './AgreementForm';
import styles from './ChallanForm.module.css';

type NewSiteAgreementProps = {
  businessId: string;
  party: Party;
  site: Site;
  /** Day of the challan: the agreement has to start by then */
  startDate: string;
  inventoryItems: Inventory[];
  onClose: () => void;
  onCreated: (siteCode: string) => void;
};

export function NewSiteAgreement({
  businessId,
  party,
  site,
  startDate,
  inventoryItems,
  onClose,
  onCreated,
}: NewSiteAgreementProps) {
  const [filling, setFilling] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string>();
  const [create, { isLoading }] = useCreateAgreementMutation();
  const { run, dialog } = useChangeGate();
  // Staff may make challans but not agreements
  const { role } = useMyMembership();
  const mayCreate = !role || role === 'owner' || role === 'manager';

  const save = async (data: CreateAgreementInput) => {
    setError(undefined);
    try {
      const saved = await run(gate =>
        create({ businessId, partyId: party._id, data, ...gate }).unwrap()
      );
      if (saved) onCreated(data.siteCode);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return createPortal(
    <>
      <Modal
        isOpen={!filling}
        onClose={onClose}
        title={mayCreate ? 'Create agreement for this site?' : 'No agreement for this site'}
        size="ask"
        footer={
          <>
            <Button onClick={onClose}>{mayCreate ? 'Not now' : 'Close'}</Button>
            {mayCreate && (
              <Button variant="primary" onClick={() => setFilling(true)}>
                Create agreement
              </Button>
            )}
          </>
        }
      >
        <p className={styles.ask}>
          {party.name} has no agreement for {site.address || site.code}. A challan needs one: it has
          the rent of each item.{' '}
          {mayCreate
            ? 'It opens filled in, you only check it.'
            : 'Ask the owner or a manager to make it.'}
        </p>
      </Modal>
      <FormDialog
        isOpen={filling}
        onClose={onClose}
        title={`New agreement for ${party.name}`}
        formId="challan-agreement-form"
        submitLabel="Create agreement"
        isSaving={isLoading}
        isDirty={dirty}
        error={error}
      >
        <AgreementForm
          formId="challan-agreement-form"
          inventoryItems={inventoryItems}
          sites={party.sites}
          existingAgreements={party.agreements ?? []}
          startWith={{ siteCode: site.code, startDate }}
          onSubmit={save}
          onDirtyChange={setDirty}
          isLoading={isLoading}
        />
      </FormDialog>
      {dialog}
    </>,
    document.body
  );
}
