import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { forwardRef, useImperativeHandle } from 'react';
import { SistentThemeProvider } from '../theme';

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}));

jest.mock('remark-gfm', () => ({
  __esModule: true,
  default: () => {}
}));

jest.mock('rehype-raw', () => ({
  __esModule: true,
  default: () => {}
}));

// Confirm the removal prompt straight away.
jest.mock('../custom/Prompt', () => {
  const MockPrompt = forwardRef((_props, ref) => {
    useImperativeHandle(ref, () => ({ show: () => Promise.resolve('Proceed') }));
    return null;
  });
  MockPrompt.displayName = 'MockPrompt';
  return {
    __esModule: true,
    default: MockPrompt,
    PromptComponent: MockPrompt,
    PROMPT_VARIANTS: { DANGER: 'danger' }
  };
});

// Render only the actions cell of each row.
jest.mock('../custom/ResponsiveDataTable', () => ({
  __esModule: true,
  IconWrapper: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  default: ({
    columns,
    data
  }: {
    columns: {
      name: string;
      options?: { customBodyRender?: (value: unknown, meta: unknown) => React.ReactNode };
    }[];
    data: Record<string, unknown>[];
  }) => {
    const actions = columns.find((col) => col.name === 'actions');
    return (
      <div>
        {data.map((row, rowIndex) => (
          <div key={rowIndex}>
            {actions?.options?.customBodyRender?.(undefined, {
              rowIndex,
              rowData: columns.map((col) => row[col.name])
            })}
          </div>
        ))}
      </div>
    );
  }
}));

import UsersTable from '../custom/UsersTable/UsersTable';

const user = {
  userId: 'user-1',
  email: 'jane@example.com',
  username: 'jane',
  firstName: 'Jane',
  lastName: 'Doe',
  roleNames: []
};

const renderTable = (rejection: unknown) => {
  const handleError = jest.fn();
  const handleInfo = jest.fn();
  const handleSuccess = jest.fn();
  const removeUserFromTeam = jest.fn(() => ({
    unwrap: () => Promise.reject(rejection)
  }));

  render(
    <SistentThemeProvider>
      <UsersTable
        teamID="team-1"
        org_id="org-1"
        useGetUsersForOrgQuery={() => ({ data: { data: [user], totalCount: 1 } })}
        useRemoveUserFromTeamMutation={() => [removeUserFromTeam]}
        useNotificationHandlers={() => ({ handleError, handleInfo, handleSuccess })}
        isRemoveFromTeamAllowed
        isEditUserAllowed={false}
        handleEditUser={() => () => {}}
      />
    </SistentThemeProvider>
  );

  return { handleError, handleInfo, handleSuccess, removeUserFromTeam };
};

// Editing is not allowed, so the remove icon is the only button in the row.
const clickRemove = () => fireEvent.click(screen.getByRole('button'));

describe('UsersTable remove from team', () => {
  it('shows the server message as an error when the mutation rejects with a 403', async () => {
    const { handleError, handleInfo, removeUserFromTeam } = renderTable({
      status: 403,
      data: { message: 'x' }
    });

    clickRemove();

    await waitFor(() => expect(handleError).toHaveBeenCalledWith('x'));
    expect(handleInfo).not.toHaveBeenCalled();
    expect(removeUserFromTeam).toHaveBeenCalledWith({
      orgId: 'org-1',
      teamId: 'team-1',
      userId: 'user-1'
    });
  });

  it('shows a 404 as info', async () => {
    const { handleError, handleInfo } = renderTable({
      status: 404,
      data: { message: 'User is not in this team' }
    });

    clickRemove();

    await waitFor(() => expect(handleInfo).toHaveBeenCalledWith('User is not in this team'));
    expect(handleError).not.toHaveBeenCalled();
  });

  it('falls back to a default message when the error has no body', async () => {
    const { handleError } = renderTable({ status: 'FETCH_ERROR', error: 'TypeError' });

    clickRemove();

    await waitFor(() =>
      expect(handleError).toHaveBeenCalledWith('Failed to remove user from team')
    );
  });
});
