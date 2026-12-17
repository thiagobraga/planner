import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiUpdatePreferences } from '../api/client';
import type { Preferences } from '../types/api';
import type { VisibilityPreferenceUpdate } from '../types/hooks';

export function useTaskVisibilityPreferences(preferences: Preferences | undefined, onUpdated?: () => void) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ key, value }: VisibilityPreferenceUpdate) => apiUpdatePreferences({ [key]: value }),
    onMutate: async ({ key, value }) => {
      await queryClient.cancelQueries({ queryKey: ['preferences'] });
      const previous = queryClient.getQueryData<Preferences>(['preferences']);
      if (previous) {
        queryClient.setQueryData<Preferences>(['preferences'], { ...previous, [key]: value });
      }
      return { previous };
    },
    onError: (_error, _update, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['preferences'], context.previous);
      }
    },
    onSuccess: (nextPreferences, { key }) => {
      queryClient.setQueryData(['preferences'], nextPreferences);
      if (key === 'moveCompletedToEnd') return;
      queryClient.invalidateQueries({ queryKey: ['inbox'] });
      queryClient.invalidateQueries({ queryKey: ['collection'] });
      onUpdated?.();
    },
  });

  return {
    preferences,
    isPending: mutation.isPending,
    setHideCompletedTasks: (value: boolean) =>
      mutation.mutate({ key: 'hideCompletedTasks', value }),
    setShowNotes: (value: boolean) =>
      mutation.mutate({ key: 'showNotes', value }),
    setMoveCompletedToEnd: (value: boolean) =>
      mutation.mutate({ key: 'moveCompletedToEnd', value }),
  };
}
