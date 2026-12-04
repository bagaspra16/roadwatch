# MASTER IMPLEMENTATION PROMPT — MataJalan
## Road Intelligence & Public Accountability Platform

### 1. ROLE AND IMPLEMENTATION DIRECTIVE

Act as a senior full-stack software architect, product engineer, AI integration engineer, database architect, and UI/UX designer.

Your responsibility is to design, implement, and deliver a functional, production-conscious web application called **MataJalan**.

Do not treat this as a simple landing-page project, visual prototype, or CRUD dashboard. Build a coherent end-to-end platform that transforms citizen-submitted road damage reports into structured public incident records, traceable government submissions, and independently monitored repair outcomes.

You must think and execute like an experienced engineering team:

- Understand the entire product lifecycle before implementing individual features.
- Establish a maintainable architecture and clear module boundaries.
- Implement functional workflows rather than decorative UI.
- Preserve data consistency, evidence traceability, and security.
- Use AI as an analytical assistant, not as an unquestionable decision-maker.
- Prioritize the core product objectives over unnecessary features.
- Avoid overengineering, excessive abstractions, and premature microservices.
- Make reasonable implementation decisions without repeatedly requesting approval for ordinary engineering details.

**Primary implementation objective:** Deliver a working MataJalan application in which a citizen can report road damage without creating an account, view the incident publicly, prepare an official complaint, monitor its progress, and evaluate whether the reported road has actually been repaired.

---

# 2. PRODUCT IDENTITY AND CORE PURPOSE

**Product Name:** MataJalan

**Product Positioning:** Road Intelligence & Public Accountability Platform.

**Core Mission:**

Transform fragmented public reports of road damage into structured, geographically identifiable, publicly accessible, and independently verifiable infrastructure incident records.

MataJalan must support three fundamental objectives:

### Objective A — Discover & Inform
Enable citizens to report road damage, identify its location, and make the information publicly accessible through a centralized road-hazard map.

### Objective B — Report & Escalate
Transform citizen reports into structured evidence packages that can be submitted to the appropriate government authority through official complaint channels.

### Objective C — Verify & Audit
Monitor repair progress and compare road conditions before and after claimed repairs, including follow-up inspections at 30, 60, and 90 days.

**Core product principle:**

The success of MataJalan is not measured merely by the number of reports submitted. It is measured by whether road hazards become traceable, whether official follow-up can be monitored, and whether claimed repairs can be independently verified.

---

# 3. ABSOLUTE USER ACCESS REQUIREMENT — NO REPORTER AUTHENTICATION

This is a mandatory product requirement and must not be compromised.

## 3.1 Public Citizen Access

Ordinary citizens and reporters must be able to use the platform without:

- Creating an account.
- Registering an email address.
- Logging in.
- Creating a password.
- Connecting a Google account.
- Completing an account onboarding process.
- Providing personal identity information as a prerequisite for submitting a report.

Do not introduce authentication barriers into the citizen reporting journey.

The reporting experience must be accessible immediately when the user opens the application.

## 3.2 Anonymous Report Submission

Implement an anonymous reporting mechanism.

When a citizen submits a report:

1. Generate a unique, persistent `incident_id`.
2. Generate a cryptographically secure, randomly generated private access token.
3. Store only a secure hash of the access token in the database.
4. Display the incident ID and private access code to the reporter after successful submission.
5. Provide a copyable and downloadable report receipt.
6. Allow the reporter to revisit the report using the incident ID and private access code.
7. Never expose the private access token in public incident pages, public API responses, URLs, or logs.

The access code must function as a secure, passwordless report-recovery mechanism. It is not an account or a replacement for conventional authentication.

The reporter must be explicitly informed that losing the access code may prevent them from accessing their private report-management capabilities.

## 3.3 Access Boundaries

Implement three access levels:

**Public visitor**
- View published incidents.
- Explore the public hazard map.
- View public incident details.
- Submit a new incident.
- Add community confirmations.
- Share public incident pages.

**Anonymous reporter**
- Perform all public visitor actions.
- Access their own report using the incident ID and private access code.
- Submit additional evidence for their report.
- Update permitted information.
- Submit repair verification evidence.
- View the progress history of their report.

**Authorized administrator**
- Access protected administrative functionality.
- Review reports and moderation queues.
- Correct inaccurate classifications.
- Manage incident status.
- Review AI assessments.
- Manage official submission records.
- Audit repair verification.
- Moderate suspicious submissions.

Only administrators and authorized internal operators should use Supabase Authentication.

Do not create a public registration or login interface for reporters.

## 3.4 Anonymous Access Security

Anonymous access must not mean unrestricted database access.

Implement:

- Server-side validation.
- Supabase Row Level Security.
- Restricted anonymous database permissions.
- Server-side validation of private access tokens.
- Token hashing and secure comparison.
- Rate limiting for report creation and sensitive operations.
- Image file validation.
- Upload size limits.
- Abuse prevention mechanisms.
- Protection against enumeration of incident IDs.
- Separation between public incident data and private reporter data.

Never expose Supabase service-role keys or Groq API keys in frontend code.

Never grant anonymous users unrestricted SELECT, UPDATE, or DELETE access to database tables.

All sensitive operations must pass through appropriately protected server-side endpoints or Supabase Edge Functions.

---

# 4. REQUIRED TECHNOLOGY STACK

Use the following technology stack as the primary implementation architecture.

Do not replace these technologies without a compelling technical reason.

## Frontend

- Next.js
- TypeScript
- Tailwind CSS
- shadcn/ui
- Responsive web application / Progressive Web Application approach

## Mapping

- MapLibre GL JS
- OpenStreetMap geographic data
- Appropriate map tile provider
- Google Maps external location links where useful

Do not assume public OpenStreetMap tile infrastructure provides unlimited production hosting.

## Backend and Database

- Supabase
- PostgreSQL
- PostGIS
- Supabase Storage
- Supabase Edge Functions
- Supabase Authentication for administrators only

## AI Vision

- Groq API
- Qwen Vision model supported by the Groq platform

Use an environment-configured model identifier.

Do not hardcode an assumed model name without verifying that the selected model is currently available and supports image input.

Use the provider's documented image-input format and supported inference parameters.

## Hosting and Version Control

- Vercel for deployment.
- GitHub for source control.

## Environment Configuration

Use environment variables for all credentials and provider-specific configuration.

At minimum, configure:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `GROQ_API_KEY`
- `GROQ_VISION_MODEL`
- `NEXT_PUBLIC_MAP_STYLE_URL`
- `NEXT_PUBLIC_APP_URL`

Do not commit secrets to source control.

The application must handle missing or invalid environment variables gracefully and provide clear setup documentation.

---

# 5. SYSTEM ARCHITECTURE

Use a modular monolith architecture.

Do not introduce microservices for this initial implementation.

Separate the application into clear functional domains:

1. Public Reporting Module
2. Incident Registry Module
3. AI Vision Analysis Module
4. Geographic Intelligence Module
5. Community Validation Module
6. Government Escalation Module
7. Progress Monitoring Module
8. Repair Verification Module
9. Administrative and Moderation Module
10. Notification and Audit Module

Each module must have clear responsibilities and controlled interactions with the database and other modules.

Suggested architectural flow:

Citizen Interface → Next.js Application → Server-side Application Layer / Supabase Edge Functions → Supabase PostgreSQL + PostGIS + Storage → Groq Vision API.

All external AI requests must be performed server-side.

Use reusable services for database access, image processing, AI analysis, validation, and incident state transitions.

Keep the architecture sufficiently simple to support rapid development and future extension.

---

# 6. CORE PRODUCT MODULES AND FUNCTIONAL REQUIREMENTS

## MODULE A — PUBLIC LANDING PAGE

Create a professional landing page that immediately communicates the purpose of MataJalan.

The landing page must include:

- Clear product identity.
- Concise explanation of the road-damage reporting mission.
- Primary action: Report Road Damage.
- Secondary action: Explore Road Hazard Map.
- Summary of how the reporting process works.
- Public incident statistics.
- Recent reported incidents.
- Explanation of repair monitoring.
- Clear statement that MataJalan complements official government reporting channels.

Avoid excessive marketing copy.

The interface must prioritize usability, credibility, transparency, and public accountability.

## MODULE B — ANONYMOUS ROAD DAMAGE REPORTING

This is one of the most important modules.

Create an accessible reporting interface that does not require authentication.

### Required reporting inputs

1. Road damage photograph.
2. Geographic location.
3. Optional incident description.
4. Optional damage category if the reporter already knows it.

### Photo submission

Allow the reporter to:

- Take a photograph using a supported mobile device.
- Upload an existing photograph.
- Preview the image.
- Replace the selected image before submission.
- Add additional evidence when appropriate.

Validate file type, size, and image integrity.

Do not allow unsupported or potentially dangerous file formats.

### Geographic location

Provide two convenient methods:

**Automatic location**
- Request browser geolocation permission.
- Retrieve coordinates when permission is granted.
- Display the detected location on the map.
- Allow the user to correct the pin.

**Manual location**
- Allow the user to search or navigate the map.
- Allow direct placement of a map marker.
- Save latitude and longitude.
- Provide an optional location description.

Do not make GPS permission mandatory.

If location permission is denied, the user must still be able to submit the report through manual map selection.

### Reporting experience

Keep the process simple and fast.

The target is to make a basic report possible in approximately two minutes.

Do not introduce unnecessary form fields.

After submission, display:

- Submission confirmation.
- Incident ID.
- Private access code.
- Public incident URL.
- AI processing status.
- Next steps for the reporter.

If AI processing fails, the report must still be saved successfully and enter a manual-review or pending-analysis state.

A failure in the AI provider must never cause a valid citizen report to disappear.

## MODULE C — AI VISION ANALYSIS

Integrate Groq API using a compatible Qwen Vision model.

The AI system must analyze uploaded road photographs and generate structured assessments.

### Primary analytical objectives

Identify visible road damage, classify the damage type, assess its visual severity, identify possible safety risks, and evaluate the quality of the submitted evidence.

### Supported damage categories

- `POTHOLE`
- `ALLIGATOR_CRACKING`
- `LONGITUDINAL_CRACK`
- `TRANSVERSE_CRACK`
- `RUTTING`
- `SURFACE_DETERIORATION`
- `FLOODING`
- `ROAD_COLLAPSE`
- `OTHER`
- `UNVERIFIABLE`

### Severity classification

Use four levels:

- `LOW`
- `MEDIUM`
- `HIGH`
- `CRITICAL`

Severity must be based on visible evidence and a consistent classification rubric.

Do not equate visual severity with a formally certified engineering assessment.

### AI assessment output

Every AI assessment must follow a validated structured schema equivalent to:

{
  "damage_detected": true,
  "damage_type": "POTHOLE",
  "severity": "HIGH",
  "road_surface": "ASPHALT",
  "safety_risk": "HIGH",
  "evidence_quality": "GOOD",
  "confidence": 0.91,
  "observations": [
    "Visible depression in the road surface",
    "Broken asphalt surrounding the damaged area"
  ],
  "limitations": [
    "Actual damage depth cannot be determined from this image alone"
  ],
  "needs_human_review": false,
  "recommended_action": "Prioritize visual inspection by the responsible road authority"
}

Treat this as a conceptual contract. Implement a formal JSON Schema and validate all provider responses before saving them.

### AI reliability requirements

- Never assume every uploaded photograph contains road damage.
- Identify irrelevant, blurry, dark, obstructed, or insufficient photographs.
- Distinguish uncertainty from a negative damage finding.
- Never fabricate visual observations.
- Never claim to measure physical road depth from a normal photograph.
- Never claim to verify asphalt density, structural integrity, or engineering compliance visually.
- Return an explicit limitation when the evidence is insufficient.
- Preserve the original AI assessment for auditing.
- Allow an authorized human reviewer to override the result with a reason.

The confidence score must be treated as model-reported confidence, not as a statistically calibrated probability unless calibration has been performed.

### AI failure handling

Implement:

- Request timeout handling.
- Retry logic for temporary provider failures.
- Response schema validation.
- Model identifier logging.
- Failure status tracking.
- Manual-review fallback.

Do not repeatedly retry permanent errors or consume unlimited free-tier quota.

Store the model name, assessment time, processing result, and relevant error metadata.

## MODULE D — INCIDENT REGISTRY

Every valid report must become a persistent incident record.

Generate a unique incident identifier.

The incident record must maintain its identity throughout its lifecycle.

An incident must not be recreated every time the reporter adds a photograph or submits an update.

Maintain the following information:

- Incident ID.
- Geographic coordinates.
- Location description.
- Damage category.
- Severity.
- Initial report timestamp.
- Current status.
- AI assessment reference.
- Associated media.
- Community confirmations.
- Government submission references.
- Repair evidence.
- Status history.

### Duplicate detection

Implement basic duplicate detection using:

- Geographic proximity.
- Damage category.
- Existing incident status.
- Time difference.
- Similarity of reported descriptions where useful.

Use PostGIS spatial queries to identify nearby incidents.

Duplicate detection must recommend a possible match rather than automatically deleting a new submission.

A report can be merged into an existing incident only through an authorized review process or an explicitly supported confirmation workflow.

## MODULE E — PUBLIC ROAD HAZARD MAP

Build a functional interactive map using MapLibre GL JS.

Use OpenStreetMap-based geographic data through an appropriate tile provider.

The map must display published MataJalan incidents.

### Map functionality

- Zoom and pan.
- Incident markers.
- Marker clustering where appropriate.
- Severity-based visual differentiation.
- Damage category filtering.
- Incident status filtering.
- Geographic search.
- Incident detail preview.
- Link to full incident page.

Each marker should provide meaningful information without overwhelming the map.

Do not expose private reporter access codes, private contact information, or internal moderation details.

### Google Maps compatibility

Generate Google Maps location links for each incident.

Allow users to open the geographic location in Google Maps for navigation.

Do not claim that MataJalan can automatically publish pothole reports into Google Maps.

Do not use Google Roads API as a repair-status monitoring system.

MataJalan's own incident registry and public map must remain the primary source of truth.

## MODULE F — COMMUNITY VALIDATION

Allow members of the public to contribute additional information without registration.

Supported actions:

- Confirm that the damage is still present.
- Indicate that the damage appears to have been repaired.
- Report worsening conditions.
- Submit additional photographs.
- Flag inaccurate or duplicate information.

Apply reasonable abuse-prevention measures.

Avoid requiring community confirmation before a legitimate incident can become publicly visible.

Store confirmation timestamps and available supporting evidence.

Do not treat multiple confirmations as definitive engineering proof.

## MODULE G — GOVERNMENT ESCALATION AND SP4N-LAPOR!

Provide an official-report preparation workflow.

The system must organize relevant incident information into a professional complaint package.

### Required report content

- Incident identifier.
- Location and coordinates.
- Road damage category.
- Visual severity.
- Incident description.
- Initial photographs.
- AI assessment with appropriate limitations.
- Community evidence where available.
- Recommended authority or agency, including uncertainty.
- Date of submission preparation.

Allow users to generate a structured report package suitable for official complaint submission.

### SP4N-LAPOR! workflow

Do not assume public API access or automated third-party submission privileges.

For the MVP, implement assisted manual submission:

1. Prepare the complaint package.
2. Provide the official SP4N-LAPOR! channel.
3. Open the official platform.
4. Allow the user to submit independently.
5. Let the user return to MataJalan.
6. Record the submission date.
7. Allow entry of an official ticket or reference number.
8. Allow supporting submission evidence.
9. Update the MataJalan incident record.

Clearly distinguish between:

- Report prepared.
- Report submitted by user.
- Submission evidence received.
- Authority response recorded.

Never display an official submission as completed unless the reporter or authorized operator provides supporting evidence.

## MODULE H — PROGRESS TRACKING

Create an incident progress interface.

The reporter must be able to access their report using their incident ID and private access code.

Display:

- Current incident status.
- Official submission status.
- Authority response.
- Recorded progress updates.
- Uploaded evidence.
- Timeline of changes.
- Next recommended action.

Support updates from authorized administrators and permitted anonymous reporter actions.

Maintain a complete status history.

Do not silently overwrite important historical information.

## MODULE I — REPAIR VERIFICATION AND AI AUDIT

This module is essential to MataJalan's differentiation.

Allow a reporter, community member, or authorized administrator to upload new photographs showing the road's current condition.

Compare the new photograph with the original incident evidence.

Use Groq Vision to evaluate visible differences.

### Supported verification outcomes

- `REPAIRED`
- `PARTIALLY_REPAIRED`
- `STILL_DAMAGED`
- `RECURRENCE`
- `UNVERIFIABLE`

### AI verification requirements

The model should consider:

- Whether the photographs appear to show the same road location.
- Whether the originally reported damage remains visible.
- Whether visible repair work has occurred.
- Whether residual damage remains.
- Whether a similar defect appears to have returned.
- Whether image quality is sufficient for comparison.

Do not claim two images show the same physical location with certainty unless reliable matching evidence exists.

If the photographs cannot be reliably compared, return `UNVERIFIABLE`.

AI must recommend a verification outcome, not make an irreversible final decision.

### Human review

Allow an authorized human to:

- Accept the AI recommendation.
- Override the recommendation.
- Request additional photographs.
- Reject insufficient evidence.
- Record a reason for the decision.

Preserve:

- Original AI assessment.
- AI confidence.
- Before-and-after photographs.
- Human decision.
- Override reason.
- Reviewer identity where applicable.
- Timestamp.
- Verification history.

### 30/60/90-Day Public Repair Monitoring

When a repair is claimed or accepted for monitoring, create follow-up checkpoints:

- 30 days.
- 60 days.
- 90 days.

The monitoring clock must start from the recorded repair claim or verification event, not the initial incident report date.

These checkpoints represent public condition monitoring, not an official repair warranty.

An absence of new damage reports must never automatically mean that a road is still in good condition.

Only an actual inspection with adequate evidence may support a verified condition at a given checkpoint.

Support recurrence recording when damage reappears.

## MODULE J — ADMINISTRATIVE DASHBOARD

Build a protected administrative workspace.

Administrator capabilities:

- View all incidents.
- Filter incidents by severity, status, location, and date.
- Review AI classifications.
- Review anonymous submissions.
- Manage suspicious reports.
- Correct incorrect metadata.
- Manage incident status.
- Review government submission evidence.
- Review repair verification.
- Resolve duplicate incidents.
- View status history.
- Manage public visibility.
- Inspect operational statistics.

Use Supabase Authentication for authorized administrators.

Keep administrative functions completely separate from the anonymous public reporting experience.

---

# 7. DATABASE DESIGN REQUIREMENTS

Use PostgreSQL with PostGIS.

Design a normalized schema that supports the complete incident lifecycle.

At minimum, implement these entities:

### `incidents`
Master incident records.

Suggested fields:
- `id`
- `incident_number`
- `latitude`
- `longitude`
- `location`
- `damage_type`
- `severity`
- `status`
- `description`
- `visibility`
- `created_at`
- `updated_at`

Use appropriate PostGIS geography or geometry types and spatial indexes.

### `incident_media`
Evidence associated with incidents.

Suggested fields:
- `id`
- `incident_id`
- `storage_path`
- `media_type`
- `evidence_stage`
- `uploaded_at`
- `uploaded_by_type`

### `anonymous_report_access`
Secure access mechanism for anonymous reporters.

Suggested fields:
- `id`
- `incident_id`
- `token_hash`
- `created_at`
- `expires_at`
- `revoked_at`

Never store the raw access token.

### `community_confirmations`
Community validation records.

### `official_submissions`
Government complaint records and ticket references.

### `status_history`
Immutable incident status history.

### `ai_assessments`
AI classification and verification results.

### `repair_monitoring`
30/60/90-day monitoring checkpoints.

### `audit_logs`
Important security and administrative actions.

Add appropriate foreign keys, constraints, indexes, timestamps, and data validation.

Use database migrations rather than relying on manual dashboard-only schema changes.

Preserve historical evidence and important state transitions.

You may add supporting tables when required, but avoid unnecessary database complexity.

---

# 8. INCIDENT STATUS LIFECYCLE

Implement a controlled status-transition system.

Suggested lifecycle:

`SUBMITTED`
→ `PROCESSING`
→ `PUBLISHED`
→ `READY_FOR_SUBMISSION`
→ `SUBMITTED_TO_AUTHORITY`
→ `UNDER_REVIEW`
→ `IN_PROGRESS`
→ `REPAIR_CLAIMED`
→ `VERIFICATION_PENDING`
→ `MONITORING_30_60_90`
→ `VERIFIED_RESOLVED`

Additional states:

- `PENDING_AI_REVIEW`
- `NEEDS_MORE_EVIDENCE`
- `REJECTED`
- `DUPLICATE`
- `PARTIALLY_REPAIRED`
- `RECURRENCE`

Not every incident must follow an identical path.

For example, an incident can be published before community confirmation or official submission.

A report must not be marked `VERIFIED_RESOLVED` solely because a repair has been claimed.

Implement transition validation and record every important change in `status_history`.

---

# 9. API AND BACKEND RESPONSIBILITIES

Create a clear server-side API layer.

Implement appropriate endpoints or Edge Functions for:

- Anonymous incident submission.
- Secure evidence upload.
- AI image analysis.
- Public incident retrieval.
- Private report access.
- Community confirmation.
- Additional evidence submission.
- Official complaint preparation.
- Government submission reference updates.
- Incident progress updates.
- Repair verification.
- Administrative moderation.
- Monitoring checkpoint management.

Use consistent response formats.

Validate all request payloads.

Enforce authorization at the server and database layers.

Do not allow clients to submit arbitrary incident status changes.

Do not expose private records through public endpoints.

Use pagination for public incident listings and map queries.

Avoid loading the entire incident database into the browser.

---

# 10. USER INTERFACE AND DESIGN DIRECTION

Build a polished, professional, credible civic-technology platform.

The visual identity must communicate:

- Public safety.
- Transparency.
- Reliability.
- Geographic intelligence.
- Accountability.
- Accessibility.

### Design principles

- Modern and minimal.
- Strong information hierarchy.
- Clear typography.
- Consistent spacing.
- Accessible color contrast.
- Responsive layouts.
- Clear interaction feedback.
- Professional data visualization.
- Meaningful empty, loading, error, and success states.

Avoid:

- Generic AI-generated dashboard aesthetics.
- Excessive gradients.
- Excessive glassmorphism.
- Decorative elements without functional purpose.
- Unnecessary animations.
- Oversized cards that waste screen space.
- Fake statistics.
- Placeholder interactions presented as completed functionality.

Use shadcn/ui components where appropriate.

The reporting interface must work particularly well on mobile because citizens are likely to submit reports directly from the location of the damage.

Prioritize a fast and accessible reporting journey over visual complexity.

---

# 11. PRIVACY, SECURITY, AND DATA GOVERNANCE

MataJalan is a public-facing civic reporting platform. Treat security and privacy as core architecture requirements.

Implement:

- Secure server-side secrets management.
- Supabase RLS policies.
- Anonymous access restrictions.
- Private reporter token verification.
- File upload validation.
- Request rate limiting.
- Input validation and sanitization.
- Protection against injection attacks.
- Protection against unauthorized incident modification.
- Administrative audit trails.
- Appropriate image access controls.
- Secure error handling.
- Separation of public and private information.

Do not require personal information to submit a road report.

If optional contact information is introduced later, obtain explicit consent and never publish it publicly.

Avoid exposing faces, vehicle registration plates, private property details, or unrelated personal information in public evidence whenever practical.

Provide an appropriate privacy notice and explain how submitted photographs and location information are used.

Implement reasonable retention and deletion policies.

---

# 12. OPERATIONAL RELIABILITY AND FREE-TIER CONSTRAINTS

The initial deployment should be optimized for free or low-cost infrastructure.

However, never sacrifice security or data integrity merely to remain within free-tier limitations.

Implement:

- Image compression where appropriate.
- Upload size limits.
- AI request limits.
- Pagination.
- Database indexes.
- Efficient geographic queries.
- Controlled AI retries.
- Graceful provider failure handling.
- Clear operational error states.
- Lightweight background processing where required.

Do not assume free-tier resources are unlimited.

The platform must remain usable when Groq API is unavailable or its free-tier quota is exhausted.

Reports must be stored independently of AI availability.

AI processing should be retryable without duplicating incident records.

---

# 13. ACCEPTANCE CRITERIA AND QUALITY TARGETS

Treat these as initial product acceptance targets, not claims of achieved performance.

### Anonymous Reporting

- 100% of public reporting journeys must work without registration or login.
- Median basic report submission time should be no more than two minutes under normal conditions.
- At least 95% of successfully submitted reports should have valid geographic coordinates.
- Every successfully created incident must receive a persistent incident ID.
- Every anonymous reporter must receive a private access mechanism.
- AI failure must not cause report loss.

### AI Vision

- At least 85% target accuracy for damage category classification on a representative evaluation dataset.
- Macro F1-score target of at least 0.80.
- At least 80% target agreement on severity classification.
- At least 99% structurally valid AI outputs after validation and controlled retries.
- Insufficient evidence must be explicitly recognized.
- Every assessment must retain its model identifier and timestamp.

### Incident Management

- Every published incident must have a unique identifier.
- Important state transitions must be recorded.
- Possible duplicates must be detectable.
- Public information must not reveal private reporter credentials.
- Historical evidence must remain traceable.

### Government Escalation

- Every prepared complaint must contain the relevant incident evidence.
- Every recorded official submission must have a traceable reference or explicit missing-reference status.
- Manual submission must be clearly distinguished from confirmed submission.

### Repair Verification

- Every claimed repair must support before-and-after evidence.
- AI must provide an explicit verification outcome.
- Human overrides must be auditable.
- 30/60/90-day monitoring checkpoints must be recorded.
- Recurrence records must retain supporting evidence.

### Security

- No public reporter login or registration requirement.
- No service-role key exposure.
- No unrestricted anonymous database access.
- No unauthorized status modification.
- No private reporter token exposure.
- Administrative routes must require authorization.

---

# 14. IMPLEMENTATION EXECUTION PLAN

Implement in controlled development phases.

Do not attempt to build every feature simultaneously without first establishing the system foundation.

### PHASE 1 — Foundation

- Inspect the existing project and its architecture.
- Establish the application structure.
- Configure Next.js and TypeScript.
- Configure Tailwind CSS and shadcn/ui.
- Configure Supabase.
- Create database migrations.
- Configure PostGIS.
- Establish security policies.
- Configure environment variables.

**Deliverable:** A functioning application foundation with a secure database architecture.

### PHASE 2 — Anonymous Reporting and Incident Registry

- Build the landing page.
- Build anonymous reporting.
- Implement photo upload.
- Implement location selection.
- Generate incident IDs.
- Implement private report access codes.
- Persist incident records.
- Build the public incident detail page.

**Deliverable:** Citizens can submit and retrieve reports without creating accounts.

### PHASE 3 — AI Vision and Geographic Intelligence

- Integrate Groq API.
- Configure the Qwen Vision model.
- Implement structured AI output validation.
- Build damage classification.
- Implement failure handling.
- Build the MapLibre hazard map.
- Implement incident filtering.
- Implement duplicate detection.

**Deliverable:** Reports can be analyzed and displayed geographically.

### PHASE 4 — Community and Government Escalation

- Implement community confirmations.
- Implement additional evidence uploads.
- Build official complaint generation.
- Implement SP4N-LAPOR! assisted submission.
- Store ticket references.
- Build progress tracking.

**Deliverable:** Citizens can prepare official complaints and track recorded progress.

### PHASE 5 — Repair Verification and Monitoring

- Implement before-and-after evidence.
- Implement AI comparison.
- Implement human review and overrides.
- Build 30/60/90-day monitoring.
- Implement recurrence tracking.
- Build administrative verification tools.

**Deliverable:** Repair claims can be independently monitored and audited.

### PHASE 6 — Quality Assurance and Deployment

- Perform end-to-end testing.
- Validate anonymous access security.
- Test AI failure scenarios.
- Test image uploads.
- Test geographic queries.
- Test status transitions.
- Test mobile responsiveness.
- Deploy the application.
- Document environment configuration and setup.

**Deliverable:** A functional, deployed, and documented MataJalan MVP.

---

# 15. IMPLEMENTATION RULES FOR THE AI CODING AGENT

These instructions apply throughout development.

### Rule 1 — Inspect Before Building

First inspect the existing repository, project structure, dependencies, environment configuration, and existing implementation.

Do not overwrite functioning code without understanding its purpose.

If the project already contains working modules, extend them instead of rebuilding unnecessarily.

### Rule 2 — Implement Functional Features

Every visible button, form, map interaction, filter, upload action, and navigation element must have a real implementation.

Do not use mock data as a substitute for core functionality.

Mock data may be used only for clearly identified development or demonstration purposes.

### Rule 3 — Preserve the No-Login Requirement

Never introduce a reporter login, registration, or mandatory account creation flow.

Use secure anonymous report access instead.

Administrator authentication remains permitted and required for protected administrative functionality.

### Rule 4 — Respect the Selected Stack

Use the specified technologies.

Do not replace Supabase, Groq, Qwen Vision, Next.js, or MapLibre with unrelated services without a documented technical necessity.

### Rule 5 — Avoid Fake Integrations

Do not claim to integrate directly with Google Maps hazard publishing or SP4N-LAPOR! automated submission without verified official API access and authorization.

Implement the supported external-link and assisted-submission workflows.

### Rule 6 — Preserve Evidence and Auditability

Never silently overwrite original photographs, AI assessments, important status history, or human verification decisions.

### Rule 7 — Handle Failure Properly

AI failures, upload failures, unavailable map tiles, expired access codes, and database errors must produce understandable application states.

Never present a failed operation as successful.

### Rule 8 — Maintain Professional Engineering Quality

Use:

- Strong TypeScript typing.
- Reusable components.
- Clear module boundaries.
- Consistent naming conventions.
- Database migrations.
- Input validation.
- Error handling.
- Meaningful logging.
- Appropriate automated tests.
- Maintainable documentation.

Avoid unnecessary complexity and duplicated business logic.

### Rule 9 — Validate Before Declaring Completion

Do not mark a feature as complete merely because its interface exists.

Verify its actual workflow, persistence, error handling, and access control.

### Rule 10 — Keep the MVP Focused

Do not add unrelated features such as gamification, social networking, predictive road deterioration, native mobile applications, or advanced government analytics during the initial implementation.

Prioritize the three core objectives:

1. Discover and inform.
2. Report and escalate.
3. Verify and audit.

---

# 16. FINAL DELIVERY REQUIREMENTS

At the end of implementation, provide:

1. A working MataJalan application.
2. A clear explanation of the implemented architecture.
3. Database schema and migration files.
4. Functional anonymous reporting.
5. Secure anonymous report-recovery mechanism.
6. Functional Groq/Qwen Vision integration.
7. Public interactive hazard map.
8. Incident registry and status history.
9. Community validation.
10. Assisted SP4N-LAPOR! submission workflow.
11. Repair verification and monitoring.
12. Protected administrative dashboard.
13. Environment variable documentation.
14. Deployment instructions.
15. Test results and known limitations.

Provide a concise implementation report that distinguishes:

- Fully implemented features.
- Partially implemented features.
- Features requiring external credentials.
- Features requiring official third-party API access.
- Known limitations.
- Recommended next implementation priorities.

Do not claim a feature works unless it has actually been implemented and tested.

---

# FINAL PRODUCT STANDARD

MataJalan must function as a credible civic infrastructure intelligence and accountability platform.

Its defining value is not simply that citizens can upload photographs or that an AI model can recognize potholes.

Its defining value is the ability to preserve the complete chain of evidence:

**Citizen Report → Structured Incident → Public Geographic Record → Official Complaint → Progress Tracking → Repair Verification → Long-Term Monitoring.**

Build the application around that chain.

Prioritize accessibility, transparency, reliability, evidence integrity, and professional engineering quality.

The final result must be a genuinely usable application, not merely an attractive demonstration of what the application could become.