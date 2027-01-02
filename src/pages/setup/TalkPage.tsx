/**
 * @file Setup of a business with the assistant (`/setup`), full screen. Without a business it starts
 * with hello; with `?new=1` it adds another one. It opens only while the setup is not finished.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useGetSetupQuery } from '../../api/setupApi';
import { AppLoading } from '../../components/AppLoading';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import type { Business } from '../../types';
import { AgreementsStep } from './AgreementsStep';
import { BusinessStep } from './BusinessStep';
import { ChallansStep } from './ChallansStep';
import { DoneStep } from './DoneStep';
import { FilesStep } from './FilesStep';
import { HelloStep } from './HelloStep';
import { ItemsStep } from './ItemsStep';
import { PartiesStep } from './PartiesStep';
import { ReadingStep } from './ReadingStep';
import { TalkContext, type Talk } from './talkContext';
import { keepTalk, readTalk, startState, type TalkState, type TalkStep } from './talkState';

export function TalkPage() {
  const [params] = useSearchParams();
  const adding = params.get('new') === '1';
  const { currentBusiness, businesses, isFetching, isLoading, error } = useCurrentBusiness();
  const { currentData: setup, error: setupError } = useGetSetupQuery(currentBusiness?._id ?? '', {
    skip: !currentBusiness,
  });
  // Finished on this page: it says goodbye itself
  const [opened, setOpened] = useState<string>();
  if (setup?.talkOpen && currentBusiness && opened !== currentBusiness._id) {
    setOpened(currentBusiness._id);
  }

  if (adding) return <NewBusiness key="new" step="business" back="/" />;
  if (!currentBusiness) {
    if (isLoading || isFetching || businesses.length > 0) return <AppLoading />;
    if (error) return <Navigate to="/" replace />;
    return <NewBusiness key="first" step="hello" back="/welcome" />;
  }
  if (opened === currentBusiness._id) {
    return <Setup key={currentBusiness._id} business={currentBusiness} />;
  }
  if (!setup && !setupError) return <AppLoading />;
  return <Navigate to="/" replace />;
}

/** Until the business is saved there is nothing to keep */
function NewBusiness({ step, back }: { step: TalkStep; back: string }) {
  const navigate = useNavigate();
  const [state, set] = useState<TalkState>(() => startState(step));
  const talk = useMemo<Talk>(
    () => ({
      state,
      set,
      go: next => set(s => ({ ...s, step: next })),
      leave: () => navigate(back),
    }),
    [state, navigate, back]
  );
  return (
    <TalkContext.Provider value={talk}>
      {state.step === 'hello' ? (
        <HelloStep />
      ) : (
        <BusinessStep onCreated={() => navigate('/setup', { replace: true })} />
      )}
    </TalkContext.Provider>
  );
}

const STEPS: Record<TalkStep, () => ReactNode> = {
  hello: () => <FilesStep />,
  business: () => <BusinessStep />,
  files: () => <FilesStep />,
  reading: () => <ReadingStep />,
  items: () => <ItemsStep />,
  parties: () => <PartiesStep />,
  challans: () => <ChallansStep />,
  agreements: () => <AgreementsStep />,
  done: () => <DoneStep />,
};

function Setup({ business }: { business: Business }) {
  const navigate = useNavigate();
  const [state, set] = useState(() => readTalk(business._id));
  const go = useCallback((step: TalkStep) => set(s => ({ ...s, step })), []);

  useEffect(() => {
    const timer = setTimeout(() => keepTalk(business._id, state), 300);
    return () => clearTimeout(timer);
  }, [business._id, state]);

  const talk = useMemo<Talk>(
    () => ({
      business,
      state,
      set,
      go,
      leave: () => {
        keepTalk(business._id, state);
        navigate('/');
      },
    }),
    [business, state, go, navigate]
  );
  return <TalkContext.Provider value={talk}>{STEPS[state.step]()}</TalkContext.Provider>;
}
