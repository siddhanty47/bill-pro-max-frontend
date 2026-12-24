import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { http } from 'msw';
import { Route, Routes } from 'react-router-dom';
import { EmployeeHome } from './EmployeeHome';
import { renderWithProviders, signedIn } from '../../test/render';
import { server } from '../../test/msw/server';
import { apiUrl, ok } from '../../test/msw/handlers';

function render(role: string) {
  server.use(
    http.get(apiUrl('/businesses/biz-1/members/me'), () =>
      ok({ role, userId: 'u1', employeeId: 'e1' })
    )
  );
  renderWithProviders(
    <Routes>
      <Route
        path="/"
        element={
          <EmployeeHome>
            <div>dashboard</div>
          </EmployeeHome>
        }
      />
      <Route path="/my-attendance" element={<div>my attendance</div>} />
    </Routes>,
    { preloadedState: signedIn(), route: '/' }
  );
}

describe('EmployeeHome', () => {
  it('sends the employee role to My attendance', async () => {
    render('employee');
    expect(await screen.findByText('my attendance')).toBeInTheDocument();
  });

  it('shows the dashboard to everyone else', async () => {
    render('staff');
    expect(await screen.findByText('dashboard')).toBeInTheDocument();
  });
});
