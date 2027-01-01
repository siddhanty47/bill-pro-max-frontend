/**
 * @file Another business for someone who has one: one page, only the name needed. Billing starts
 * the same as the open business; the checklist on its Home does the rest.
 */
import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/baseApi';
import { Button, Card, Notice, PageHeader } from '../../components/ui';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { BillingFields } from './BillingFields';
import { billingSummary, copiedSettings, readChoices, toSettings } from './billingChoices';
import { BusinessFields } from './BusinessFields';
import {
  businessFieldsSchema,
  emptyBusiness,
  toBusinessInput,
  type BusinessFieldsData,
} from './businessFieldsData';
import { useAddBusiness } from './useAddBusiness';
import styles from './AddBusinessPage.module.css';

export function AddBusinessPage() {
  const navigate = useNavigate();
  const { currentBusiness } = useCurrentBusiness();
  const [add, isAdding] = useAddBusiness();
  const [error, setError] = useState<string>();
  const [changing, setChanging] = useState(false);
  // An employee's view of a business has no settings
  const from = currentBusiness?.settings ? currentBusiness : undefined;
  const [edited, setEdited] = useState<ReturnType<typeof readChoices>>();
  const choices = edited ?? (from ? readChoices(from) : undefined);
  const form = useForm<BusinessFieldsData>({
    resolver: zodResolver(businessFieldsSchema),
    defaultValues: emptyBusiness,
  });

  const save = form.handleSubmit(async data => {
    if (edited?.gst === 'other' && !(edited.rate >= 0 && edited.rate <= 100)) {
      setError('Type a GST rate from 0 to 100');
      return;
    }
    setError(undefined);
    try {
      await add({
        ...toBusinessInput(data),
        settings: {
          ...(from ? copiedSettings(from.settings) : {}),
          ...(edited ? toSettings(edited) : {}),
        },
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  });

  return (
    <div>
      <PageHeader title="Add a business" />
      <form onSubmit={save} noValidate className={styles.form}>
        <BusinessFields form={form} />
        {from && choices && (
          <Card
            title="Billing"
            subtitle={edited ? undefined : `Same as ${from.name}`}
            actions={
              !changing && (
                <Button size="sm" onClick={() => setChanging(true)}>
                  Change
                </Button>
              )
            }
          >
            {changing ? (
              <div className={styles.billing}>
                <BillingFields value={choices} onChange={setEdited} />
              </div>
            ) : (
              <p className={styles.line}>{billingSummary(choices)}</p>
            )}
          </Card>
        )}
        <p className={styles.note}>Items, parties and bills of each business stay separate.</p>
        {error && <Notice tone="danger">{error}</Notice>}
        <Button size="lg" variant="primary" type="submit" loading={isAdding}>
          Add business
        </Button>
      </form>
    </div>
  );
}
