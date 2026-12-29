PASSWORD_MIN_LENGTH = 8
PASSWORD_MAX_LENGTH = 20
EMAIL_MAX_LENGTH = 254


def password_errors(value: str) -> list[str]:
    """Same rules as the frontend. Returns the labels of the rules that fail."""
    errors: list[str] = []
    length = len(value)  # code points in Python, matching the frontend

    if length < PASSWORD_MIN_LENGTH or length > PASSWORD_MAX_LENGTH:
        errors.append(f"{PASSWORD_MIN_LENGTH} to {PASSWORD_MAX_LENGTH} characters")
    if not any(c.isdecimal() for c in value):
        errors.append("at least one number")
    if not any(c.isalpha() for c in value):
        errors.append("at least one letter")
    if not any(not c.isalnum() and not c.isspace() for c in value):
        errors.append("at least one symbol")
    if not any(c.isupper() for c in value):
        errors.append("at least one capital letter")
    return errors


def normalize_email(raw: str) -> str | None:
    """Trims and lowercases. Returns None if the value is not a usable email."""
    email = raw.strip().lower()
    if not email or len(email) > EMAIL_MAX_LENGTH:
        return None
    local, sep, domain = email.partition("@")
    if not sep or not local or "." not in domain or any(ch.isspace() for ch in email):
        return None
    return email