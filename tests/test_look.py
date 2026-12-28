"""Light and dark: every page has the switch, and dark is known before the page is drawn."""

import re
from pathlib import Path

import pytest

STATIC = Path(__file__).parent.parent / "samjhe" / "static"
STYLE = (STATIC / "style.css").read_text(encoding="utf-8")


@pytest.mark.parametrize("page", sorted(STATIC.glob("*.html")), ids=lambda page: page.name)
def test_every_page_has_the_switch_and_does_not_flash(page):
    text = page.read_text(encoding="utf-8")
    assert text.count('id="darkSwitch"') == 1
    assert text.index("/static/look.js") < text.index("/static/style.css") < text.index("</head>")


def test_the_name_of_the_switch_is_not_used_by_a_script():
    # A browser turns every id into a global name. "look" once hid the function that sends the question in the demo.
    for script in STATIC.glob("*.js"):
        if script.name != "look.js":
            assert "darkSwitch" not in script.read_text(encoding="utf-8")


def test_dark_changes_every_colour_and_never_the_print():
    light = re.search(r":root\{color-scheme:light;(.*?)\}", STYLE).group(1)
    before, dark = STYLE.split(":root[data-look=dark]{", 1)
    colours = {name for name, value in re.findall(r"(--[\w-]+):([^;]+)", light) if re.match(r"#|rgb|url", value)}
    assert colours == set(re.findall(r"(--[\w-]+):", dark.split("}", 1)[0]))
    assert before.rstrip().endswith("@media screen{")
