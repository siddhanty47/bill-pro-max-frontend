/**
 * @fileoverview Profile page card: connect the user's own WhatsApp number, see it, disconnect it.
 * The number is proved by a code the user sends from it, so the card waits for that message.
 * Nothing is shown where WhatsApp is not available.
 */
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { getErrorMessage } from '../../api/baseApi';
import {
  useConfirmWhatsAppMutation,
  useConnectWhatsAppMutation,
  useDisconnectWhatsAppMutation,
  useGetWhatsAppQuery,
  whatsappApi,
} from '../../api/whatsappApi';
import { useAuth } from '../../hooks/useAuth';
import { useMyMembership } from '../../hooks/useMyMembership';
import type { WhatsAppStatus } from '../../types';
import { formatDate } from '../../utils/format';
import { useConfirm } from '../bulk';
import { FORM_MODE } from '../forms/formUx';
import { Button, Card, Field, FormDialog, Input, Notice, useToast } from '../ui';
import { AlertSettingsCard } from './AlertSettingsCard';
import { QrCode } from './QrCode';
import styles from './WhatsApp.module.css';

/** How often to look whether the code has arrived */
const WAIT_POLL_MS = 3000;

const schema = z.object({
  phone: z
    .string()
    .trim()
    .max(25)
    .refine(v => v.replace(/\D/g, '').length >= 10, 'Enter your WhatsApp number'),
});

export function WhatsAppCard() {
  // The cached answer decides polling: look again until the code has arrived
  const waiting = !!whatsappApi.endpoints.getWhatsApp.useQueryState().data?.pending;
  const { data } = useGetWhatsAppQuery(undefined, { pollingInterval: waiting ? WAIT_POLL_MS : 0 });
  return data?.available ? <Connection data={data} /> : null;
}

function Connection({ data }: { data: WhatsAppStatus }) {
  const { user } = useAuth();
  const membership = useMyMembership();
  const toast = useToast();
  const { ask, dialog } = useConfirm();
  const [connect, connecting] = useConnectWhatsAppMutation();
  const [confirm, confirming] = useConfirmWhatsAppMutation();
  const [disconnect] = useDisconnectWhatsAppMutation();
  const [isOpen, setIsOpen] = useState(false);
  const form = useForm({
    ...FORM_MODE,
    resolver: zodResolver(schema),
    defaultValues: { phone: '' },
  });
  const { errors, isDirty } = form.formState;

  // An employee login has no assistant, so there is nothing to connect
  if (membership.role === 'employee') return null;

  const { phone, connectedAt, pending } = data;
  const question = pending?.question;
  const url = connecting.data?.url;

  const open = () => {
    connecting.reset();
    form.reset({ phone: pending?.phone ? `+${pending.phone}` : (user?.phone ?? '') });
    setIsOpen(true);
  };

  const submit = form.handleSubmit(async v => {
    try {
      await connect(v.phone).unwrap();
      setIsOpen(false);
    } catch {
      // Shown in the dialog
    }
  });

  const answer = async (yes: boolean) => {
    try {
      await confirm(yes).unwrap();
      toast.show(yes ? 'WhatsApp is connected' : 'Nothing was connected');
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const askDisconnect = () =>
    ask({
      title: 'Disconnect WhatsApp?',
      body: 'You get no more answers or alerts there. Messages already in WhatsApp stay on your phone.',
      confirmLabel: 'Disconnect',
      danger: true,
      onConfirm: async () => {
        try {
          await disconnect().unwrap();
          toast.show('WhatsApp is disconnected');
        } catch (err) {
          toast.show(getErrorMessage(err), 'danger');
        }
      },
    });

  return (
    <>
      <Card
        title="WhatsApp"
        actions={
          connectedAt && (
            <Button size="sm" onClick={open}>
              Change number
            </Button>
          )
        }
      >
        <div className={styles.body}>
          {connectedAt ? (
            <p>
              Connected with +{phone} since {formatDate(connectedAt)}.
            </p>
          ) : (
            !pending && (
              <p>
                Ask the assistant, send photos of challans and get your bills as PDF, all in a
                WhatsApp chat.
              </p>
            )
          )}

          {question ? (
            <Notice tone="warning" title="Is this you?">
              <p>
                {question.profileName
                  ? `The code came from the WhatsApp account "${question.profileName}".`
                  : 'The code came from a WhatsApp account that hides its name.'}{' '}
                Choose Yes only if you sent it yourself.
              </p>
            </Notice>
          ) : (
            pending && (
              <>
                <p role="status">
                  Waiting for your message from +{pending.phone}. Send the code within 10 minutes.
                </p>
                {url && (
                  <div className={styles.scan}>
                    <QrCode value={url} label="QR code that opens WhatsApp with your code" />
                    <p>Scan this with your phone, then press send in WhatsApp.</p>
                  </div>
                )}
              </>
            )
          )}

          <div className={styles.buttons}>
            {question && (
              <>
                <Button
                  variant="primary"
                  disabled={confirming.isLoading}
                  onClick={() => void answer(true)}
                >
                  Yes, it is me
                </Button>
                <Button disabled={confirming.isLoading} onClick={() => void answer(false)}>
                  No
                </Button>
              </>
            )}
            {pending && !question && url && (
              <Button variant="primary" icon="chat" href={url}>
                Open WhatsApp
              </Button>
            )}
            {pending && !question && <Button onClick={open}>Get a new code</Button>}
            {!connectedAt && !pending && (
              <Button variant="primary" icon="chat" onClick={open}>
                Connect WhatsApp
              </Button>
            )}
            {connectedAt && (
              <Button variant="danger" onClick={askDisconnect}>
                Disconnect
              </Button>
            )}
          </div>
        </div>
      </Card>

      {connectedAt && <AlertSettingsCard />}

      <FormDialog
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title="Connect WhatsApp"
        formId="whatsapp-form"
        submitLabel="Get the code"
        isSaving={connecting.isLoading}
        isDirty={isDirty}
        error={connecting.error ? getErrorMessage(connecting.error) : undefined}
      >
        <form id="whatsapp-form" noValidate className={styles.body} onSubmit={e => void submit(e)}>
          <Field
            label="WhatsApp number"
            required
            error={errors.phone?.message}
            hint="You send us a code from this number, so nobody else can connect it."
          >
            <Input
              mono
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              {...form.register('phone')}
              disabled={connecting.isLoading}
            />
          </Field>
          <ul className={styles.fineprint}>
            <li>BillProMax answers you there and sends alerts about changes.</li>
            <li>Messages pass through WhatsApp (Meta). We keep the chat for 90 days.</li>
            <li>Alerts can show on your lock screen.</li>
            <li>Write STOP in the chat to end alerts, or disconnect here at any time.</li>
          </ul>
        </form>
      </FormDialog>
      {dialog}
    </>
  );
}
