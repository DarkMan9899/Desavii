/**
 * Saves an application as a draft, and sends it for review. The first save
 * creates it. A draft that was saved but refused for review stays a draft.
 *
 * @param {number|undefined} applicationId - of the one in progress, if any.
 */

import { useState } from 'react';
import { useCreateApplicationMutation } from '../mutations/useCreateApplicationMutation.js';
import { useSubmitApplicationMutation } from '../mutations/useSubmitApplicationMutation.js';
import { useUpdateApplicationMutation } from '../mutations/useUpdateApplicationMutation.js';

export default function useSaveApplication(applicationId) {
  const create = useCreateApplicationMutation();
  const update = useUpdateApplicationMutation(applicationId);
  const submit = useSubmitApplicationMutation();
  // 'draft' | 'review' | null: which of the two buttons is working.
  const [running, setRunning] = useState(null);

  async function save(values) {
    if (applicationId) {
      await update.mutateAsync(values);
      return applicationId;
    }
    const { data } = await create.mutateAsync(values);
    return data.id;
  }

  const runAs = (kind, perform) => async (values) => {
    setRunning(kind);
    try {
      await perform(values);
    } finally {
      setRunning(null);
    }
  };

  return {
    running,
    saveDraft: runAs('draft', save),
    sendForReview: runAs('review', async (values) =>
      submit.mutateAsync(await save(values)),
    ),
  };
}
