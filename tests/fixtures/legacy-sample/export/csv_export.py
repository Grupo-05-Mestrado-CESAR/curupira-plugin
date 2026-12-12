"""CSV export of invoices for the accounting team."""

import csv
import io

COLUMNS = ["invoice_id", "customer_id", "total", "currency"]


def export_invoices(invoices):
    buf = io.StringIO()
    writer = csv.writer(buf, delimiter=";")
    writer.writerow(COLUMNS)
    for inv in invoices:
        if inv["total"] <= 0:
            continue
        writer.writerow([inv["id"], inv["customer_id"], f"{inv['total']:.2f}", "BRL"])
    return buf.getvalue()
