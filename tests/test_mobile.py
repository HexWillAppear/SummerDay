import gzip
import json
import os
from pathlib import Path

import pytest
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from pipeline.mobile import seal, write_packets
from pipeline.models import Feed, now
from pipeline.privacy import check
from pipeline.storage import write


def test_reader_packet_is_authenticated_and_padded():
    key = os.urandom(32)
    data = {"creator": "private creator", "summary": "episode"}
    a = seal(data, key, "feed.bin")
    b = seal(data, key, "feed.bin")
    assert a != b and b"private creator" not in a and len(a) % 65536 == 32
    decrypted = AESGCM(key).decrypt(a[4:16], a[16:], b"SD01feed.bin")
    size = int.from_bytes(decrypted[:4], "big")
    assert json.loads(gzip.decompress(decrypted[4 : 4 + size])) == data
    for k, packet, name in [
        (os.urandom(32), a, b"feed.bin"),
        (key, a, b"2026-01.bin"),
        (key, a[:-1] + bytes([a[-1] ^ 1]), b"feed.bin"),
    ]:
        with pytest.raises(InvalidTag):
            AESGCM(k).decrypt(packet[4:16], packet[16:], b"SD01" + name)


def test_only_curated_ciphertext_is_publishable(tmp_path: Path):
    feed = Feed(generatedAt=now(), archiveMonths=["2026-01"])
    write(tmp_path / "feed.json", feed)
    write(tmp_path / "archive/2026-01.json", {"items": []})
    write(tmp_path / "sync-status.json", {"generatedAt": feed.generatedAt.isoformat()})
    write(tmp_path / "unrelated.json", {"private": True})
    folder = tmp_path / "sealed"
    write_packets(tmp_path, folder, os.urandom(32), "sample/private")
    assert {path.name for path in folder.iterdir()} == {"feed.bin", "2026-01.bin"}
    assert all(path.read_bytes()[:4] == b"SD01" for path in folder.iterdir())
    with pytest.raises(FileExistsError):
        write_packets(tmp_path, folder, os.urandom(32), "sample/private")


def test_pair_link_must_not_enter_history():
    with pytest.raises(ValueError):
        check("readme", b"#pair=" + b"x" * 43, [], True)
    with pytest.raises(ValueError):
        check(".private/pair.png", b"qr", [], True)
