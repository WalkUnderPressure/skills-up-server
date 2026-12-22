# Dashboard list API

The dashboard endpoints require authentication and an `ADMIN` role:

- `GET /dashboard/users`
- `GET /dashboard/posts`

Both endpoints return `{ items, totalCount, page, pageSize }`. Pagination is
1-based and uses database-side offset pagination. `page` defaults to `1`;
`pageSize` defaults to `100` and accepts only `20`, `100`, `500`, or `1000`.
An out-of-range page returns an empty `items` array without changing the
requested page or total count.

## Shared query parameters

| Parameter | Meaning |
| --- | --- |
| `page` | Positive, 1-based page number. |
| `pageSize` | `20`, `100`, `500`, or `1000`. |
| `sortBy` | Endpoint-specific whitelisted field; defaults to `createdAt`. |
| `sortDir` | `asc` or `desc`; defaults to `desc`. |
| `search` | Case-insensitive substring search, up to 200 characters. |
| `filters` | URL-encoded JSON object containing endpoint-specific filters. |

Sorting always adds the document `id` as the last key in the selected
direction, so rows with duplicate sort values have deterministic order.
Unknown parameters, sort fields, and filters are rejected with HTTP 400.

## Users

Supported `sortBy` fields: `username`, `roles`, `createdAt`, `id`.

Supported filters:

| Filter | Type | Behavior |
| --- | --- | --- |
| `role` | `ADMIN`, `USER`, or `GUEST` | Matches users whose `roles` array contains the role. |
| `createdFrom` | ISO-8601 date or datetime | Inclusive lower bound for `createdAt`. |
| `createdTo` | ISO-8601 date or datetime | Inclusive upper bound for `createdAt`. |

Date-only bounds are interpreted as UTC calendar dates; `createdTo` includes
the entire specified day.

`search` matches `username`. User rows contain `id`, `username`, `roles`, and
`createdAt` (Unix epoch milliseconds). Passwords and authentication data are
never returned.

Example request:

```http
GET /dashboard/users?page=2&pageSize=20&sortBy=username&sortDir=asc&search=alex&filters=%7B%22role%22%3A%22USER%22%2C%22createdFrom%22%3A%222025-01-01T00%3A00%3A00.000Z%22%7D
```

Example response:

```json
{
  "items": [
    {
      "id": "676f1f3a5a9c2c1234567890",
      "username": "alex-user",
      "roles": ["USER"],
      "createdAt": 1735689600000
    }
  ],
  "totalCount": 38,
  "page": 2,
  "pageSize": 20
}
```

## Posts

Supported `sortBy` fields: `title`, `createdAt`, `published`, `views`,
`authorId`, `id`.

Supported filters:

| Filter | Type | Behavior |
| --- | --- | --- |
| `status` | `published` or `draft` | Maps to the existing `published` boolean. |
| `authorId` | MongoDB ObjectId | Matches the post's existing `userId`. |
| `createdFrom` | ISO-8601 date or datetime | Inclusive lower bound for `createdAt`. |
| `createdTo` | ISO-8601 date or datetime | Inclusive upper bound for `createdAt`. |

Date-only bounds are interpreted as UTC calendar dates; `createdTo` includes
the entire specified day.

`search` matches `title` or `subtitle`. Post rows contain `id`, `title`,
`subtitle`, `published`, `createdAt` (Unix epoch milliseconds), `views`,
`authorId`, and `author` (`{ id, username }` or `null`). Author details are
loaded in one aggregation rather than one query per post.

## Demo data migration

Run `npm run migrate:up` to apply pending migrations, including the fixed-seed
insertion of 10,000 demo users and 10,000 demo posts in batches. The demo-data
migration refuses to run when `NODE_ENV=production`.

To remove only those demo records, run `npm run migrate:down` while the
demo-data migration is the latest applied migration. Its rollback matches the
migration's private marker and leaves other users and posts untouched.

Example request:

```http
GET /dashboard/posts?page=1&pageSize=100&sortBy=createdAt&sortDir=desc&filters=%7B%22status%22%3A%22published%22%2C%22authorId%22%3A%22676f1f3a5a9c2c1234567890%22%2C%22createdTo%22%3A%222025-12-31T23%3A59%3A59.999Z%22%7D
```

Example response:

```json
{
  "items": [
    {
      "id": "676f1f3a5a9c2c1234567891",
      "title": "A sample post",
      "subtitle": "A short summary",
      "published": true,
      "createdAt": 1735689600000,
      "views": 42,
      "authorId": "676f1f3a5a9c2c1234567890",
      "author": {
        "id": "676f1f3a5a9c2c1234567890",
        "username": "alex-user"
      }
    }
  ],
  "totalCount": 1,
  "page": 1,
  "pageSize": 100
}
```
