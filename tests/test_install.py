"""The "Get the app" button: a browser installs the site only if this description is right."""
import re

from fastapi.testclient import TestClient

from samjhe.main import app

site = TestClient(app)


def test_the_front_page_can_be_installed():
    page = site.get("/").text
    address = re.search(r'rel="manifest" href="([^"]+)"', page).group(1)
    answer = site.get(address)
    told = answer.json()
    assert answer.headers["content-type"].startswith("application/manifest+json")
    assert told["display"] == "standalone"
    assert site.get(told["start_url"]).status_code == 200
    assert {icon["sizes"] for icon in told["icons"]} == {"192x192", "512x512"}
    assert all(site.get(icon["src"]).status_code == 200 for icon in told["icons"])


def test_the_app_is_not_the_patients_own_icon():
    """Two ids: the front page and a patient's page can both be on one phone."""
    mine = site.get("/ask.webmanifest?language=hi&android=1").json()
    assert site.get("/static/samjhe.webmanifest").json()["id"] != mine["id"]


def test_the_installed_app_has_no_demo():
    """Whoever installs it has decided already. Its first screen leads only to people's own pages."""
    start = site.get("/static/samjhe.webmanifest").json()["start_url"]
    page = site.get(start).text
    assert start.startswith("/app")
    assert "/try" not in page and "#demo" not in page and 'href="/"' not in page


def test_a_dead_link_in_the_app_leads_back():
    for address in ("/ask", "/doctor", "/clinic"):
        assert re.search(r'class="[^"]*\binApp\b[^"]*" href="/app"', site.get(address).text), address
