# Organisation normalisation: design and implementation plan

Status: proposed, awaiting approval
Date: 2026-12-11
Owner: Thinesh

## Why

An account stores the bank or institution as free text in `Account.institution`. The same
institution can be entered as "Swedbank", "swedbank", or " Swedbank ", and there is no list to
choose from. Normalise institutions into a first-class `Organisation` record, migrate the existing
text once, and offer autocomplete wherever an account picks an institution.

## Outcome

- A new `organisations` collection with a stable id, display name, unique normalised name, optional
  country, archive flag, and timestamps.
- `Account.organisationId` replaces the free-text `institution`. Accounts store no institution text.
- Account API responses carry `organisationName`, filled from the referenced organisation.
- A one-time, guarded migration converts existing `institution` text into organisations and links
  each account.
- An Organisations page reached from Settings for create, rename, archive, and restore.
- The account form picks an existing organisation or creates one inline, with autocomplete.

## Non-goals

- Fuzzy merging of genuinely different names, such as "Swedbank" and "Swedbank AB". Only case and
  whitespace variants merge during migration. A merge-into action can follow later.
- A free-form JSON metadata bag. Organisation metadata is typed optional fields. `country` ships
  now; future fields are added to the document and the form explicitly.
- Changes to transactions, recurring templates, reports, or balances.
- Audit events for organisations in this pass. Categories already audit; organisations can join
  later without a schema change.

## Decisions already made

- A real reference, not a suggestion list. `Account` holds `organisationId` only.
- Existing data migrates exactly once.
- The management page lives under Settings, not in the main rail.
- Organisation metadata is typed and extensible, with `country` as the first optional field.

## Data model

### `organisations`

| Field | Type | Notes |
|---|---|---|
| `id` | String | UUID, `_id` |
| `name` | String | display name, trimmed, internal whitespace collapsed, case preserved |
| `normalizedName` | String | lowercase, trimmed, whitespace collapsed, unique index |
| `country` | String? | ISO 3166-1 alpha-2, uppercase, optional |
| `archived` | boolean | hidden from the picker; existing accounts still resolve it |
| `createdAt` / `updatedAt` | Instant | |

Normalisation rules live in one small helper, `OrganisationName`:

- display: `value.trim().replaceAll("\\s+", " ")`
- key: display lowercased with `Locale.ROOT`
- a blank value is invalid for an organisation name

Mongo index: `@Indexed(name = "org_normalized_name", unique = true)` on `normalizedName`. The
unique index is the backstop for concurrent creates; the service also checks first.

### `accounts`

- Remove `institution`.
- Add `organisationId` with `@Indexed(name = "account_organisation")`.
- Add a non-persisted `organisationName` via `@Transient`, filled by `AccountService` before
  returning so the SPA can render it without a second lookup.

The legacy `institution` field is not added back to the `Account` entity. The migration reads it
through a repository projection, described below.

### `app_settings`

- Add `boolean organisationsMigrated`, default `false`, with getter and setter.
- Keep the existing four-argument constructor unchanged. Mongo documents without the field read
  as `false`.

## API

### Organisations

| Method | Path | Body | Result |
|---|---|---|---|
| GET | `/api/organisations?includeArchived=false` | | list sorted by `name` |
| GET | `/api/organisations/{id}` | | one organisation |
| POST | `/api/organisations` | `{ name, country? }` | 201, created organisation |
| PUT | `/api/organisations/{id}` | `{ name, country?, archived? }` | updated organisation |
| DELETE | `/api/organisations/{id}` | | 204, archived |

Rules:

- Name is normalised before saving; a duplicate `normalizedName` returns 409 with the existing
  name in the message.
- `country` is optional, validated at the boundary as two ASCII letters, stored uppercase.
- `DELETE` archives, mirroring categories. Restore uses `PUT` with `archived: false`.
- An archived organisation cannot be assigned to an account.

### Accounts

`AccountRequest.institution` is replaced by `String organisationId`. It stays optional. When
present, the service calls `OrganisationService.requireAssignable(id)`, which rejects unknown or
archived organisations with 400.

`Account` responses include `organisationId` and the transient `organisationName`.

## One-time migration

Runs as the first step of `StartupCatchUp`, wrapped by its existing `attempt` guard. The method is
`synchronized` and guarded by `AppSettings.organisationsMigrated`.

Steps:

1. Load settings, creating the singleton with defaults if absent. If the flag is already true,
   return.
2. Read legacy rows through `AccountRepository.findLegacyInstitutions()`, a projection query for
   documents with a non-null `institution`.
3. Build a map of existing organisations by `normalizedName`, so a partial earlier run converges.
4. For each legacy row with a non-blank value:
   - compute display and key names,
   - reuse the organisation from the map, or create and save one,
   - call `AccountRepository.linkOrganisation(accountId, organisationId)`, which sets
     `organisationId` and unsets `institution` in one update.
5. Set `organisationsMigrated = true` and save settings.
6. Log the number of accounts linked and organisations created.

Idempotency: linked accounts no longer carry `institution`, so a retry after a crash or a failed
flag write does nothing for them. Already-created organisations are found by normalised name.

Repository additions:

```java
interface LegacyInstitutionView {
    String getId();
    String getInstitution();
}

@Query(value = "{ 'institution': { $exists: true, $ne: null } }",
       fields = "{ 'institution': 1 }")
List<LegacyInstitutionView> findLegacyInstitutions();

@Update("{ '$set': { 'organisationId': ?1 }, '$unset': { 'institution': '' } }")
void linkOrganisation(String accountId, String organisationId);
```

Fallback if this Spring Data version rejects `@Update` on a repository method: move the two
operations into a small `LegacyInstitutionStore` interface with a `MongoTemplate` implementation,
and unit test the migration against a fake store. The migration logic does not change.

Spring Data MongoDB 5.2 did reject `@Update` on a plain repository method. The shipped code uses
the fallback shape, named `AccountLegacyRepository` and `AccountLegacyRepositoryImpl`, backed by
`MongoTemplate`.

## Backend files

New:

- `backend/src/main/java/com/thinesh/domain/Organisation.java`
- `backend/src/main/java/com/thinesh/repository/OrganisationRepository.java`
- `backend/src/main/java/com/thinesh/service/OrganisationName.java`
- `backend/src/main/java/com/thinesh/service/OrganisationService.java`
- `backend/src/main/java/com/thinesh/web/OrganisationController.java`

Edited:

- `domain/Account.java`: `institution` to `organisationId`, transient `organisationName`, index.
- `domain/AppSettings.java`: `organisationsMigrated`.
- `repository/AccountRepository.java`: legacy projection and link update.
- `repository/OrganisationRepository.java`: `findAllByOrderByNameAsc`,
  `findByArchivedFalseOrderByNameAsc`, `findByNormalizedName`, `existsByNormalizedName`.
- `service/AccountService.java`: resolve and validate `organisationId`, attach names.
- `service/StartupCatchUp.java`: run the migration before the other steps.
- `service/ExportService.java`: include `organisations` in the JSON export.
- `web/dto/Requests.java`: `OrganisationRequest`; `AccountRequest.organisationId`.
- `docs/data-model.html`: add ORGANISATION, replace `institution`, note the migration.

Service surface:

```java
List<Organisation> list(boolean includeArchived);
Organisation get(String id);
Organisation create(OrganisationRequest request);
Organisation update(String id, OrganisationRequest request);
void archive(String id);
Organisation requireAssignable(String id);
Map<String, String> nameById();
void migrateLegacyInstitutions();
```

## Frontend files

New:

- `frontend/src/components/OrganisationPicker.tsx`: accessible combobox over the organisation
  list, with inline create.
- `frontend/src/pages/Organisations.tsx`: list, add, rename, archive, restore, country.
- `frontend/src/test/organisations.test.tsx`.

Edited:

- `types.ts`: `Organisation`; `Account.organisationId` and `organisationName`; drop
  `Account.institution`.
- `api/client.ts`: `OrganisationInput`, `api.organisations`, `AccountInput.organisationId`.
- `pages/Accounts.tsx`: form state holds `organisationId`; picker replaces the text input; table
  reads `organisationName`.
- `pages/Overview.tsx`, `pages/FixedDeposit.tsx`: read `organisationName`.
- `pages/Settings.tsx`: an "Organisations" block with a link to `/organisations`.
- `App.tsx`: route `organisations`.
- `data/mock.ts`, `test/apiMock.ts`, and the tests that mention `institution`.

### Picker behaviour

- Input is a combobox with a `listbox` of active organisations, filtered by a case-insensitive
  substring match on the typed text.
- Keyboard: ArrowDown/ArrowUp move the active option, Enter selects, Escape closes.
- When the typed text has no case-insensitive exact match and is non-blank, a final row offers
  "Create “X”". Choosing it posts the organisation, then selects it.
- A selected organisation shows its name plus country. Editing the text clears the selected id
  until a match is chosen again.
- Empty is allowed; an account may have no organisation.
- If the list fails to load, the field falls back to a plain text input that still allows inline
  create, so account creation is not blocked.

### Organisations page behaviour

- Header kicker "Setup", title "Organisations", with a back link to Settings.
- Active list sorted by name, each row showing name, country, and actions.
- Add form: name (required) and country (optional, two letters).
- Rename via an inline edit row, using the same form state.
- Archive moves a row to an `Archived · N` disclosure, matching Categories; restore returns it.
- Duplicate names surface the server's 409 message.

## Tests

Backend:

- `OrganisationNameTest`: trim, whitespace collapse, case fold, blank rejection.
- `OrganisationServiceTest` with mocked repositories: create normalises and rejects duplicates;
  update checks uniqueness excluding self; archived assignment rejected; `nameById`.
- `OrganisationMigrationTest` with mocked repositories: creates one organisation for case variants,
  links every legacy account, sets the flag; a second call with the flag set does nothing; a
  partial run reuses an existing organisation.
- `AccountServiceTest` (new, mocked collaborators): create with `organisationId` attaches the
  name; unknown or archived id gives 400.
- `OrganisationControllerTest`: thin create/list/update/archive mapping.

Frontend:

- `organisations.test.tsx`: renders the list, creates an organisation with country, renames,
  archives and restores.
- `accounts.test.tsx`: the picker filters and selects an organisation; creating an unknown name
  posts it and links the account.
- `apiMock.ts` gains an organisations store and routes.
- Update fixtures that used `institution` to `organisationName`.

## Verification

```powershell
mvn -f backend/pom.xml test
npm --prefix frontend test -- --run
npm --prefix frontend run build
```

Manual pass:

1. Seed a throwaway database with two accounts whose `institution` differ only by case and one
   with no institution.
2. Start the backend. Confirm one `organisations` document is created for the variants, both
   accounts carry its id, the legacy field is gone, and `organisationsMigrated` is true.
3. Start the backend a second time. Confirm no new organisations and no writes.
4. In the SPA, create an account by picking an existing organisation, then by typing a new name and
   choosing "Create". Confirm the name shows in the account table, Overview, and Fixed Deposit.
5. From Settings, open Organisations, rename one, and confirm the account displays follow. Archive
   one and confirm it disappears from the picker while existing accounts still show it.

## Risks

- Removing `institution` from the entity while old documents still carry it is safe; Spring Data
  ignores unmapped fields. The migration is the only reader, through a projection.
- The transient `organisationName` depends on Jackson serialising it; verify in the controller
  test or the manual pass.
- `@Update` support varies by Spring Data version; the store-interface fallback is predefined.
- A first boot before the SPA password is set creates the settings singleton. This is safe because
  setup completion is derived from `passwordHash`, not from the document's existence.
- The migration is one-time by flag. Restoring a database from before the migration without also
  restoring the flag would re-run it; the duplicate check makes that harmless.

## Implementation order

Each step ends in a state that compiles and tests.

1. Domain and repository scaffolding: `Organisation`, `OrganisationName`, `OrganisationRepository`,
   `AppSettings` flag, `Account` fields, legacy repository methods.
2. `OrganisationService` CRUD and assignment rules, with unit tests.
3. Migration logic on `OrganisationService`, wired into `StartupCatchUp`, with unit tests.
4. Account API changes: request, service resolution, transient name, export, tests.
5. Frontend types, client, and test mocks.
6. `OrganisationPicker`, Accounts form wiring, and display updates.
7. Organisations page, Settings link, route, and tests.
8. Data-model doc and full verification pass.
