import clsx from 'clsx';
import { useCountUp } from '@/hooks/useCountUp';

export function CountUp({
  value,
  decimals = 0,
  format,
  className,
}: {
  value: number;
  decimals?: number;
  format?: (value: number) => string;
  className?: string;
}) {
  const { ref, value: current } = useCountUp(value);

  return (
    <span ref={ref} className={clsx('tabular-nums', className)}>
      {format ? format(current) : current.toFixed(decimals)}
    </span>
  );
}
