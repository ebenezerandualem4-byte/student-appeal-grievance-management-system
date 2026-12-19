# Issue #21 — Non-Functional Requirements Verification

**Issue:** #25
**Project:** Student Appeal & Grievance Management System
**Responsible contributor:** Fasika Yonas
**Date:** December 19, 2026
**Scope:** Frontend non-functional requirement verification, local performance observations, browser compatibility, responsive UI, usability, and documented team dependencies.

---

## 1. Purpose and Scope

This report records the verification activities performed for Issue #21.

The primary focus was to evaluate the frontend's performance observations, browser compatibility, responsive behavior, usability, and basic accessibility.

Testing was performed in a local development environment using the available application and test accounts.

The report distinguishes between:

- Features and requirements that were successfully checked.
- Requirements that were only partially checked.
- Requirements that could not be fully verified because of environment limitations, missing acceptance thresholds, or responsibilities outside the frontend scope.

This report does not represent final system-wide release acceptance.

## 2. Test Environment

| Item | Environment |
|---|---|
| Operating System | Windows |
| Frontend | Next.js 16.5.1, React 19, TypeScript |
| Backend | Express.js, Prisma |
| Frontend URL | `http://localhost:3000` |
| Backend URL | `http://localhost:5000` |
| API Documentation | `http://localhost:5000/api/docs` |
| Performance measurement browser | Google Chrome |
| Compatibility browsers | Google Chrome, Microsoft Edge, Mozilla Firefox |
| Additional browser | Opera |
| Environment type | Local development |

Testing was performed against the locally running application. Results may differ in staging or production environments.

## 3. Performance Verification — NFR-06

Initial response-time measurements were collected using Chrome Developer Tools.

### 3.1 Observed measurements

| Required workflow | Observed response time |
|---|---:|
| Login | 122–200 ms |
| Student case list | 121–307 ms |
| Case detail | 298 ms |
| Case submission | 240 ms |
| Staff case queue | 168 ms |
| Report query | 169 ms |

### 3.2 Results and limitations

All six required workflows received an initial response-time observation.

These measurements were collected locally and are preliminary observations. They are not production benchmarks or proof of performance under concurrent users or a defined workload.

The issue description requires the team to agree on an expected workload and measurable response-time target with the PM. A PM-approved threshold was not available during this verification.

Database query execution plans, slow-query analysis, and index optimization were not performed as part of this frontend assessment.

**Result:** Initial frontend workflow measurements recorded. Formal performance compliance and database performance remain unverified.

## 4. Browser Compatibility — NFR-11

The core application workflows were manually checked using the required browsers.

| Browser | Pages and workflows checked | Result |
|---|---|---|
| Google Chrome | Login, dashboard, student cases, case details, new case, staff queue, reports | Initial checks passed |
| Microsoft Edge | Login, dashboard, student cases, case details, new case, staff queue, reports | Initial checks passed |
| Mozilla Firefox | Login, dashboard, student cases, case details, new case validation, staff queue, reports | Initial checks passed |
| Opera | Dashboard, student cases, case details, new case form | Initial checks passed |

**Result:** The tested core workflows operated during the manual checks in Chrome, Edge, and Firefox. Opera was additionally checked.

These were manual compatibility checks, not a complete automated cross-browser test suite. Exact browser-version coverage was not recorded.

## 5. Responsive UI Verification — NFR-20

The following viewport dimensions were used:

| Device category | Viewport |
|---|---|
| Mobile | 375 × 812 |
| Tablet | 768 × 1024 |
| Desktop | 1366 × 768 |

### 5.1 Chrome

- Login page checked at mobile, tablet, and desktop sizes.
- Student Cases, Case Details, New Case, Staff Case Queue, and Reports checked at mobile width.
- Main screens checked at tablet width.

### 5.2 Microsoft Edge

- Login page checked at mobile, tablet, and desktop sizes.

### 5.3 Mozilla Firefox

- Responsive layouts checked at mobile, tablet, and desktop sizes.

### 5.4 Results and limitations

No horizontal overflow or major layout overlap was observed in the checked screens.

Not every application page was tested at every viewport size in every browser.

**Result:** The checked layouts adapted to the tested screen sizes. Full page-by-page, browser-by-browser responsive coverage remains incomplete.

## 6. Usability and Accessibility — NFR-09 and NFR-16

The following manual checks were performed:

- Login and application navigation.
- Readability of headings, text, buttons, and status labels.
- Visible keyboard focus on login controls.
- Keyboard navigation through the New Case form.
- Form labels and required-field validation.
- Understandability of staff queue and report controls.
- Informal visual readability and contrast checks.

### Results

No major usability blocker was observed in the tested workflows.

The tested controls and forms were understandable, and required-field validation was visible during New Case form testing.

### Limitations

The following formal accessibility checks were not completed:

- Full automated contrast-ratio audit.
- Screen-reader testing.
- Complete keyboard-accessibility audit across all pages.
- Full semantic accessibility review.

**Result:** Basic manual usability and accessibility checks were performed. Formal accessibility compliance has not been established.

## 7. Application State Verification

The following application states were observed:

| State | What was checked | Result |
|---|---|---|
| Validation/error | Required-field validation on the New Case form | Observed |
| Loading | Loading indicators and transitions across major pages | Not systematically verified |
| Empty | Empty states across major pages | Not systematically verified |
| Success | Authenticated navigation and report interaction | Observed |
| API error | An error response during an earlier unauthenticated case-page attempt | Observed; not confirmed as a reproducible defect |

A complete systematic review of loading, empty, success, and error states across all major pages was not completed.

The API error observed during an earlier unauthenticated attempt does not, by itself, establish a general application defect.

**Result:** Some application states were observed, but complete state coverage remains outstanding.

## 8. Scalability and Database — NFR-15

During local testing, database connectivity and connection-pool issues appeared in the backend environment.

The following Prisma errors were observed:

- Timed out fetching a new connection from the connection pool.
- Could not reach the configured database server.

A TCP connectivity check to the database port succeeded. However, TCP connectivity alone does not confirm database availability or application-level stability.

Some student workflows subsequently loaded successfully.

### Results and limitations

The frontend workflows were partially verified in the available local environment.

Database stability, query execution performance, indexing, concurrent-user behavior, and scalability were not fully verified as part of this frontend assessment.

No database schema or index changes were made as part of this work.

**Result:** Database and scalability verification remains incomplete. The observed backend connectivity issues are recorded as environment and system-level limitations rather than frontend test failures.

## 9. Automated Frontend Verification

The following frontend checks were executed:

| Check | Result |
|---|---|
| TypeScript typecheck | Passed |
| ESLint | Passed |
| Production build | Passed |
| Vitest | Blocked by Windows Application Control |

### Details

**Typecheck:** Completed successfully.

**Lint:** Completed successfully.

**Production build:** Completed successfully. Next.js compiled the application, completed its TypeScript checks, and generated the static pages.

A non-blocking warning reported that the Next.js `middleware` file convention is deprecated and recommends using `proxy`.

**Vitest:** Test execution was blocked because Windows Application Control prevented loading the native Rollup module.

This was an environment-related execution blocker, not a confirmed test assertion failure. The security restriction was not bypassed.

**Dependency audit:** Dependency installation reported three vulnerabilities: one moderate and two critical. These were recorded for review. No forced automatic dependency upgrade was performed.

**Result:** Typecheck, lint, and production build passed. Automated unit-test execution remains blocked by the local Windows security policy.

## 10. Defects, Limitations, and Outstanding Verification

The following items were not fully verified or could not be completed during this assessment:

| Item | Current status | Reason |
|---|---|---|
| PM-approved performance target | Outstanding | No agreed measurable threshold was available |
| Production performance benchmark | Not performed | Testing used a local development environment |
| Database slow-query analysis | Not performed | Requires database/backend-level verification |
| Database index optimization | Not performed | Outside the frontend changes in this assessment |
| Database stability and scalability | Partially verified | Connection-pool and connectivity errors were observed |
| Full loading and empty-state coverage | Outstanding | Not systematically tested |
| Formal accessibility audit | Outstanding | Screen-reader, contrast, and complete keyboard audits were not performed |
| Complete responsive matrix | Outstanding | Not every page/browser/viewport combination was tested |
| Vitest execution | Blocked | Windows Application Control prevented native module loading |
| Dependency vulnerability review | Outstanding | Installation reported three vulnerabilities |

These limitations are documented to make the verification results transparent. They should not be interpreted as proof that every affected feature is defective.

## 11. Overall Verification Summary

| Area | Overall result |
|---|---|
| Initial performance measurements | Recorded |
| Chrome compatibility | Initial checks passed |
| Firefox compatibility | Initial checks passed |
| Edge compatibility | Initial checks passed |
| Additional Opera checks | Initial checks passed |
| Responsive UI | Checked, with incomplete coverage |
| Usability | Basic checks passed |
| Accessibility | Partially checked |
| Application states | Partially checked |
| TypeScript typecheck | Passed |
| ESLint | Passed |
| Production build | Passed |
| Automated Vitest execution | Blocked by environment |
| Database and scalability | Not fully verified |

### Overall conclusion

**PARTIALLY VERIFIED — FRONTEND CHECKS COMPLETED WITH DOCUMENTED LIMITATIONS AND TEAM DEPENDENCIES.**

The assigned frontend verification activities were performed for the main application workflows. Initial performance measurements were recorded, the core workflows were manually checked in Chrome, Firefox, and Edge, and responsive layouts were examined at mobile, tablet, and desktop sizes.

Frontend typechecking, linting, and production build completed successfully.

However, this assessment does not claim full non-functional requirement compliance. A PM-approved performance threshold, formal accessibility verification, complete application-state coverage, automated test execution, and database-level performance and scalability verification remain outstanding.

This report records the actual frontend testing performed and distinguishes it from system-level verification that was not completed in this assessment.

## 12. SRS Traceability

| SRS requirement | Verification coverage |
|---|---|
| NFR-06 — Performance | Initial response-time observations recorded; formal target not agreed |
| NFR-09 — Usability | Basic manual usability checks performed |
| NFR-11 — Compatibility | Core workflows manually checked in Chrome, Firefox, and Edge |
| NFR-15 — Scalability | Database and scalability not fully verified |
| NFR-16 — Accessibility | Basic manual checks performed; formal audit outstanding |
| NFR-20 — Responsiveness | Mobile, tablet, and desktop checks performed with incomplete coverage |

---

**Report prepared for:** Issue #21 — GitHub Issue #25
**Project:** Student Appeal & Grievance Management System
**Verification scope:** Frontend-focused non-functional requirement assessment
**Final status:** Partially verified; results and limitations documented for review.