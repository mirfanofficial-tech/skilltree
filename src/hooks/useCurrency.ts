import { useQuery } from '@tanstack/react-query';
import { catalogService } from '@/services/catalogService';

/** The platform currency from public settings, used for totals that span many orders. */
export function useCurrency(): string {
  const { data } = useQuery({
    queryKey: ['settings', 'public'],
    queryFn: catalogService.publicSettings,
  });
  return data?.currency ?? 'PKR';
}
