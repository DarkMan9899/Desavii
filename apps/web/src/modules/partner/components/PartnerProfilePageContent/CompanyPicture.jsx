/** One picture of the company, with the button that replaces it. */

import { useRef } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Button } from '@desavii/ui/components/primitives';
import useWorkspaceAction from '../../../../hooks/useWorkspaceAction.js';
import { useToast } from '../../../../contexts/ToastContext.jsx';
import {
  findPictureIssue,
  PICTURE_MIME_TYPES,
} from '../../../../utils/pictureFile.js';
import styles from './CompanyPicture.module.scss';

export default function CompanyPicture({
  title,
  hint,
  uploadLabel,
  successMessage,
  onUpload,
  isUploading,
  canManage,
  children,
}) {
  const { t } = useTranslation();
  const runAction = useWorkspaceAction();
  const { showToast } = useToast();
  const inputRef = useRef(null);

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    // The same file can be chosen again after a failure.
    // eslint-disable-next-line no-param-reassign -- the input's own way to forget its file
    event.target.value = '';
    if (!file) return;
    if (findPictureIssue(file)) {
      showToast(t('partner.profile.uploadValidationError'), {
        variant: 'danger',
      });
      return;
    }
    runAction({
      perform: () => onUpload(file),
      successMessage,
      errorMessage: t('partner.profile.uploadError'),
    });
  }

  return (
    <div className={styles.picture}>
      <div className={styles.text}>
        <h3 className={styles.title}>{title}</h3>
        {canManage && <p className={styles.hint}>{hint}</p>}
      </div>
      {children}
      {canManage && (
        <>
          <Button
            variant="secondary"
            size="sm"
            loading={isUploading}
            onClick={() => inputRef.current?.click()}
          >
            {uploadLabel}
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept={PICTURE_MIME_TYPES.join(',')}
            hidden
            onChange={handleFileChange}
          />
        </>
      )}
    </div>
  );
}

CompanyPicture.propTypes = {
  title: PropTypes.string.isRequired,
  hint: PropTypes.string.isRequired,
  uploadLabel: PropTypes.string.isRequired,
  successMessage: PropTypes.string.isRequired,
  onUpload: PropTypes.func.isRequired,
  isUploading: PropTypes.bool.isRequired,
  canManage: PropTypes.bool.isRequired,
  // The picture as it is now.
  children: PropTypes.node.isRequired,
};
