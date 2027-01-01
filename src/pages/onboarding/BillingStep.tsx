/** @file Setup, step 2: how the business bills, beside a sample bill that changes with the answers. */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/baseApi';
import { useChangeBusinessLogoMutation, useUpdateBusinessMutation } from '../../api/businessApi';
import { PicturePicker } from '../../components/PicturePicker';
import { BusinessAvatar } from '../../components/shell/avatars';
import { Button, Notice } from '../../components/ui';
import type { Business } from '../../types';
import { readChoices, toSettings } from './billingChoices';
import { BillingFields } from './BillingFields';
import { SampleBill } from './SampleBill';
import { SetupFrame } from './SetupFrame';
import { WithBusiness } from './WithBusiness';
import styles from './Onboarding.module.css';

export function BillingStep() {
  return (
    <WithBusiness>{business => <Billing key={business._id} business={business} />}</WithBusiness>
  );
}

function Billing({ business }: { business: Business }) {
  const navigate = useNavigate();
  const [choices, setChoices] = useState(() => readChoices(business));
  const [update, { isLoading }] = useUpdateBusinessMutation();
  const [changeLogo] = useChangeBusinessLogoMutation();
  const [error, setError] = useState<string>();

  const save = async () => {
    if (choices.gst === 'other' && !(choices.rate >= 0 && choices.rate <= 100)) {
      setError('Type a GST rate from 0 to 100');
      return;
    }
    setError(undefined);
    try {
      await update({ businessId: business._id, data: { settings: toSettings(choices) } }).unwrap();
      navigate('/setup/items');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <SetupFrame
      title="How do you bill?"
      hint="Your bill changes as you choose. You can change all of this later."
      step={1}
      wide
      onSkip={() => navigate('/setup/items')}
      footer={
        <>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button size="lg" variant="primary" loading={isLoading} onClick={() => void save()}>
            Continue
          </Button>
        </>
      }
    >
      <div className={styles.beside}>
        <div className={styles.questions}>
          <BillingFields value={choices} onChange={setChoices} />
        </div>
        <div className={styles.previewSide}>
          <SampleBill business={business} choices={choices} />
          <PicturePicker
            kind="logo"
            preview={<BusinessAvatar business={business} size="lg" />}
            hasPicture={!!business.logo}
            onChange={image => changeLogo({ businessId: business._id, image }).unwrap()}
          />
        </div>
      </div>
    </SetupFrame>
  );
}
