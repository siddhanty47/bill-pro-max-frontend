import { useAccess } from '../../access/AccessContext';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SegmentedControl, TextLink } from '../../components/ui';
import { ReportRunner } from '../../components/reports/ReportRunner';
import { ReportHistory } from '../../components/reports/ReportHistory';
import { ShareLinkManager } from '../../components/ShareLinkManager';
import { paramsToSearch, runUrl } from '../../reports/params';
import { isReportType } from '../../reports/registry';
import type { ReportParams, ReportRun, Site } from '../../types';
import styles from './PartyStatementsTab.module.css';

type StatementReport = 'party-ledger' | 'party-bills' | 'party-items' | 'party-aging';

const STATEMENTS: { value: StatementReport; label: string }[] = [
  { value: 'party-ledger', label: 'Ledger' },
  { value: 'party-bills', label: 'Bills' },
  { value: 'party-items', label: 'Items' },
  { value: 'party-aging', label: 'Aging' },
];

const isStatement = (type: string): type is StatementReport =>
  STATEMENTS.some(s => s.value === type);

/** Party detail "Statements & share links" tab: statements on the shared report engine */
export function PartyStatementsTab({ partyId, sites }: { partyId: string; sites: Site[] }) {
  const [type, setType] = useState<StatementReport>('party-ledger');
  const [params, setParams] = useState<ReportParams>({});
  // Bumped by "Generate again" so the runner remounts and previews the saved filters
  const [openId, setOpenId] = useState<string | null>(null);

  const navigate = useNavigate();
  const { manages } = useAccess();
  const open = (run: ReportRun) => {
    // Other reports filtered to this party (material on rent) open on their own page
    if (!isReportType(run.type) || !isStatement(run.type)) {
      navigate(runUrl(run));
      return;
    }
    setType(run.type);
    setParams(run.params);
    setOpenId(`${run._id}:${Date.now()}`);
  };

  const reportsLink = `/reports/${type}?${paramsToSearch({ ...params, partyId }).toString()}`;

  return (
    <div className={styles.tab}>
      <SegmentedControl
        label="Statement"
        value={type}
        onChange={value => {
          setType(value);
          setOpenId(null);
        }}
        options={STATEMENTS}
      />
      <ReportRunner
        key={`${type}:${openId ?? 'form'}`}
        type={type}
        params={params}
        onParamsChange={setParams}
        lockedPartyId={partyId}
        autoRun={openId !== null}
        title="Statements"
      />
      <TextLink to={reportsLink} className={styles.reportsLink}>
        Open in Reports
      </TextLink>
      <ReportHistory partyId={partyId} onOpen={open} title="Statement history" />
      {manages && <ShareLinkManager partyId={partyId} sites={sites} />}
    </div>
  );
}
