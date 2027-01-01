/** @file Setup, step 1: the owner's first business. It is saved here; the next steps change it. */
import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/baseApi';
import { Button, Notice } from '../../components/ui';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { BusinessFields } from './BusinessFields';
import {
  businessFieldsSchema,
  emptyBusiness,
  toBusinessInput,
  type BusinessFieldsData,
} from './businessFieldsData';
import { SetupFrame } from './SetupFrame';
import { useAddBusiness } from './useAddBusiness';

export function BusinessStep() {
  const navigate = useNavigate();
  const { businesses } = useCurrentBusiness();
  const [add, isAdding] = useAddBusiness();
  const [error, setError] = useState<string>();
  const form = useForm<BusinessFieldsData>({
    resolver: zodResolver(businessFieldsSchema),
    defaultValues: emptyBusiness,
  });

  // Came back after it was saved: never a second business by accident
  if (businesses.length > 0) return <Navigate to="/setup/billing" replace />;

  const save = form.handleSubmit(async data => {
    setError(undefined);
    try {
      await add(toBusinessInput(data));
      navigate('/setup/billing', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  });

  return (
    <form onSubmit={save} noValidate>
      <SetupFrame
        title="Your business"
        hint="This is printed at the top of your bills."
        step={0}
        onBack={() => navigate('/welcome')}
        footer={
          <Button size="lg" variant="primary" type="submit" loading={isAdding}>
            Continue
          </Button>
        }
      >
        <BusinessFields form={form} />
        {error && <Notice tone="danger">{error}</Notice>}
      </SetupFrame>
    </form>
  );
}
