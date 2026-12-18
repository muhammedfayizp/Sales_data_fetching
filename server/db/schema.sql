CREATE TABLE IF NOT EXISTS sales_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_number TEXT,
    sale_date TEXT,
    transaction_time TEXT,
    sale_amount REAL,
    tax_amount REAL,
    discount_amount REAL,
    round_off REAL,
    net_sale REAL,
    payment_mode TEXT,
    order_type TEXT,
    transaction_status TEXT
);

-- A receipt can be repeated on another day or recorded as a return.
CREATE UNIQUE INDEX IF NOT EXISTS ux_sales_identity
ON sales_data(receipt_number, sale_date, transaction_status);

-- Helps date-range filters and ordered/paginated reads.
CREATE INDEX IF NOT EXISTS ix_sales_date_time
ON sales_data(sale_date DESC, transaction_time DESC, id DESC);
