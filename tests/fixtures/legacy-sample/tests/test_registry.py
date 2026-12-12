import unittest

from customers.registry import CustomerRegistry


class RegistryTest(unittest.TestCase):
    def setUp(self):
        self.registry = CustomerRegistry()

    def test_rejects_duplicate(self):
        self.registry.register("c1", "a@b.com")
        with self.assertRaises(ValueError):
            self.registry.register("c1", "x@y.com")

    def test_rejects_invalid_email(self):
        with self.assertRaises(ValueError):
            self.registry.register("c2", "not-an-email")

    def test_email_is_lowercased(self):
        self.assertEqual(self.registry.register("c3", "Ana@Example.com")["email"], "ana@example.com")
