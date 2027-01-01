/**
 * @fileoverview "Delete business" at the end of the business page (owner only). The owner types
 * the business's name; the server hides it at once and erases it 30 days later. Until then it can
 * be restored from the profile page (`DeletedBusinesses`).
 */
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/baseApi';
import { useDeleteBusinessMutation } from '../../api/businessApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { Business } from '../../types';
import { Button, Card, Field, FormDialog, Input, useToast } from '../ui';
import styles from './DeleteBusiness.module.css';

const FORM_ID = 'delete-business-form';
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function DeleteBusiness({ business }: { business: Business }) {
  const { businesses, selectBusiness } = useCurrentBusiness();
  const [deleteBusiness, { isLoading }] = useDeleteBusinessMutation();
  const navigate = useNavigate();
  const toast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [nameError, setNameError] = useState<string>();
  const [error, setError] = useState<string>();

  const open = () => {
    setTyped('');
    setNameError(undefined);
    setError(undefined);
    setIsOpen(true);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sameName(typed, business.name)) {
      setNameError(`Type "${business.name}" to delete it`);
      return;
    }
    setError(undefined);
    try {
      await deleteBusiness(business._id).unwrap();
      selectBusiness(businesses.find(b => b._id !== business._id)?._id ?? '');
      toast.show('Business deleted. You can restore it from your profile.');
      navigate('/', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <Card title="Delete business">
      <Button variant="danger" icon="trash" onClick={open}>
        Delete business
      </Button>
      <FormDialog
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Delete business"
        formId={FORM_ID}
        submitLabel="Delete business"
        isSaving={isLoading}
        error={error}
      >
        <form id={FORM_ID} noValidate className={styles.form} onSubmit={e => void submit(e)}>
          <ul className={styles.facts}>
            <li>You and your team cannot open it any more. Shared links stop working.</li>
            <li>You can restore it from your profile for 30 days.</li>
            <li>After 30 days, all its records are deleted for good.</li>
            <li>Need the bills for your tax records? Download them first.</li>
          </ul>
          <Field label="Type the business name" hint={business.name} required error={nameError}>
            <Input
              value={typed}
              autoComplete="off"
              onChange={e => {
                setTyped(e.target.value);
                setNameError(undefined);
              }}
              disabled={isLoading}
            />
          </Field>
        </form>
      </FormDialog>
    </Card>
  );
}
