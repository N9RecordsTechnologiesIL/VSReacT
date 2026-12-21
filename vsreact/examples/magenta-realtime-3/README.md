# Magenta RealTime 3 VST3

Magenta RealTime 3 listens to a live audio track and generates a stereo accompaniment. The VSReacT editor controls the text style, target role, sampling, guidance, and dry/wet mix. The processor accepts mono or stereo input and uses the DAW’s sample rate. Inference runs on a worker while the DAW’s audio callback moves audio through bounded buffers.

## Build

From the VSReacT repository root, with Bun, CMake 3.24 or newer, and a native compiler installed:

```sh
bun install --frozen-lockfile
bun run --cwd vsreact/examples/magenta-realtime-3/ui build
cmake -S vsreact/examples/magenta-realtime-3 -B vsreact/examples/magenta-realtime-3/build -DCMAKE_BUILD_TYPE=Release
cmake --build vsreact/examples/magenta-realtime-3/build --config Release --target MagentaRealtime3_VST3
```

On Windows, use the Visual Studio 2022 x64 generator (`-G "Visual Studio 17 2022" -A x64`). Pass `-DJUCE_SOURCE_DIR=/path/to/JUCE` to use an existing JUCE 8 checkout. The VST3 bundle is in `MagentaRealtime3_artefacts/Release/VST3` under the build directory. The `MagentaRealtime3_Standalone` target is useful for testing with an audio device.

### Windows and Linux with GGUF

The default build uses the [audio.cpp port](https://github.com/0xShug0/audio.cpp/blob/a9484955f961149625fbee51774b23cf0d18876b/docs/models/magenta_realtime_3.md) of Google’s MRT3 weights. Configure with `-DENGINE_ENABLE_CUDA=ON` or `-DENGINE_ENABLE_VULKAN=ON` if you have the matching GPU toolkit. The baseline Windows build uses an x64 CPU with AVX2. Sustained live streaming depends on processing a model frame in under 40 ms. The GGUF publisher reports real-time throughput on an RTX 5090 with CUDA and Q8 weights.

Download the 3.6 GB Q8 model with uv, then select the file in the editor:

```sh
uv tool run --from huggingface_hub hf download audio-cpp/Magenta-RealTime-3-GGUF magenta-rt3-base-q8_0.gguf --revision fb49737d6362de908cd4528406252ca534791cd1 --local-dir models
```

### CUDA Live on a GTX 1060

Build this variant from the x64 Visual Studio Developer PowerShell with CUDA 12.6 and Ninja available.

```powershell
cmake -S vsreact/examples/magenta-realtime-3 -B build-mrt3-cuda -G Ninja -DCMAKE_BUILD_TYPE=Release -DENGINE_ENABLE_CUDA=ON -DCMAKE_CUDA_ARCHITECTURES=61-real -DENGINE_ENABLE_OPENMP=OFF -DGGML_OPENMP=OFF -DMRT3_LIVE_STRETCH=ON
cmake --build build-mrt3-cuda --target MagentaRealtime3_VST3
```

Install the whole VST3 bundle so the DLLs in its `cuda` folder remain beside the Windows module. Use a Q4_0 GGUF with this variant. Build the `audiocpp_gguf` target to convert the Q8 package while preserving the SpectroStream codec and MusicCoCa. See the [audio.cpp converter documentation](https://github.com/0xShug0/audio.cpp/blob/a9484955f961149625fbee51774b23cf0d18876b/docs/gguf.md).

```powershell
audiocpp_gguf --input magenta-rt3-base-q8_0.gguf --output magenta-rt3-base-q4_0.gguf --type q4_0 --keep-type 'generator/codec.*=orig' --keep-type 'musiccoca/*=orig'
```

Live stretch gives the model 100 ms of host audio per 40 ms generation step. It compresses the input in time and restores the generated accompaniment to the host’s playback rate with pitch-preserving stretching. Startup buffering and the internal tempo change can affect timing and transients. The mode uses all 12 audio codebooks.

### Apple Silicon with MLX

The default arm64 macOS build connects to Google’s official MLX inference library through a local Python 3.12 companion on macOS 14 or newer. Google lists the M4 Pro, M2 Max, M3 Max, and M5 Max as real-time capable for MRT3. Install the model and start the companion from the repository root:

```sh
uv run --locked --project vsreact/examples/magenta-realtime-3/runtime mrt models init --a2a
uv run --locked --project vsreact/examples/magenta-realtime-3/runtime mrt models download mrt3_base --a2a
uv run --locked --project vsreact/examples/magenta-realtime-3/runtime mrt3-server
```

Leave the companion running while you use the plugin. It listens on loopback port 47853. To use another port, pass `--port` to the companion and set `VSREACT_MRT3_PORT` to the same value before starting the DAW. On first launch the plugin looks for `~/Documents/Magenta/magenta-rt-v3/models/mrt3_base/mrt3_base.mlxfn`. For a custom Magenta directory, choose the same file loaded by the companion. You can also build the GGUF backend on macOS with `-DMRT3_GGUF=ON`.

## Play

1. Insert the VST3 on an audio track. Play a clip or monitor a live instrument through the track.
2. Choose the model, enter a style prompt, and press **Apply**. Choose a role such as **Bass** or **Drums**.
3. Press **Start**. The status shows loading and buffering while the runtime prepares the first accompaniment frames.
4. Use **Mix** to blend dry and generated audio. Set it to 100% for an isolated accompaniment once playback starts. Capture the result with real-time recording or bouncing in the DAW.

The model path, prompt and parameter values are saved in the DAW project. Press **Start** after reopening a project. The effect passes the input through while the model loads, when stopped, and during offline rendering.

## Attribution

Magenta RealTime 3 was developed by Google DeepMind. See the [official model card and usage terms](https://huggingface.co/google/magenta-realtime-3) and the [audio.cpp GGUF model card](https://huggingface.co/audio-cpp/Magenta-RealTime-3-GGUF). The model weights are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Magenta code and audio.cpp are licensed under Apache 2.0. JUCE and the vendored dependencies retain their own licenses.
