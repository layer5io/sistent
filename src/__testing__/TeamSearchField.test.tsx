import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React, { useState } from 'react';
import TeamSearchField, {
  Team
} from '../custom/DashboardWidgets/GettingStartedWidget/TeamSearchField';
import { SistentThemeProvider } from '../theme';

const renderWithTheme = (ui: React.ReactElement) =>
  render(<SistentThemeProvider>{ui}</SistentThemeProvider>);

describe('TeamSearchField', () => {
  const mockTeams = [
    { id: 'team-1', name: 'Alpha Team' },
    { id: 'team-2', name: 'Beta Team' }
  ];

  const mockUseLazyGetTeamsQuery = () => [
    jest.fn().mockReturnValue({
      unwrap: () => Promise.resolve({ teams: mockTeams })
    }),
    { isLoading: false }
  ];

  const mockUseNotificationHandlers = () => ({
    handleError: jest.fn()
  });

  const WrapperComponent: React.FC<{ initialTeams?: Team[] }> = ({ initialTeams = [] }) => {
    const [teams, setTeams] = useState<Team[]>(initialTeams);

    return (
      <TeamSearchField
        teamsData={teams}
        setTeamsData={setTeams}
        orgID="test-org"
        useLazyGetTeamsQuery={mockUseLazyGetTeamsQuery}
        useNotificationHandlers={mockUseNotificationHandlers}
      />
    );
  };

  it('renders the team search field input', () => {
    renderWithTheme(<WrapperComponent />);
    expect(screen.getByLabelText('Add Team')).not.toBeNull();
  });

  it('renders existing teams as chips', () => {
    renderWithTheme(<WrapperComponent initialTeams={[{ id: 'team-1', name: 'Alpha Team' }]} />);
    expect(screen.getByText('Alpha Team')).not.toBeNull();
  });

  it('filters out already-selected teams from suggestions list', async () => {
    renderWithTheme(<WrapperComponent initialTeams={[{ id: 'team-1', name: 'Alpha Team' }]} />);

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Team' } });

    await waitFor(
      () => {
        expect(screen.queryByRole('listbox')).not.toBeNull();
      },
      { timeout: 1500 }
    );

    const listbox = screen.getByRole('listbox');
    expect(within(listbox).queryByText('Beta Team')).not.toBeNull();
    expect(within(listbox).queryByText('Alpha Team')).toBeNull();
  });

  it('removes a selected team from available options when picked', async () => {
    renderWithTheme(<WrapperComponent />);

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'Team' } });

    await waitFor(
      () => {
        expect(screen.queryByRole('listbox')).not.toBeNull();
      },
      { timeout: 1500 }
    );

    let listbox = screen.getByRole('listbox');
    expect(within(listbox).queryByText('Alpha Team')).not.toBeNull();
    expect(within(listbox).queryByText('Beta Team')).not.toBeNull();

    // Select Alpha Team
    fireEvent.click(within(listbox).getByText('Alpha Team'));

    // Assert it now renders as a chip
    expect(screen.getByText('Alpha Team')).not.toBeNull();

    // Open options again and assert Alpha Team is excluded
    fireEvent.change(input, { target: { value: 'Team' } });

    await waitFor(
      () => {
        expect(screen.queryByRole('listbox')).not.toBeNull();
      },
      { timeout: 1500 }
    );

    listbox = screen.getByRole('listbox');
    expect(within(listbox).queryByText('Beta Team')).not.toBeNull();
    expect(within(listbox).queryByText('Alpha Team')).toBeNull();
  });

  it('drops suggestions that arrive after the organization changed', async () => {
    let answerFirst!: (value: { teams: Team[] }) => void;
    const getTeams = jest.fn(({ orgId }: { orgId: string }) => ({
      unwrap: () =>
        orgId === 'first-org'
          ? new Promise<{ teams: Team[] }>((resolve) => (answerFirst = resolve))
          : Promise.resolve({ teams: [mockTeams[1]] })
    }));
    const query = [getTeams];
    const handlers = { handleError: jest.fn() };
    const field = (orgID: string) => (
      <SistentThemeProvider>
        <TeamSearchField
          teamsData={[]}
          setTeamsData={jest.fn()}
          orgID={orgID}
          useLazyGetTeamsQuery={() => query}
          useNotificationHandlers={() => handlers}
        />
      </SistentThemeProvider>
    );
    const { rerender } = render(field('first-org'));
    await waitFor(() => expect(getTeams).toHaveBeenCalledTimes(1));

    rerender(field('second-org'));
    fireEvent.mouseDown(screen.getByRole('combobox'));
    await screen.findByText('Beta Team');
    await act(async () => answerFirst({ teams: [mockTeams[0]] }));

    expect(screen.queryByText('Beta Team')).not.toBeNull();
    expect(screen.queryByText('Alpha Team')).toBeNull();
  });

  it("reports the server's reason when the team search is refused", async () => {
    const handleError = jest.fn();
    const refusedQuery = () => [
      jest.fn().mockReturnValue({
        unwrap: () => Promise.reject({ status: 403, data: { error: 'Not a member of this org' } })
      })
    ];
    const Refused = () => {
      const [teams, setTeams] = useState<Team[]>([]);
      return (
        <TeamSearchField
          teamsData={teams}
          setTeamsData={setTeams}
          orgID="test-org"
          useLazyGetTeamsQuery={refusedQuery}
          useNotificationHandlers={() => ({ handleError })}
        />
      );
    };
    renderWithTheme(<Refused />);

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Team' } });

    await waitFor(() => expect(handleError).toHaveBeenCalledWith('Not a member of this org'), {
      timeout: 1500
    });
  });
});
