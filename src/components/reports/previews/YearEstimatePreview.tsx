import type { YearEstimateData } from '../../../types';
import { FULL_DATE, formatDate, formatMoney } from '../../../utils/format';
import { Notice, StatCard, Table, TBody, Td, Th, THead, TextLink, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';
import { ApproxChip, InternalEstimate } from './InternalEstimate';

/** The financial year per party and site: billed, earned but not billed, and the rest */
export function YearEstimatePreview({ data }: { data: YearEstimateData }) {
  const t = data.totals;
  const year = `${data.year.from.slice(0, 4)}-${data.year.to.slice(2, 4)}`;
  const failed = data.failed.length > 0 && (
    <Notice tone="warning" title="Some sites could not be estimated">
      {data.failed.map(f => (
        <p
          key={`${f.partyName}:${f.siteCode}`}
        >{`${f.partyName}, site ${f.siteCode}: ${f.reason}`}</p>
      ))}
    </Notice>
  );
  const empty = data.rows.length === 0;
  return (
    <>
      <StatementShell
        summary={
          <StatementSummary>
            <StatCard label="Billed" value={formatMoney(t.billed)} />
            {t.notes !== 0 && <StatCard label="Notes" value={formatMoney(t.notes)} />}
            <StatCard label="Earned, not billed" value={formatMoney(t.earned)} />
            <StatCard label="Rest of year" value={formatMoney(t.rest)} />
            <StatCard label="Estimated year" value={formatMoney(t.estimate)} tone="highlight" />
          </StatementSummary>
        }
        title="Year estimate"
        period={`${year} · as of ${formatDate(data.asOf, FULL_DATE)} · before GST`}
        emptyMessage={empty ? 'No rent this year yet.' : undefined}
        body={
          <Table dense aria-label="Year estimate">
            <THead>
              <Tr>
                <Th>Party</Th>
                <Th align="right" hideOnMobile>
                  Billed
                </Th>
                <Th align="right" hideOnMobile>
                  Of which draft
                </Th>
                <Th align="right" hideOnMobile>
                  Notes
                </Th>
                <Th align="right">Earned, not billed</Th>
                <Th hideOnMobile>Not billed since</Th>
                <Th align="right" hideOnMobile>
                  Rest of year
                </Th>
                <Th align="right">Estimated year</Th>
              </Tr>
            </THead>
            <TBody>
              {data.rows.map(r => (
                <Tr key={`${r.partyId}:${r.siteCode}`}>
                  <Td>
                    <TextLink to={`/parties/${r.partyId}`}>{r.partyName}</TextLink>
                    {r.siteCode && ` · ${r.siteCode}`} {r.approx && <ApproxChip />}
                  </Td>
                  <Td align="right" mono nowrap hideOnMobile>
                    {formatMoney(r.billed)}
                  </Td>
                  <Td align="right" mono nowrap hideOnMobile>
                    {formatMoney(r.draft)}
                  </Td>
                  <Td align="right" mono nowrap hideOnMobile>
                    {formatMoney(r.notes)}
                  </Td>
                  <Td align="right" mono nowrap>
                    {formatMoney(r.earned)}
                  </Td>
                  <Td hideOnMobile nowrap>
                    {formatDate(r.notBilledSince, FULL_DATE)}
                  </Td>
                  <Td align="right" mono nowrap hideOnMobile>
                    {formatMoney(r.rest)}
                  </Td>
                  <Td align="right" mono nowrap>
                    {formatMoney(r.estimate)}
                  </Td>
                </Tr>
              ))}
              <Tr variant="total">
                <Td>Total</Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(t.billed)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(t.draft)}
                </Td>
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(t.notes)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(t.earned)}
                </Td>
                <Td hideOnMobile />
                <Td align="right" mono nowrap hideOnMobile>
                  {formatMoney(t.rest)}
                </Td>
                <Td align="right" mono nowrap>
                  {formatMoney(t.estimate)}
                </Td>
              </Tr>
            </TBody>
          </Table>
        }
      >
        {failed}
        <InternalEstimate>
          Billed counts days rented, so it can differ from Revenue breakdown. Rest of year assumes
          stock out on that day stays out.
        </InternalEstimate>
      </StatementShell>
      {empty && failed}
    </>
  );
}
