# Role–Permission Matrix & Confidentiality Boundaries

> **Traceability:** SRS NFR-01, NFR-02, NFR-03, NFR-04; BR-01, BR-02, BR-09 · SDD Section 7.3 & 7.4  
> **Code Reference:** `backend/src/config/permissions.ts`, `backend/src/middlewares/authenticate.ts`, `backend/src/middlewares/authorize.ts`, `backend/src/middlewares/scopeGuard.ts`, `backend/src/services/authorization.service.ts`

---

## 1. System Roles vs. External Actor

The system defines **7 authenticated roles** (`RoleName` enum):
1. `STUDENT`
2. `INITIAL_APPEAL_COMMITTEE` (IAC)
3. `DEPARTMENT`
4. `COLLEGE`
5. `ACADEMIC_VICE_PRESIDENT` (AVP)
6. `PRESIDENT`
7. `SYSTEM_ADMIN`

> **External Court:** Per SRS 1.4.2 & SDD 2.2.7, the **Court** is an external judicial entity and **does not have a login role**. Court referrals and outcomes are recorded inside the system by `PRESIDENT` (and outcome updates by `PRESIDENT` / `SYSTEM_ADMIN`).

---

## 2. Role–Permission Matrix

| Capability / Permission | Student | IAC | Department | College | AVP | President | System Admin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Own profile (`PROFILE_READ_OWN`, `PROFILE_UPDATE_OWN`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Own notifications (`NOTIFICATION_READ_OWN`, `NOTIFICATION_UPDATE_OWN`) | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Submit case & upload own evidence (`CASE_CREATE`, `DOCUMENT_UPLOAD_OWN`) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| View own cases (`CASE_READ_OWN`) | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| View assigned stage cases (`CASE_READ_ASSIGNED`) | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Download authorized documents / signed URL (`DOCUMENT_DOWNLOAD`) | ✅ *(own evidence)* | ✅ *(stage)* | ✅ *(dept)* | ✅ *(stage)* | ✅ *(stage)* | ✅ *(stage)* | ❌ |
| Record investigation & forward (`INVESTIGATION_CREATE`, `INVESTIGATION_FORWARD`) | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Record formal decision & close (`DECISION_RECORD`, `CASE_CLOSE`) | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ❌ |
| Escalate unresolved case (`CASE_ESCALATE`) | ❌ | ❌ | ✅ | ✅ | ✅ | ❌ | ❌ |
| Record Court referral (`COURT_REFERRAL_RECORD`) | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| Record Court outcome (`COURT_OUTCOME_RECORD`) | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ✅ |
| Manage users, roles & departments (`ADMIN_*`) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| View summary reports (`REPORT_VIEW`) | ❌ | ❌ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Export reports (`REPORT_EXPORT`) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

---

## 3. Data Scope & Anti-IDOR Rules (`scopeGuard.ts`)

Role checks alone are not sufficient. Changing an ID in a URL (`/cases/:id`, `/documents/:docId/download`, `/users/:id`) or request body **never** grants access outside the user's scope:

* **`STUDENT`:** Can only read/download their own cases (`case.studentId === req.user.id`), own `EVIDENCE` documents (not internal `INVESTIGATION_REPORT` files), own notifications, and own profile. Cannot set `role` or `roleId` during registration.
* **`INITIAL_APPEAL_COMMITTEE`:** Can access cases at `INITIAL_APPEAL_COMMITTEE` stage (`SUBMITTED` / `UNDER_INVESTIGATION`). Denied on cases already escalated to `COLLEGE` or higher.
* **`DEPARTMENT`:** Can access cases where `case.departmentId === req.user.departmentId` **and** the case has been forwarded by IAC (`currentStatus` is not `SUBMITTED` or `UNDER_INVESTIGATION`). Cross-department access is denied (`403`).
* **`COLLEGE` / `ACADEMIC_VICE_PRESIDENT`:** Limited strictly to cases currently at their respective `currentLevel` (`COLLEGE` or `ACADEMIC_VICE_PRESIDENT`).
* **`PRESIDENT`:** Limited to cases at `PRESIDENT` or `COURT` level.
* **`SYSTEM_ADMIN`:** Can manage users, roles, departments, and aggregate reports, but cannot access confidential case records or evidence files (`403`).

**Report scope:** `SYSTEM_ADMIN` may access system-wide aggregate summary statistics only. Case-level report rows remain subject to `buildCaseScopeWhere()` and are not available to `SYSTEM_ADMIN`.

---

## 4. Middleware Usage for Teammates

```ts
import { RoleName } from '@prisma/client';
import { authenticate } from '../middlewares/authenticate';
import { authorize, authorizePermission, authorizeSelfOrAdmin } from '../middlewares/authorize';
import { authorizeCaseAccess, authorizeDocumentAccess } from '../middlewares/scopeGuard';
import { Permissions } from '../config/permissions';

// Role + Case Scope check
router.get('/cases/:id', authenticate, authorizeCaseAccess('id'), caseController.getById);

// Document Signed URL check
router.get('/documents/:docId/download', authenticate, authorizeDocumentAccess('docId'), docController.download);

// Admin-only route
router.post('/admin/users', authenticate, authorize(RoleName.SYSTEM_ADMIN), userController.create);

// Permission-based route
router.post('/cases/:id/decisions', authenticate, authorizePermission(Permissions.DECISION_RECORD), authorizeCaseAccess('id'), decisionController.create);

// Profile IDOR guard
router.get('/users/:id', authenticate, authorizeSelfOrAdmin('id'), userController.getById);
```
