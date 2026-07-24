# API Endpoints

## Current Active Endpoints

### `GET /`

- Purpose: base health or reachability check.
- Response: `{ "message": "Hello world!" }`
- Auth: no
- Input schema:
  - Path params: none
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "message": "Hello world!"
}
```

### `ALL /api/auth/*authPath`

- Purpose: Better Auth catch-all endpoint.
- Methods: handled by Better Auth via `app.all(...)`
- Auth: handled internally by Better Auth
- Input schema:
  - Path params:
    - `authPath: string`
  - Query params: Better Auth specific
  - Body: Better Auth specific
- Output schema:
  - Better Auth specific response payloads depending on sub-route

### `GET /api-docs`

- Purpose: Swagger UI.
- Auth: no
- Availability: only when `NODE_ENV !== "production"` or `DOCS === "true"`
- Input schema:
  - Path params: none
  - Query params: none
  - Body: none
- Output schema:
  - HTML Swagger UI page

### Unmatched Routes

- Response: `404 { "message": "Not found" }`

## Planned Endpoints

### `GET /user`

- Return the authenticated user profile.
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params: none
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "data": {
    "id": "user-id",
    "name": "User Name",
    "email": "user@example.com",
    "emailVerified": true,
    "image": null,
    "role": "user",
    "banned": false,
    "banReason": null,
    "banExpires": null,
    "createdAt": "2026-07-24T00:00:00.000Z",
    "updatedAt": "2026-07-24T00:00:00.000Z"
  }
}
```

### `GET /v1/user/devices`

- Purpose: return devices linked to the authenticated user through the `user_device` join table.
- Auth: yes
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params: none
  - Query params: none initially
  - Body: none
- Response shape:

```json
{
  "data": [
    {
      "id": "device-id",
      "modelName": "model-name",
      "version": "1.0.0",
      "latitude": 0,
      "longitude": 0,
      "mcc": 0,
      "mnc": 0,
      "createdAt": "2026-07-24T00:00:00.000Z",
      "updatedAt": "2026-07-24T00:00:00.000Z"
    }
  ]
}
```

### `GET /v1/user/devices/:deviceId`

- Return one linked device for the current user.
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params:
    - `deviceId: string`
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "data": {
    "id": "device-id",
    "modelName": "model-name",
    "version": "1.0.0",
    "latitude": 0,
    "longitude": 0,
    "mcc": 0,
    "mnc": 0,
    "createdAt": "2026-07-24T00:00:00.000Z",
    "updatedAt": "2026-07-24T00:00:00.000Z"
  }
}
```

### `GET /v1/user/devices/:deviceId/telemetry/latest`

- Return the latest telemetry row for one linked device.
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params:
    - `deviceId: string`
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "data": {
    "id": "telemetry-id",
    "deviceId": "device-id",
    "carbonDioxideLevel": 400,
    "methaneLevel": 12,
    "waterLevel": 1.5,
    "soilMoistureLevel": 34,
    "batteryLevel": 82,
    "batteryVoltage": 3.9,
    "status": [1],
    "methaneRaw": 123,
    "soilMoistureRaw": 456,
    "createdAt": "2026-07-24T00:00:00.000Z"
  }
}
```

### `GET /v1/user/devices/:deviceId/telemetry`

- Return telemetry history for one linked device.
- Suggested query params: `from`, `to`, `limit`
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params:
    - `deviceId: string`
  - Query params:
    - `from?: string` ISO datetime
    - `to?: string` ISO datetime
    - `limit?: number`
  - Body: none
- Output schema:

```json
{
  "data": [
    {
      "id": "telemetry-id",
      "deviceId": "device-id",
      "carbonDioxideLevel": 400,
      "methaneLevel": 12,
      "waterLevel": 1.5,
      "soilMoistureLevel": 34,
      "batteryLevel": 82,
      "batteryVoltage": 3.9,
      "status": [1],
      "methaneRaw": 123,
      "soilMoistureRaw": 456,
      "createdAt": "2026-07-24T00:00:00.000Z"
    }
  ]
}
```

### `POST /v1/user/devices/:deviceId/link`

- Link an existing device to the current user.
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params:
    - `deviceId: string`
  - Query params: none
  - Body:

```json
{}
```

- Output schema:

```json
{
  "message": "Device linked successfully"
}
```

### `DELETE /v1/user/devices/:deviceId/link`

- Unlink a device from the current user.
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params:
    - `deviceId: string`
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "message": "Device unlinked successfully"
}
```

### `GET /healthz`

- Dedicated container or orchestrator health endpoint.
- Input schema:
  - Path params: none
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "status": "ok"
}
```

### `GET /readyz`

- Readiness check for dependencies such as database and RabbitMQ.
- Input schema:
  - Path params: none
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "status": "ready",
  "checks": {
    "database": "ok",
    "rabbitmq": "ok"
  }
}
```

### `GET /v1/user/devices/:deviceId/users`

- Admin-only or owner-restricted endpoint to list users linked to a device.
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params:
    - `deviceId: string`
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "data": [
    {
      "id": "user-id",
      "name": "User Name",
      "email": "user@example.com",
      "role": "user"
    }
  ]
}
```

### `GET /v1/user/telemetry/latest`

- Return recent telemetry across all devices linked to the authenticated user.
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params: none
  - Query params:
    - `limit?: number`
  - Body: none
- Output schema:
  - Same item schema as telemetry list, returned in `data: []`

### `GET /v1/user/telemetry`

- Return recent telemetry across all linked devices with optional filters.
- Suggested query params: `deviceId`, `from`, `to`, `limit`
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params: none
  - Query params:
    - `deviceId?: string`
    - `from?: string` ISO datetime
    - `to?: string` ISO datetime
    - `limit?: number`
  - Body: none
- Output schema:
  - Same item schema as telemetry list, returned in `data: []`

### `GET /v1/user/sessions`

- Return active sessions for the authenticated user.
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params: none
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "data": [
    {
      "id": "session-id",
      "expiresAt": "2026-07-24T00:00:00.000Z",
      "createdAt": "2026-07-24T00:00:00.000Z",
      "updatedAt": "2026-07-24T00:00:00.000Z",
      "ipAddress": "127.0.0.1",
      "userAgent": "Mozilla/5.0"
    }
  ]
}
```

### `DELETE /v1/user/sessions/:sessionId`

- Revoke one active session for the authenticated user.
- Input schema:
  - Headers: authenticated session headers or cookies
  - Path params:
    - `sessionId: string`
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "message": "Session revoked successfully"
}
```

## Planned Admin Endpoints

### `GET /v1/admin/users`

- List users.
- Useful filters: `email`, `role`, `banned`, `limit`, `offset`
- Input schema:
  - Headers: admin-authenticated session headers or cookies
  - Query params:
    - `email?: string`
    - `role?: string`
    - `banned?: boolean`
    - `limit?: number`
    - `offset?: number`
- Output schema:
  - `data: UserSummary[]`

### `GET /v1/admin/users/:userId`

- Return one user with linked devices and account status.
- Input schema:
  - Headers: admin-authenticated session headers or cookies
  - Path params:
    - `userId: string`
- Output schema:
  - `data: UserDetail`

### `PATCH /v1/admin/users/:userId`

- Update user profile fields such as `name` or `role`.
- Input schema:

```json
{
  "name": "Updated Name",
  "role": "admin"
}
```

- Output schema:
  - `data: UserDetail`

### `POST /v1/admin/users/:userId/ban`

- Ban a user.
- Suggested body: `reason`, `expiresAt`
- Input schema:

```json
{
  "reason": "policy violation",
  "expiresAt": "2026-08-01T00:00:00.000Z"
}
```

- Output schema:

```json
{
  "message": "User banned successfully"
}
```

### `POST /v1/admin/users/:userId/unban`

- Remove a user ban.
- Input schema:
  - Path params:
    - `userId: string`
  - Body:

```json
{}
```

- Output schema:

```json
{
  "message": "User unbanned successfully"
}
```

### `GET /v1/admin/users/:userId/devices`

- List devices linked to a specific user.
- Input schema:
  - Path params:
    - `userId: string`
- Output schema:
  - Same device list schema as `GET /v1/user/devices`

### `POST /v1/admin/users/:userId/devices/:deviceId/link`

- Link a device to a user.
- Input schema:
  - Path params:
    - `userId: string`
    - `deviceId: string`
  - Body:

```json
{}
```

- Output schema:

```json
{
  "message": "Device linked to user successfully"
}
```

### `DELETE /v1/admin/users/:userId/devices/:deviceId/link`

- Unlink a device from a user.
- Input schema:
  - Path params:
    - `userId: string`
    - `deviceId: string`
  - Body: none
- Output schema:

```json
{
  "message": "Device unlinked from user successfully"
}
```

### `GET /v1/admin/devices`

- List all devices.
- Useful filters: `modelName`, `version`, `limit`, `offset`
- Input schema:
  - Query params:
    - `modelName?: string`
    - `version?: string`
    - `limit?: number`
    - `offset?: number`
- Output schema:
  - Same device list schema as `GET /v1/user/devices`

### `GET /v1/admin/devices/:deviceId`

- Return one device with linked users and latest telemetry snapshot.
- Input schema:
  - Path params:
    - `deviceId: string`
- Output schema:
  - `data: DeviceDetailWithUsersAndLatestTelemetry`

### `PATCH /v1/admin/devices/:deviceId`

- Update editable device metadata.
- Input schema:

```json
{
  "modelName": "updated-model",
  "version": "1.0.1",
  "latitude": 1.23,
  "longitude": 4.56,
  "mcc": 123,
  "mnc": 45
}
```

- Output schema:
  - `data: DeviceDetail`

### `GET /v1/admin/devices/:deviceId/telemetry`

- Return telemetry history for any device without ownership restriction.
- Input schema:
  - Path params:
    - `deviceId: string`
  - Query params:
    - `from?: string`
    - `to?: string`
    - `limit?: number`
- Output schema:
  - Same telemetry list schema as user telemetry endpoints

### `GET /v1/admin/telemetry/latest`

- Global latest telemetry feed across devices.
- Input schema:
  - Query params:
    - `limit?: number`
- Output schema:
  - Same telemetry list schema as user telemetry endpoints

### `GET /v1/admin/telemetry/errors`

- List malformed or failed ingestion events if error payloads are persisted later.
- Input schema:
  - Query params:
    - `limit?: number`
    - `from?: string`
    - `to?: string`
- Output schema:

```json
{
  "data": [
    {
      "source": "rabbitmq_consumer",
      "error": "Telemetry schema validation failed",
      "payload": "{...}",
      "createdAt": "2026-07-24T00:00:00.000Z"
    }
  ]
}
```

## Other Missing Paths Worth Adding

### `GET /v1/device/:deviceId/public`

- Optional public or token-scoped device summary endpoint if devices need non-user dashboard access.
- Input schema:
  - Path params:
    - `deviceId: string`
- Output schema:
  - `data: PublicDeviceSummary`

### `POST /v1/device/:deviceId/claim`

- Allow a signed-in user to claim a device and create the `user_device` link.
- Input schema:
  - Path params:
    - `deviceId: string`
  - Body:

```json
{
  "claimCode": "optional-claim-code"
}
```

- Output schema:

```json
{
  "message": "Device claimed successfully"
}
```

### `POST /v1/device/:deviceId/unclaim`

- Remove a self-service device claim.
- Input schema:
  - Path params:
    - `deviceId: string`
  - Body:

```json
{}
```

- Output schema:

```json
{
  "message": "Device unclaimed successfully"
}
```

### `GET /v1/system/config`

- Return safe frontend-consumable config if needed, such as feature flags.
- Input schema:
  - Path params: none
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "data": {
    "features": {
      "docs": true
    }
  }
}
```

### `GET /v1/system/version`

- Return API version, build version, and deployment metadata.
- Input schema:
  - Path params: none
  - Query params: none
  - Body: none
- Output schema:

```json
{
  "data": {
    "apiVersion": "1.0.0",
    "buildVersion": "1.2.0",
    "environment": "production"
  }
}
```
