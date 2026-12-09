import gettext
import os
from app.engine import config


def init_locale():
    # Read language from config, default to 'en' (English)
    current_locale = config.SETTINGS.get('language', 'en')

    locale_path = 'locale/'

    # Build list of locale codes to try: exact code, then with common suffixes
    # This supports ANY language code without hardcoded mapping
    candidates = []

    # Exact match first: locale/ru_RU, locale/en_US, etc.
    if '_' in current_locale:
        candidates.append(current_locale)
    else:
        # Try common full locale codes for short codes
        suffixes = ['_US', '_GB', '_RU', '_DE', '_FR', '_ES', '_JP', '_CN', '_KR', '_IT', '_PT', '_PL', '_NL', '_SE',
                    '_NO', '_DA', '_FI', '_HU', '_CZ', '_TR', '_AR', '_HE', '_TH', '_VI', '_ID']
        for suffix in suffixes:
            candidates.append(current_locale.upper() + suffix)
        candidates.append(current_locale)

    translation_module = None
    for candidate in candidates:
        try:
            translation_module = gettext.translation(
                domain='messages',
                localedir=locale_path,
                languages=[candidate],
                fallback=False
            )
            print(f"Loaded locale: {candidate}")
            break
        except FileNotFoundError:
            continue

    if translation_module is None:
        print(f"Warning: No translation found for '{current_locale}', using fallback (untranslated strings)")
        translation_module = gettext.translation(
            domain='messages',
            localedir=locale_path,
            languages=['en_US'],
            fallback=True
        )

    translation_module.install()  # Magically make the _ function globally available