# Legacy Billing

Internal billing tool used by the finance team.

- `billing/` — invoice totals (discounts, late fees, tax from the tax service)
- `customers/` — customer registry
- `export/` — CSV export for accounting
- `reports/` — monthly summary

Run the tests from this folder:

    python3 -m unittest discover -t . -s tests
