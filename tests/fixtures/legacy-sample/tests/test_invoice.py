import unittest

from billing import invoice


class DiscountTest(unittest.TestCase):
    def test_gold_discount(self):
        self.assertEqual(invoice.discount_rate({"tier": "gold"}), 0.12)

    def test_discount_is_capped(self):
        customer = {"tier": "gold", "years_active": 10}
        self.assertEqual(invoice.discount_rate(customer), 0.15)


class LateFeeTest(unittest.TestCase):
    def test_grace_period(self):
        self.assertEqual(invoice.late_fee(100.0, 3), 0.0)

    def test_late_fee_first_period(self):
        self.assertEqual(invoice.late_fee(100.0, 10), 1.0)


class TotalTest(unittest.TestCase):
    def test_total_applies_discount_before_tax(self):
        invoice.fetch_tax_rate = lambda region: 0.10
        items = [{"price": 100.0, "qty": 1}]
        self.assertEqual(invoice.total(items, {"tier": "silver"}, "SP"), 104.5)
