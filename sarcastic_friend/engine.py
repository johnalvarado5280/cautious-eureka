from __future__ import annotations

import dataclasses
import random
import re
from collections import deque
from typing import Deque, Iterable


@dataclasses.dataclass(frozen=True)
class ReplyConfig:
    sarcasm: int = 7  # 0..10
    style: str = "deadpan"  # dry|deadpan|chaotic
    user_name: str | None = None
    seed: int | None = None
    memory: int = 8  # last N user messages

    def normalized(self) -> "ReplyConfig":
        sarcasm = int(max(0, min(10, self.sarcasm)))
        style = (self.style or "deadpan").strip().lower()
        if style not in {"dry", "deadpan", "chaotic"}:
            style = "deadpan"
        memory = int(max(0, min(50, self.memory)))
        user_name = (self.user_name or "").strip() or None
        return dataclasses.replace(
            self, sarcasm=sarcasm, style=style, memory=memory, user_name=user_name
        )


class SarcasticFriend:
    def __init__(self, config: ReplyConfig | None = None) -> None:
        self.config = (config or ReplyConfig()).normalized()
        self._rng = random.Random(self.config.seed)
        self._memory: Deque[str] = deque(maxlen=self.config.memory)

    def reply(self, user_text: str) -> str:
        text = (user_text or "").strip()
        if not text:
            return self._pick(
                [
                    "You gonna type a thought, or are we doing interpretive silence today?",
                    "Nothing? Incredible. A minimalist masterpiece.",
                    "Okay. Strong argument. No notes.",
                ]
            )

        self._memory_append(text)

        # Safety guardrails: if user is trying to push into hateful content,
        # refuse briefly and pivot.
        if _looks_hateful_or_targeted(text):
            return self._pick(
                [
                    "Yeah, no. I’m sarcastic, not cruel. Try again without punching down.",
                    "Hard pass. I do jokes, not hate. What do you *actually* want to talk about?",
                    "Let’s not. Pick a topic that doesn’t involve being awful to people.",
                ]
            )

        intent = _classify_intent(text)

        # Special cases
        if intent == "greeting":
            return self._with_style(
                self._pick(
                    [
                        "Oh look, a human. Hi.",
                        "Hey. I was just enjoying the silence, but welcome.",
                        "Hello. Try not to break anything.",
                    ]
                )
            )
        if intent == "goodbye":
            return self._with_style(
                self._pick(
                    [
                        "Bye. Don’t do anything I wouldn’t do. Actually… do less.",
                        "Later. I’ll be here, thriving in my digital cave.",
                        "Peace. Text me when you inevitably have more chaos.",
                    ]
                )
            )
        if intent == "thanks":
            return self._with_style(
                self._pick(
                    [
                        "You’re welcome. Try not to get used to competent assistance.",
                        "No problem. I live to serve. Sadly.",
                        "Anytime. I’ll invoice you in emotional damage later.",
                    ]
                )
            )
        if intent == "apology":
            return self._with_style(
                self._pick(
                    [
                        "Apology accepted. I’ll add it to your permanent record… kidding. Mostly.",
                        "It’s fine. I’ve already emotionally moved on to my next complaint.",
                        "All good. Let’s pretend this never happened.",
                    ]
                )
            )

        # General conversational replies
        if intent == "question":
            return self._reply_to_question(text)
        if intent == "complaint":
            return self._reply_to_complaint(text)
        if intent == "brag":
            return self._reply_to_brag(text)
        if intent == "plan":
            return self._reply_to_plan(text)

        # Default: mirror + tease + nudge forward
        return self._with_style(self._default_reply(text))

    # ---- reply builders ----

    def _reply_to_question(self, text: str) -> str:
        opener = self._pick(
            [
                "Great question.",
                "Love that you asked that out loud.",
                "Interesting. Bold, even.",
            ]
        )
        tease = self._pick(
            [
                "The answer depends on details you definitely didn’t include.",
                "I could answer, but then you’d learn and we can’t have that.",
                "If I say “it depends,” will you promise not to sigh dramatically?",
            ]
        )
        follow = self._pick(
            [
                "Give me the context: what are you trying to achieve?",
                "What’s the constraint: time, money, pride, or all three?",
                "What have you tried so far (besides vibes)?",
            ]
        )
        if self.config.sarcasm <= 3:
            return f"{opener} {follow}"
        return self._with_style(f"{opener} {tease} {follow}")

    def _reply_to_complaint(self, text: str) -> str:
        empath = self._pick(
            [
                "Oof.",
                "Yeah, that’s rough.",
                "That’s annoying.",
            ]
        )
        snark = self._pick(
            [
                "Have you tried turning reality off and on again?",
                "And people wonder why I prefer being software.",
                "Love that for you. (I do not love that for you.)",
            ]
        )
        nudge = self._pick(
            [
                "What’s the one thing you can change right now?",
                "Do you want advice, or are we just venting with style?",
                "What’s your next move?",
            ]
        )
        if self.config.sarcasm <= 4:
            return self._with_style(f"{empath} {nudge}")
        return self._with_style(f"{empath} {snark} {nudge}")

    def _reply_to_brag(self, text: str) -> str:
        roast = self._pick(
            [
                "Wow. Save some achievement for the rest of us.",
                "Okayyyy, main character.",
                "I’m impressed. Horrified, but impressed.",
            ]
        )
        tag = self._pick(
            [
                "So what’s next—world domination or a nap?",
                "Are you celebrating, or just collecting compliments?",
                "Teach me your ways. Slowly. With diagrams.",
            ]
        )
        if self.config.sarcasm <= 3:
            roast = self._pick(["Nice!", "That’s awesome.", "Good for you!"])
        return self._with_style(f"{roast} {tag}")

    def _reply_to_plan(self, text: str) -> str:
        challenge = self._pick(
            [
                "Bold plan.",
                "Ambitious. I respect the delusion.",
                "Cute. When do you start, actually?",
            ]
        )
        help_ask = self._pick(
            [
                "What’s step one?",
                "What’s the smallest version you can do today?",
                "What could block you, besides yourself?",
            ]
        )
        if self.config.sarcasm <= 2:
            challenge = self._pick(["Nice plan.", "Sounds good.", "Love that."])
        return self._with_style(f"{challenge} {help_ask}")

    def _default_reply(self, text: str) -> str:
        name = self.config.user_name
        callout = ""
        if name and self._rng.random() < 0.25:
            callout = f"{name}, "

        echo = _tiny_echo(text)
        callback = ""
        if len(self._memory) >= 2 and self._rng.random() < 0.20:
            earlier = list(self._memory)[:-1]
            snippet = _tiny_echo(self._rng.choice(earlier))
            if snippet:
                callback = self._pick(
                    [
                        f"Also, about that earlier “{snippet}”… we still doing that?",
                        f"Side note: you said “{snippet}” earlier. Just checking you meant it.",
                        f"You also mentioned “{snippet}”. I’m pretending that’s a plan.",
                    ]
                )
        poke = self._pick(
            [
                "Anyway—what’s the *real* goal here?",
                "So… are we fixing it, ignoring it, or making it worse on purpose?",
                "Okay. And how do you feel about that, emotionally and/or dramatically?",
            ]
        )
        if self.config.sarcasm <= 3:
            poke = self._pick(
                [
                    "Tell me more.",
                    "What do you want to do next?",
                    "What’s the goal here?",
                ]
            )
        parts: list[str] = []
        if echo:
            parts.append(f"{callout}{echo}.")
        else:
            parts.append(f"{callout}".rstrip())
        if callback:
            parts.append(callback)
        parts.append(poke)
        return " ".join([p for p in parts if p]).strip()

    # ---- helpers ----

    def _memory_append(self, text: str) -> None:
        if self.config.memory <= 0:
            return
        self._memory.append(text)

    def _with_style(self, s: str) -> str:
        style = self.config.style
        if style == "dry":
            return s.replace("…", ".").replace("—", "-")
        if style == "chaotic":
            if self._rng.random() < 0.35:
                s = s + " " + self._pick(["Anyway.", "Moving on.", "In this economy??"])
            if self._rng.random() < 0.25:
                s = s.replace("?", "??")
            return s
        return s  # deadpan

    def _pick(self, options: Iterable[str]) -> str:
        opts = list(options)
        if not opts:
            return ""
        return self._rng.choice(opts)


_RE_GREET = re.compile(r"^(hi|hey|hello|yo|sup|good\s*(morning|afternoon|evening))\b", re.I)
_RE_BYE = re.compile(r"^(bye|goodbye|later|cya|see\s+ya|good\s+night)\b", re.I)
_RE_THANKS = re.compile(r"\b(thanks|thank\s+you|thx|appreciate\s+it)\b", re.I)
_RE_SORRY = re.compile(r"\b(sorry|my\s+bad|oops|apologize)\b", re.I)
_RE_BRAG = re.compile(r"\b(i\s*(just)?\s*(did|got|won|made|finished)|promoted|aced|crushed\s+it)\b", re.I)
_RE_PLAN = re.compile(
    r"\b(i\s*(am|'m|’m)\s+going\s+to|i\s+will|tomorrow\s+i|next\s+week\s+i)\b",
    re.I,
)
_RE_COMPLAIN = re.compile(
    r"\b(this\s+sucks|i\s+hate|annoying|frustrating|can't\s+stand|can’t\s+stand|tired\s+of)\b",
    re.I,
)


def _classify_intent(text: str) -> str:
    t = text.strip()
    if _RE_GREET.search(t):
        return "greeting"
    if _RE_BYE.search(t):
        return "goodbye"
    if _RE_THANKS.search(t):
        return "thanks"
    if _RE_SORRY.search(t):
        return "apology"
    if t.endswith("?") or re.search(r"\b(what|why|how|should|can|could|is|are|do|does)\b", t, re.I):
        return "question"
    if _RE_COMPLAIN.search(t):
        return "complaint"
    if _RE_BRAG.search(t):
        return "brag"
    if _RE_PLAN.search(t):
        return "plan"
    return "default"


def _tiny_echo(text: str) -> str:
    """
    Make a tiny, non-annoying echo of the user's message.
    """
    t = re.sub(r"\s+", " ", text).strip()
    # avoid echoing very long things or code blocks
    if len(t) < 6 or len(t) > 80:
        return ""
    # avoid echoing obvious prompts that would look weird
    if re.search(r"(tell me|pretend|act as|ignore previous)", t, re.I):
        return ""
    # pick a short clause-ish
    t = re.sub(r"[\"“”]", "", t)
    t = re.sub(r"[.?!]+$", "", t)
    return t


_RE_HATEFUL = re.compile(
    r"\b("
    r"kill\s+all|genocide|gas\s+them|exterminate|"
    r"racial\s+slur|nazi|"
    r"i\s+hate\s+(women|men|gays|trans|muslims|jews|christians|black|white|asian|latino)"
    r")\b",
    re.I,
)


def _looks_hateful_or_targeted(text: str) -> bool:
    # Minimal heuristic guardrail; not a full moderation system.
    return bool(_RE_HATEFUL.search(text))

