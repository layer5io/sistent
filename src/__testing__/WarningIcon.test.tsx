import { render } from '@testing-library/react';
import { WarningIcon } from '../icons';

// Intent: a warning icon takes the color of the text beside it unless its consumer picks a fill.
// With no fill at all, an SVG paints black and is hard to see on a dark surface.
describe('WarningIcon fill', () => {
  it('follows the surrounding text color when no fill is passed', () => {
    const { container } = render(<WarningIcon />);

    expect(container.querySelector('svg')!.getAttribute('fill')).toBe('currentColor');
  });

  it('paints the fill its consumer passes', () => {
    const { container } = render(<WarningIcon fill="#ffffff" />);

    expect(container.querySelector('svg')!.getAttribute('fill')).toBe('#ffffff');
  });
});
