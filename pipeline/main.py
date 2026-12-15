import argparse
import os
import sys

from .config import Settings
from .engine import ADAPTERS, sync
from .models import Subscription
from .privacy import TEMPLATE, audit
from .url_parser import parse_link


def main():
    cli = argparse.ArgumentParser(prog="summerday")
    cmds = cli.add_subparsers(dest="cmd", required=True)
    cmds.add_parser("sync").add_argument("--local", action="store_true")
    cmds.add_parser("resolve").add_argument("link")
    guard = cmds.add_parser("audit-privacy")
    guard.add_argument("--dist", action="store_true")
    guard.add_argument("--personal", action="store_true")
    cmds.add_parser("serve").add_argument("--open", action="store_true")
    args = cli.parse_args()
    if args.cmd == "audit-privacy":
        is_public = (
            os.getenv("GITHUB_REPOSITORY", "").lower() == TEMPLATE or not args.personal
        )
        audit(public=is_public, dist=args.dist)
        print("Privacy audit passed")
    elif args.cmd == "resolve":
        sub = Subscription(**parse_link(args.link))
        adapter = ADAPTERS[sub.platform](Settings(True))
        try:
            print(adapter.resolve_subscription(sub).model_dump_json())
        finally:
            adapter.close()
    elif args.cmd == "serve":
        from .server import serve

        serve(open_browser=args.open)
    else:
        status = sync(Settings(args.local))
        print("Updated:", status["updates"], "Source errors:", status["failed"])
        if status["failed"]:
            return 2
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(
            "SummerDay failed ("
            + type(exc).__name__
            + "). Check configuration and permissions.",
            file=sys.stderr,
        )
        sys.exit(1)
