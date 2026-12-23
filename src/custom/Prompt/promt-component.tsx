import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Checkbox, FormControlLabel, Typography } from '../../base';
import { useTheme } from '../../theme';
import { Modal, ModalBody, ModalButtonPrimary, ModalButtonSecondary, ModalFooter } from '../Modal';
import { ActionComponent, Subtitle } from './style';

/* Promt variants are used to define the color of the prompt button */
export const PROMPT_VARIANTS = {
  WARNING: 'warning',
  DANGER: 'error',
  SUCCESS: 'success',
  INFO: 'info'
} as const;

type PromptVariant = (typeof PROMPT_VARIANTS)[keyof typeof PROMPT_VARIANTS];

interface PromptProps {
  variant?: PromptVariant;
}

interface State {
  requestId: number;
  isOpen: boolean;
  title: string;
  subtitle?: string;
  primaryOption: string;
  showInfoIcon?: string;
  variant?: PromptVariant;
  headerIcon?: React.ReactNode;
  showCheckbox?: boolean;
  isChecked?: boolean;
}

interface ShowParams {
  title: string;
  subtitle: string;
  primaryOption: string;
  variant: PromptVariant;
  showInfoIcon?: string;
  showCheckbox?: boolean;
  headerIcon?: React.ReactNode;
}

export interface PromptRef {
  show: (params: ShowParams) => Promise<string>;
  getCheckboxState: () => boolean;
}

const PromptComponent = forwardRef<PromptRef, PromptProps>(({ variant }, ref) => {
  const [state, setState] = useState<State>({
    requestId: 0,
    isOpen: false,
    title: '',
    subtitle: '',
    primaryOption: '',
    showInfoIcon: '',
    variant,
    headerIcon: undefined,
    isChecked: false,
    showCheckbox: false
  });

  /* This ref stores the resolve function of the promise returned by show(),
     or null when no prompt is waiting for an answer. */
  const promiseInfoRef = useRef<{ requestId: number; resolve: (value: string) => void } | null>(
    null
  );
  const nextRequestIdRef = useRef(0);

  const theme = useTheme();

  /* Settle the pending show() promise, if any, exactly once. Clearing the
     ref before resolving keeps a second dismissal path from settling again. */
  const settle = (value: string, requestId?: number) => {
    const pending = promiseInfoRef.current;
    /* A handler rendered for an earlier prompt must not settle (or hide) a
       newer prompt that replaced it before React committed the new state. */
    if (!pending || (requestId !== undefined && pending.requestId !== requestId)) {
      return false;
    }
    promiseInfoRef.current = null;
    pending.resolve(value);
    return true;
  };

  /* This function is used to show the prompt */
  const show = (params: ShowParams) => {
    /* A prompt still waiting for an answer is dismissed by the new one, so
       settle it as cancelled instead of orphaning its promise. */
    settle('CANCEL');
    const requestId = ++nextRequestIdRef.current;
    return new Promise<string>((resolve) => {
      promiseInfoRef.current = { requestId, resolve };
      setState({
        ...params,
        requestId,
        isOpen: true,
        showInfoIcon: params.showInfoIcon || '',
        showCheckbox: !!params.showCheckbox
      });
    });
  };

  /* This function is used to hide the prompt */
  const hide = () => {
    setState((prevState) => ({ ...prevState, isOpen: false }));
  };

  /* Dismissal without choosing an option: backdrop click, Escape, and the
     close icon all reach Modal's closeModal, so settling here covers every
     dismissal path the same way the Cancel button does. */
  const dismiss = (requestId: number) => {
    if (settle('CANCEL', requestId)) {
      hide();
    }
  };

  /* If the host unmounts while a prompt is open, settle the pending
     promise as cancelled instead of leaving the caller waiting forever. */
  useEffect(
    () => () => {
      settle('CANCEL');
    },
    []
  );

  const handleCheckboxChange = () => {
    setState((prevState) => ({ ...prevState, isChecked: !prevState.isChecked }));
  };

  const getCheckboxState = () => {
    return !!state.isChecked;
  };

  useImperativeHandle(ref, () => ({
    show,
    getCheckboxState
  }));

  const {
    requestId,
    isOpen,
    primaryOption,
    title,
    subtitle,
    showInfoIcon,
    headerIcon,
    showCheckbox
  } = state;

  return (
    <Modal
      open={isOpen}
      closeModal={() => dismiss(requestId)}
      title={title}
      id="searchClick"
      headerIcon={headerIcon}
      reactNode={undefined}
      data-testid="prompt-modal"
    >
      {subtitle && (
        <ModalBody data-testid="prompt-body">
          <Subtitle
            id="alert-dialog-description"
            variant="body1"
            component="div"
            data-testid="prompt-subtitle"
          >
            <Typography
              variant="body1"
              component="div"
              style={{
                color: theme.palette.text.primary
              }}
            >
              {subtitle}
            </Typography>
          </Subtitle>
          {showCheckbox && (
            <FormControlLabel
              data-testid="prompt-checkbox-label"
              control={
                <Checkbox
                  checked={getCheckboxState()}
                  onChange={handleCheckboxChange}
                  color="primary"
                  data-testid="prompt-checkbox"
                />
              }
              label={<span style={{ fontSize: '1rem' }}>Do not show again</span>}
            />
          )}
        </ModalBody>
      )}
      <ModalFooter variant="filled" helpText={showInfoIcon} data-testid="prompt-footer">
        <ActionComponent data-testid="prompt-actions">
          <ModalButtonSecondary
            data-testid="prompt-secondary-button"
            onClick={() => dismiss(requestId)}
          >
            Cancel
          </ModalButtonSecondary>
          <ModalButtonPrimary
            data-testid="prompt-primary-button"
            onClick={() => {
              if (settle(primaryOption, requestId)) {
                hide();
              }
            }}
            style={
              state.variant && {
                backgroundColor: theme.palette.background[state.variant]?.default,
                textTransform: 'capitalize'
              }
            }
            type="submit"
          >
            {primaryOption}
          </ModalButtonPrimary>
        </ActionComponent>
      </ModalFooter>
    </Modal>
  );
});

PromptComponent.displayName = 'PromptComponent';

export default PromptComponent;
