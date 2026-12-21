"""Serve the official Magenta RealTime 3 streaming API to a local VSReacT VST."""

from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
import math
import platform
import socket
from socketserver import BaseRequestHandler, ThreadingTCPServer
import struct


MAGIC = b"VSMRT3\x01\x00"
SAMPLE_RATE = 48_000
FRAME_SAMPLES = 1_920
FRAME_BYTES = FRAME_SAMPLES * 2 * 4
MAX_PROMPT_BYTES = 4_096
CONTROLS = struct.Struct("<i4fiI")
ROLES = (None, "bass", "drums", "other", "bass+drums", "bass+other",
         "drums+other", "bass+drums+other")


class RuntimeServer(ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

    def __init__(self, port, model, path, waveform, numpy, worker):
        self.model = model
        self.path = path
        self.waveform = waveform
        self.numpy = numpy
        self.worker = worker
        super().__init__(("127.0.0.1", port), RuntimeConnection)

    def generate(self, waveform, state, style, changed_prompt, kwargs):
        # This function runs on the same thread that initialized MLX.
        if changed_prompt is not None:
            style = None
            if changed_prompt:
                embedding = self.model.embed_style(changed_prompt, use_mapper=True)
                style = self.model.tokenize_style(embedding)
        output, state = self.model.generate(waveform, state=state, style=style, **kwargs)
        return output, state, style


class RuntimeConnection(BaseRequestHandler):
    def read(self, count):
        payload = bytearray(count)
        remaining = memoryview(payload)
        while remaining:
            received = self.request.recv_into(remaining)
            if received == 0:
                raise EOFError
            remaining = remaining[received:]
        return payload

    def reply(self, code, payload=b""):
        self.request.sendall(struct.pack("<cI", code, len(payload)) + payload)

    def handle(self):
        self.request.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        server = self.server
        try:
            if self.read(len(MAGIC)) != MAGIC:
                raise ValueError("Unsupported MRT3 bridge protocol.")
            self.reply(b"H", server.path.encode("utf-8"))
            state = None
            style = None
            last_prompt = ""
            while True:
                command = self.read(1)
                if command == b"\x00":
                    state = None
                    self.reply(b"R")
                    continue
                if command != b"\x01":
                    raise ValueError("Unknown MRT3 bridge command.")

                role, style_cfg, audio_cfg, role_cfg, temp, top_k, length = (
                    CONTROLS.unpack(self.read(CONTROLS.size))
                )
                if length > MAX_PROMPT_BYTES:
                    raise ValueError("Style prompt exceeds 4096 UTF-8 bytes.")
                if (role not in range(len(ROLES)) or top_k not in range(1025)
                        or not all(math.isfinite(value) for value in
                                   (style_cfg, audio_cfg, role_cfg, temp))
                        or not (-1.0 <= style_cfg <= 4.0 and 0.0 <= audio_cfg <= 2.0
                                and -1.0 <= role_cfg <= 4.0 and temp >= 0.0)):
                    raise ValueError("Invalid MRT3 controls.")
                prompt = self.read(length).decode("utf-8")
                samples = server.numpy.frombuffer(self.read(FRAME_BYTES), dtype="<f4")
                if not server.numpy.all(server.numpy.isfinite(samples)):
                    raise ValueError("MRT3 requires finite input samples.")
                waveform = server.waveform(samples.reshape((FRAME_SAMPLES, 2)), SAMPLE_RATE)
                controls = dict(
                    role=ROLES[role], temperature=temp, top_k=top_k,
                    cfg_scales={"musiccoca": style_cfg, "audio": audio_cfg, "role": role_cfg},
                )
                changed_prompt = prompt if prompt != last_prompt else None
                output, state, style = server.worker.submit(
                    server.generate, waveform, state, style, changed_prompt, controls
                ).result()
                last_prompt = prompt
                if output.samples.shape == (0, 2):
                    self.reply(b"P")
                elif output.samples.shape == (FRAME_SAMPLES, 2):
                    self.reply(b"A", output.samples.astype("<f4", copy=False).tobytes())
                else:
                    raise RuntimeError("The official model returned an unexpected frame size.")
        except (EOFError, OSError):
            return
        except Exception as error:
            # One failed session must not shut down the shared model or listener.
            try:
                self.reply(b"E", str(error).encode("utf-8", errors="replace")[:4096])
            except OSError:
                pass


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=47853)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535")
    if platform.system() != "Darwin" or platform.machine() != "arm64":
        parser.error("the official MLX runtime requires Apple Silicon macOS")

    import numpy
    from magenta_rt import MagentaRTA2AMlxfn, audio, paths

    path = paths.models_dir() / "mrt3_base" / "mrt3_base.mlxfn"
    if not path.is_file():
        parser.error("mrt3_base.mlxfn is missing. Run mrt models init --a2a and "
                     "mrt models download mrt3_base --a2a first.")
    print(f"Loading MRT3 from {path.absolute()}", flush=True)

    def load_model():
        model = MagentaRTA2AMlxfn(size="mrt3_base")
        # Warm up waveform encoding as well as the transformer's built-in warm-up.
        silence = numpy.zeros((FRAME_SAMPLES * 2, 2), dtype=numpy.float32)
        model.generate(audio.Waveform(silence, SAMPLE_RATE))
        return model

    with ThreadPoolExecutor(max_workers=1) as worker:
        model = worker.submit(load_model).result()
        with RuntimeServer(args.port, model, str(path.absolute()),
                           audio.Waveform, numpy, worker) as server:
            print(f"MRT3 ready on 127.0.0.1:{args.port}", flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
