[![make.fun](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2?utm_source=github&utm_medium=readme&utm_campaign=u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)
[![Rank](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/cervus-snoopy/quiet-melody-9x2m/rank.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)
[![Reward](https://make.fun/badge/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2/cervus-snoopy/quiet-melody-9x2m/reward.svg)](https://make.fun/bounty/u-akun-cuan-melody-in-frame-show-your-symphony-de85daa2)

# Melody in Frame — Your Melody, presented

A program that renders the entrant's **Your Melody** section from the SYMPHONY
Prelude as one clean 1024×1024 image: the eight notes on a staff, each labelled
with its name and length, and the Melody No. (Prelude Pass number) large enough
to read at a glance.

## The melody

The melody belongs to the wallet address and is derived publicly from it, per
the SYMPHONY FAQ: keccak-256 of the 20 address bytes; the first eight bytes
choose the notes from the C major pentatonic scale (C D E G A across two
octaves), the next eight bytes set each note's length (even byte = half a
beat, odd byte = a full beat, per the site's melody.js). Anyone can recompute it from the address — nothing is stored in secret.

- Wallet: `0xF1E4a60120EBB6b5D5fc747397d2b33CF10ecD94` (Binance Agent ID `hi5.ai`)
- keccak-256: `5aaff599b3b9c2fae000e70f6eeb8afd03d9e91a60d4e180befa5120ccebd39c`
- Notes: C4 (1/2) · C5 (1/2) · C5 (1) · G4 (1) · A5 (1/2) · C5 (1) · A4 (1/2) · C4 (1) — 6 beats
- Melody No.: **850** (Prelude Pass tokenId, registered on-chain 2 Des 2026, tx `0x01c8839a…`)

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
# writes out/entry.png — 1024x1024, well under the 1 MiB gate
```

No dependencies, no network: `main.ts` renders with its own stroke font and a
pure-Node PNG encoder, and reads `melody.json` next to it. Output is
deterministic — the same bytes on every run.

## Files

- `main.ts` — the renderer (rasteriser, stroke font, PNG encoder)
- `melody.json` — the melody data: address, keccak hash, 8 notes, Melody No.
