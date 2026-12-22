import { FilterSchema } from '../utils/typing.state';
import { getFilters } from '../utils/typing.utils';

const filterSchema: FilterSchema = {
  severity: { value: 'severity', multiple: true },
  status: { value: 'status' }
};

describe('getFilters', () => {
  it('reads one filter and its value', () => {
    expect(getFilters('status:open', filterSchema)).toEqual({ status: ['open'] });
  });

  it('collects every value of a multiple filter', () => {
    expect(getFilters('severity:high severity:low', filterSchema)).toEqual({
      severity: ['high', 'low']
    });
  });

  it('ignores the space the input leaves after a selected value', () => {
    // The typing filter appends the filter delimiter after a selected value, so
    // autoFilter and Enter both parse a string that ends in a space.
    expect(getFilters('severity:high ', filterSchema)).toEqual({ severity: ['high'] });
  });

  it('ignores repeated spaces between filters', () => {
    expect(getFilters('severity:high  status:open', filterSchema)).toEqual({
      severity: ['high'],
      status: ['open']
    });
  });

  it('returns no filters for an empty or blank input', () => {
    expect(getFilters('', filterSchema)).toEqual({});
    expect(getFilters(' ', filterSchema)).toEqual({});
  });
});
