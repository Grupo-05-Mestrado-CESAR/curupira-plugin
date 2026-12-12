"""Client for the external tax-rate service."""

import json
import urllib.request

TAX_SERVICE_URL = "http://tax.internal.example/rates"
DEFAULT_RATE = 0.0


def fetch_tax_rate(region, opener=urllib.request.urlopen):
    try:
        with opener(f"{TAX_SERVICE_URL}?region={region}", timeout=2) as resp:
            return float(json.load(resp)["rate"])
    except OSError:
        return DEFAULT_RATE
