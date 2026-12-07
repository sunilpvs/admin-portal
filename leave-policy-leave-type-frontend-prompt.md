# Leave Policy and Leave Type Frontend Prompt

Build a production-ready, responsive frontend for the Leave Policy and Leave Type administration screens in the existing Leave Management System (LMS).

Use the backend contract below exactly. Do not invent endpoints, fields, pagination metadata, authorization rules, or additional workflow states. The API response is authoritative.

## Frontend Scope

Create two related administration areas:

1. **Leave Types**: create, view, edit, and delete leave types.
2. **Leave Policies**: create, view, edit, and delete yearly leave policies linked to a leave type.

The UI should support:

- A searchable or filterable list where practical.
- Create and edit forms with client-side validation.
- Confirmation before destructive deletion.
- Loading, empty, success, validation-error, unauthorized, not-found, and server-error states.
- Refreshing the relevant list after create, update, or delete.
- A leave-type selector populated from the leave-type combo endpoint when creating or editing a leave policy.
- Clear display of the policy year, annual quota, and carry-forward setting.

Do not expose internal audit fields because these endpoints do not return them.

## Authentication and Common Headers

Every endpoint requires a valid LMS JWT. Send the token using the existing application authentication mechanism:

```http
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

The backend also supports an `access_token` cookie. Reuse the existing application's approved token handling; do not create a second authentication system.

All requests must be made with the authenticated user's session. Never send `created_by`, `updated_by`, `username`, or user identity fields in the request body. The backend obtains audit identity from the JWT.

Common error response:

```json
{
  "error": "Description of the problem."
}
```

Common status handling:

| HTTP status | Frontend behavior |
|---|---|
| `200` | Display the successful response and update the relevant view. |
| `201` | Display the creation confirmation and refresh the relevant list. |
| `400` | Show the backend validation message near the form or as a notification. |
| `401` | Treat the session as missing, invalid, or expired and use the existing login flow. |
| `404` | Show that the requested leave type or policy no longer exists. |
| `405` | Treat as an integration/configuration error; the frontend should use the documented HTTP method. |
| `500` | Show a generic retryable server-error message without exposing technical details. |

## Base URL

Use the configured API base URL of the existing frontend application. The endpoint paths are relative to that base URL:

```text
/api/lms/leave-type/...
/api/lms/leave-policy/...
```

# Leave Type API

## 1. Get all leave types

```http
GET /api/lms/leave-type/get.php
```

### Request

- Request type: `GET`
- Request body: none
- Query parameters: none

### Successful response

```http
200 OK
```

```json
{
  "data": [
    {
      "id": 1,
      "leave_type_name": "Annual Leave",
      "description": "Paid annual vacation leave"
    },
    {
      "id": 2,
      "leave_type_name": "Sick Leave",
      "description": "Leave for illness or medical needs"
    }
  ]
}
```

### Behavior

- Use this endpoint for the main leave-type list.
- Render `leave_type_name` as the primary label and `description` as supporting text.
- Treat an empty `data` array as a valid empty state.
- Do not assume pagination or total-count metadata; the endpoint returns only `{ "data": [...] }`.

## 2. Get one leave type

```http
GET /api/lms/leave-type/get.php?id={id}
```

### Request

- Request type: `GET`
- Query parameter: `id` is the leave-type ID.
- Request body: none

### Successful response

```http
200 OK
```

```json
{
  "data": {
    "id": 1,
    "leave_type_name": "Annual Leave",
    "description": "Paid annual vacation leave"
  }
}
```

### Not found response

```http
404 Not Found
```

```json
{
  "error": "Leave type not found"
}
```

### Behavior

Use this endpoint when a detail or edit view needs to load a single leave type. If the record is missing, remove or invalidate the stale row and show the returned error message.

## 3. Get leave types for a combo/select control

```http
GET /api/lms/leave-type/get.php?type=combo
```

### Request

- Request type: `GET`
- Query parameter: `type=combo`
- Request body: none

### Successful response

```http
200 OK
```

```json
{
  "data": [
    {
      "id": 1,
      "leave_type_name": "Annual Leave"
    },
    {
      "id": 2,
      "leave_type_name": "Sick Leave"
    }
  ]
}
```

### Behavior

- Use this endpoint for the `leave_type_id` selector in the leave-policy create and edit forms.
- The combo response intentionally does not contain `description`.
- Show a loading state while the options are being fetched.
- Do not allow policy submission until the options have loaded successfully.
- If the selected leave type was deleted, show a validation message and require the user to select another option.

## 4. Create a leave type

```http
POST /api/lms/leave-type/create.php
```

### Request body

```json
{
  "leave_type_name": "Annual Leave",
  "description": "Paid annual vacation leave"
}
```

### Request fields

| Field | Type | Required | Rules |
|---|---|---:|---|
| `leave_type_name` | string | Yes | Must contain only letters, digits, and spaces. |
| `description` | string | Yes | Must contain only letters, digits, and spaces. |

The backend currently rejects punctuation such as hyphens, commas, periods, parentheses, and ampersands in both fields. Match this rule in the UI so validation is immediate.

### Successful response

```http
201 Created
```

```json
{
  "message": "Leave type created successfully."
}
```

### Behavior

- Disable the submit button while the request is in progress.
- On success, show the returned message, clear or close the form, and refetch the leave-type list and combo options.
- Do not expect the newly created record ID in the response.

## 5. Update a leave type

```http
PUT /api/lms/leave-type/update.php?id={id}
```

### Request

- Request type: `PUT`
- Query parameter: `id` is required and identifies the leave type to update.
- Content type: `application/json`

### Request body

```json
{
  "leave_type_name": "Annual Leave",
  "description": "Paid annual vacation leave"
}
```

Both fields are required. The same letters, digits, and spaces validation applies as in create.

### Successful response

```http
200 OK
```

```json
{
  "message": "Leave type updated successfully."
}
```

### Behavior

- Load the existing values into the edit form.
- Send the ID in the query string, not in the JSON body.
- On success, show the returned message and refetch both the leave-type list and combo options.
- If the API returns `404`, show that the leave type may have been deleted by another user and refresh the list.

## 6. Delete a leave type

```http
DELETE /api/lms/leave-type/delete.php?id={id}
```

### Request

- Request type: `DELETE`
- Query parameter: `id` is required.
- Request body: none

### Successful response

```http
200 OK
```

```json
{
  "message": "Leave type deleted successfully."
}
```

### Behavior

- Require a confirmation before sending the request.
- Warn the user that the leave type may be referenced by leave policies before deletion.
- On success, remove it from the list and refetch combo options.
- If the API returns `404`, refresh the list because the record is already absent.
- The backend does not document a special conflict response for a leave type referenced by a policy. Display the actual returned error rather than assuming a particular status code.

# Leave Policy API

A leave policy assigns an annual quota and carry-forward rule to a leave type for a specific year.

## Policy response fields

Policy list and detail responses use these fields:

| Field | Type | Frontend meaning |
|---|---|---|
| `id` | number | Leave-policy ID. |
| `leave_type_id` | number | ID used when creating or updating the policy. |
| `leave_type` | string | Display name of the linked leave type. |
| `annual_quota` | number | Number of leave units available for the year. |
| `year` | number | Policy year. |
| `carry_forward` | boolean or numeric boolean | Whether unused leave can carry forward. Normalize `1`/`0` and `true`/`false` for display. |

## 1. Get all leave policies

```http
GET /api/lms/leave-policy/get.php
```

### Request

- Request type: `GET`
- Request body: none
- Query parameters: none

### Successful response

```http
200 OK
```

```json
{
  "data": [
    {
      "id": 10,
      "leave_type_id": 1,
      "leave_type": "Annual Leave",
      "annual_quota": 20,
      "year": 2026,
      "carry_forward": true
    },
    {
      "id": 11,
      "leave_type_id": 2,
      "leave_type": "Sick Leave",
      "annual_quota": 12,
      "year": 2026,
      "carry_forward": false
    }
  ]
}
```

### Behavior

- Use this endpoint for the main policy list.
- Render the linked leave-type name, quota, year, and a clear Yes/No carry-forward value.
- Treat an empty `data` array as a valid empty state.
- Do not assume pagination or total-count metadata.

## 2. Get one leave policy

```http
GET /api/lms/leave-policy/get.php?id={id}
```

### Request

- Request type: `GET`
- Query parameter: `id` is the leave-policy ID.
- Request body: none

### Successful response

```http
200 OK
```

```json
{
  "data": {
    "id": 10,
    "leave_type_id": 1,
    "leave_type": "Annual Leave",
    "annual_quota": 20,
    "year": 2026,
    "carry_forward": true
  }
}
```

### Not found response

```http
404 Not Found
```

```json
{
  "error": "Leave policy not found"
}
```

### Behavior

Use this endpoint when opening a policy detail or edit view. Populate the edit form using `leave_type_id`, `annual_quota`, `year`, and `carry_forward`.

## 3. Get policies by year

```http
GET /api/lms/leave-policy/get.php?year={year}
```

### Request

- Request type: `GET`
- Query parameter: `year` is the selected policy year.
- Request body: none

### Successful response

```http
200 OK
```

```json
{
  "data": [
    {
      "id": 10,
      "leave_type_id": 1,
      "leave_type": "Annual Leave",
      "annual_quota": 20,
      "year": 2026,
      "carry_forward": true
    }
  ]
}
```

### Behavior

- Use this endpoint for a year filter or year-specific policy view.
- Refetch when the selected year changes.
- An empty `data` array means no policies exist for that year; show an empty state rather than an error.
- Do not add client-side pagination controls based on this response.

## 4. Create a leave policy

```http
POST /api/lms/leave-policy/create.php
```

### Request body

```json
{
  "leave_type_id": 1,
  "annual_quota": 20,
  "year": 2026,
  "carry_forward": true
}
```

### Request fields

| Field | Type | Required | Rules |
|---|---|---:|---|
| `leave_type_id` | number | Yes | Must reference an existing leave type. |
| `annual_quota` | number | Yes | Must be numeric. |
| `year` | number | Yes | Must be numeric. |
| `carry_forward` | boolean | Yes | Must be a JSON boolean: `true` or `false`, not a string. |

### Successful response

```http
201 Created
```

```json
{
  "message": "Leave policy created successfully."
}
```

### Referenced leave type not found

```http
404 Not Found
```

```json
{
  "error": "Leave type not found. Please provide a valid leave_type_id."
}
```

### Behavior

- Populate the leave-type selector from `GET /api/lms/leave-type/get.php?type=combo`.
- Use a numeric input or controlled numeric value for `annual_quota` and `year`.
- Use a checkbox or switch for `carry_forward`, and serialize it as a real JSON boolean.
- On success, show the returned message, close or clear the form, and refetch the current policy list.
- Do not expect the newly created policy ID in the response.

## 5. Update a leave policy

```http
PUT /api/lms/leave-policy/update.php?id={id}
```

### Request

- Request type: `PUT`
- Query parameter: `id` is required and identifies the policy to update.
- Content type: `application/json`

### Request body

```json
{
  "leave_type_id": 1,
  "annual_quota": 24,
  "year": 2026,
  "carry_forward": true
}
```

All four fields are required and use the same validation rules as create.

### Successful response

```http
200 OK
```

```json
{
  "message": "Leave policy updated successfully."
}
```

### Behavior

- Send the policy ID in the query string, not in the JSON body.
- Load the current policy before editing or use the row already returned by the list endpoint.
- On success, show the returned message and refetch the active policy list and any year-filtered result.
- If the selected leave type no longer exists, show the returned `404` error and refresh the leave-type options.

## 6. Delete a leave policy

```http
DELETE /api/lms/leave-policy/delete.php?id={id}
```

### Request

- Request type: `DELETE`
- Query parameter: `id` is required.
- Request body: none

### Successful response

```http
200 OK
```

```json
{
  "message": "Leave policy deleted successfully."
}
```

### Behavior

- Require a confirmation before sending the request.
- Include the leave type and year in the confirmation text so the user knows exactly what will be removed.
- On success, remove it from the current list and refetch the active year-filtered list if a year filter is applied.
- If the API returns `404`, refresh the list because the policy is already absent.

# Form and Screen Behavior

## Leave type screen

Provide:

- List/table of leave types.
- Create action.
- Edit action for each row.
- Delete action for each row with confirmation.
- Empty state when no leave types exist.
- Refresh after every successful mutation.

Required form fields:

- Leave type name.
- Description.

## Leave policy screen

Provide:

- List/table of leave policies.
- Optional year filter using the year-specific GET endpoint.
- Create action.
- Edit action for each row.
- Delete action for each row with confirmation.
- Leave-type selector loaded from the combo endpoint.
- Empty state when no policies exist for the selected year.
- Refresh after every successful mutation.

Required form fields:

- Leave type.
- Annual quota.
- Year.
- Carry forward.

## Validation and serialization

- Trim text input before submission.
- Do not submit blank required fields.
- Keep numeric values numeric in the JSON payload where possible.
- Serialize `carry_forward` as `true` or `false`, never as `"true"`, `"false"`, `1`, or `0` in create/update request bodies.
- Do not send unknown fields.
- Preserve the backend field names exactly, including snake_case.
- Show backend validation messages when they are more specific than the client-side message.

## Important backend limitations

- Create and update endpoints return only a success message, not the created or updated record. Refetch after every successful mutation.
- The backend currently contains TODO comments for HR-admin authorization on these CRUD operations. Do not claim that the frontend alone enforces HR-admin access; handle the actual `401`/`403` response from the server.
- No pagination, search, sorting, duplicate-policy response, or conflict response is documented by these endpoints. Do not build UI behavior that depends on any of those features.
- The backend may return `carry_forward` as a database boolean representation such as `0` or `1`; normalize it before rendering and always send a JSON boolean when writing.

Implement the frontend using the existing project's framework, routing, API client, authentication, notification, form, and design-system conventions. Keep the UI responsive and accessible, and make all destructive actions explicit and reversible only through a fresh refetch of the server state.

## Points to remember:
- Make sure the design is consistent with the existing application shell and navigation.
- use toast for notifications and error messages.
- ensure to display the correct response messages from the backend for all actions.
- the response may have id integers, but do not display them in the UI. Use them only for API calls and internal state management.
- the frontend should only show the values not the ids for leave type, status, and other enumerations.
- Add the links to the Existing Leave Type and Leave Policy under Leave management section
- remove leave definition menu item from the existing application navigation as it is no longer needed
- Rename Leave Calendar to Holiday Calendar in the existing application navigation