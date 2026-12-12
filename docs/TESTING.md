# Testing

The repository snapshot plus RC patches contains 34 `*.integration.ts` files. The developer reported 33/33 passing before the intelligence suite was added, then confirmed the corrected intelligence suite. The first intelligence run passed 16 HTTP checks but failed a final count assertion (14 expected); the local correction was reported complete. The final RC3 run was acknowledged by the developer without detailed output. No independent execution is claimed.

## Repeatable checks

```powershell
npm run db:validate
npm run db:status
npm run typecheck:api
npm run build:api
npm run build --workspace @nero-business/web
npm audit
```

Use a dedicated local test database with matching configuration, migrations and seeded permissions. Keep Docker and Mailpit running. Do not use production or customer data.

```powershell
$tests = Get-ChildItem apps/api/src/tests -Filter '*.integration.ts' -File
$failed = @()
foreach ($test in $tests) {
  npm exec --workspace @nero-business/api -- tsx "src/tests/$($test.Name)"
  if ($LASTEXITCODE -ne 0) { $failed += $test.Name }
}
if ($failed.Count) { throw ($failed -join ', ') }
Write-Host "Passed: $($tests.Count)"
```

Coverage includes authentication, sessions, authorization, organization operations, commercial and financial operations, enterprise management and intelligence. Manual Google sign-in and email verification were reported successful. Remaining: automated browser tests, forecast-specific edge cases, mobile/accessibility audit, load tests and deployment smoke tests. A passing suite count is not a code coverage percentage.
