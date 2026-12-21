import { useQuery } from '@tanstack/react-query';
import { catalogService } from '@/services/catalogService';

/** Cover images of the published courses by course id, for the student dashboard. */
export function useCourseThumbnails(): Map<string, string> {
  const { data } = useQuery({
    queryKey: ['courses', 'published', 'thumbnails'],
    queryFn: () => catalogService.courses({ publishedOnly: true }),
    staleTime: 5 * 60_000,
  });
  return new Map((data ?? []).flatMap((course) => (course.thumbnail ? [[course.id, course.thumbnail] as const] : [])));
}
