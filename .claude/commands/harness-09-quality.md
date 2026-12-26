# Quality & Security Analysis

Analyze test coverage, run tests, and perform security scanning.

## Context
- Read `.harness/state.yaml` for current state
- Read `.harness/requirements/*.yaml` for acceptance criteria
- Read `.harness/research/architecture.yaml` for project structure
- Check `.harness/quality/` for existing analysis

## Purpose
Comprehensive quality assurance:
- Coverage analysis (which acceptance criteria have tests)
- Test execution (run all tests, report results)
- Security analysis (scan for vulnerabilities)
- Quality recommendations

## Prerequisites
- Some requirements should be implemented
- Project should have testable code

## Telemetry
Record the test run and security scan as described in the Telemetry section of
`/harness-08-execute`, with `--stage quality`:
```
telemetry run test --scope full --stage quality -- <test command>
telemetry start security --stage quality
telemetry end <id> --result pass --findings <real issues found>
```
Always run these in full. The `checks` settings do not apply to this phase.

## Instructions

1. **Coverage Analysis**
   Analyze which acceptance criteria have corresponding tests.

   Create `.harness/quality/coverage-analysis.yaml`:
   ```yaml
   coverage_analysis:
     generatedAt: "2024-01-01T00:00:00Z"
     summary:
       total_criteria: 45
       covered: 32
       uncovered: 13
       coverage_percentage: 71.1

     by_requirement:
       - requirement: REQ-001
         title: "User Authentication"
         criteria:
           - id: AC-1
             description: "Users can register with email"
             verification_type: e2e
             has_test: true
             test_file: "e2e/auth/register.spec.ts"
           - id: AC-2
             description: "Users can login"
             verification_type: e2e
             has_test: true
             test_file: "e2e/auth/login.spec.ts"
           - id: AC-3
             description: "Password is hashed"
             verification_type: unit
             has_test: false
             recommendation: "Add unit test for password hashing"

     uncovered_criteria:
       - requirement: REQ-003
         criterion: AC-2
         description: "Error messages are user-friendly"
         verification_type: manual
         recommendation: "Consider adding visual regression test"

     recommendations:
       - priority: high
         description: "Add unit tests for password hashing in auth service"
         affected: ["REQ-001/AC-3"]
       - priority: medium
         description: "Add e2e tests for error handling flows"
         affected: ["REQ-003/AC-2", "REQ-005/AC-1"]
   ```

2. **Test Execution**
   Run all tests and collect results.

   Create `.harness/quality/test-results.yaml`:
   ```yaml
   test_results:
     executedAt: "2024-01-01T00:00:00Z"
     duration: "45.2s"

     summary:
       total: 127
       passed: 120
       failed: 5
       skipped: 2
       pass_rate: 94.5

     by_type:
       unit:
         total: 89
         passed: 87
         failed: 2
         skipped: 0
       e2e:
         total: 32
         passed: 28
         failed: 3
         skipped: 2
       integration:
         total: 6
         passed: 5
         failed: 0
         skipped: 0

     failures:
       - test: "auth.service.test.ts > hashPassword > should use bcrypt"
         type: unit
         error: "Expected bcrypt.hash to be called with 10 rounds"
         file: "packages/api/src/services/auth.service.test.ts"
         line: 45
         requirement: REQ-001
         criterion: AC-3

       - test: "login.spec.ts > should show error on invalid credentials"
         type: e2e
         error: "Timeout waiting for error message element"
         file: "e2e/auth/login.spec.ts"
         line: 78
         requirement: REQ-001
         criterion: AC-5

     skipped:
       - test: "payment.spec.ts > should process refund"
         reason: "Payment gateway not configured in test environment"

     performance:
       slowest_tests:
         - test: "dashboard.spec.ts > should load analytics"
           duration: "12.3s"
         - test: "search.spec.ts > should return results"
           duration: "8.7s"
   ```

3. **Security Analysis**
   Scan for security vulnerabilities.

   Create `.harness/quality/security-analysis.yaml`:
   ```yaml
   security_analysis:
     scannedAt: "2024-01-01T00:00:00Z"

     summary:
       total_issues: 8
       critical: 1
       high: 2
       medium: 3
       low: 2

     dependency_vulnerabilities:
       - package: "lodash"
         version: "4.17.19"
         severity: high
         vulnerability: "Prototype Pollution"
         cve: "CVE-2021-23337"
         fix: "Upgrade to 4.17.21"
         affected_files:
           - "package.json"

     code_issues:
       - severity: critical
         type: "SQL Injection"
         file: "apps/api/src/routes/search.ts"
         line: 45
         code: "db.query(`SELECT * FROM users WHERE name = '${input}'`)"
         recommendation: "Use parameterized queries"
         owasp: "A03:2021 Injection"

       - severity: high
         type: "XSS Vulnerability"
         file: "apps/web/src/components/Comment.tsx"
         line: 23
         code: "dangerouslySetInnerHTML={{ __html: comment.body }}"
         recommendation: "Sanitize HTML or use safe rendering"
         owasp: "A03:2021 Injection"

       - severity: medium
         type: "Hardcoded Secret"
         file: "apps/api/src/config.ts"
         line: 12
         code: "const API_KEY = 'sk-prod-xxxxx'"
         recommendation: "Move to environment variable"
         owasp: "A07:2021 Identification and Authentication Failures"

     configuration_issues:
       - severity: medium
         type: "Missing Security Headers"
         details: "X-Content-Type-Options header not set"
         recommendation: "Add helmet middleware"

       - severity: low
         type: "Verbose Error Messages"
         details: "Stack traces exposed in production errors"
         recommendation: "Sanitize error responses in production"

     recommendations:
       immediate:
         - "Fix SQL injection in search.ts (critical)"
         - "Upgrade lodash to 4.17.21"
       short_term:
         - "Sanitize user-generated HTML content"
         - "Move hardcoded secrets to environment variables"
         - "Add security headers with helmet"
       long_term:
         - "Implement automated security scanning in CI/CD"
         - "Add rate limiting to public endpoints"
         - "Set up dependency update automation"

     compliance:
       owasp_top_10:
         - category: "A01:2021 Broken Access Control"
           status: "Not evaluated"
         - category: "A03:2021 Injection"
           status: "Issues found"
           issues: 2
   ```

4. **Generate Quality Report**
   Summarize all findings:
   - Coverage gaps
   - Test failures
   - Security issues
   - Prioritized action items

5. **Display Summary**
   Show:
   - Test coverage percentage
   - Test pass rate
   - Security issues by severity
   - Top 5 action items

## Outputs
- `.harness/quality/coverage-analysis.yaml`
- `.harness/quality/test-results.yaml`
- `.harness/quality/security-analysis.yaml`

## State Update
Update `.harness/state.yaml`:
```yaml
currentPhase: quality
```

## Next Step
- Address critical security issues first
- Fix failing tests
- Add tests for uncovered acceptance criteria
- Run `/harness-optimize` to see which checks were worth their time
- Run `/harness-status` to see overall project status
