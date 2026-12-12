"""Monthly summary report."""


def monthly_summary(invoices):
    return {"count": len(invoices), "sum": sum(i["total"] for i in invoices)}
