#!/usr/bin/env python3
"""Synthesize a crisp metallic cash-register 'cha-ching!' WAV sound using Python stdlib only."""

import argparse
import math
import os
import random
import struct
import wave

SAMPLE_RATE = 44100
DURATION_SEC = 1.45
NUM_SAMPLES = int(SAMPLE_RATE * DURATION_SEC)


def clamp(x: float, lo: float = -1.0, hi: float = 1.0) -> float:
    return lo if x < lo else (hi if x > hi else x)


def generate_chaching(out_path: str) -> None:
    rng = random.Random(42)
    left = [0.0] * NUM_SAMPLES
    right = [0.0] * NUM_SAMPLES

    # 1. "Cha-" (0.00s - 0.14s): mechanical register drawer slide + metallic latch click
    lp_prev = 0.0
    hp_prev = 0.0
    for i in range(int(0.18 * SAMPLE_RATE)):
        t = i / SAMPLE_RATE
        white = rng.uniform(-1.0, 1.0)
        hp = white - 0.85 * hp_prev
        hp_prev = white
        lp_prev = 0.45 * lp_prev + 0.55 * hp

        env1 = math.exp(-((t - 0.008) / 0.012) ** 2) * 0.55
        env2 = math.exp(-((t - 0.068) / 0.038) ** 2) * 0.35
        env_click = math.exp(-t * 95.0) * 0.45 if t >= 0.0 else 0.0

        rattle = (
            math.sin(2 * math.pi * 1180 * t) * 0.25
            + math.sin(2 * math.pi * 2410 * t) * 0.18
            + math.sin(2 * math.pi * 3890 * t) * 0.12
        ) * math.exp(-((t - 0.055) / 0.045) ** 2)

        sig = lp_prev * (env1 + env2 + env_click) + rattle * 0.35
        left[i] += sig * 0.92
        right[i] += sig * 1.05

    # 2. "-Ching!" (starts at t = 0.135s): bright brass cash-register bell
    bell_start = 0.135
    bell_partials = [
        (1567.98, 0.34, 3.6, -0.10),
        (2093.00, 0.48, 3.1, 0.08),
        (2637.02, 0.28, 3.8, -0.14),
        (3135.96, 0.32, 3.5, 0.15),
        (4186.01, 0.24, 4.4, -0.18),
        (5274.04, 0.14, 5.8, 0.20),
        (6340.00, 0.08, 7.5, -0.12),
        (7820.00, 0.05, 11.0, 0.10),
    ]

    bell_start_idx = int(bell_start * SAMPLE_RATE)
    for i in range(bell_start_idx, NUM_SAMPLES):
        dt = (i - bell_start_idx) / SAMPLE_RATE
        attack = 1.0 - math.exp(-dt * 1200.0)
        beat = 1.0 + 0.045 * math.sin(2 * math.pi * 7.2 * dt)

        s_l = 0.0
        s_r = 0.0
        for freq, amp, decay, pan in bell_partials:
            val = amp * attack * math.exp(-dt * decay) * math.sin(2 * math.pi * freq * dt) * beat
            gl = math.cos((pan + 1.0) * math.pi / 4.0)
            gr = math.sin((pan + 1.0) * math.pi / 4.0)
            s_l += val * gl
            s_r += val * gr

        if dt < 0.012:
            strike = rng.uniform(-1.0, 1.0) * math.exp(-dt * 420.0) * 0.32
            s_l += strike
            s_r += strike

        left[i] += s_l
        right[i] += s_r

    # 3. Secondary coin-clink sparkle at t = 0.215s
    coin_start = 0.215
    coin_partials = [
        (3520.0, 0.16, 6.2, 0.22),
        (4698.6, 0.14, 7.0, -0.22),
        (6271.9, 0.10, 8.8, 0.18),
    ]
    coin_idx = int(coin_start * SAMPLE_RATE)
    for i in range(coin_idx, NUM_SAMPLES):
        dt = (i - coin_idx) / SAMPLE_RATE
        attack = 1.0 - math.exp(-dt * 1500.0)
        for freq, amp, decay, pan in coin_partials:
            val = amp * attack * math.exp(-dt * decay) * math.sin(2 * math.pi * freq * dt)
            gl = math.cos((pan + 1.0) * math.pi / 4.0)
            gr = math.sin((pan + 1.0) * math.pi / 4.0)
            left[i] += val * gl
            right[i] += val * gr

    # Soft fade-out on last 40ms
    fade_samples = int(0.04 * SAMPLE_RATE)
    for k in range(fade_samples):
        idx = NUM_SAMPLES - fade_samples + k
        gain = 1.0 - (k / fade_samples)
        left[idx] *= gain
        right[idx] *= gain

    # Normalize to -1.2 dBFS peak
    peak = max(max(abs(x) for x in left), max(abs(x) for x in right), 1e-9)
    scale = 0.87 / peak

    parent = os.path.dirname(out_path)
    if parent:
        os.makedirs(parent, exist_ok=True)
    with wave.open(out_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        frames = bytearray()
        for l_val, r_val in zip(left, right):
            li = int(round(clamp(l_val * scale) * 32767))
            ri = int(round(clamp(r_val * scale) * 32767))
            frames.extend(struct.pack("<hh", li, ri))
        wf.writeframes(frames)

    print(f"Generated {out_path} ({DURATION_SEC:.2f}s, stereo 44.1kHz 16-bit)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate a metallic cha-ching WAV sound.")
    parser.add_argument(
        "--out",
        default=os.path.expanduser("~/Library/Sounds/revstream-chaching.wav"),
        help="Destination WAV path",
    )
    args = parser.parse_args()
    generate_chaching(args.out)


if __name__ == "__main__":
    main()
