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

## Marking screens (`pages/AttendancePage.tsx`, `components/attendance/`)

- `/attendance`, nav "Attendance" (Business group), owner and manager only: the nav item is
  `managersOnly` and filtered by `shell/useNavGroups.ts` (sidebar, phone Menu, Home row); other
  roles get "You don't have access to attendance". The day is `?date=YYYY-MM-DD` (default
  today in IST, `utils/istDay.ts`).
- `WeekStrip`: month input, previous / next week, Monday–Sunday buttons; red dot = someone
  absent / half day / leave, blue dot = overtime; default-policy offs and holidays dimmed; swipe
  moves a week. Then a holiday notice, the day totals and one row per employee (`TeamDayList`).
- `MarkButtons` (P / A / ½ / +): a tap saves at once; tapping the marked status clears it; an
  unmarked working day shows P pressed (implicit present, tapping it does nothing); an off day
  shows "Off" and P marks it worked. Leave shows as a chip, overtime as `3h`.
- `DaySheet` ("+", or a calendar day): status, overtime stepper (0–24 in half hours, 1h–4h and
  Full shift chips), note, Save / Clear mark. Overtime on an unmarked day saves `present`.
- Saving: `bulkMarkAttendance` (`PUT /attendance/bulk`) patches cached team days at once and puts
  them back if it fails (error toast, no Undo); success toasts "Ravi marked absent" with Undo,
  which re-sends the row's previous mark (`useSaveMarks`, `restoreEntry`). It invalidates the
  marks, each employee's month, `Dashboard` and `AuditLog`, not the day itself.
- "Mark all present" (header) clears every mark of the day after a confirm (Undo restores).
- `EmployeeMonth`: month totals (worked, overtime, due, policy), a Monday-first grid with tags
  A, ½, L / UL (unpaid leave), W (off day worked), +h, holiday name (full wording in each day's
  accessible name); off days hatched, future days disabled. Long-press (500 ms) or Shift+click
  starts a selection; the kit `BulkActionBar` sets Present / Absent / Half day / Leave / Clear
  marks in one call; Esc ends it.
- From 1024px the page puts the team list and the selected employee's month side by side
  (`?employee=`). With focus in the list: ↑/↓ move, P / A / H / L set (same toggle rule),
  digits set overtime hours (0 clears); keys never fire while typing.

## Data

`api/payPolicyApi.ts` (tag `PayPolicy`), `api/holidayApi.ts` (tag `Holiday`); their mutations
also invalidate `Employee`/`Attendance`/`Dashboard` (salaries move) and `AuditLog`. Employee
create/update also invalidate `Attendance`, `Dashboard` and `PayPolicy` (pay and counts move). Test
defaults in `test/msw/handlers.ts` return empty lists for both. `api/attendanceApi.ts` adds
`getTeamDay`, `getAttendanceMarks`, `getEmployeeMonth` and `bulkMarkAttendance` (tag
`Attendance` ids `day-<date>`, `MARKS`, `<employeeId>`).
