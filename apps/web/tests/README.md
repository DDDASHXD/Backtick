# Workspace tests

Run the unit and Markdown rendering tests with `pnpm --filter @backtick/web test`.
They do not require MongoDB or a Next.js server.

Run `pnpm --filter @backtick/web test -- --mongo` to also test publication settings and
metadata, address availability, discussion permissions, and asset access
against local MongoDB on port 27017.
The fixture uses the default Docker Compose MongoDB credentials. To use
different local credentials, set `BACKTICK_TEST_MONGO_URI` to a loopback MongoDB
URI on port 27017; only its host and credentials are used, with authentication
against `admin`. The app's `MONGODB_URI` is ignored in the test worker. The
fixture creates a uniquely named `backtick_test_*` database and drops it on
teardown. Credentials need permission to create and drop that scratch database.

To also exercise real S3 reads, writes, deletes, and authorization through the
upload routes, set `BACKTICK_TEST_S3_BUCKET`, `BACKTICK_TEST_S3_ACCESS_KEY_ID`,
and `BACKTICK_TEST_S3_SECRET_ACCESS_KEY` when running the Mongo suite. Use a
dedicated test bucket with read/write/delete access under `whackmd/`. Optional
settings are `BACKTICK_TEST_S3_ENDPOINT`, `BACKTICK_TEST_S3_REGION`,
`BACKTICK_TEST_S3_PATH_STYLE=true`, and `BACKTICK_TEST_S3_SESSION_TOKEN`. The suite
creates probe and image objects and removes them after the run. No Next.js
server is needed.
