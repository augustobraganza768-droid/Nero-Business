# Testing and Quality Assurance

## Testing Strategy

Nero Business includes 34 integration test suites designed to validate authentication, authorization, session management and business operations.

Testing combines local automated integration suites with manual cloud deployment checks.

## Integration Coverage

- User registration and authentication.
- Google authentication and account linking.
- Email verification.
- Password recovery and password changes.
- Login abuse protection.
- Recent authentication.
- Refresh token rotation.
- Session management and concurrency.
- Logout and session revocation.
- Cookie and CSRF protection.
- Role-based authorization.
- Privilege escalation protection.
- Organization management.
- Business operations.
- Commercial and financial operations.
- Enterprise management.
- Nero Intelligence.

## Local Validation Commands

Run the following commands from the repository root:

```powershell
npm run db:validate
npm run db:status
npm run typecheck:api
npm run build:api
npm run build --workspace @nero-business/web
npm audit
```

## Running Integration Tests

Use a dedicated local test database with the required migrations and seeded permissions.

Keep PostgreSQL and Mailpit running.

Never execute integration suites against the public demonstration database or real customer data.

```powershell
$tests = Get-ChildItem "apps/api/src/tests" -Filter "*.integration.ts" -File
$passed = 0
$failed = @()

foreach ($test in $tests) {
    Write-Host "Running: $($test.Name)"

    npm exec --workspace @nero-business/api -- tsx "src/tests/$($test.Name)"

    if ($LASTEXITCODE -eq 0) {
        $passed++
    } else {
        $failed += $test.Name
    }
}

Write-Host "Total: $($tests.Count)"
Write-Host "Passed: $passed"
Write-Host "Failed: $($failed.Count)"

if ($failed.Count -gt 0) {
    throw ($failed -join ", ")
}
```

## Recorded Local Results

| Validation | Result |
|---|---|
| Integration suites | 34/34 reported passing |
| TypeScript validation | Passed |
| Backend compilation | Passed |
| Frontend compilation | Passed |
| npm audit | Zero findings at time of testing |

Results were reported during development and are not independently certified.

## Cloud Functional Validation

The deployed application was manually checked for:

- Google sign-in.
- Email and password authentication.
- Password recovery.
- Organization creation.
- Customers and suppliers.
- Products and inventory.
- Sales and stock deduction.
- Financial entries and balances.
- Employee management.
- PDF and CSV reports.
- Notifications.
- Audit records.
- Executive intelligence.

## Cloud Security Validation

| Test | Observed Result |
|---|---|
| Unauthenticated organization access | HTTP 401 |
| Authorized product endpoint access | HTTP 200 |
| Unauthorized product endpoint access | HTTP 403 |
| Unauthorized origin request | HTTP 403 |
| Logout request | HTTP 204 |
| HTTP security headers | Present |
| Rate-limit headers | Present |
| Basic proxy behavior | Stable partition identifier |

The tenant isolation HTTP test covered the product endpoint. Other authorization behavior was tested locally or through selected manual checks.

## Performance Measurements

Recorded on December 12, 2026.

Five sequential requests were performed against each health endpoint.

All values are in milliseconds.

| Request | API Health | Database Health |
|---|---:|---:|
| 1 | 543.24 | 234.15 |
| 2 | 170.41 | 484.22 |
| 3 | 167.76 | 173.74 |
| 4 | 169.88 | 180.83 |
| 5 | 171.65 | 172.19 |
| Average | 244.59 | 249.03 |
| Minimum | 167.76 | 172.19 |
| Maximum | 543.24 | 484.22 |

These measurements represent end-to-end response times from a single client.

They do not establish database query latency in isolation, production capacity, concurrent throughput or service availability guarantees.

## Future Testing

- Automated end-to-end browser testing.
- Comprehensive endpoint authorization coverage.
- Accessibility and mobile device audits.
- Concurrent request and load testing.
- Stress testing.
- Financial projection edge cases.
- Automated deployment smoke tests.
- Backup and recovery validation.
- Continuous integration quality gates.

A passing integration suite count is not a code coverage percentage or a guarantee that the application is free from defects.