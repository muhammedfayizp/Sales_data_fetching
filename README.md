# Petpooja Sales Data Sync

A JavaScript application that fetches sales data from the Petpooja API, validates and transforms the response, and stores the records in a local SQLite database.

The standalone synchronization script fulfills the machine-test requirements. A read-only React dashboard and Express REST API are included for inspecting the stored sales data.

## Features

- Live sales data fetching with configurable date range
- SQLite storage using the required `sales_data` table schema
- Repository architecture separating persistence from business logic
- Bulk upsert with prepared statements and atomic transactions
- Duplicate prevention on repeated synchronization
- Environment-based API credentials, request timeout, and automatic retries
- Sales dashboard with receipt search, filters, totals, and server-side pagination
- Automated tests for data mapping, API failures, database operations, and the REST endpoint

## Tech Stack

| Component | Technology |
| --- | --- |
| Backend | Node.js, Express.js, JavaScript (ES modules) |
| Frontend | React.js, Vite |
| Database | SQLite, built-in `node:sqlite` |
| Testing | Node.js built-in test runner |

## Getting Started

### Prerequisites

- Node.js 22.17.1 or later (tested with Node.js 22.17.1 and Node.js 24)
- npm
- Internet access and the supplied Petpooja credentials, only when fetching live data

SQLite is built into the Node.js runtime used by this project; no separate database server is required. Node.js 22 may display an experimental SQLite warning, which is not an application error.

### 1. Install dependencies

Clone or download this repository and open a terminal in the project root, where `package.json` is located.

```bash
npm ci
```

The included lock file provides reproducible dependency installation.

### 2. Configure environment variables

The included `sales_data.db` is already populated. API credentials are required only if you want to synchronize again, not to run the tests or dashboard.

Copy the example environment file:

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

macOS/Linux:

```bash
cp .env.example .env
```

Open the new `.env` file in a text editor and fill in the credentials supplied with the machine test.

| Environment variable | API query parameter |
| --- | --- |
| `PETPOOJA_APP_KEY` | `app_key` |
| `PETPOOJA_APP_SECRET` | `app_secret` |
| `PETPOOJA_ACCESS_TOKEN` | `access_token` |
| `PETPOOJA_REST_ID` | `restID` |

Configuration defaults in `.env.example`:

| Variable | Default |
| --- | --- |
| `PETPOOJA_API_URL` | `https://api.petpooja.com/V1/orders/get_sales_data/` |
| `FROM_DATE` | `2025-05-03 00:00:00` |
| `TO_DATE` | `2025-05-30 23:59:19` |
| `DB_PATH` | `./sales_data.db` (relative to project root) |
| `API_TIMEOUT_MS` | `45000` |
| `API_MAX_ATTEMPTS` | `3` (including the initial request) |
| `HOST` | `127.0.0.1` |
| `PORT` | `4000` |

Use the HTTPS endpoint without credentials in the URL. The script adds credentials as encoded query parameters. Remove any unintended line breaks in the supplied credential values. Never commit the actual `.env` file.

### 3. Fetch and store sales data

```bash
npm run sync
```

The script runs independently of Express and React. It fetches the requested date range, validates the API response and each record, and stores the records in a single SQLite transaction. It creates the database and table when needed.

Verified repeat-sync output on Node.js 22.17.1:

```json
{
  "success": true,
  "fetched": 1287,
  "processed": 1287,
  "changed": 0,
  "unchanged": 1287,
  "totalStored": 1287,
  "elapsedMs": 2660
}
```

The included database contains 1,287 records from May 3–30, 2025. Since all records were already present, the repeated sync correctly avoided duplicates. The `changed` count includes inserts and updates. Execution time varies with the network and data size; 2.66 seconds is an observed end-to-end execution, not a performance guarantee.

### 4. Run the dashboard

```bash
npm run build
npm start
```

Open [http://127.0.0.1:4000](http://127.0.0.1:4000).

The dashboard displays transaction totals, net sales, tax, discounts, receipt search, date filters, transaction status, payment mode, and paginated transactions.

For frontend development, run `npm start` and `npm run dev` in separate terminals, then open [http://127.0.0.1:5173](http://127.0.0.1:5173). The Vite proxy targets port 4000.

## Project Structure

```text
sales-data-machine-test/
├── client/
│   ├── src/
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── index.html
│   └── vite.config.js
├── server/
│   ├── config/
│   │   └── env.js
│   ├── controllers/
│   │   └── sales.controller.js
│   ├── db/
│   │   ├── database.js
│   │   └── schema.sql
│   ├── repositories/
│   │   └── sales.repository.js
│   ├── routes/
│   │   └── sales.routes.js
│   ├── services/
│   │   ├── petpooja.service.js
│   │   ├── sales.mapper.js
│   │   └── sales.service.js
│   ├── scripts/
│   │   └── sync-sales.js
│   ├── app.js
│   └── server.js
├── tests/
│   └── sales.test.js
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
└── sales_data.db
```

## Architecture

```mermaid
flowchart TD
    CLI[Sync CLI] --> Service[Sales service]
    Service --> API[Petpooja API service]
    API --> Remote[Petpooja HTTPS API]
    Service --> Mapper[Data mapper and validator]
    Mapper --> Repo[Sales repository]
    Repo --> DB[(SQLite)]
    UI[React dashboard] --> Routes[Express routes]
    Routes --> Controller[Sales controller]
    Controller --> Repo
```

- **API service:** HTTP request construction, timeout, response validation, retry policy.
- **Sales service:** Coordinates fetching, transformation, and persistence.
- **Mapper:** Converts API field names and amount strings into validated database values.
- **Repository:** Encapsulates prepared SQL statements, transactions, upsert, filtering, aggregation, and pagination.
- **Controllers and routes:** Validate REST query parameters and return stored data.
- **Database:** Initializes the required schema and indexes.

The repository pattern separates database access from business logic and presentation. It makes the code easier to maintain and enables isolated testing with in-memory SQLite.

## Database Schema and Field Mapping

The exact required table definition is in `server/db/schema.sql`. The API response contains a `success` indicator and a `Records` array.

| Petpooja API field | SQLite column | Type |
| --- | --- | --- |
| Generated by SQLite | id | INTEGER PRIMARY KEY AUTOINCREMENT |
| Receipt number | receipt_number | TEXT |
| Receipt Date | sale_date | TEXT |
| Transaction Time | transaction_time | TEXT |
| Invoice amount | sale_amount | REAL |
| Tax amount | tax_amount | REAL |
| Discount amount | discount_amount | REAL |
| Round Off | round_off | REAL |
| Net sale | net_sale | REAL |
| Payment Mode | payment_mode | TEXT |
| Order Type | order_type | TEXT |
| Transaction status | transaction_status | TEXT |

Receipt numbers remain strings to preserve leading zeros. Amounts are converted to finite numeric values, including signed round-off amounts. The source net sale and transaction status (SALE or RETURN) are preserved; fields outside the required schema are not stored.

## REST API

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/health` | Server health check |
| GET | `/api/sales` | Paginated sales records and filtered totals |

The sales endpoint supports optional query parameters:

| Parameter | Description |
| --- | --- |
| `page` | Page number, default 1 |
| `limit` | Records per page, default 25, maximum 100 |
| `from`, `to` | Inclusive date range, YYYY-MM-DD |
| `status` | SALE or RETURN |
| `payment` | Exact payment mode |
| `search` | Literal substring of the receipt number |

Example request:

```text
GET /api/sales?page=1&limit=25&from=2025-05-03&to=2025-05-30&status=SALE
```

The response includes `records`, `summary`, `page`, `limit`, and `totalPages`. The summary is calculated over the filtered dataset, not just the current page.

## Performance and Error Handling

| Technique | Benefit |
| --- | --- |
| One request for the selected date range | Avoids making a network request per receipt |
| Reused prepared statements | Reduces repeated SQL preparation and binds values safely |
| Single bulk transaction | Reduces per-row commit overhead and ensures atomic writes |
| Composite unique index | Prevents duplicate records on repeat synchronization |
| Conditional UPSERT | Avoids rewriting unchanged values while allowing corrections |
| Date/time index | Helps date-range filtering and ordered reads |
| WAL journal mode and busy timeout | Supports concurrent reading and writing with brief lock waits |
| SQL aggregation and pagination | Transfers only the requested page to the browser |
| Request timeout and retry backoff | Recovers from transient network errors, HTTP 408/429 and 5xx responses |
| Strict response and field validation | Rejects unsuccessful or malformed API responses before writing |
| Transaction rollback | Prevents partial imports when a database operation fails |

The retry mechanism uses bounded exponential backoff with jitter. Authentication errors and invalid JSON fail without unnecessary retries. Failures produce a nonzero exit code and do not expose credential-bearing URLs in application logs.

The upsert identity is `receipt_number + sale_date + transaction_status`. The supplied dataset had no collisions on this key. Duplicate keys within one API response are rejected to avoid silently dropping ambiguous rows.

## Testing and Verification

```bash
npm test
```

All 11 automated tests passed on Node.js 22.17.1. Tests use simulated API responses and in-memory SQLite, so they do not need real credentials or alter the submitted database.

Coverage includes mapping, invalid data, returns, API retries, authentication failures, malformed JSON, duplicate prevention, updates, rollback, SQL filtering, pagination, and REST endpoint validation.

| Verification | Result |
| --- | --- |
| Live API response | 1,287 records |
| Stored records | 1,287 |
| Repeat sync | 1,287 unchanged, no duplicate rows added |
| SQLite integrity check | Passed |
| Automated tests | 11/11 passed |
| Frontend production build | Passed |
| Express API health and sales retrieval | Passed |

To inspect the database with a SQLite client:

```sql
SELECT COUNT(*) AS total_records FROM sales_data;
SELECT MIN(sale_date), MAX(sale_date) FROM sales_data;
PRAGMA integrity_check;
```

## Design Considerations

- This implementation is intended for the supplied single-restaurant dataset. If extending it to multiple restaurants or multiple returns per receipt, use a stable provider transaction identifier and restaurant identifier in the unique key.
- The required schema uses SQLite REAL for amounts. Financial production systems may benefit from integer minor units or decimal arithmetic.
- The API response is processed in memory, appropriate for this dataset. Larger workloads may require API pagination, streaming, or a separate import worker.
- The dashboard is local, read-only, and bound to loopback by default. Authentication would be required before exposing it externally.
- The database contains company transaction data. Restrict repository access to authorized reviewers and keep the real credentials outside version control.

