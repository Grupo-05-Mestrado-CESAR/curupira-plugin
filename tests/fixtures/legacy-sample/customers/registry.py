"""Customer registry."""

import re

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$")
TIERS = ("standard", "silver", "gold")


class CustomerRegistry:
    def __init__(self):
        self._customers = {}

    def register(self, customer_id, email, tier="standard"):
        if customer_id in self._customers:
            raise ValueError("duplicate customer")
        if not _EMAIL.match(email):
            raise ValueError("invalid email")
        if tier not in TIERS:
            raise ValueError("unknown tier")
        self._customers[customer_id] = {"id": customer_id, "email": email.lower(), "tier": tier, "years_active": 0}
        return self._customers[customer_id]

    def get(self, customer_id):
        return self._customers[customer_id]
