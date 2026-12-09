import sys, os, re
po = r'C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\locale\ru\LC_MESSAGES\messages.po'
mo = r'C:\fe-infinity-lt-clone\fe-infinity-lt\lt-maker-fork\locale\ru\LC_MESSAGES\messages.mo'
try:
    from babel.messages.mofile import write_mo
    from babel.messages.pofile import read_po
    with open(po, 'rb') as f:
        catalog = read_po(f)
    with open(mo, 'wb') as f:
        write_mo(f, catalog)
    print(f"MO file created: {os.path.getsize(mo)} bytes")
    print("SUCCESS")
except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)