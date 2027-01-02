/**
 * @file Shown once to someone who joined by invitation: which business, as what, what they can do,
 * and their own name and phone. The `employee` role goes on to its attendance page.
 */
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../../api/baseApi';
import { useUpdateProfileMutation } from '../../api/profileApi';
import { useGetSetupQuery, useUpdateSetupMutation } from '../../api/setupApi';
import { AppLoading } from '../../components/AppLoading';
import { BusinessAvatar } from '../../components/shell/avatars';
import { Button, Card, Field, Icon, Input, Notice } from '../../components/ui';
import { statusLabel } from '../../components/ui/status';
import { useAuth } from '../../hooks/useAuth';
import type { Business, BusinessMember, Setup } from '../../types';
import { SetupFrame } from './SetupFrame';
import { WithBusiness } from './WithBusiness';
import styles from './Onboarding.module.css';

/** What each role can do, most used first (backend `middleware/rbac.ts`) */
const CAN: Partial<Record<BusinessMember['role'], string[]>> = {
  manager: [
    'Manage items, parties and agreements',
    'Make challans and bills, and record payments',
    'Manage workers, attendance and salary',
  ],
  staff: [
    'Make delivery and return challans',
    'See items and how many are in the yard',
    'See parties, their sites and what is at each site',
  ],
  accountant: [
    'Make and send bills, and credit or debit notes',
    'Record payments and expenses',
    'See reports and account balances',
  ],
  viewer: [
    'Download the GST reports of a month',
    'See bills, notes, purchases and payments',
    'You cannot change anything',
  ],
  employee: ['See your attendance and pay', 'Ask for leave or a correction'],
};

export function TeamWelcomePage() {
  return (
    <WithBusiness>{business => <Loaded key={business._id} business={business} />}</WithBusiness>
  );
}

function Loaded({ business }: { business: Business }) {
  const { data: setup, isError } = useGetSetupQuery(business._id);
  // Never in the way of work: when it cannot load, the app opens
  if (isError || (setup && !setup.welcome)) return <Navigate to="/" replace />;
  if (!setup?.welcome) return <AppLoading />;
  return <Welcome business={business} welcome={setup.welcome} />;
}

function Welcome({
  business,
  welcome,
}: {
  business: Business;
  welcome: NonNullable<Setup['welcome']>;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [saveProfile, profile] = useUpdateProfileMutation();
  const [updateSetup, setup] = useUpdateSetupMutation();
  const [error, setError] = useState<string>();

  const start = async () => {
    const typed = { name: name.trim(), phone: phone.trim() };
    if (!typed.name) {
      setError('Type your name');
      return;
    }
    setError(undefined);
    try {
      const changed = {
        ...(typed.name === user?.name ? {} : { name: typed.name }),
        ...(typed.phone === (user?.phone ?? '') ? {} : { phone: typed.phone }),
      };
      if (Object.keys(changed).length) await saveProfile(changed).unwrap();
      await updateSetup({ businessId: business._id, input: { welcomed: true } }).unwrap();
      navigate('/', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <SetupFrame
      title={`You are now in ${business.name}`}
      hint={
        <>
          {welcome.invitedBy ? `${welcome.invitedBy} added you as ` : 'You joined as '}
          <strong>{statusLabel(welcome.role)}</strong>.
        </>
      }
      footer={
        <>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button
            size="lg"
            variant="primary"
            loading={profile.isLoading || setup.isLoading}
            onClick={() => void start()}
          >
            Start
          </Button>
        </>
      }
    >
      <BusinessAvatar business={business} size="lg" />
      <Card title="What you can do">
        <ul className={styles.can}>
          {(CAN[welcome.role] ?? []).map(line => (
            <li key={line}>
              <Icon name="check" size={18} />
              {line}
            </li>
          ))}
        </ul>
      </Card>
      <Field label="Your name" required>
        <Input value={name} maxLength={100} onChange={e => setName(e.target.value)} />
      </Field>
      <Field label="Your phone (optional)">
        <Input
          mono
          type="tel"
          value={phone}
          maxLength={20}
          onChange={e => setPhone(e.target.value)}
        />
      </Field>
    </SetupFrame>
  );
}
