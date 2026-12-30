import { CoinChart, Skeleton, SkeletonGroup } from '../../../components/ui';
import styles from './Home.module.css';

/** Phone Home while the summary loads: the hero, quick actions and tiles in outline. */
export function PhoneHomeSkeleton() {
  return (
    <SkeletonGroup label="Loading dashboard" className={styles.home}>
      <div className={styles.hero}>
        <Skeleton shape="title" />
        <Skeleton className={styles.boneShort} />
        <Skeleton shape="title" className={styles.boneValue} />
        <Skeleton className={styles.boneMid} />
        <Skeleton shape="block" className={styles.sparkSkeleton} />
      </div>
      <div className={styles.quickSkeleton}>
        {[0, 1, 2, 3].map(i => (
          <Skeleton key={i} shape="block" className={styles.boneTile} />
        ))}
      </div>
      <div className={styles.glance}>
        <Skeleton shape="block" />
        <Skeleton shape="block" />
      </div>
      <div className={styles.boneTall}>
        <CoinChart />
      </div>
    </SkeletonGroup>
  );
}

/** Desktop dashboard while the summary loads: four tiles over two chart cards. */
export function DesktopDashboardSkeleton() {
  return (
    <SkeletonGroup label="Loading dashboard" className={styles.desktop}>
      <div className={styles.desktopTiles}>
        {[0, 1, 2, 3].map(i => (
          <Skeleton key={i} shape="block" className={styles.boneStat} />
        ))}
      </div>
      <div className={styles.desktopPair}>
        <div className={styles.boneChart}>
          <CoinChart />
        </div>
        <div className={styles.boneChart}>
          <CoinChart />
        </div>
      </div>
    </SkeletonGroup>
  );
}
