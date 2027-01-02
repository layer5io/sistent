/* eslint-disable @typescript-eslint/no-explicit-any */
import { Alert, Button, Divider } from '../../base';
import { Modal, ModalBody, ModalButtonPrimary, ModalButtonSecondary, ModalFooter } from '../Modal';
import { TransferList } from '../TransferModal/TransferList';
import { ModalActionDiv } from './styles';
import type { AssignmentSaveStatus } from './types';

interface AssignmentModalProps {
  open: boolean;
  onClose: (e?: React.MouseEvent) => void;
  title: string;
  headerIcon: JSX.Element;
  name: string;
  assignableData: any[];
  handleAssignedData: (data: any) => void;
  originalAssignedData: any[];
  emptyStateIcon: JSX.Element;
  handleAssignablePage: () => void;
  handleAssignedPage: () => void;
  originalLeftCount: number;
  originalRightCount: number;
  onAssign: () => void;
  saveStatus?: AssignmentSaveStatus;
  unconfirmedUndo?: boolean;
  retryLoad?: () => void;
  disableTransfer: boolean;
  isAssignAllowed: boolean;
  isRemoveAllowed: boolean;
  helpText: string;
  showViews?: boolean;
  nameViews?: string;
  assignableViewsData?: any[];
  handleAssignedViewsData?: (data: any) => void;
  originalAssignedViewsData?: any[];

  emptyStateViewsIcon?: JSX.Element;
  handleAssignableViewsPage?: () => void;
  handleAssignedViewsPage?: () => void;
  originalLeftViewsCount?: number;
  originalRightViewsCount?: number;
  onAssignViews?: () => void;
  disableTransferViews?: boolean;
  isAssignAllowedViews?: boolean;
  isRemoveAllowedViews?: boolean;
}

const AssignmentModal: React.FC<AssignmentModalProps> = ({
  open,
  onClose,
  title,
  headerIcon,
  name,
  assignableData,
  handleAssignedData,
  originalAssignedData,
  emptyStateIcon,
  handleAssignablePage,
  handleAssignedPage,
  originalLeftCount,
  originalRightCount,
  onAssign,
  saveStatus = 'idle',
  unconfirmedUndo,
  retryLoad,
  disableTransfer,
  isAssignAllowed,
  isRemoveAllowed,
  helpText,
  showViews,
  nameViews,
  assignableViewsData,
  handleAssignedViewsData,
  originalAssignedViewsData,
  emptyStateViewsIcon,
  handleAssignableViewsPage,
  handleAssignedViewsPage,
  originalLeftViewsCount,
  originalRightViewsCount,
  isAssignAllowedViews = false,
  isRemoveAllowedViews = false
}) => {
  const saving = saveStatus === 'saving';
  return (
    <Modal
      open={open}
      closeModal={onClose}
      title={title}
      headerIcon={headerIcon}
      maxWidth="md"
      reactNode={undefined}
    >
      <ModalBody>
        <TransferList
          name={name}
          assignableData={assignableData}
          assignedData={handleAssignedData}
          originalAssignedData={originalAssignedData}
          emptyStateIconLeft={emptyStateIcon}
          emtyStateMessageLeft={`No ${name.toLowerCase()} available`}
          emptyStateIconRight={emptyStateIcon}
          emtyStateMessageRight={`No ${name.toLowerCase()} assigned`}
          assignablePage={handleAssignablePage}
          assignedPage={handleAssignedPage}
          originalLeftCount={originalLeftCount}
          originalRightCount={originalRightCount}
          leftPermission={!saving && isRemoveAllowed}
          rightPermission={!saving && isAssignAllowed}
          transferComponentType={''}
        />
        <Divider
          style={{
            margin: 'auto',
            width: '80%',
            marginTop: '22px',
            marginBottom: '22px'
          }}
        />
        {showViews && (
          <TransferList
            name={nameViews}
            assignableData={assignableViewsData || []}
            assignedData={handleAssignedViewsData || (() => {})}
            originalAssignedData={originalAssignedViewsData || []}
            emptyStateIconLeft={emptyStateViewsIcon || <></>}
            emtyStateMessageLeft={`No views available`}
            emptyStateIconRight={emptyStateViewsIcon || <></>}
            emtyStateMessageRight={`No views assigned`}
            assignablePage={handleAssignableViewsPage || (() => {})}
            assignedPage={handleAssignedViewsPage || (() => {})}
            originalLeftCount={originalLeftViewsCount ?? 0}
            originalRightCount={originalRightViewsCount ?? 0}
            leftPermission={!saving && isRemoveAllowedViews}
            rightPermission={!saving && isAssignAllowedViews}
            transferComponentType={''}
          />
        )}
      </ModalBody>
      {retryLoad || unconfirmedUndo ? (
        <Alert
          severity="warning"
          action={
            retryLoad && (
              <Button color="inherit" size="small" disabled={saving} onClick={retryLoad}>
                Retry loading
              </Button>
            )
          }
        >
          {unconfirmedUndo
            ? 'A previous change is unconfirmed. Load more items or refresh the lists before saving.'
            : 'Could not load the list. Your changes are still here.'}
        </Alert>
      ) : saveStatus === 'error' && !disableTransfer ? (
        <Alert severity="error">Some changes could not be saved. Click Save to try again.</Alert>
      ) : null}
      <ModalFooter variant="filled" helpText={helpText}>
        <ModalActionDiv>
          <ModalButtonSecondary onClick={onClose} disabled={saving}>
            Cancel
          </ModalButtonSecondary>
          <ModalButtonPrimary onClick={onAssign} disabled={saving || disableTransfer}>
            {saving ? 'Saving…' : 'Save'}
          </ModalButtonPrimary>
        </ModalActionDiv>
      </ModalFooter>
    </Modal>
  );
};

export default AssignmentModal;
