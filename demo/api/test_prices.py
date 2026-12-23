import unittest

from prices import to_cents, with_discount


class Prices(unittest.TestCase):
    def test_to_cents(self):
        self.assertEqual(to_cents(10.50), 1050)

    def test_discount(self):
        self.assertEqual(with_discount(1000, 25), 750)

    def test_discount_is_never_negative(self):
        self.assertEqual(with_discount(1000, 150), 0)


if __name__ == "__main__":
    unittest.main()
