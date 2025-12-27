from __future__ import annotations

import argparse

from .engine import ReplyConfig, SarcasticFriend


def _build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="sarcastic-friend",
        description="Chat with a sarcastic (but not hateful) friend-bot.",
    )
    p.add_argument("--sarcasm", type=int, default=7, help="0..10 (higher = snarkier)")
    p.add_argument(
        "--style",
        type=str,
        default="deadpan",
        choices=["dry", "deadpan", "chaotic"],
        help="Reply style",
    )
    p.add_argument("--name", type=str, default=None, help="Your name (optional)")
    p.add_argument("--seed", type=int, default=None, help="Deterministic replies")
    p.add_argument("--memory", type=int, default=8, help="How many messages to remember")
    return p


HELP = """Commands:
  /help                 show this help
  /quit                 exit
  /reset                clear conversation memory

Tips:
  - Adjust sarcasm: restart with --sarcasm 0..10
  - Make it deterministic: restart with --seed 123
"""


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    bot = SarcasticFriend(
        ReplyConfig(
            sarcasm=args.sarcasm,
            style=args.style,
            user_name=args.name,
            seed=args.seed,
            memory=args.memory,
        )
    )

    print("sarcastic-friend chat (type /help).", flush=True)

    while True:
        try:
            user = input("you> ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nbot> Bye. Try not to trip over your own dramatic exit.")
            return 0

        if not user:
            print(f"bot> {bot.reply(user)}")
            continue

        if user.startswith("/"):
            cmd = user.strip().lower()
            if cmd in {"/quit", "/exit"}:
                print("bot> Bye. Don’t do anything I wouldn’t do. Actually… do less.")
                return 0
            if cmd == "/help":
                print(HELP.rstrip())
                continue
            if cmd == "/reset":
                bot = SarcasticFriend(bot.config)
                print("bot> Memory wiped. I’ll miss judging your past decisions.")
                continue
            print("bot> That command doesn’t exist. Like your plan. (/help)")
            continue

        print(f"bot> {bot.reply(user)}")


if __name__ == "__main__":
    raise SystemExit(main())

