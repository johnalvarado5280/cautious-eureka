import unittest

from sarcastic_friend.engine import ReplyConfig, SarcasticFriend


class TestSarcasticFriend(unittest.TestCase):
    def test_empty_input_gives_non_empty_reply(self) -> None:
        bot = SarcasticFriend(ReplyConfig(seed=1))
        out = bot.reply("")
        self.assertTrue(isinstance(out, str))
        self.assertTrue(len(out) > 0)

    def test_deterministic_with_seed(self) -> None:
        cfg = ReplyConfig(seed=123, sarcasm=7, style="deadpan")
        bot1 = SarcasticFriend(cfg)
        bot2 = SarcasticFriend(cfg)

        r1 = bot1.reply("hello")
        r2 = bot2.reply("hello")
        self.assertEqual(r1, r2)

    def test_low_sarcasm_is_less_snarky_on_question(self) -> None:
        hi = "Should I go outside today?"
        low = SarcasticFriend(ReplyConfig(seed=7, sarcasm=0))
        high = SarcasticFriend(ReplyConfig(seed=7, sarcasm=10))

        r_low = low.reply(hi)
        r_high = high.reply(hi)

        # Not a perfect metric, but high sarcasm path adds a "tease" line
        self.assertGreaterEqual(len(r_high), len(r_low))


if __name__ == "__main__":
    unittest.main()

