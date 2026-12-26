"""What browsers are told with every page, so that a mistake in one of them, or another site, can do less harm."""

from starlette.datastructures import MutableHeaders

FONTS = "https://fonts.googleapis.com", "https://fonts.gstatic.com"

# Only this site's own scripts run, and nothing may be sent anywhere else. Styles written in a page are allowed.
CONTENT = "; ".join(
    (
        "default-src 'self'",
        f"style-src 'self' 'unsafe-inline' {FONTS[0]}",
        f"font-src {FONTS[1]}",
        "img-src 'self' blob: data:",
        "media-src 'self' blob: data:",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "frame-ancestors 'self'",  # the page with both sides shows the others inside it. No other site may.
    )
)
ALWAYS = {
    "Content-Security-Policy": CONTENT,
    "X-Frame-Options": "SAMEORIGIN",  # the same for old browsers
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(self), microphone=(self), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Strict-Transport-Security": "max-age=31536000",  # browsers ignore it on this computer, where there is no https
}


class Safe:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        async def with_headers(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in ALWAYS.items():
                    headers[name] = value
                # What patients and doctors say must not stay in a browser's or a company network's copy.
                if scope["path"].startswith(("/api/", "/calendar/")):
                    headers["Cache-Control"] = "no-store"
            await send(message)

        await self.app(scope, receive, with_headers if scope["type"] == "http" else send)
