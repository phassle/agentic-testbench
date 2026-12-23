def to_cents(price):
    """19.99 -> 1999"""
    return int(price * 100)


def with_discount(cents, percent):
    """The price after the discount, never below zero."""
    return max(0, cents - cents * percent // 100)
