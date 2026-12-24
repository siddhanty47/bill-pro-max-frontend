# Attendance and pay policies (UI)

Screens for pay policies, holidays and the salary breakdown they drive. Rules, maths and API:
backend `docs/features/attendance.md`.

## Team › Pay policies (`pages/team/PayPoliciesTab.tsx`)

- Shown to owners and managers only (`TeamPage`, `canManageEmployees`): the tab list is
  `Manage employees · Pay policies · Holidays · Invite`; other roles keep `Manage employees · Invite`.
  On these two tabs the page header has no primary button; each tab has its own "Add".
- Table `Pay policies`: name with a `Default` chip (success tone) or `Archived`, pay
  (Monthly/Daily), weekly off, overtime, off day worked, paid leave, employee count; phone list
  shows name, chip, overtime, then pay · offs · leave · employees. Row actions: Edit; Make default
  and Archive (not on the default, which has no menu); Unarchive (archived rows). "Show archived"
  checkbox sends `includeArchived=true`.
- Add/edit in `FormDialog` (`components/forms/PayPolicyForm.tsx`, submit "Save policy", toast
  "Pay policy saved"). Fields: name; pay (Monthly/Daily segmented); shift hours (1–24); weekly
  off (seven pressed/unpressed day buttons, Sun–Sat); overtime pay kind + value (hidden for
  "No overtime pay", 1×/1.5×/2× chips for multipliers); off day or holiday worked kind + value
  (chips for the multiplier); paid leave days per year/month, "Carry unused leave into next
  year" + "Carry up to (days)". Multipliers at most 5. A preview lists the rules in words with a
  worked rate for multipliers at a ₹600 day wage.

## Team › Holidays (`pages/team/HolidaysTab.tsx`)

- Year select (this year ± 1) loads `from=YYYY-01-01&to=YYYY-12-31`. Inline add (date + name +
  "Add holiday"; both needed: "Pick a date and a name"; server 409 shown in a danger `Notice`).
  Rows show "Fri, 25 Dec 2026" and the name; delete after a confirm dialog.

## Copy (`pages/team/policySummary.ts`)

`policySummary(rules, sample?)` → `{ offs, overtime, offDay, leave }`: "Sun off" / "Fri, Sat off"
/ "No weekly off"; "No overtime pay", "₹50 / hour", "1.5 × hourly wage", "₹400 per extra
shift", "1 × day wage per extra shift" (with `sample.dayWage`, multipliers add "(₹100/h)" /
"(₹600/shift)"); "Off day worked: ₹500 / day" / "Off day worked: 2 × day wage"; "No paid
leave", "12 paid leave / year", "1 paid leave / month, carry up to 6". `holidayDate(day)` →
"Fri, 25 Dec 2026".

## Employee form (`components/forms/EmployeeForm.tsx`)

- No active policies → unchanged (salary type, amount, overtime rate / hr): built-in Standard.
- With policies → "Pay policy" select (default preselected on create; "Standard (built-in)" offered
  only when editing an employee not on a policy, and then the old salary fields show). The amount
  is "Monthly salary (₹)" or "Daily wage (₹)" by the policy's pay type; the policy's rules are
  listed under it. "Override for this employee" (collapsed) holds the overtime value (label by
  kind, hidden for no overtime), the off-day value and paid leave days / year|month; placeholders
  show the policy numbers. Payload: `payPolicyId`, the amount, `overrides` (on edit blanks are
  sent as `null` to clear; on create only filled ones); no `salaryType` / `overtimeRatePerHour`.
  An override on a multiplier kind above 5 is refused on save ("A multiplier can be at most 5").
  Policies load with `includeArchived` so an employee on an archived policy keeps it on edit.
- "Linked login" select: None + members no other employee holds ("Name (email)"); sends
  `memberUserId` (omitted for None on create, `null` on edit to unlink). The server's
  "already linked" message shows in the dialog's error line.

## Employee page (`pages/EmployeeDetailPage.tsx`)

- Salary details: "Pay policy" name, then weekly off, overtime and paid leave with the employee's
  overrides applied; "Overtime rate per hour" only for built-in Standard.
- Salary tab: Attendance adds "Off days worked", "Paid leave", "Unpaid leave", "Absent" and
  "Leave left: L of A" (when the policy grants leave). Breakdown rows: `Base (N days worked + P
  paid leave of W)` (monthly) or `Base (N days worked × ₹rate)` (daily), `Off days worked (n ×
  ₹per day)` when any, `Overtime (h h × ₹/h)` (or `Overtime (h h)` for shift rules), `Total pay`.
  A response without `workedDays` (older backend) keeps the original labels. The Breakdown card
  is `components/attendance/SalaryBreakdownLines.tsx`, shared with the Attendance tab.
- Attendance tab: `EmployeeMonth` (below); its Pay salary opens the Salary tab for that month.
- Basic information: "Linked login" (member name, "A former member", or Not added).

## Marking screens (`pages/AttendancePage.tsx`, `components/attendance/`)

- `/attendance`, nav "Attendance" (Business group), owner and manager only: the nav item is
  `managersOnly` and filtered by `shell/useNavGroups.ts` (sidebar, phone Menu, Home row); other
  roles get "You don't have access to attendance". The day is `?date=YYYY-MM-DD` (default
  today in IST, `utils/istDay.ts`).
- Day / Requests are kit `SwipeTabs` (a touch swipe on the panel switches tab; the panel slides).
- `WeekStrip`: kit `MonthInput` (picking a month selects its 1st), previous / next week,
  Monday–Sunday buttons; red dot = someone absent / half day / leave, blue dot = overtime;
  default-policy offs and holidays dimmed. A touch swipe on the strip moves a week (the days
  follow the finger; the strip is `data-no-swipe`, so the tab swipe leaves it alone) and a new
  week slides in from the side it comes from (`SlideView`). Then a holiday notice, the day totals and one row per employee (`TeamDayList`).
- `MarkButtons` (P / A / ½ / +): a tap saves at once; tapping the marked status clears it; an
  unmarked working day shows P pressed (implicit present, tapping it does nothing); an off day
  shows "Off" and P marks it worked. Leave shows as a chip, overtime as `3h`.
- `DaySheet` ("+", or a calendar day): status, overtime stepper (0–24 in half hours, 1h–4h and
  Full shift chips), note, Save / Clear mark. Overtime on an unmarked day saves `present`. The
  overtime controls show only for Present or an unmarked day; another status resets hours to 0
  and saves 0 (the backend rejects overtime on a non-present mark).
- Saving: `bulkMarkAttendance` (`PUT /attendance/bulk`) patches cached team days at once and puts
  them back if it fails (error toast, no Undo); success toasts "Ravi marked absent" with Undo,
  which re-sends the row's previous mark (`useSaveMarks`, `restoreEntry`). It invalidates the
  marks, each employee's month, `Dashboard` and `AuditLog`, not the day itself.
- There is no "Mark all present": an unmarked working day already counts as present, so clearing
  a day is done per row (or with the month grid's Clear marks).
- `EmployeeMonth`: month totals (worked, overtime, due, policy), a Monday-first grid with tags
  A, ½, L / UL (unpaid leave), W (off day worked), +h, holiday name (full wording in each day's
  accessible name); off days hatched, future days disabled. Long-press (500 ms) or Shift+click
  starts a selection; the kit `BulkActionBar` sets Present / Absent / Half day / Leave / Clear
  marks in one call; Esc ends it.
- From 1024px the page puts the team list and the selected employee's month side by side
  (`?employee=`). With focus in the list: ↑/↓ move, P / A / H / L set (same toggle rule),
  digits set overtime hours and mark the row present (0 clears hours); keys never fire while typing.

## Requests (`components/attendance/RequestsList.tsx`, `RequestCard.tsx`, `RequestSheet.tsx`)

- `/attendance` has tabs Day / Requests (`?tab=requests`); the Requests tab count is the pending
  requests the user can decide (`GET /attendance-requests/pending-count`). `RequestsList`:
  Pending / All, one `RequestCard` per request (employee, `26–28 Dec`, asked mark, `+2h overtime`,
  reason, who asked and when, decision line). Approve at once; Reject opens a dialog with an
  optional "Reason for rejecting". A 409 `REQUEST_NOT_PENDING` toasts "Someone already decided
  this request".
- Days with a pending request (`pendingRequestId`) get a dashed warning border and ", request
  pending" in their accessible name, in the team list (`MarkButtons pending`) and the month grid
  (`data-pending`). They can still be marked.
- `/my-attendance` (`pages/MyAttendancePage.tsx`, nav "My attendance", `linkedOnly`): any login
  linked to an employee. `EmployeeMonth readOnly` (data from `GET /my-attendance`, cells are list
  items, no sheet or selection), "Leave left: L of A", the month's requests (Cancel request while
  pending), and Request → `RequestSheet` (From / To, mark, overtime hours for one past-or-today
  present day, required reason; future dates offer only Leave). Server messages (window, overlap) show
  on the sheet. Not linked → "Your login isn't linked to an employee yet".
- The `employee` role (own attendance only): `/` goes to `/my-attendance`
  (`shell/EmployeeHome.tsx`), the nav shows only My attendance (`useNavGroups` via
  `useMyMembership` = `GET /members/me`), and `Layout` loads no nav counts or search index.
  Invite and member role pickers offer "Employee (own attendance only)".
- Notifications of type `attendance_request` open `/attendance?tab=requests` for owners and
  managers and `/my-attendance` for everyone else.

## Data

`api/payPolicyApi.ts` (tag `PayPolicy`), `api/holidayApi.ts` (tag `Holiday`); their mutations
also invalidate `Employee`/`Attendance`/`Dashboard` (salaries move) and `AuditLog`. Employee
create/update also invalidate `Attendance`, `Dashboard` and `PayPolicy` (pay and counts move). Test
defaults in `test/msw/handlers.ts` return empty lists for both. `api/attendanceApi.ts` adds
`getTeamDay`, `getAttendanceMarks`, `getEmployeeMonth` and `bulkMarkAttendance` (tag
`Attendance` ids `day-<date>`, `MARKS`, `<employeeId>`). `api/attendanceRequestApi.ts` (tag
`AttendanceRequest`): list, pending count, my attendance, create / cancel / approve / reject; every
mutation invalidates `AttendanceRequest`, all `Attendance`, `Dashboard`, `AuditLog` and
`Notification`. `memberApi.getMyMembership` (`GET /members/me`) feeds `hooks/useMyMembership.ts`.
