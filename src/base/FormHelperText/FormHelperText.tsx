import MuiFormHelperText, {
  type FormHelperTextProps as MuiFormHelperTextProps,
  type FormHelperTextTypeMap
} from '@mui/material/FormHelperText';
import type { OverridableComponent } from '@mui/material/OverridableComponent';
import React from 'react';

export type SistentFormHelperTextProps<
  D extends React.ElementType = FormHelperTextTypeMap['defaultComponent'],
  P extends object = object
> = MuiFormHelperTextProps<D, P>;

type FormHelperTextComponent = OverridableComponent<FormHelperTextTypeMap> & {
  displayName?: string;
};

export const FormHelperText: FormHelperTextComponent = React.forwardRef<
  HTMLParagraphElement,
  SistentFormHelperTextProps
>(({ children, ...props }, ref: React.Ref<HTMLElement>) => {
  return (
    <MuiFormHelperText {...props} ref={ref as React.Ref<HTMLParagraphElement>}>
      {children}
    </MuiFormHelperText>
  );
}) as FormHelperTextComponent;

FormHelperText.displayName = 'FormHelperText';

export default FormHelperText;
