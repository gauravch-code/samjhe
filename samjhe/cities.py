"""The city a doctor works in, so that a nearby doctor is asked before one far away.

People write the same city in different ways. These are the pairs that are both in everyday use.
"""

SAME = {
    "allahabad": "prayagraj",
    "bangalore": "bengaluru",
    "baroda": "vadodara",
    "bombay": "mumbai",
    "calcutta": "kolkata",
    "calicut": "kozhikode",
    "cochin": "kochi",
    "delhi": "new delhi",
    "gurgaon": "gurugram",
    "hyd": "hyderabad",
    "madras": "chennai",
    "mangalore": "mangaluru",
    "mysore": "mysuru",
    "pondicherry": "puducherry",
    "poona": "pune",
    "trichy": "tiruchirappalli",
    "trivandrum": "thiruvananthapuram",
    "vizag": "visakhapatnam",
}


def plain(city: str) -> str:
    """How two cities are compared. Never shown."""
    found = " ".join(city.casefold().replace(".", " ").split())
    return SAME.get(found, found)


def same(one: str, other: str) -> bool:
    return bool(plain(one)) and plain(one) == plain(other)
