import { Fragment } from 'react';
import type { RentCheckData, RentCheckMoney, RentCheckSite } from '../../../types';
import { FULL_DATE, formatDate, formatMoney } from '../../../utils/format';
import { DocNumber, Notice, StatCard, StatusChip, Table, TBody, Td, Th, THead, Tr } from '../../ui';
import { StatementShell, StatementSummary } from '../../statements/StatementShell';
import { ApproxChip, InternalEstimate } from './InternalEstimate';
import styles from './EstimatePreview.module.css';

const num = (n: number | null): string => (n === null ? '' : n.toLocaleString('en-IN'));
const money = (n: number | null): string => (n === null ? '' : formatMoney(n));
const day = (d: string | null): string => formatDate(d, FULL_DATE);

function TotalRow({ label, totals }: { label: string; totals: RentCheckMoney }) {
  return (
    <Tr variant="total">
      <Td>{label}</Td>
      <Td hideOnMobile />
      <Td hideOnMobile />
      <Td hideOnMobile />
      <Td hideOnMobile />
      <Td align="right" mono nowrap>
        {formatMoney(totals.calculated)}
      </Td>
      <Td align="right" mono nowrap>
        {formatMoney(totals.billed)}
      </Td>
    </Tr>
  );
}

/** A site's charges, then the bills covering the same days */
function SiteRows({ site, named }: { site: RentCheckSite; named: boolean }) {
  return (
    <>
      {site.lines.map((l, i) => (
        <Tr key={i}>
          <Td>
            {l.label}
            {named && ` · ${site.siteCode}`}
            {l.from && l.to && (
              <span className={styles.phoneDetail}>
                {`${num(l.quantity)} × ${num(l.days)} days × ${money(l.rate)}, ${formatDate(l.from)} – ${formatDate(l.to)}`}
              </span>
            )}
          </Td>
          <Td hideOnMobile nowrap>
            {l.from && l.to && `${day(l.from)} – ${day(l.to)}`}
          </Td>
          <Td align="right" mono hideOnMobile>
            {num(l.days)}
          </Td>
          <Td align="right" mono hideOnMobile>
            {num(l.quantity)}
          </Td>
          <Td align="right" mono hideOnMobile nowrap>
            {money(l.rate)}
          </Td>
          <Td align="right" mono nowrap>
            {formatMoney(l.amount)}
          </Td>
          <Td />
        </Tr>
      ))}
      {site.bills.map(b => (
        <Tr key={b.billId}>
          <Td>
            <span className={styles.bill}>
              <DocNumber value={b.billNumber} to={`/bills/${b.billId}`} wrap />
              <StatusChip status={b.status} />
              {b.approx && <ApproxChip />}
            </span>
          </Td>
          <Td hideOnMobile nowrap>{`${day(b.from)} – ${day(b.to)}`}</Td>
          <Td hideOnMobile />
          <Td hideOnMobile />
          <Td hideOnMobile />
          <Td />
          <Td align="right" mono nowrap>
            {formatMoney(b.amount)}
          </Td>
        </Tr>
      ))}
      {named && <TotalRow label={`Total site ${site.siteCode}`} totals={site.totals} />}
    </>
  );
}

/** Rent recalculated for the days, beside what the bills charged for them */
export function RentCheckPreview({ data }: { data: RentCheckData }) {
  const t = data.totals;
  const several = data.sites.length > 1;
  const negative = data.sites.flatMap(s =>
    s.negativeStock.map(n => ({ ...n, siteCode: s.siteCode }))
  );
  return (
    <StatementShell
      summary={
        <StatementSummary>
          <StatCard label="Calculated" value={formatMoney(t.calculated)} />
          <StatCard label="Already billed" value={formatMoney(t.billed)} />
          <StatCard label="Difference" value={formatMoney(t.difference)} tone="highlight" />
          <StatCard label="Calculated with GST" value={formatMoney(t.totalWithGst)} />
          {t.notes !== 0 && <StatCard label="Notes" value={formatMoney(t.notes)} />}
        </StatementSummary>
      }
      title="Rent check"
      partyName={data.party.name}
      period={[
        `${day(data.period.from)} – ${day(data.period.to)}`,
        data.siteCode && `Site ${data.siteCode}`,
        'before GST',
      ]
        .filter(Boolean)
        .join(' · ')}
      emptyMessage={data.sites.length === 0 ? 'Nothing to check in these dates.' : undefined}
      body={
        <Table dense aria-label="Rent check">
          <THead>
            <Tr>
              <Th>Item</Th>
              <Th hideOnMobile>Period</Th>
              <Th align="right" hideOnMobile>
                Days
              </Th>
              <Th align="right" hideOnMobile>
                Qty
              </Th>
              <Th align="right" hideOnMobile>
                Rate
              </Th>
              <Th align="right">Calculated</Th>
              <Th align="right">Billed</Th>
            </Tr>
          </THead>
          <TBody>
            {data.sites.map(s => (
              <Fragment key={s.siteCode}>
                <SiteRows site={s} named={several} />
              </Fragment>
            ))}
            <TotalRow label="Total" totals={t} />
          </TBody>
        </Table>
      }
    >
      {negative.length > 0 && (
        <Notice tone="warning" title="More returned than delivered">
          {negative.map((n, i) => (
            <p key={i}>
              {`${n.itemName} at site ${n.siteCode}: ${num(-n.minQty)} short, ${day(n.from)} – ${day(n.to)}`}
            </p>
          ))}
        </Notice>
      )}
      <InternalEstimate />
    </StatementShell>
  );
}
