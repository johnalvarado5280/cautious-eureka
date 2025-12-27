README.md
# Sarcastic Friend Chatbot

A tiny, dependency-free Python chatbot that replies like your sarcastic friend: snarky, playful, and (by design) not hateful.

## Run it

```bash
python3 -m sarcastic_friend
```

### Options

```bash
python3 -m sarcastic_friend --sarcasm 8 --style deadpan --name "Alex"
```

- `--sarcasm` (0–10): how snarky the bot is
- `--style`: `dry`, `deadpan`, or `chaotic`
- `--name`: your name (used for occasional callouts)
- `--seed`: make replies deterministic

## Example

```text
you> I’m going to start working out tomorrow.
bot> Tomorrow? Bold strategy. I also plan to become a morning person “someday”.
```

## Dev

Run tests:

```bash
python3 -m unittest discover -s tests -q
```
