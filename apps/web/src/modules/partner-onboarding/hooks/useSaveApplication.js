/**
 * Saves an application as a draft, and sends it for review. The first save
 * creates the company; `onCreated` then learns its id, also when it was
 * saved but refused for review: it stays a draft, and the next save must
 * change it instead of creating another.
 *
 * @param {number|undefined} applicationId - of the company, if it exists.
 * @param {(id: number) => void} onCreated
 */

import { useState } from 'react';
import { useCreateApplicationMutation } from '../mutations/useCreateApplicationMutation.js';
import { useSubmitApplicationMutation } from '../mutations/useSubmitApplicationMutation.js';
import { useUpdateApplicationMutation } from '../mutations/useUpdateApplicationMutation.js';

export default function useSaveApplication(applicationId, onCreated) {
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

  const runAs = (kind, next) => async (values) => {
    setRunning(kind);
    try {
      const id = await save(values);
      try {
        await next(id);
      } finally {
        if (!applicationId) onCreated(id);
      }
    } finally {
      setRunning(null);
    }
  };

  return {
    running,
    saveDraft: runAs('draft', async () => {}),
    sendForReview: runAs('review', (id) => submit.mutateAsync(id)),
  };
}
