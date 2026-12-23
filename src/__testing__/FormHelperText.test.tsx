import { render, screen } from '@testing-library/react';
import React from 'react';
import { FormHelperText } from '../base/FormHelperText';

describe('FormHelperText', () => {
  it('renders its children', () => {
    render(<FormHelperText>Helper text</FormHelperText>);

    expect(screen.getByText('Helper text')).toBeTruthy();
  });

  it('forwards a ref to the default paragraph element', () => {
    const ref = React.createRef<HTMLParagraphElement>();

    render(<FormHelperText ref={ref}>Paragraph helper text</FormHelperText>);

    expect(ref.current).toBeInstanceOf(HTMLParagraphElement);
    expect(ref.current?.textContent).toBe('Paragraph helper text');
  });

  it('supports a custom component and forwards its ref', () => {
    const ref = React.createRef<HTMLSpanElement>();

    render(
      <FormHelperText component="span" ref={ref}>
        Span helper text
      </FormHelperText>
    );

    expect(screen.getByText('Span helper text').tagName).toBe('SPAN');
    expect(ref.current).toBeInstanceOf(HTMLSpanElement);
  });

  it('forwards MUI props including className and error state', () => {
    render(
      <FormHelperText data-testid="helper-text" className="custom-class" error>
        Error helper text
      </FormHelperText>
    );

    const element = screen.getByTestId('helper-text');
    expect(element.className).toContain('custom-class');
    expect(element.className).toContain('Mui-error');
  });
});
