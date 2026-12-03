import styles from './FloatingPapers.module.css';

/** Eight blurred challan and bill sheets; placement and drift live in CSS (`.p1`–`.p8`). */
const PAPERS = [
  { id: 'p1', bill: false },
  { id: 'p2', bill: true },
  { id: 'p3', bill: false },
  { id: 'p4', bill: true },
  { id: 'p5', bill: false },
  { id: 'p6', bill: false },
  { id: 'p7', bill: false },
  { id: 'p8', bill: true },
] as const;

/**
 * Paper challans and bills floating out of focus, as on billpromax.com: the paperwork the app
 * replaces. Decorative and barely moving; static under reduced motion.
 */
export function FloatingPapers({ className }: { className?: string }) {
  return (
    <div className={[styles.papers, className].filter(Boolean).join(' ')} aria-hidden="true">
      {PAPERS.map(p => (
        <span
          key={p.id}
          data-paper={p.bill ? 'bill' : 'challan'}
          className={[styles.paper, styles[p.id], p.bill ? styles.bill : ''].join(' ')}
        />
      ))}
    </div>
  );
}
