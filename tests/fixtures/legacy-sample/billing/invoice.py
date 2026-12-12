"""Invoice calculation for the billing module."""

from billing.tax_client import fetch_tax_rate

LATE_FEE_RATE = 0.02
MAX_DISCOUNT = 0.15


def subtotal(items):
    return sum(item["price"] * item["qty"] for item in items)


def discount_rate(customer):
    if customer["tier"] == "gold":
        rate = 0.12
    elif customer["tier"] == "silver":
        rate = 0.05
    else:
        rate = 0.0
    if customer.get("years_active", 0) >= 5:
        rate += 0.05
    return min(rate, MAX_DISCOUNT)


def late_fee(amount, days_late):
    if days_late <= 3:
        return 0.0
    return round(amount * LATE_FEE_RATE * (days_late // 30 + 1), 2)


def total(items, customer, region, days_late=0):
    base = subtotal(items)
    discounted = base * (1 - discount_rate(customer))
    taxed = discounted * (1 + fetch_tax_rate(region))
    return round(taxed + late_fee(taxed, days_late), 2)
