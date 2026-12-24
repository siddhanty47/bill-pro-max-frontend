import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { EmployeeForm } from './EmployeeForm';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';
import type { Employee } from '../../types';

const member = (userId: string, name: string) => ({
  _id: `m-${userId}`,
  businessId: 'biz-1',
  userId,
  email: `${userId}@x.in`,
  name,
  role: 'employee',
  joinedAt: '2026-01-01',
});

const employee = (over: Partial<Employee>): Employee => ({
  _id: 'e1',
  businessId: 'biz-1',
  name: 'Ravi',
  type: 'worker',
  isActive: true,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  ...over,
});

function setup(initialData?: Employee) {
  server.use(
    http.get(apiUrl('/businesses/biz-1/members'), () =>
      ok([member('u-ravi', 'Ravi K'), member('u-sunil', 'Sunil'), member('u-taken', 'Mohan')])
    ),
    http.get(apiUrl('/businesses/biz-1/employees'), () =>
      HttpResponse.json({
        success: true,
        data: [employee({ _id: 'e9', name: 'Mohan', memberUserId: 'u-taken' })],
        pagination: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
      })
    ),
    http.get(apiUrl('/businesses/biz-1/pay-policies'), () => ok([]))
  );
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const utils = renderWithProviders(
    <EmployeeForm initialData={initialData} onSubmit={onSubmit} onCancel={vi.fn()} />,
    { preloadedState: signedIn() }
  );
  return { ...utils, onSubmit };
}

const login = () => screen.getByLabelText('Linked login');

describe('EmployeeForm linked login', () => {
  it('links a member, offering only logins no other employee holds', async () => {
    const { user, onSubmit } = setup();
    await user.type(screen.getByLabelText(/^name/i, { selector: '#emp-name' }), 'Ravi');
    await screen.findByRole('option', { name: 'Ravi K (u-ravi@x.in)' });
    expect(screen.queryByRole('option', { name: /Mohan/ })).toBeNull();
    await user.selectOptions(login(), 'u-ravi');
    await user.click(screen.getByRole('button', { name: /^add employee$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ name: 'Ravi', memberUserId: 'u-ravi' });
  });

  it('sends nothing when no login is picked on a new employee', async () => {
    const { user, onSubmit } = setup();
    await user.type(screen.getByLabelText(/^name/i, { selector: '#emp-name' }), 'Ravi');
    await user.click(screen.getByRole('button', { name: /^add employee$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('memberUserId');
  });

  it('unlinks with None', async () => {
    const { user, onSubmit } = setup(employee({ memberUserId: 'u-ravi' }));
    await screen.findByRole('option', { name: 'Ravi K (u-ravi@x.in)' });
    expect(login()).toHaveValue('u-ravi');
    await user.selectOptions(login(), '');
    await user.click(screen.getByRole('button', { name: /^update employee$/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ memberUserId: null });
  });
});
