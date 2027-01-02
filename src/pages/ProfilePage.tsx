/**
 * @fileoverview Profile page (/profile): the signed-in user's own photo, name and phone, how they
 * sign in, the theme, installing the app and logging out. The user is in the auth slice; name,
 * phone and photo are saved by the backend, the password by Supabase.
 */
import { useEffect, useState } from 'react';
import { getErrorMessage } from '../api/baseApi';
import { getSession, updatePassword } from '../api/authApi';
import {
  useRemovePhotoMutation,
  useSetPhotoMutation,
  useUpdateProfileMutation,
} from '../api/profileApi';
import { DeletedBusinesses } from '../components/business/DeletedBusinesses';
import { DetailField, DetailPageShell, DetailSection } from '../components/DetailPageShell';
import { PicturePicker } from '../components/PicturePicker';
import { IosInstallSheet } from '../components/pwa/IosInstallSheet';
import { WhatsAppCard } from '../components/whatsapp/WhatsAppCard';
import { UserAvatar } from '../components/shell/avatars';
import { Button, Card, FormDialog, useToast } from '../components/ui';
import { ThemeChoice } from '../components/shell/ThemeChoice';
import { useAuth } from '../hooks/useAuth';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import type { NewPassword } from '../utils/newPassword';
import { PasswordForm, ProfileDetailsForm, type ProfileDetails } from './profile/ProfileForms';
import styles from './ProfilePage.module.css';

/** "google", "email"… as Supabase lists the ways this login can sign in */
function useSignInMethods(): string[] | null {
  const [methods, setMethods] = useState<string[] | null>(null);
  useEffect(() => {
    let on = true;
    getSession()
      .then(session => {
        const { providers, provider } = session?.user.app_metadata ?? {};
        if (on) setMethods((providers as string[] | undefined) ?? (provider ? [provider] : []));
      })
      .catch(() => on && setMethods([]));
    return () => {
      on = false;
    };
  }, []);
  return methods;
}

const METHOD_LABEL: Record<string, string> = { google: 'Google', email: 'Email and password' };

export function ProfilePage() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const installPrompt = useInstallPrompt();
  const [iosSheet, setIosSheet] = useState(false);
  const methods = useSignInMethods();
  const [updateProfile] = useUpdateProfileMutation();
  const [setPhoto] = useSetPhotoMutation();
  const [removePhoto] = useRemovePhotoMutation();

  const [editing, setEditing] = useState<'details' | 'password' | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [loggingOut, setLoggingOut] = useState(false);

  const open = (what: 'details' | 'password') => {
    setError(undefined);
    setDirty(false);
    setEditing(what);
  };

  const save = async (work: () => Promise<unknown>, done: string) => {
    setSaving(true);
    setError(undefined);
    try {
      await work();
      setEditing(null);
      toast.show(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const details: ProfileDetails = { name: user?.name ?? '', phone: user?.phone ?? '' };
  const saveDetails = (v: ProfileDetails) =>
    save(
      // Only what changed: a name saved here stops following the Google account's
      () =>
        updateProfile({
          ...(v.name !== details.name && { name: v.name }),
          ...(v.phone !== details.phone && { phone: v.phone }),
        }).unwrap(),
      'Profile saved'
    );
  const savePassword = (v: NewPassword) => save(() => updatePassword(v.password), 'Password saved');

  // Google-only logins have no password yet
  const passwordAction = methods?.includes('email') ? 'Change password' : 'Set a password';
  const form = { onDirtyChange: setDirty, isSaving: saving };

  return (
    <DetailPageShell title="Profile" backTo="/" backLabel="Dashboard" isLoading={!user}>
      {user && (
        <>
          <Card>
            <PicturePicker
              kind="photo"
              preview={<UserAvatar user={user} size="lg" />}
              hasPicture={!!user.photo}
              onChange={image => (image ? setPhoto(image) : removePhoto()).unwrap()}
            />
          </Card>

          <DetailSection
            title="Your details"
            actions={
              <Button size="sm" icon="edit" onClick={() => open('details')}>
                Edit
              </Button>
            }
          >
            <DetailField label="Name" value={user.name} />
            <DetailField label="Phone" mono value={user.phone} />
            <DetailField label="Email" value={user.email} />
          </DetailSection>

          <DetailSection
            title="Sign in"
            actions={
              methods && (
                <Button size="sm" icon="lock" onClick={() => open('password')}>
                  {passwordAction}
                </Button>
              )
            }
          >
            <DetailField
              label="You sign in with"
              value={methods?.map(m => METHOD_LABEL[m] ?? m).join(', ')}
              emptyText={methods ? 'Not known' : 'Checking…'}
            />
          </DetailSection>

          <WhatsAppCard />

          <Card title="App">
            <div className={styles.app}>
              <div className={styles.theme}>
                <ThemeChoice />
              </div>
              {installPrompt.mode !== 'none' && (
                <Button
                  icon="download"
                  onClick={() =>
                    installPrompt.mode === 'ios' ? setIosSheet(true) : void installPrompt.install()
                  }
                >
                  Install app
                </Button>
              )}
              <Button
                variant="danger"
                icon="logout"
                loading={loggingOut}
                onClick={() => {
                  setLoggingOut(true);
                  void logout();
                }}
              >
                Log out
              </Button>
            </div>
          </Card>

          <DeletedBusinesses />

          <FormDialog
            isOpen={editing !== null}
            onClose={() => setEditing(null)}
            title={editing === 'password' ? passwordAction : 'Edit your details'}
            formId="profile-form"
            submitLabel={editing === 'password' ? 'Save password' : 'Save'}
            isSaving={saving}
            isDirty={dirty}
            error={error}
          >
            {editing === 'details' && (
              <ProfileDetailsForm
                {...form}
                formId="profile-form"
                defaults={details}
                onSubmit={saveDetails}
              />
            )}
            {editing === 'password' && (
              <PasswordForm {...form} formId="profile-form" onSubmit={savePassword} />
            )}
          </FormDialog>
          <IosInstallSheet isOpen={iosSheet} onClose={() => setIosSheet(false)} />
        </>
      )}
    </DetailPageShell>
  );
}
