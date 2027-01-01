/** @file Setup, step 4: bring in the customers from a file, or later by hand. */
import { useNavigate } from 'react-router-dom';
import { ChoiceCard } from './ChoiceCard';
import { SetupFrame } from './SetupFrame';
import { WithBusiness } from './WithBusiness';
import styles from './Onboarding.module.css';

export function PartiesStep() {
  const navigate = useNavigate();
  const done = () => navigate('/setup/ready');
  return (
    <WithBusiness>
      {() => (
        <SetupFrame
          title="Who do you give items to?"
          hint="We call them parties. Each one can have many sites."
          step={3}
          onBack={() => navigate('/setup/items')}
          onSkip={done}
        >
          <div className={styles.choices}>
            <ChoiceCard
              icon="download"
              title="I have a list in Excel or on paper"
              detail="Names, phones, sites and what each one owes"
              onSelect={() => navigate('/import/parties?from=setup')}
            />
            <ChoiceCard
              icon="plus"
              title="I will add them one by one"
              detail="When you make the first challan"
              onSelect={done}
            />
          </div>
        </SetupFrame>
      )}
    </WithBusiness>
  );
}
