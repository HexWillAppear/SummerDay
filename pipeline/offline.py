"""Optional local recognition. Decode only downloaded media, without network protocols."""

import subprocess
import tempfile
from functools import lru_cache
from pathlib import Path


@lru_cache(maxsize=1)
def recognizer(folder):
    import sherpa_onnx

    return sherpa_onnx.OfflineRecognizer.from_sense_voice(
        model=str(folder / "model.int8.onnx"),
        tokens=str(folder / "tokens.txt"),
        num_threads=4,
        use_itn=True,
    )


def recognize(data, folder, duration):
    import numpy as np
    from imageio_ffmpeg import get_ffmpeg_exe

    engine = recognizer(Path(folder))
    with tempfile.TemporaryDirectory() as tmp:
        media = Path(tmp) / "clip"
        media.write_bytes(data)
        pcm = subprocess.run(
            [
                get_ffmpeg_exe(),
                "-v",
                "error",
                "-nostdin",
                "-protocol_whitelist",
                "file",
                "-format_whitelist",
                "mov,mp4,m4a,3gp,3g2,mj2,mp3,aac,ogg,wav,flac,matroska,webm",
                "-i",
                str(media),
                "-vn",
                "-t",
                str(duration + 30),
                "-ac",
                "1",
                "-ar",
                "16000",
                "-f",
                "s16le",
                "pipe:1",
            ],
            capture_output=True,
            check=True,
            timeout=90,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        ).stdout
    samples = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
    if len(samples) < duration * 16000 * 0.96:
        return ""
    offset = 0
    text = []
    while offset < len(samples):
        # Prefer a quiet cut between 20 and 28 seconds to avoid splitting words.
        end = min(len(samples), offset + 28 * 16000)
        if end < len(samples):
            window = samples[end - 8 * 16000 : end].reshape(-1, 1600)
            end = end - 8 * 16000 + 1600 * int((window**2).mean(axis=1).argmin()) + 800
        if end - offset < 1600:
            break
        stream = engine.create_stream()
        stream.accept_waveform(16000, samples[offset:end])
        engine.decode_stream(stream)
        sec = offset // 16000
        if stream.result.text.strip():
            text.append(
                f"[{sec // 60:02d}:{sec % 60:02d}] {stream.result.text.strip()}"
            )
        offset = end
    return "\n".join(text)
